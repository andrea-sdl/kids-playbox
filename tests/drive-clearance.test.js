import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Clearance } from '../games/drive/road-clearance.js';
import { CIRCUITS, ROAD_WIDTH, sampleTrack } from '../games/drive/world.js';

test('terrain and roadside scenery use the exact nearest road sample', () => {
  for (const circuit of Object.values(CIRCUITS)) {
    const { samples } = sampleTrack(circuit);
    const clearance = new Clearance(samples);
    const road = samples.filter((unused, i) => i % 3 === 0);
    for (let x = -630; x < 640; x += 41) {
      for (let z = -610; z < 660; z += 49) {
        let best;
        let distance = Infinity;
        for (const sample of road) {
          const squared = (sample.x - x) ** 2 + (sample.z - z) ** 2;
          if (squared < distance) {
            distance = squared;
            best = sample;
          }
        }
        const nearest = clearance.nearest(x, z);
        assert.equal(nearest.sample, best);
        assert.equal(nearest.distance, Math.sqrt(distance));
        assert.equal(clearance.isClear(x, z, 15), nearest.distance > ROAD_WIDTH / 2 + 18);
      }
    }
  }
});

test('equidistant road points preserve cell and track order and the original search limit', () => {
  const points = [{ x: 80, z: 0 }, { x: 0, z: 80 }, { x: -80, z: 0 }, { x: -80, z: 0 }];
  const samples = points.flatMap((point) => [point, point, point]);
  const clearance = new Clearance(samples);
  assert.equal(clearance.nearest(0, 0).sample, points[2]);
  assert.deepEqual(clearance.nearest(100000, 100000), { sample: points[0], distance: Infinity });
});
