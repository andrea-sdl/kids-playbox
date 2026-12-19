import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThumbstick, thumbstickAxes } from '../shared/thumbstick.js';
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

test('a larger thumbstick keeps the same steering response and recenters after release', () => {
  const handlers = new Map(), styles = new Map();
  const element = {
    addEventListener(type, fn) { handlers.set(type, fn); },
    setAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 130, height: 130 }),
    setPointerCapture() {},
    classList: { add() {}, remove() {} },
    style: { setProperty(key, value) { styles.set(key, value); } },
  };
  const globals = { window: new EventTarget(), document: Object.assign(new EventTarget(), { createElement: () => element }) };
  const original = Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  Object.entries(globals).forEach(([key, value]) => Object.defineProperty(globalThis, key, { configurable: true, value }));
  try {
    const stick = createThumbstick('Steer');
    assert.equal(styles.get('--thumbstick-scale'), 1.3);
    element.hidden = false;
    handlers.get('pointerdown')({ pointerId: 1, button: 0, clientX: 65, clientY: 65 });
    assert.equal(stick.x, 0);
    handlers.get('pointermove')({ pointerId: 1, clientX: 85, clientY: 65 });
    assert.ok(Math.abs(stick.x - thumbstickAxes(20, 0, 100 * 0.44).x) < 1e-10);
    handlers.get('pointerup')({ pointerId: 1 });
    assert.equal(styles.get('--stick-x'), '0px');
    // A touch in the new outer ring is also accepted.
    handlers.get('pointerdown')({ pointerId: 2, button: 0, clientX: 123, clientY: 65 });
    assert.equal(stick.x, 1);
    handlers.get('pointercancel')({ pointerId: 2 });
    assert.equal(stick.x, 0);
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  }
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
