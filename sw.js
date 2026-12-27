// Service worker: makes the app work fully offline without downloading
// every game up front.
//
// - The "shell" (home page and shared files) is saved on install.
// - Each game's files are saved the first time the game is opened, or
//   when the home page asks for it ("Save all for offline", or quietly on
//   an unmetered connection).
// - Games already saved stay saved when a new version is installed. Files
//   that did not change are copied from the older release.
//
// The file lists live in offline.json. Bump VERSION on every release so
// players get the update on their next visit.

const VERSION = 'playbox-v71';
const MANIFEST_URL = './offline.json';
const CLIENT_VERSIONS = './.playbox-client-versions';

async function olderReleases() {
  const number = (name) => Number(name.slice('playbox-v'.length));
  return (await caches.keys()).filter((key) => /^playbox-v\d+$/.test(key) && number(key) < number(VERSION))
    .sort((a, b) => number(b) - number(a));
}

// Cache Storage exposes decoded response bodies, even when the network used
// Brotli. Store the large text bodies as gzip and restore them for the browser.
const CACHE_FORMAT = 'X-Playbox-Cache-Format';
const TEXT_TYPE = /^(?:text\/(?:html|css|javascript|plain)|application\/(?:javascript|json|manifest\+json)|image\/svg\+xml)\b/i;

function readStored(response) {
  if (response.headers.get(CACHE_FORMAT) !== 'gzip') return response;
  const headers = new Headers(response.headers);
  headers.delete(CACHE_FORMAT);
  const body = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

async function putStored(cache, key, response) {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') {
    return cache.put(key, response);
  }
  if (response.status !== 200 || response.redirected || !response.body ||
      !TEXT_TYPE.test(response.headers.get('Content-Type'))) {
    return cache.put(key, response);
  }
  const original = await response.blob();
  const headers = new Headers(response.headers);
  headers.delete('Content-Encoding');
  headers.delete('Content-Length');
  const metadata = { status: response.status, statusText: response.statusText, headers };
  // Content-Length can be the CDN's compressed length. Decide using the
  // decoded body so local and CDN responses have identical storage costs.
  if (original.size < 384) return cache.put(key, new Response(original, metadata));
  let body = original;
  try {
    const encoded = original.stream().pipeThrough(new CompressionStream('gzip'));
    const compressed = await new Response(encoded).blob();
    if (compressed.size < original.size) {
      headers.set(CACHE_FORMAT, 'gzip');
      body = compressed;
    }
  } catch {
    // The original bytes remain usable when the browser cannot encode them.
  }
  return cache.put(key, new Response(body, metadata));
}

