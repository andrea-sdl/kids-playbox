import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brakeAmount, steeringFromControls } from '../games/drive/mobile-controls.js';
import { normalizeSave } from '../games/drive/world.js';

test('only pulling back on the left stick brakes, with a vertical dead zone', () => {
  for (const y of [1, 0.5, 0, -0.15, -0.18]) assert.equal(brakeAmount(y), 0);
  assert.ok(Math.abs(brakeAmount(-0.59) - 0.5) < 0.001);
  assert.equal(brakeAmount(-1), 1);
});

test('analog steer passes through unless a key or button overrides it', () => {
  assert.equal(steeringFromControls(false, false, 0.43), 0.43);
  assert.equal(steeringFromControls(true, false, 0.43), -1);
  assert.equal(steeringFromControls(false, true, -0.43), 1);
  assert.equal(steeringFromControls(true, true, 0.43), 0);
});

test('all three modes survive a save round-trip; buttons remain the default', () => {
  for (const control of ['tilt', 'joystick', 'buttons']) assert.equal(normalizeSave({ control }).control, control);
  assert.equal(normalizeSave({ control: 'unknown' }).control, 'buttons');
  assert.equal(normalizeSave(null).control, 'buttons');
});
