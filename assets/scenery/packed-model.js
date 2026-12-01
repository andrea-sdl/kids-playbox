// A lossless RGB PNG carries the packed bytes. Its payload starts with
// the original GLB and ends with a small table describing reversible
// filters on the geometry bytes. Images and JSON are never filtered.
import { GLTFLoader } from '../../vendor/three/three.min.js';

const loader = new GLTFLoader();

export function restoreModel(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error('Expected a binary glTF 2 model');
  }
  const size = view.getUint32(8, true);
  if (size === buffer.byteLength) return buffer;
  // "PBF1", followed by 16-byte entries: offset, length, stride, operation.
  if (size < 20 || size + 4 > buffer.byteLength || view.getUint32(size, true) !== 0x31464250 ||
      (buffer.byteLength - size - 4) % 16 !== 0) {
    throw new Error('Invalid model filter table');
  }
  const output = new Uint8Array(buffer.slice(0, size));
  let lastEnd = 0;
  for (let pos = size + 4; pos < buffer.byteLength; pos += 16) {
    const start = view.getUint32(pos, true);
    const length = view.getUint32(pos + 4, true);
    const argument = view.getUint32(pos + 8, true);
    const operation = view.getUint32(pos + 12, true);
    if (start < lastEnd || start + length > size) throw new Error('Invalid model byte range');
    lastEnd = start + length;
    if (operation === 4) {
      // For repeated views the argument is the offset of the earlier copy.
      if (argument + length > start) throw new Error('Invalid model copy range');
      output.copyWithin(start, argument, argument + length);
      continue;
    }
    const stride = argument;
    if (operation < 1 || operation > 3 || stride === 0 || !length || length % stride !== 0) {
      throw new Error('Invalid model geometry filter');
    }
    const bytes = new Uint8Array(buffer, start, length);
    if (operation === 2) {
      for (let i = 1; i < length; i++) bytes[i] += bytes[i - 1];
    } else if (operation === 3) {
      for (let i = 1; i < length; i++) bytes[i] ^= bytes[i - 1];
    }
    let source = 0;
    for (let lane = 0; lane < stride; lane++) {
      for (let target = start + lane; target < lastEnd; target += stride) {
        output[target] = bytes[source++];
      }
    }
  }
  return output.buffer;
}

// The four-byte length excludes the last row's unused RGB channels.
function modelPayload(rgb) {
  const length = new DataView(rgb.buffer, rgb.byteOffset, rgb.byteLength).getUint32(0, true);
  if (length < 20 || length > rgb.length - 4) throw new Error('Invalid model payload size');
  return restoreModel(rgb.buffer.slice(rgb.byteOffset + 4, rgb.byteOffset + 4 + length));
}

async function decodePixels(blob, width, height) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Invalid model PNG'));
      image.src = url;
    });
    if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error('Invalid model dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const rgba = context.getImageData(0, 0, width, height).data;
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0, out = 0; i < rgba.length; i += 4) {
      rgb[out++] = rgba[i];
      rgb[out++] = rgba[i + 1];
      rgb[out++] = rgba[i + 2];
    }
    return modelPayload(rgb);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const signature = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
const rgbFormat = [8, 2, 0, 0, 0];

export async function decodeModel(source) {
  const blob = source instanceof Blob ? source : await new Response(source).blob();
  const header = new DataView(await new Response(blob.slice(0, 41)).arrayBuffer());
  if (header.byteLength >= 2 && header.getUint16(0) === 0x1f8b) {
    // Older installed packs used gzip directly.
    const decoded = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    return restoreModel(await new Response(decoded).arrayBuffer());
  }
  if (header.byteLength < 41 || !signature.every((byte, i) => byte === header.getUint8(i))) {
    throw new Error('Expected a model PNG');
  }
  if (!rgbFormat.every((byte, i) => byte === header.getUint8(24 + i)) || header.getUint32(37) !== 0x49444154) {
    throw new Error('Expected opaque RGB pixels and a single IDAT chunk');
  }
  const width = header.getUint32(16), height = header.getUint32(20), size = header.getUint32(33);
  if (!width || !height || blob.size !== size + 57) throw new Error('Invalid model PNG dimensions or data length');
  if (typeof DecompressionStream !== 'function') {
    return decodePixels(blob.slice(0, blob.size, 'image/png'), width, height);
  }
  const data = blob.slice(41, 41 + size).stream().pipeThrough(new DecompressionStream('deflate'));
  const rows = new Uint8Array(await new Response(data).arrayBuffer());
  const stride = width * 3;
  if (rows.length !== (stride + 1) * height) throw new Error('Invalid model PNG row length');
  for (let row = 0; row < height; row++) {
    const start = row * (stride + 1);
    if (rows[start] !== 0) throw new Error('Unexpected model PNG row filter');
    rows.copyWithin(row * stride, start + 1, start + stride + 1);
  }
  return modelPayload(rows.subarray(0, stride * height));
}

// Callers keep the logical .glb URL. A static host serves its .pack sibling
// as an ordinary file. Relative texture/buffer URIs still use the model's folder.
export async function loadModel(url) {
  const file = new URL(url);
  file.pathname += '.pack';
  const response = await fetch(file);
  if (!response.ok) throw new Error(`Could not fetch ${file.pathname} (HTTP ${response.status})`);
  const model = await decodeModel(await response.blob());
  return loader.parseAsync(model, new URL('.', url).href);
}
