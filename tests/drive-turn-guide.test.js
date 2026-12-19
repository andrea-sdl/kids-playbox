import test from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITS, sampleTrack } from '../games/drive/world.js';
import { turnWarnings, turnPreview } from '../games/drive/turn-guide.js';

test('each built-in circuit has finite, separated corner warnings away from the gantry', () => {
  for (const circuit of Object.values(CIRCUITS)) {
    const { samples } = sampleTrack(circuit);
    const signs = turnWarnings(samples);
    assert.ok(signs.length > 0 && signs.length <= 13);
    signs.forEach(({ index, direction, strength }, i) => {
      assert.ok(index >= 20 && index < samples.length - 16);
      assert.ok(direction === 1 || direction === -1);
      assert.ok(Number.isFinite(strength) && strength >= 0.52);
      if (i > 0) assert.ok(index - signs[i - 1].index >= 22);
    });
  }
});

test('preview is forward-only, wraps laps, and vanishes at rest', () => {
  const turn = (angle) => ({dx: Math.sin(angle), dz: Math.cos(angle)});
  const samples = Array.from({length: 50}, (_, i) => turn(i === 49 ? 0 : -0.5));
  assert.equal(turnPreview(samples, 49, 0, 0), 0);
  assert.equal(turnPreview(samples, 49, Math.PI, 1), 0);
  assert.ok(turnPreview(samples, 49, 0, 1) < 0);
  assert.equal(turnWarnings(Array.from({length:60}, () => turn(0))).length, 0);
  assert.equal(turnWarnings(samples).length, 0);
});
