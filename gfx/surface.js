// Bumps for flat surfaces. A normal map tells the light which way every
// little spot of a surface faces, so asphalt looks gritty, bricks stick out
// and window frames have depth, with no extra triangles. Here one is worked
// out from any picture drawn in code or loaded from a file: light parts of
// the picture count as high, dark parts as low. High spots are also a little
// more polished, the way wear leaves them.

import * as THREE from '../vendor/three/three.min.js';

const POLISH = 0.28;

function pixelsOf(source, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, size.width, size.height);
  return ctx.getImageData(0, 0, size.width, size.height).data;
}

// `source` is a canvas or a loaded image. `strength` is how deep the bumps
// look. The picture is taken to repeat, so the edges match up. Alpha holds
// what to multiply the material's roughness by (see `shading.js`).
export function normalMapFrom(source, { strength = 2, size = null, repeat = true } = {}) {
  const wanted = size || { width: source.width, height: source.height };
  const data = pixelsOf(source, wanted);
  const { width, height } = wanted;
  // Only the two neighboring rows contribute to a normal. Remember the
  // original first row too, for the wrap at the bottom of the image.
  const first = new Float32Array(width);
  let up = new Float32Array(width);
  let row = new Float32Array(width);
  let down = new Float32Array(width);
  function readRow(y, heights) {
    let pixel = y * width * 4;
    for (let x = 0; x < width; x++, pixel += 4) {
      heights[x] = (data[pixel] * 0.3 + data[pixel + 1] * 0.59 + data[pixel + 2] * 0.11) / 255;
    }
  }
  readRow(0, first);
  row.set(first);
  if (repeat) readRow(height - 1, up);
  else up.set(first);
  readRow(Math.min(1, height - 1), down);
  const firstLeft = repeat ? width - 1 : 0;
  const lastRight = repeat ? 0 : width - 1;
  for (let y = 0; y < height; y += 1) {
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      const left = x === 0 ? firstLeft : x - 1;
      const right = x === width - 1 ? lastRight : x + 1;
      const slopeX = (row[right] - row[left]) * strength;
      // Canvas rows run down, the texture's v runs up.
      const slopeY = (down[x] - up[x]) * strength;
      let length = Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
      if (!Number.isFinite(length)) length = Math.hypot(slopeX, slopeY, 1);
      const scale = 127.5 / length;
      data[i] = 127.5 - slopeX * scale;
      data[i + 1] = 127.5 + slopeY * scale;
      data[i + 2] = 127.5 + scale;
      data[i + 3] = 255 * (1 - POLISH * row[x]);
    }
    const spare = up;
    up = row;
    row = down;
    down = spare;
    if (y + 2 < height) readRow(y + 2, down);
    else down.set(repeat ? first : row);
  }
  // Not a canvas: those lose precision where alpha is below one.
  const texture = new THREE.DataTexture(data, width, height);
  texture.flipY = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// Stands in for a normal map whose picture is still loading, so its arrival
// doesn't make the graphics card prepare the material again.
export function flatNormals() {
  const texture = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

// Makes a normal map follow another texture's tiling.
export function matchTiling(texture, like) {
  texture.wrapS = like.wrapS;
  texture.wrapT = like.wrapT;
  texture.repeat.copy(like.repeat);
  texture.offset.copy(like.offset);
  return texture;
}
