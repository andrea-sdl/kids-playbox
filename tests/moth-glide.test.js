import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraClearance, ceiling, cityEdge, clearSpawn, climbRate, flightMotion, flightWorld, floor, fly } from '../games/moth/flight.js';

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

test('open side streets, courtyards, outskirts and the canal are no longer grid-locked', () => {
  const state = { x: 0, y: 4.2, z: 42 };
  const world = flightWorld();
  fly(state, world, 60, 0, -30);
  assert.ok(Math.abs(state.x - 60) < 1e-10);
  assert.ok(Math.abs(state.z - 12) < 1e-10);
});

test('walls block low flight, but the same route opens above the roof', () => {
  const world = flightWorld();
  world.add(8, 8, 3.5, 3.4, 7, { rise: 3 });
  const state = { x: 0, y: 4, z: 8 };
  fly(state, world, 16, 0, 0);
  assert.ok(state.x > 4 && state.x < 4.2);
  fly(state, world, 0, 10, 0);
  fly(state, world, 12, 0, 0);
  assert.ok(state.x > 16);
  fly(state, world, 0, -10, 0);
  assert.ok(Math.abs(state.y - 4) < 1e-10);
});

test('the moth slides along real walls and can descend near the low side of a rotated roof', () => {
  const world = flightWorld();
  world.add(8, 8, 5, 3, 5, { yaw: Math.PI / 2, rise: 3 });
  const state = { x: 3, y: 4.2, z: 8 };
  fly(state, world, 8, 0, 2);
  assert.ok(state.x < 4.7);
  assert.ok(Math.abs(state.z - 10) < 1e-10);
  assert.equal(world.blocked(8, 7, 8), true);
  assert.equal(world.blocked(10.9, 7, 8), false);
  assert.equal(world.blocked(10.9, 4, 8), true);
});

test('dive stops on a roof and bounds keep flight above the ground and inside the city', () => {
  const world = flightWorld();
  world.add(0, 0, 4, 4, 8, { rise: 3 });
  const state = { x: 0, y: 28, z: 0 };
  fly(state, world, 0, -30, 0);
  assert.ok(state.y >= 11.31 && state.y < 11.5);
  fly(state, world, 200, 200, -200);
  assert.deepEqual(state, { x: cityEdge, y: ceiling, z: -cityEdge });
  fly(state, world, 0, -200, 0);
  assert.equal(state.y, floor);
});

test('the camera contracts before intervening masonry and extends above it', () => {
  const world = flightWorld();
  world.add(0, 0, 3, 0.5, 9);
  const state = { x: 0, y: 4, z: -1.5 };
  assert.ok(cameraClearance(world, state, 0, 1, 4) < 0.3);
  assert.equal(cameraClearance(world, { ...state, y: 12 }, 0, 1, 4), 1);
});

test('fallback scenery can reclaim a position from inside a wall or chimney', () => {
  const world = flightWorld();
  world.add(8, 8, 3.5, 3.4, 8, { rise: 3 });
  world.add(8, 8, 0.25, 0.25, 13, { bottom: 11 });
  const state = { x: 8, y: 4, z: 8 };
  clearSpawn(state, world);
  assert.deepEqual(state, { x: 8, y: 13.5, z: 8 });
});

test('climb and dive ease in and releasing controls hold altitude', () => {
  assert.ok(climbRate(0, 1, 0.1) > 0);
  assert.ok(climbRate(0, -1, 0.1) < 0);
  assert.ok(climbRate(6, 0, 1) < 0.01);
  assert.equal(climbRate(0, 0, 1), 0);
});
