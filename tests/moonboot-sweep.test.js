import test from 'node:test';
import assert from 'node:assert/strict';
import { anchor, canPickUp, gravity, pathAt, previewShot, range, startSweep, shotVector, sweepStrength, pickupRadius } from '../games/moonboot/orbit.js';

test('a rescue sweep is spent once, falls back to baseline, and resets on the next launch', () => {
  const reach = 37;
  const armed = startSweep(null, 0);
  assert.equal(armed, 0, 'a sweep triggered on the first frame still counts');
  assert.equal(startSweep(armed, 2), armed);
  assert.equal(pickupRadius(reach, sweepStrength(armed, 2)), reach);
  assert.equal(pickupRadius(reach, sweepStrength(null, 2)), reach);
  assert.equal(pickupRadius(reach, sweepStrength(armed, 0.205)), 57);
});

test('a near miss can be recovered only with a timed sweep, without altering deck landing', () => {
  const site = range(0, 0);
  const shot = shotVector(28, 75);
  const landing = previewShot(28, 75, site).at(-1);
  assert.ok(Math.abs(landing.y - site.gate.y) < 1e-8);
  assert.ok(Math.abs(landing.x - site.gate.x) < site.padRadius);
  const crossing = (-shot.vy + Math.sqrt(shot.vy ** 2 + 2 * gravity * (landing.y - anchor.y))) / gravity;
  const crossesPickup = (start) => Array.from({ length: 321 }, (_, i) => crossing * i / 320).some((time) =>
    canPickUp(pathAt(shot, time, site.wind), site.friend, pickupRadius(site.reach, sweepStrength(start, time))));
  assert.equal(crossesPickup(null), false);
  assert.equal(crossesPickup(0.10), false, 'too early');
  assert.equal(crossesPickup(0.70), true);
  assert.equal(crossesPickup(1.20), false, 'too late');
  assert.ok(!canPickUp({ x: site.friend.x + 58, y: site.friend.y }, site.friend, 57), 'not a guaranteed pickup');
});
