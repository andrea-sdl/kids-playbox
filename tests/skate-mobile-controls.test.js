import test from 'node:test';
import assert from 'node:assert/strict';
import { chaseFraming, stickJumpActive } from '../games/skate/ride-view.js';
import { CONTROLS, normalizeSave } from '../games/skate/world.js';

test('Joystick is a saved third option and defaults are unchanged', () => {
  assert.deepEqual(CONTROLS, ['buttons', 'joystick', 'tilt']);
  for (const control of CONTROLS) assert.equal(normalizeSave({ control }).control, control);
  assert.equal(normalizeSave({ control: 'unknown' }).control, 'buttons');
});

test('joystick up gesture is hysteretic: small rebounds never re-trigger', () => {
  let up = false;
  const inputs = [-.9, .4, .62, .68, .55, .4, .37, .48, .62, .74, 0];
  assert.deepEqual(inputs.map((y) => up = stickJumpActive(up, y)),
    [false, false, false, true, true, true, false, false, false, true, false]);
});

test('tilt camera frames a centered rider without zoom breathing as speed changes', () => {
  for (const aspect of [.52, 1, 2.1]) {
    const slow = chaseFraming(aspect, 0, true);
    assert.equal(slow.shoulder, 0);
    assert.deepEqual(slow, chaseFraming(aspect, 30, true));
    assert.ok(chaseFraming(aspect, 30).distance > chaseFraming(aspect, 0).distance);
  }
  assert.ok(chaseFraming(.52, 0, true).fov > chaseFraming(2.1, 0, true).fov);
});
