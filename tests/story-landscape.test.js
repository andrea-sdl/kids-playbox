import test from 'node:test';
import assert from 'node:assert/strict';
import { followRunner } from '../games/puddle/platforms.js';
import { followDetective } from '../games/sock/village.js';

test('wide Puddle framing reserves the edge control zones throughout the course', () => {
  const end = 1400;
  for (const width of [755, 1435]) {
    const start = 30;
    assert.equal(followRunner(start, end, width, false), 0);
    for (const x of [start, 350, 800, end - 8]) {
      const onscreen = x - followRunner(x, end, width, true);
      assert.ok(onscreen >= width * 0.26 && onscreen <= width * 0.8);
    }
  }
});

test('wide touch Sock rooms keep the shelf, resident and exit in the camera', () => {
  for (const view of [{width:800,height:380},{width:950,height:380},{width:1510,height:380}]) {
    for (const y of [122, 252, 294]) {
      const { crop } = followDetective(view, { x: 220, y }, true, true);
      assert.ok(crop.x <= 105 && crop.x + crop.width >= 315);
      assert.ok(crop.y <= 88 && crop.y + crop.height >= 264);
      assert.equal(crop.x, Math.round((440 - crop.width) / 2));
    }
  }
  const portrait = followDetective({width:235,height:500}, {x:220,y:252}, true, false);
  assert.equal(portrait.crop.height, 320);
  assert.ok(portrait.crop.width < 440);
});
