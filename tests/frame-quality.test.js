import test from 'node:test';
import assert from 'node:assert/strict';
import { frameQuality } from '../gfx/frame-quality.js';

function runFrames(control, count, ms) {
  let changes = 0;
  for (let i = 0; i < count; i++) {
    if (control.sample(ms)) changes++;
  }
  return changes;
}

test('a single stall and a foreground change do not lower quality', () => {
  const control = frameQuality(4);
  runFrames(control, 70, 16.7);
  control.sample(1800);
  runFrames(control, 70, 16.7);
  runFrames(control, 24, 34);
  control.reset();
  runFrames(control, 24, 34);
  assert.equal(control.level, 0);
});

test('sustained slow rendering reduces quality in steps down to its floor', () => {
  const control = frameQuality(4);
  assert.equal(runFrames(control, 50, 34), 1);
  assert.equal(control.level, 1);
  assert.equal(runFrames(control, 500, 140), 3);
  assert.equal(control.level, 4);
});

test('a stable 60 Hz display can recover all levels and a mixed cadence holds its level', () => {
  const control = frameQuality(4, 3);
  assert.equal(runFrames(control, 600, 17.05), 0);
  assert.equal(runFrames(control, 420, 1000 / 60), 0);
  assert.equal(runFrames(control, 1800, 1000 / 60), 3);
  assert.equal(control.level, 0);
});

test('a steady 55 FPS scene sheds work to meet the 60 FPS target', () => {
  const control = frameQuality(3);
  assert.equal(runFrames(control, 90, 1000 / 55), 1);
  assert.equal(control.level, 1);
});

test('a phone recovers from slow frames within its rendering budget', () => {
  const control = frameQuality(4, 2, 2);
  runFrames(control, 200, 34);
  assert.equal(control.level, 4);
  runFrames(control, 2500, 1000 / 60);
  assert.equal(control.level, 2);
  runFrames(control, 2500, 1000 / 120);
  assert.equal(control.level, 2);
});
