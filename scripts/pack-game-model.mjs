// node scripts/pack-game-model.mjs pack source.glb model.glb.pack
// node scripts/pack-game-model.mjs unpack model.glb.pack restored.glb
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { decodeModel } from '../assets/scenery/packed-model.js';

const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const widths = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const compress = (data) => deflateSync(data, { level: 9 });
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});
function chunk(name, data) {
  const block = Buffer.alloc(data.length + 12);
  block.writeUInt32BE(data.length);
  block.write(name, 4);
  data.copy(block, 8);
  let crc = 0xffffffff;
  for (const byte of block.subarray(4, -4)) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  block.writeUInt32BE((~crc) >>> 0, block.length - 4);
  return block;
}
function pngCarrier(data) {
  const width = Math.min(2048, Math.ceil((data.length + 4) / 3));
  const stride = width * 3;
  const height = Math.ceil((data.length + 4) / stride);
  const hdr = Buffer.alloc(13);
  hdr.writeUInt32BE(width);
  hdr.writeUInt32BE(height, 4);
  hdr[8] = 8; // Eight bits per sample, opaque RGB, no interlacing.
  hdr[9] = 2;
  const length = Buffer.alloc(4);
  length.writeUInt32LE(data.length);
  const payload = Buffer.concat([length, data]);
  const rows = Buffer.alloc((stride + 1) * height);
  for (let row = 0; row < height; row++) {
    payload.copy(rows, row * (stride + 1) + 1, row * stride, Math.min(payload.length, (row + 1) * stride));
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', hdr),
    chunk('IDAT', compress(rows)), chunk('IEND', Buffer.alloc(0))]);
}

function geometryViews(data) {
  if (data.toString('ascii', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length || data.toString('ascii', 16, 20) !== 'JSON') {
    throw new Error('Input must be a complete binary glTF 2 file.');
  }
  const jsonEnd = 20 + data.readUInt32LE(12);
  const doc = JSON.parse(data.toString('utf8', 20, jsonEnd));
  if (jsonEnd === data.length) return [];
  if (data.readUInt32LE(jsonEnd + 4) !== 0x004e4942) return [];
  const binary = jsonEnd + 8;
  const binaryEnd = binary + data.readUInt32LE(jsonEnd);
  const blocks = new Map();
  for (const accessor of doc.accessors || []) {
    const id = accessor.bufferView;
    const view = doc.bufferViews?.[id];
    if (!view || view.buffer !== 0 || blocks.has(id)) continue;
    const start = binary + (view.byteOffset || 0);
    const size = view.byteLength;
    const stride = view.byteStride || components[accessor.type] * widths[accessor.componentType];
    if (start + size <= binaryEnd && stride > 1 && size && size % stride === 0) {
      blocks.set(id, { start, size, stride });
    }
  }
  return [...blocks.values()].sort((a, b) => a.start - b.start);
}

function bestFilter(raw, stride) {
  // Put the same byte of each vertex together before deflate. Depending
  // on the mesh, plain, modulo-256 delta or XOR bytes compress best.
  const shuffled = Buffer.allocUnsafe(raw.length);
  let index = 0;
  for (let lane = 0; lane < stride; lane++) {
    for (let i = lane; i < raw.length; i += stride) shuffled[index++] = raw[i];
  }
  let best = { operation: 0, size: compress(raw).length, bytes: raw };
  for (const operation of [1, 2, 3]) {
    const bytes = Buffer.from(shuffled);
    if (operation === 2) {
      for (let i = 1; i < bytes.length; i++) bytes[i] = shuffled[i] - shuffled[i - 1];
    } else if (operation === 3) {
      for (let i = 1; i < bytes.length; i++) bytes[i] = shuffled[i] ^ shuffled[i - 1];
    }
    const size = compress(bytes).length;
    if (size + (best.operation ? 0 : 16) < best.size) best = { operation, size, bytes };
  }
  return best;
}

function pack(source) {
  const filtered = Buffer.from(source);
  const earlier = new Map();
  const records = [];
  let lastEnd = 0;
  for (const { start, size, stride } of geometryViews(source)) {
    if (start < lastEnd) continue;
    lastEnd = start + size;
    const raw = source.subarray(start, lastEnd);
    const hash = createHash('sha256').update(raw).digest('hex');
    const original = earlier.get(hash);
    if (original !== undefined && raw.equals(source.subarray(original, original + size))) {
      filtered.fill(0, start, lastEnd);
      records.push([start, size, original, 4]);
    } else {
      earlier.set(hash, start);
      const best = bestFilter(raw, stride);
      if (!best.operation) continue;
      best.bytes.copy(filtered, start);
      records.push([start, size, stride, best.operation]);
    }
  }
  const table = Buffer.alloc(4 + records.length * 16);
  table.write('PBF1');
  for (const [i, record] of records.entries()) {
    record.forEach((value, col) => table.writeUInt32LE(value, 4 + i * 16 + col * 4));
  }
  const packed = pngCarrier(Buffer.concat([filtered, table]));
  const plain = pngCarrier(source);
  return packed.length < plain.length ? packed : plain;
}

const [command, input, output] = process.argv.slice(2);
if (!['pack', 'unpack'].includes(command) || !input || !output || input === output) {
  throw new Error('Usage: node scripts/pack-game-model.mjs pack|unpack input output');
}
const original = await readFile(input);
let result;
if (command === 'pack') {
  result = pack(original);
  const restored = await decodeModel(new Blob([result]).stream());
  if (!original.equals(Buffer.from(restored))) throw new Error('Model failed its lossless round trip');
} else {
  result = Buffer.from(await decodeModel(new Blob([original]).stream()));
}
await writeFile(output, result);
console.log(`${input}: ${original.length} → ${result.length} bytes`);
