import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const worker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const copy = '日本語 · Deutsch · Español · Italiano · Português\n'.repeat(65);
function helpers(compression) {
  return runInNewContext(worker + '\n;({ readStored, putStored })', {
    self: { addEventListener() {} }, Headers, Response, CompressionStream: compression, DecompressionStream,
  });
}
function capture() {
  let saved;
  return { put(key, response) { saved = response; }, get() { return saved; } };
}

test('cached text restores the complete original bytes and document metadata', async () => {
  const { putStored, readStored } = helpers(CompressionStream);
  const cache = capture();
  const headers = { 'Content-Type': 'text/html;charset=utf-8', 'Content-Encoding': 'br', 'Content-Length': '112', 'Content-Security-Policy': "default-src 'self'" };
  await putStored(cache, '/game/', new Response(copy, { headers }));
  const encoded = cache.get();
  assert.equal(encoded.headers.get('X-Playbox-Cache-Format'), 'gzip');
  assert.ok((await encoded.clone().arrayBuffer()).byteLength < new TextEncoder().encode(copy).length);
  const restored = readStored(encoded);
  assert.equal(restored.headers.get('Content-Type'), headers['Content-Type']);
  assert.equal(restored.headers.get('Content-Security-Policy'), headers['Content-Security-Policy']);
  assert.equal(restored.headers.has('Content-Encoding'), false);
  assert.equal(restored.headers.has('X-Playbox-Cache-Format'), false);
  assert.equal(await restored.text(), copy);
});

test('older browsers and binary art keep directly readable cache entries', async () => {
  for (const [encoding, mime] of [[undefined, 'text/css'], [CompressionStream, 'image/webp']]) {
    const { putStored, readStored } = helpers(encoding);
    const cache = capture();
    await putStored(cache, '/asset', new Response(copy, { headers: { 'Content-Type': mime } }));
    assert.equal(cache.get().headers.has('X-Playbox-Cache-Format'), false);
    assert.equal(await readStored(cache.get()).text(), copy);
  }
});
