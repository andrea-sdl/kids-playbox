import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { buildSite, updatePreloads } from '../scripts/build-site.mjs';
import { buildManifest } from '../scripts/offline-manifest.mjs';
import { productionThree } from '../scripts/production-three.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('every production game keeps its offline page, entry, assets and renderer dependencies', async (t) => {
  const stage = await mkdtemp(join(tmpdir(), 'playbox-static-test-'));
  t.after(() => rm(stage, { recursive: true, force: true }));
  const original = buildManifest();
  const packed = await buildSite(root, stage, original);
  for (const [id, sourceFiles] of Object.entries(original.games)) {
    const files = new Set([...packed.shell, ...packed.games[id]]);
    const page = `games/${id}/index.html`;
    assert.ok(files.has('./' + page), id);
    const html = await readFile(join(stage, page), 'utf8');
    for (const [tag] of html.matchAll(/<script\b[^>]*type="module"[^>]*>/g)) {
      for (const [, entry] of tag.matchAll(/(?:src|data-game-entry)="([^"]+)"/g)) {
        const path = posix.join(posix.dirname(page), entry);
        assert.ok(files.has('./' + path), `${id} requires ${entry}`);
      }
    }
    for (const file of sourceFiles.filter((path) => !path.endsWith('.js'))) assert.ok(files.has(file), file);
    for (const file of files) assert.ok(await stat(join(stage, file)), file);
  }
  for (const file of original.legacyArt || []) {
    assert.deepEqual(await readFile(join(stage, file)), await readFile(join(root, file)), file);
  }
  const html = await readFile(join(stage, 'games/blocks/index.html'), 'utf8');
  const preloads = [...html.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)];
  assert.ok(preloads.length);
  for (const [, href] of preloads) assert.ok(await stat(join(stage, 'games/blocks', href)), href);
  assert.deepEqual(await readFile(join(stage, 'vendor/three/LICENSE')), await readFile(join(root, 'vendor/three/LICENSE')));
});

test('production rejects newly used renderer exports until their availability is declared', async () => {
  const three = await productionThree(root, esbuild);
  three.verify('scene.js', 'const { Scene } = T; new THREE.WebGLRenderer();');
  assert.throws(() => three.verify('scene.js', 'const { AudioListener } = renderer;'), /AudioListener/);
  assert.throws(() => three.verify('scene.js', 'new T[computedName]();'), /named Three export/);
  assert.throws(() => three.verify('scene.js', 'T?.["Audio" + type]'), /named Three export/);
});

test('the HTML scanner sees each eagerly used static chunk once and optional modules stay on demand', () => {
  const shared = 'chunks/shared.js';
  const base = 'chunks/base.js';
  const optional = 'chunks/renderer.js';
  const outputs = new Map([
    ['shared/game-loader.js', { inputs: {}, imports: [{ path: shared, kind: 'import-statement' }] }],
    ['games/example/game.js', { inputs: {}, imports: [
      { path: shared, kind: 'import-statement' }, { path: optional, kind: 'dynamic-import' },
    ] }],
    [shared, { inputs: {}, imports: [{ path: base, kind: 'import-statement' }] }],
    [base, { inputs: {}, imports: [] }],
    [optional, { inputs: {}, imports: [] }],
  ]);
  const html = `<link rel="modulepreload" href="game.js"><link rel="modulepreload" href="./game.js">
    <script type="module" src="../../shared/game-loader.js" data-game-entry="game.js"></script>`;
  const page = updatePreloads(html, 'games/example/index.html', root, outputs);
  const links = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(([, href]) => href);
  assert.deepEqual(links.sort(), ['../../chunks/base.js', '../../chunks/shared.js', 'game.js']);
  assert.ok(page.indexOf('chunks/base.js') < page.indexOf('<script'));
});
