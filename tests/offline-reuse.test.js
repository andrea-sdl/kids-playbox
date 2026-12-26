import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { buildSite } from '../scripts/build-site.mjs';
import { buildManifest, manifestHashes, manifestSizes } from '../scripts/offline-manifest.mjs';

// An update copies unchanged files from the older release's cache and
// downloads the rest. These tests run the real install step of sw.js.

const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/arcade/';
const current = Number(sw.match(/VERSION = 'playbox-v(\d+)'/)[1]);
const release = (back) => 'playbox-v' + (current - back);
const url = (key) => key.url || new URL(key, scope).href;

const lists = {
  shell: ['./', './index.html', './home.js'],
  games: { skate: ['./games/skate/', './games/skate/index.html', './games/skate/skate.js', './games/skate/art.webp'] },
  notes: ['./notes/release-notes.js'],
};
const allFiles = [...lists.shell, ...lists.games.skate, ...lists.notes];
const oldSite = {
  './index.html': '<title>Home</title>',
  './home.js': `// ${'home '.repeat(200)}`,
  './games/skate/index.html': '<title>Skate</title>',
  './games/skate/skate.js': `// ${'skate '.repeat(200)}`,
  './games/skate/art.webp': 'picture '.repeat(200),
  './notes/release-notes.js': '// notes',
};
const page = (file) => file.endsWith('/') ? file + 'index.html' : file;

function manifestFor(site) {
  return {
    ...lists,
    ...manifestSizes(lists, (file) => Buffer.byteLength(site[file])),
    ...manifestHashes(lists, (file) => site[file]),
  };
}

function served(file, body) {
  let type = 'image/webp';
  if (file.endsWith('.js')) type = 'text/javascript';
  if (file.endsWith('.html')) type = 'text/html';
  return new Response(body, { headers: { 'Content-Type': type } });
}

function browser(site, manifest = manifestFor(site)) {
  const stores = new Map();
  const downloads = [];
  const progress = [];
  const state = { stores, downloads, progress, offline: () => false, site, manifest };
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        put: async (key, response) => {
          const body = await response.arrayBuffer();
          entries.set(url(key), new Response(body, { headers: response.headers }));
        },
        match: async (key) => entries.get(url(key))?.clone(),
        keys: async () => [...entries.keys()].map((href) => ({ url: href })),
      };
    },
  };
  async function fetch(request) {
    const file = './' + url(request).slice(scope.length);
    if (file === './offline.json') return Response.json(state.manifest);
    if (state.offline(file)) throw new TypeError('Failed to fetch');
    downloads.push(file);
    return served(page(file), state.site[page(file)]);
  }
  class ScopedRequest extends Request {
    constructor(path) { super(new URL(path, scope)); }
  }
  state.worker = (globals = {}) => {
    const listeners = {};
    const self = {
      registration: { scope }, location: new URL(scope), crypto, skipWaiting: async () => {},
      clients: { matchAll: async () => [{ postMessage: (message) => progress.push(message.progress) }] },
      addEventListener: (type, listener) => { listeners[type] = listener; },
      ...globals.self,
    };
    const helpers = runInNewContext(sw + '\n;({ putStored, readStored })', {
      caches, fetch, Response, Request: ScopedRequest, URL, Headers, CompressionStream, DecompressionStream, btoa, ...globals, self,
    });
    const install = () => new Promise((resolve, reject) => {
      listeners.install({ waitUntil: (work) => work.then(resolve, reject) });
    });
    return { ...helpers, install };
  };
  state.save = async (name, files, contents) => {
    const cache = await caches.open(name);
    const { putStored } = state.worker();
    for (const file of files) await putStored(cache, file, served(page(file), contents[page(file)]));
  };
  state.saved = async (file) => {
    const response = await (await caches.open(release(0))).match(file);
    return response && state.worker().readStored(response).text();
  };
  return state;
}

async function assertComplete(state) {
  for (const file of allFiles) assert.equal(await state.saved(file), state.site[page(file)], file);
}

test('an update downloads only changed files, also from a release without hashes', async () => {
  const state = browser({ ...oldSite, './home.js': '// new home' });
  await state.save(release(1), allFiles, oldSite);
  const old = [...state.stores.get(release(1)).keys()];
  assert.equal(state.stores.get(release(1)).get(url('./games/skate/skate.js')).headers.get('X-Playbox-Cache-Format'), 'gzip');
  await state.worker().install();
  assert.deepEqual(state.downloads, ['./home.js']);
  await assertComplete(state);
  assert.deepEqual([...state.stores.get(release(1)).keys()], old, 'the older release stays complete');
  // Progress is about the download, so copied files are not part of it.
  const { filesDone, filesTotal, bytesDone, bytesTotal, phase } = state.progress.at(-1);
  assert.deepEqual([phase, filesDone, filesTotal, bytesDone, bytesTotal], ['saved', 1, 1, 11, 11]);
  assert.equal(state.progress[0].filesTotal, 1);
});