async function fetchManifest() {
  const response = await fetch(MANIFEST_URL, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Could not load the offline manifest (${response.status})`);
  const manifest = await response.clone().json();
  const cache = await caches.open(VERSION);
  await putStored(cache, MANIFEST_URL, response);
  return manifest;
}

async function readManifest() {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(MANIFEST_URL);
  if (cached) {
    return readStored(cached).json();
  }
  return fetchManifest();
}

// The order of fileBytes and fileHashes in offline.json.
function listedFiles(manifest) {
  return [...new Set([...manifest.shell, ...Object.values(manifest.games).flat(), ...manifest.notes])];
}

async function missingFiles(cache, files) {
  const cached = new Set((await cache.keys()).map((request) => request.url));
  return [...new Set(files)].filter((file) => !cached.has(new URL(file, self.registration.scope).href));
}

// Same format as manifestHashes in scripts/offline-manifest.mjs.
async function fileHash(response) {
  const digest = await self.crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return btoa(String.fromCharCode(...new Uint8Array(digest, 0, 6)));
}

async function copyUnchanged(file, hash, oldCaches, cache) {
  for (const oldCache of oldCaches) {
    try {
      const saved = await oldCache.match(file);
      if (!saved || await fileHash(readStored(saved.clone())) !== hash) continue;
      await cache.put(file, saved);
      return;
    } catch {
      // A copy that cannot be read or checked is downloaded like a changed file.
    }
  }
}

// Copy what did not change since an older release, so an update downloads
// only the rest. The stored bytes are hashed, never assumed: this also works
// for releases that shipped without hashes. Anything not copied here, such
// as a page the host modifies, is still missing and gets downloaded.
async function reuseFiles(manifest, files, oldKeys) {
  if (!Array.isArray(manifest.fileHashes)) return;
  const hashes = new Map(listedFiles(manifest).map((file, i) => [file, manifest.fileHashes[i]]));
  const oldCaches = await Promise.all(oldKeys.map((key) => caches.open(key)));
  const cache = await caches.open(VERSION);
  const missing = await missingFiles(cache, files);
  async function copyNext() {
    while (missing.length) {
      const file = missing.pop();
      await copyUnchanged(file, hashes.get(file), oldCaches, cache);
    }
  }
  // Hashing needs the whole file in memory. Two at a time suits old phones.
  await Promise.all([copyNext(), copyNext()]);
}

async function saveFiles(files, onProgress) {
  const cache = await caches.open(VERSION);
  const missing = await missingFiles(cache, files);
  // Leave connections for the scene the player is actually opening.
  async function saveNext() {
    while (missing.length) {
      const file = missing.pop();
      const request = new Request(file, { cache: 'no-cache', priority: 'low' });
      await storeFile(cache, request);
      onProgress?.(file);
    }
  }
  // Wait for in-flight lanes before reporting a terminal result, even if a
  // sibling fails. The update must never activate a partially downloaded pack.
  const results = await Promise.allSettled(Array.from({ length: Math.min(missing.length, 3) }, saveNext));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
}

async function makeSaveProgress(manifest, groups, report) {
  if (!report) return () => {};
  const cache = await caches.open(VERSION);
  const cached = new Set((await cache.keys()).map(request => request.url));
  const remaining = new Set(groups.flatMap(group => group.files)
    .filter(file => !cached.has(new URL(file, self.registration.scope).href)));
  const filesTotal = remaining.size;
  const paths = listedFiles(manifest);
  const sizes = new Map(Array.isArray(manifest.fileBytes)
    ? paths.map((file, i) => [file, manifest.fileBytes[i]]) : []);
  const hasSizes = [...remaining].every(file => Number.isSafeInteger(sizes.get(file)) && sizes.get(file) >= 0);
  const bytesTotal = hasSizes ? [...remaining].reduce((sum, file) => sum + sizes.get(file), 0) : null;
  let bytesDone = hasSizes ? 0 : null;
  const snapshot = (phase, currentGame) => report({
    phase, currentGame, filesDone: filesTotal - remaining.size, filesTotal, bytesDone, bytesTotal,
  });
  snapshot('download', null);
  return (file, currentGame = null, phase = 'download') => {
    if (file && !remaining.delete(file)) return;
    if (file && hasSizes) bytesDone += sizes.get(file);
    snapshot(phase, currentGame);
  };
}

const saving = new Map();
function storeFile(cache, request) {
  const key = request.url;
  if (!saving.has(key)) {
    const save = fetch(request).then((response) => {
      if (!response.ok) throw new Error(`Could not cache ${request.url} (${response.status})`);
      return putStored(cache, request, response);
    });
    saving.set(key, save.finally(() => saving.delete(key)));
  }
  return saving.get(key);
}

// A game counts as saved in an old version if its page is there. (Its file
// list may have changed since, so the list itself can't be compared.)
async function savedIn(oldKeys, id) {
  for (const key of oldKeys) {
    const oldCache = await caches.open(key);
    if (await oldCache.match(`./games/${id}/index.html`)) {
      return oldCache;
    }
  }
  return null;
}

// Save downloaded games for the replacement release before it takes over.
async function updateGroups(manifest, oldKeys) {
  const groups = [{ id: null, files: manifest.shell }];
  for (const [id, files] of Object.entries(manifest.games)) {
    if (await savedIn(oldKeys, id)) groups.push({ id, files });
  }
  for (const key of oldKeys) {
    const oldCache = await caches.open(key);
    if (await oldCache.match('./notes/release-notes.js')) {
      groups.push({ id: null, files: manifest.notes });
      break;
    }
  }
  return groups;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // An interrupted install must not be mistaken for an activated version.
    const cache = await caches.open(VERSION);
    if (!(await cache.match(CLIENT_VERSIONS))) {
      await cache.put(CLIENT_VERSIONS, new Response('null'));
    }
    const manifest = await fetchManifest();
    const oldKeys = await olderReleases();
    const groups = await updateGroups(manifest, oldKeys);
    await reuseFiles(manifest, groups.flatMap((group) => group.files), oldKeys);
    const pages = oldKeys.length ? await self.clients.matchAll({ type: 'window', includeUncontrolled: true }) : [];
    let last = -Infinity;
    const publish = pages.length ? progress => {
      const now = Date.now();
      if (progress.phase === 'download' && progress.filesDone && now - last < 240) return;
      last = now;
      for (const page of pages) page.postMessage?.({ type: 'playbox:update-progress', version: VERSION, progress });
    } : undefined;
    const progress = await makeSaveProgress(manifest, groups, publish);
    try {
      for (const group of groups) await saveFiles(group.files, file => progress(file, group.id));
      progress(null, null, 'saved');
      await self.skipWaiting();
    } catch (error) {
      progress(null, null, 'failed');
      throw error;
    }
  })());
});

// A busy page can keep playing after takeover. Its next level can still
// request old modules, art or models. Store the page/cache association so
// it survives the browser suspending this worker between requests.
let clientVersions;
async function savedClientVersions(key) {
  const cache = await caches.open(key);
  const response = await cache.match(CLIENT_VERSIONS);
  return response ? response.json() : {};
}

function versionsForPages() {
  clientVersions ??= savedClientVersions(VERSION);
  return clientVersions;
}

async function keepClientVersions(versions) {
  clientVersions = Promise.resolve(versions);
  const cache = await caches.open(VERSION);
  await cache.put(CLIENT_VERSIONS, new Response(JSON.stringify(versions)));
  const used = new Set(Object.values(versions));
  for (const key of await olderReleases()) {
    if (!used.has(key)) await caches.delete(key);
  }
}

async function takeOver() {
  const installed = await savedClientVersions(VERSION);
  if (installed !== null) {
    await self.clients.claim();
    await releaseClosedPages();
    return;
  }
  const old = await olderReleases();
  const versions = {};
  for (const key of old) {
    const previous = await savedClientVersions(key);
    if (previous === null) continue;
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const page of pages) {
      if (page.url.startsWith(self.registration.scope)) versions[page.id] = previous[page.id] || key;
    }
    break;
  }
  await keepClientVersions(versions);
  await self.clients.claim();
}

let cleaning;
async function releaseClosedPages() {
  const versions = await versionsForPages();
  if (!Object.keys(versions).length) return;
  const pages = await self.clients.matchAll({ type: 'window' });
  const open = new Set(pages.map((page) => page.id));
  const kept = Object.entries(versions).filter(([id]) => open.has(id));
  if (kept.length < Object.keys(versions).length) await keepClientVersions(Object.fromEntries(kept));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(takeOver());
});

async function gameStatus() {
  const manifest = await readManifest();
  const cache = await caches.open(VERSION);
  const games = {};
  const cached = new Set((await cache.keys()).map((request) => request.url));
  for (const [id, files] of Object.entries(manifest.games)) {
    games[id] = files.every((file) => cached.has(new URL(file, self.registration.scope).href));
  }
  return { games };
}

async function saveGames(ids, onProgress) {
  const manifest = await readManifest();
  const failed = [];
  const groups = [...new Set(ids)].filter(id => Object.hasOwn(manifest.games, id))
    .map(id => ({ id, files: manifest.games[id] }));
  const progress = await makeSaveProgress(manifest, groups, onProgress);
  for (const { id, files } of groups) {
    try {
      await saveFiles(files, file => progress(file, id));
    } catch {
      failed.push(id);
    }
  }
  progress(null, null, failed.length ? 'failed' : 'saved');
  return { ...(await gameStatus()), failed };
}

// Pages talk to the worker with { type: 'status' } or { type: 'save', ids }.
// The answer goes back on the MessageChannel port the page sends along.
self.addEventListener('message', (event) => {
  const port = event.ports[0];
  const message = event.data || {};
  let work = null;
  if (message.type === 'status') {
    work = gameStatus();
  }
  if (message.type === 'save' && Array.isArray(message.ids) && port) {
    let lastProgress = -Infinity;
    const report = (progress) => {
      const now = Date.now();
      if (progress.phase === 'download' && progress.filesDone && now - lastProgress < 200) return;
      lastProgress = now;
      port.postMessage({ saving: true, progress });
    };
    work = saveGames(message.ids, message.progress ? report : undefined);
  }
  if (!work || !port) {
    return;
  }
  event.waitUntil(work.then((result) => port.postMessage(result), () => port.postMessage(null)));
});

// Installed releases reuse their own cached files. The next worker
// prepares the whole replacement while the active release stays usable.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(respond(event, request));
});

// Always ask the server (cheap when nothing changed), so a copy the
// browser kept in its own cache can't hide an update.
async function refresh(event, request) {
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(VERSION).then((cache) => putStored(cache, request, copy)).catch(() => {}));
  }
  return response;
}

async function respond(event, request) {
  if (request.mode !== 'navigate' && event.clientId) {
    const versions = await versionsForPages();
    const previous = versions[event.clientId];
    if (previous) {
      const saved = await (await caches.open(previous)).match(request);
      if (saved) return readStored(saved);
    }
  }
  if (request.mode === 'navigate' || request.destination === 'document' || request.destination === 'script') {
    cleaning ??= releaseClosedPages().finally(() => { cleaning = null; });
    event.waitUntil(cleaning);
  }
  const cache = await caches.open(VERSION);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);
  const options = { ignoreSearch: request.mode === 'navigate' };
  // Releases have a fresh cache. Reuse its resources without competing
  // with the active game. Local development serves the current source.
  if (!local) {
    const cached = await cache.match(request, options);
    if (cached) return readStored(cached);
  }
  try {
    return await refresh(event, request);
  } catch (error) {
    const saved = await cache.match(request, options);
    if (saved) return readStored(saved);
    if (request.mode === 'navigate') {
      const home = await cache.match('./');
      if (home) {
        return readStored(home);
      }
    }
    throw error;
  }
}
