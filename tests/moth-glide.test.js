import test from 'node:test';
import assert from 'node:assert/strict';
import { flightMotion, slide, street } from '../games/moth/flight.js';

const fullSpeed = { speed: 9, bank: 0, glide: 0 };
const steer = { forward: 1, turn: 1, gliding: true, difficulty: 0 };

test('gliding tightens a turn and slows the moth without reversing it', () => {
  const steady = flightMotion(fullSpeed, { ...steer, gliding: false }, 0.1);
  const glide = flightMotion(fullSpeed, steer, 0.1);
  assert.ok(glide.speed > 0 && glide.speed < steady.speed);
  assert.ok(glide.yawDelta > steady.yawDelta);
  assert.ok(glide.bank < steady.bank);
  const stopped = flightMotion({ ...fullSpeed, speed: 0 }, { ...steer, forward: 0 }, 0.1);
  assert.equal(stopped.speed, 0);
});

test('motion interpolates consistently over different frame steps', () => {
  const half = flightMotion(fullSpeed, steer, 1 / 120);
  const twice = flightMotion(half, steer, 1 / 120);
  const once = flightMotion(fullSpeed, steer, 1 / 60);
  for (const key of ['speed', 'bank', 'glide']) assert.ok(Math.abs(twice[key] - once[key]) < 1e-12);
  assert.ok(flightMotion(once, { ...steer, gliding: false }, 0.1).glide < once.glide);
});

test('a banking glide still uses the original street collision boundaries', () => {
  const state = { x: 3.3, z: 42 };
  slide(state, 1, -3);
  assert.equal(state.x, 3.3);
  assert.equal(state.z, 39);
  assert.ok(street(state.x, state.z));
});