test('damaged copies are downloaded, or found in another older release', async () => {
  const state = browser(oldSite);
  await state.save(release(3), allFiles, oldSite);
  await state.save(release(1), ['./games/skate/art.webp', './home.js'], { ...oldSite, './games/skate/art.webp': 'torn' });
  const broken = new Headers({ 'X-Playbox-Cache-Format': 'gzip', 'Content-Type': 'text/javascript' });
  state.stores.get(release(3)).set(url('./games/skate/skate.js'), new Response('not gzip', { headers: broken }));
  await state.worker().install();
  assert.deepEqual(state.downloads, ['./games/skate/skate.js']);
  await assertComplete(state);
});

test('pages modified by the host and wrong hashes are downloaded once and accepted', async () => {
  const manifest = manifestFor(oldSite);
  manifest.fileHashes[allFiles.indexOf('./games/skate/art.webp')] = 'AAAAAAAA';
  const hosted = { ...oldSite, './index.html': oldSite['./index.html'] + '<!-- deploy 2 -->' };
  const state = browser(hosted, manifest);
  await state.save(release(1), allFiles, { ...hosted, './index.html': oldSite['./index.html'] + '<!-- deploy 1 -->' });
  await state.worker().install();
  assert.deepEqual(state.downloads.sort(), ['./', './games/skate/art.webp', './index.html']);
  await assertComplete(state);
});

test('an interrupted update keeps its files and the older release, then finishes', async () => {
  const state = browser({ ...oldSite, './home.js': '// new home', './games/skate/art.webp': 'new art' });
  await state.save(release(1), allFiles, oldSite);
  state.offline = (file) => file === './games/skate/art.webp';
  await assert.rejects(state.worker().install());
  assert.equal(state.progress.at(-1).phase, 'failed');
  assert.equal(state.stores.get(release(1)).size, allFiles.length);
  state.offline = () => false;
  await state.worker().install();
  assert.deepEqual(state.downloads, ['./home.js', './games/skate/art.webp']);
  await assertComplete(state);
});

test('everything is downloaded without hashes, crypto.subtle or a way to read old copies', async () => {
  const { fileHashes, ...withoutHashes } = manifestFor(oldSite);
  const cases = [
    [withoutHashes, {}, allFiles],
    [undefined, { self: { crypto: undefined } }, allFiles],
    [undefined, { self: { crypto: {} } }, allFiles],
    // Only the compressed copies are unreadable here.
    [undefined, { DecompressionStream: undefined }, ['./home.js', './games/skate/skate.js']],
  ];
  for (const [manifest, globals, expected] of cases) {
    const state = browser(oldSite, manifest);
    await state.save(release(1), allFiles, oldSite);
    await state.worker(globals).install();
    assert.deepEqual(state.downloads.sort(), [...expected].sort());
    await assertComplete(state);
  }
});

test('a first visit and games that were never saved are not affected', async () => {
  const first = browser(oldSite);
  await first.worker().install();
  assert.deepEqual(first.downloads.sort(), [...lists.shell].sort());
  const update = browser(oldSite);
  await update.save(release(1), lists.shell, oldSite);
  await update.worker().install();
  assert.deepEqual(update.downloads, []);
  assert.equal(await update.saved('./games/skate/skate.js'), undefined);
});

test('both manifests carry the hash the worker computes for every published file', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const stage = await mkdtemp(join(tmpdir(), 'playbox-hashes-test-'));
  t.after(() => rm(stage, { recursive: true, force: true }));
  const source = buildManifest();
  const packed = await buildSite(root, stage, source);
  const { fileHash, listedFiles } = runInNewContext(sw + '\n;({ fileHash, listedFiles })', {
    self: { crypto, addEventListener() {} }, btoa,
  });
  for (const [directory, manifest] of [[root, source], [stage, packed]]) {
    const files = listedFiles(manifest);
    assert.equal(manifest.fileHashes.length, files.length);
    for (const [i, file] of files.entries()) {
      const body = readFileSync(join(directory, page(file)));
      assert.equal(await fileHash(new Response(body)), manifest.fileHashes[i], file);
    }
  }
});
