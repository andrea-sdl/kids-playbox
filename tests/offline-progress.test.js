import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { manifestSizes } from '../scripts/offline-manifest.mjs';

const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/arcade/';
function runtime(cached) {
  const self = { registration: { scope }, addEventListener() {} };
  const caches = { open: async () => ({ keys: async () => cached.map(p => ({ url: new URL(p, scope).href })) }) };
  return runInNewContext(sw + '\n;({ makeSaveProgress })', { self, caches, URL });
}
const snapshot = value => JSON.parse(JSON.stringify(value));
const pack = { shell: ['./index.html'], games: { skate: ['./games/skate/', './games/skate/index.html', './tex.webp'], drive: ['./tex.webp'] }, notes: [] };

test('package bytes dedupe page alias but wire progress counts each missing cache URL once', async () => {
  const meta = manifestSizes(pack, path => ({ './index.html': 2, './games/skate/index.html': 11, './tex.webp': 99 }[path]));
  assert.deepEqual(meta.gameBytes, { skate: 110, drive: 99 });
  assert.deepEqual(meta.fileBytes, [2, 11, 11, 99]);
  const events = [];
  const report = await runtime(['./games/skate/index.html']).makeSaveProgress({ ...pack, ...meta }, [
    { files: pack.games.skate }, { files: pack.games.drive },
  ], v => events.push(snapshot(v)));
  report('./tex.webp', 'skate');
  report('./tex.webp', 'drive');
  report('./games/skate/', 'skate');
  report(null, null, 'saved');
  assert.deepEqual(events.map(x => [x.phase, x.filesDone, x.filesTotal, x.bytesDone, x.bytesTotal]), [
    ['download', 0, 2, 0, 110], ['download', 1, 2, 99, 110], ['download', 2, 2, 110, 110], ['saved', 2, 2, 110, 110],
  ]);
});
test('older manifest remains countable without inventing file sizes', async () => {
  const events = [];
  const report = await runtime([]).makeSaveProgress(pack, [{ files: pack.games.drive }], v => events.push(snapshot(v)));
  report('./tex.webp', 'drive');
  assert.equal(events.at(-1).filesDone, 1);
  assert.equal(events.at(-1).bytesDone, null);
  assert.equal(events.at(-1).bytesTotal, null);
});
