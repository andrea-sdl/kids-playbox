import test from 'node:test';
import assert from 'node:assert/strict';
import { normalMapFrom } from '../gfx/surface.js';

test('normal maps preserve slopes at tiled and clamped edges, including one-pixel strips', (t) => {
  // Canvas readback supplies the same RGBA storage used by browsers.
  const previous = globalThis.document;
  globalThis.document = {
    createElement() {
      let pixels;
      return {
        getContext: () => ({
          drawImage: (source) => { pixels = source.pixels.slice(); },
          getImageData: () => ({ data: pixels }),
          putImageData() {},
        }),
      };
    },
  };
  t.after(() => {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  });
  const strength = 1.65;
  for (const [width, height] of [[1, 1], [1, 5], [6, 1], [5, 7]]) {
    const pixels = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i * 197 + 31) % 256);
    const heights = Float32Array.from({ length: width * height }, (_, i) =>
      (pixels[4 * i] * 0.3 + pixels[4 * i + 1] * 0.59 + pixels[4 * i + 2] * 0.11) / 255);
    for (const repeat of [true, false]) {
      const expected = new Uint8ClampedArray(pixels.length);
      const edge = (at, size) => repeat ? (at + size) % size : Math.max(0, Math.min(size - 1, at));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dx = (heights[y * width + edge(x + 1, width)] - heights[y * width + edge(x - 1, width)]) * strength;
          const dy = (heights[edge(y + 1, height) * width + x] - heights[edge(y - 1, height) * width + x]) * strength;
          const length = Math.hypot(dx, dy, 1);
          expected.set([(-dx / length + 1) * 127.5, (dy / length + 1) * 127.5, (1 / length + 1) * 127.5, 255], (y * width + x) * 4);
        }
      }
      const texture = normalMapFrom({ pixels, width, height }, { strength, repeat });
      const result = texture.image.getContext('2d').getImageData().data;
      assert.deepEqual(result, expected, `${width} × ${height}, repeat ${repeat}`);
      texture.dispose();
    }
  }
});
