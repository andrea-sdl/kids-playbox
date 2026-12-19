import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thumbstickAxes } from '../shared/thumbstick.js';
import { createTilt, steerFromTilt } from '../shared/tilt.js';

test('a centered stick rests, steers proportionally, and saturates on a circle', () => {
  assert.deepEqual(thumbstickAxes(0, 0, 30), { x: 0, y: 0 });
  assert.deepEqual(thumbstickAxes(-3, 1, 30), { x: 0, y: 0 });
  assert.ok(thumbstickAxes(9, 0, 30).x < thumbstickAxes(18, 0, 30).x);
  assert.ok(thumbstickAxes(0, -20, 30).y > 0);
  assert.ok(thumbstickAxes(0, 20, 30).y < 0);
  const diagonal = thumbstickAxes(-100, -100, 30);
  assert.ok(diagonal.x < 0 && diagonal.y > 0);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-10);
  assert.deepEqual(thumbstickAxes(2, NaN, 30), { x: 0, y: 0 });
});

test('tilt calibrates late sensors and orientation changes, and disabling wins over late permission', async () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const priorScreen = Object.getOwnPropertyDescriptor(globalThis, 'screen');
  const win = new EventTarget();
  let resolvePermission;
  win.DeviceOrientationEvent = { requestPermission: () => new Promise(resolve => { resolvePermission = resolve; }) };
  const display = { orientation: { angle: 0 } };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  Object.defineProperty(globalThis, 'screen', { configurable: true, value: display });
  const emit = (beta, gamma) => win.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }));
  try {
    const tilt = createTilt();
    const stale = tilt.enable();
    tilt.disable();
    resolvePermission('granted');
    assert.equal(await stale, false);
    emit(10, 18);
    assert.equal(tilt.ready, false);

    const now = tilt.enable();
    resolvePermission('granted');
    assert.equal(await now, true);
    emit(10, null);
    assert.equal(tilt.ready, false);
    emit(10, 18);
    assert.equal(tilt.ready, true);
    assert.equal(tilt.steer(), 0, 'late sensor establishes neutral');
    emit(10, 30);
    assert.ok(tilt.steer() > 0);
    display.orientation.angle = 90;
    assert.equal(tilt.ready, false);
    assert.equal(tilt.steer(), 0);
    emit(61, 14);
    assert.equal(tilt.steer(), 0, 'new screen orientation establishes neutral');
    emit(45, 14);
    assert.ok(tilt.steer() < 0);
    tilt.recenter();
    assert.equal(tilt.steer(), 0);
    assert.ok(steerFromTilt(-172, 176) > 0, 'wraparound is measured as a small turn');
    tilt.disable();
    assert.equal(tilt.steer(), 0);
  } finally {
    if (priorWindow) Object.defineProperty(globalThis, 'window', priorWindow); else delete globalThis.window;
    if (priorScreen) Object.defineProperty(globalThis, 'screen', priorScreen); else delete globalThis.screen;
  }
});
