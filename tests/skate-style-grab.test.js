import test from 'node:test';
import assert from 'node:assert/strict';
import { rideStepCount } from '../games/skate/ride-view.js';
import { createTricks, TWEAK_SECONDS } from '../games/skate/tricks.js';
import { TRACK_FINISH } from '../games/skate/textures.js';
import { SCENARIOS } from '../games/skate/world.js';

for (const board of ['skate', 'snow', 'bike']) {
  test(`${board}: a sustained directional grab earns style once, and lands cleanly`, () => {
    const tricks = createTricks(board);
    tricks.takeOff();
    assert.equal(tricks.styleGrab(1, .2), false, 'a spin alone is not a tweak');
    assert.ok(tricks.setGrab(true));
    assert.equal(tricks.styleGrab(.35, .2), false, 'tilt noise does not trigger a move');
    assert.equal(tricks.styleGrab(1, .07), false);
    assert.ok(tricks.tweak > 0 && tricks.tweak < 1, 'style pose builds before the award');
    assert.equal(tricks.styleGrab(-1, .08), false, 'changing sides does not stack hold time');
    assert.ok(tricks.tweak < 0);
    assert.equal(tricks.styleGrab(-1, .08), true);
    assert.equal(tricks.tweak, -1);
    assert.deepEqual(tricks.combo.at(-1), { name: 'Tweaked Grab', points: 100 });
    assert.equal(tricks.styleGrab(1, TWEAK_SECONDS), false, 'can pose again, but no second award');
    tricks.setGrab(false);
    assert.equal(tricks.tweak, 0);
    assert.ok(tricks.setGrab(true));
    assert.equal(tricks.styleGrab(-1, TWEAK_SECONDS), false, 'starting a new grab is not another flight');
    assert.deepEqual(tricks.land({ airTime: .85, spin: 0, from: 'ollie' }), { bail: false });
    assert.equal(tricks.tweak, 0);
    assert.ok(tricks.update(.61, 'ground') > 0);
    tricks.takeOff();
    tricks.setGrab(true);
    assert.equal(tricks.styleGrab(1, TWEAK_SECONDS), true, 'available on the next jump');
  });
}

test('a late flip and crash clear the style pose and lose the combo', () => {
  const tricks = createTricks('skate');
  tricks.takeOff();
  tricks.setGrab(true);
  tricks.styleGrab(-1, TWEAK_SECONDS);
  tricks.setGrab(false);
  tricks.pressFlip();
  assert.deepEqual(tricks.land({ airTime: .7, spin: 0, from: 'ollie' }), { bail: true });
  assert.equal(tricks.combo.length, 0);
  assert.equal(tricks.tweak, 0);
  tricks.takeOff();
  tricks.setGrab(true);
  tricks.styleGrab(1, TWEAK_SECONDS);
  tricks.lose();
  assert.equal(tricks.combo.length, 0);
  assert.equal(tricks.tweak, 0);
});

test('split dropped frames into bounded physics steps, without adding work at 60 Hz', () => {
  for (const hz of [60, 90, 120]) assert.equal(rideStepCount(1 / hz), 1);
  assert.equal(rideStepCount(.0333), 2);
  assert.equal(rideStepCount(.05), 2);
  const frames = [.0167, .05, .0333];
  assert.ok(frames.every(dt => dt / rideStepCount(dt) <= .028));
});

test('each authored course has a restrained unique finish using its existing texture inputs', () => {
  assert.deepEqual(Object.keys(TRACK_FINISH).sort(), [...SCENARIOS].sort());
  assert.equal(new Set(Object.values(TRACK_FINISH).map(p => p.normal)).size, SCENARIOS.length);
  assert.ok(TRACK_FINISH.mountain.bounce > TRACK_FINISH.desert.bounce);
  assert.ok(Object.values(TRACK_FINISH).every(({ normal, bounce, wear, mineral }) =>
    normal > .48 && normal < .75 && bounce > .25 && bounce < .60 && wear > 0 && wear < .2 && mineral < .2));
});
