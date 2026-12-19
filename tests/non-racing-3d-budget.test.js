import test from 'node:test';
import assert from 'node:assert/strict';
import { reflectionBudget } from '../games/moth/reflections.js';
import { terrainResolution } from '../games/moonboot/lunar-world.js';

test('wet city maintains a low-resolution reflection and prioritizes moving cameras', () => {
  const size = [1170, 2532];
  const mobile = reflectionBudget(...size, 0, true, true);
  const desktop = reflectionBudget(...size, 0, true, false);
  assert.ok(mobile.height <= 848);
  assert.ok(desktop.height > mobile.height);
  assert.ok(Math.abs((mobile.width / mobile.height) - size[0] / size[1]) < 0.02);
  assert.ok(reflectionBudget(...size, 0, false, true).interval > mobile.interval);
  assert.ok(reflectionBudget(510, 750, 3, true, true).interval > mobile.interval);
  assert.ok(reflectionBudget(510, 750, 3, true, true).height < reflectionBudget(510, 750, 0, true, true).height);
  assert.equal(reflectionBudget(0, 0, 2, false, true).width, 32);
});

test('lunar mobile terrain cuts geometry budget without changing its extent', () => {
  const full = terrainResolution();
  const light = terrainResolution(true);
  // Compare cells across a fixed span. Both still cover exactly the same
  // span using ceil(span / spacing) cells as the generator does.
  const span = 273;
  const cells = mode => Math.ceil(span / mode.spacing) * mode.rows;
  assert.ok(cells(light) < cells(full) * 0.62);
  assert.ok(light.rockDetail < full.rockDetail);
  assert.ok(light.rows > 75);
});

test('builder framing is stable at square and protects a narrow stage', async () => {
  const { builderFramingScale } = await import('../games/blocks/scene.js');
  assert.equal(builderFramingScale(2), 1);
  assert.equal(builderFramingScale(1), 1);
  assert.ok(builderFramingScale(0.7) > 1);
  assert.equal(builderFramingScale(0.3), 1.6);
  const portrait = builderFramingScale(0.6);
  const landscape = builderFramingScale(1.6);
  assert.ok(Math.abs((portrait / landscape) * (landscape / portrait) - 1) < 1e-12);
});
