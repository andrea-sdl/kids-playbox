import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readdir, readFile } from 'node:fs/promises';
import { GLTFLoader } from '../vendor/three/three.min.js';
import { decodeModel, loadModel } from '../assets/scenery/packed-model.js';

import { sources } from './packed-model-sources.js';

test('the browser model decoder reproduces each complete source GLB exactly', async () => {
  const shipped = [];
  for (const dir of ['assets/scenery', 'games/drive/models', 'games/skate/models']) {
    const files = await readdir(new URL('../' + dir, import.meta.url));
    for (const file of files.filter((name) => name.endsWith('.glb.pack'))) shipped.push(dir + '/' + file);
  }
  assert.deepEqual(shipped.sort(), sources.map(([file]) => file + '.pack').sort());
  for (const [file, hash] of sources) {
    const packed = await readFile(new URL('../' + file + '.pack', import.meta.url));
    assert.deepEqual([...packed.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const restored = await decodeModel(new Blob([packed]).stream());
    const observed = createHash('sha256').update(new Uint8Array(restored)).digest('hex');
    assert.equal(observed, hash, file);
    assert.ok(packed.length < restored.byteLength, file + ' takes fewer bytes to ship');
  }
});

test('packed transport keeps the logical model directory for external glTF resources', async (t) => {
  const packed = await readFile(new URL('../assets/scenery/coastal-tree.glb.pack', import.meta.url));
  const result = {};
  t.mock.method(globalThis, 'fetch', (file) => {
    assert.equal(file.href, 'https://example.test/park/models/tree.glb.pack?v=4');
    const response = new Response(packed);
    Object.defineProperty(response, 'url', { value: 'https://example.test/blobs/tree' });
    return response;
  });
  t.mock.method(GLTFLoader.prototype, 'parseAsync', (bytes, folder) => {
    assert.equal(folder, 'https://example.test/park/models/');
    assert.equal(new DataView(bytes).getUint32(0, true), 0x46546c67);
    return result;
  });
  assert.equal(await loadModel(new URL('https://example.test/park/models/tree.glb?v=4')), result);
});

test('the CLI can still restore older gzip packs', async () => {
  const png = await readFile(new URL('../assets/scenery/coastal-tree.glb.pack', import.meta.url));
  const model = await decodeModel(new Blob([png]));
  const olderPack = new Blob([gzipSync(new Uint8Array(model))]);
  assert.deepEqual(new Uint8Array(await decodeModel(olderPack)), new Uint8Array(model));
});

test('rejects a truncated model PNG before decoding its pixels', async () => {
  const png = await readFile(new URL('../assets/scenery/boulder.glb.pack', import.meta.url));
  await assert.rejects(decodeModel(new Blob([png.subarray(0, -4)])), /data length/);
  await assert.rejects(decodeModel(new Blob()), /Expected a model PNG/);
});
