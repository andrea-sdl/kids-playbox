import test from 'node:test';
import assert from 'node:assert/strict';
import { chaseFraming, pointerOwner } from '../games/skate/ride-view.js';

test('steering and jump touches are independently owned through overlapping gestures', () => {
  const steering = pointerOwner();
  const jump = pointerOwner();
  assert.ok(steering.start(0));
  assert.ok(jump.start(10));
  assert.equal(jump.start(11), false, 'a new touch cannot steal the active grab');
  assert.equal(jump.end(11), false, 'an unrelated pointerup cannot release the grab');
  assert.ok(steering.end(0));
  assert.ok(jump.end(10));
  assert.equal(jump.end(10), false);
  assert.ok(jump.start(11));
  jump.reset();
  assert.equal(jump.end(11), false, 'late release after pause or blur has no action');
  assert.ok(jump.start(0));
});

test('phone framing sees more of what is next without taking the rider sideways', () => {
  const wide = chaseFraming(844 / 390, 14);
  const mid = chaseFraming(.75, 14);
  const tall = chaseFraming(390 / 844, 14);
  assert.ok(wide.reach < mid.reach && mid.reach < tall.reach);
  assert.ok(wide.fov < mid.fov && mid.fov < tall.fov);
  assert.ok(wide.shoulder > tall.shoulder);
  assert.ok(wide.lift > tall.lift);
  assert.ok(tall.height > wide.height);
});

test('the chase camera leads speed smoothly, with bounded max-speed framing', () => {
  const a = chaseFraming(1, 0), b = chaseFraming(1, 10), c = chaseFraming(1, 20);
  assert.ok(a.distance < b.distance && b.distance < c.distance);
  assert.ok(c.reach > a.reach);
  assert.ok(c.fov - a.fov <= 5, 'speed does not turn the view into a fisheye');
  assert.deepEqual(chaseFraming(1, 35), c);
  assert.deepEqual(chaseFraming(1, -2), a);
});
