import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrift, DRIFT_MIN_SPEED, MINI_BOOST_TIME } from '../games/drive/drift.js';

const turn = { held: true, steer: 1, speed: 20 };
const build = (move, dt = 1 / 60) => {
  let result;
  for (let elapsed = 0; elapsed < 0.66; elapsed += dt) result = move.step(dt, turn);
  return result;
};

test('drift is optional and cannot build charge at standstill, straight or backwards', () => {
  for (const patch of [{ steer: 0 }, { speed: DRIFT_MIN_SPEED - 0.01 }, { aligned: false }, { held: false }]) {
    const drift = createDrift();
    for (let i = 0; i < 72; i += 1) {
      const state = drift.step(1 / 60, { ...turn, ...patch });
      assert.deepEqual(state, { slip: 0, charge: 0, active: false, boost: false });
    }
  }
});

test('a controlled drift is bounded and awards a clean exit once', () => {
  assert.ok(MINI_BOOST_TIME > 0 && MINI_BOOST_TIME < 2.4);
  const drift = createDrift();
  const prepared = build(drift);
  assert.equal(prepared.charge, 1);
  assert.ok(prepared.slip > 0.15 && prepared.slip < 0.24);
  const released = drift.step(1 / 60, { ...turn, held: false });
  assert.equal(released.boost, true);
  assert.ok(released.slip < prepared.slip && released.slip > 0);
  assert.equal(drift.step(1 / 60, { ...turn, held: false }).boost, false);
});

test('barrier, wrong-way or reset prevents an exit reward', () => {
  for (const patch of [{ wall: true }, { aligned: false }]) {
    const drift = createDrift();
    build(drift);
    assert.equal(drift.step(1 / 60, { ...turn, ...patch, held: false }).boost, false);
  }
  const drift = createDrift();
  build(drift);
  drift.reset();
  assert.equal(drift.step(1 / 60, { ...turn, held: false }).boost, false);
});

test('30 and 60 Hz reach the same slip at the same time and countersteer settles first', () => {
  const fine = createDrift(), coarse = createDrift();
  let first, second;
  for (let i = 0; i < 36; i += 1) first = fine.step(1 / 60, turn);
  for (let i = 0; i < 18; i += 1) second = coarse.step(1 / 30, turn);
  assert.ok(Math.abs(first.slip - second.slip) < 1e-10);
  assert.equal(first.charge, second.charge);
  const crossed = coarse.step(1 / 30, { ...turn, steer: -1 });
  assert.equal(crossed.active, false);
  assert.ok(crossed.slip > 0 && crossed.slip < second.slip);
});
