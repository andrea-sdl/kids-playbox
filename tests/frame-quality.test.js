import test from 'node:test';
import assert from 'node:assert/strict';
import { frameQuality, pictureRatio, shadingScale } from '../gfx/frame-quality.js';

function runFrames(control, count, ms) {
  let changes = 0;
  for (let i = 0; i < count; i++) {
    if (control.sample(ms)) changes++;
  }
  return changes;
}

test('a single stall and a foreground change do not lower quality', () => {
  const control = frameQuality(4);
  runFrames(control, 70, 16.7);
  control.sample(1800);
  runFrames(control, 70, 16.7);
  runFrames(control, 24, 34);
  control.reset();
  runFrames(control, 24, 34);
  assert.equal(control.level, 0);
});

test('sustained slow rendering reduces quality in steps down to its floor', () => {
  const control = frameQuality(4);
  assert.equal(runFrames(control, 50, 34), 1);
  assert.equal(control.level, 1);
  const costs = [90, 80, 65, 50, 40];
  for (let i = 0; i < 500; i++) control.sample(costs[control.level]);
  assert.equal(control.level, 4);
});

// Milliseconds of play, with a frame time that may depend on the level.
function play(control, seconds, frameMs) {
  const spent = [0, 0, 0, 0, 0];
  let changes = 0;
  for (let t = 0; t < seconds * 1000;) {
    const ms = frameMs(t, control.level);
    spent[control.level] += ms;
    if (control.sample(ms)) changes++;
    t += ms;
  }
  return { spent, changes };
}
const VSYNC = 1000 / 60;

// Late frames come at uneven moments, so now and then a few land together.
function hiccups(perSecond) {
  let seed = 7;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32 < perSecond / 60 ? 2 * VSYNC : VSYNC;
  };
}

test('a late frame every second or so does not wear the picture down over a long ride', () => {
  const control = frameQuality(4);
  const { spent } = play(control, 240, hiccups(1));
  assert.equal(control.level, 0);
  assert(spent[0] > 0.9 * 240_000, `${Math.round(spent[0] / 1000)} s at full detail`);
});

test('detail returns after a rough patch, even with a late frame every second or so', () => {
  const control = frameQuality(4);
  play(control, 6, () => 2 * VSYNC);
  assert(control.level > 0);
  play(control, 60, hiccups(1));
  assert.equal(control.level, 0);
});

test('a screen held at 30 or 50 frames a second keeps its detail', () => {
  for (const ms of [1000 / 30, 1000 / 50]) {
    const control = frameQuality(4);
    play(control, 15, () => ms);
    assert.equal(control.level, 0);
    assert.equal(play(control, 240, () => ms).changes, 0);
    // Real slowness on top of that still sheds work.
    play(control, 5, () => ms * 1.5);
    assert(control.level > 0);
  }
});

test('a device between two levels settles instead of switching back and forth', () => {
  const control = frameQuality(4);
  const { spent, changes } = play(control, 240, (t, level) => (level === 0 ? 20 : VSYNC));
  assert(changes < 12, `${changes} changes`);
  assert(spent[1] > spent[0] * 8);
});

test('a stable 60 Hz display can recover all levels and a mixed cadence holds its level', () => {
  const control = frameQuality(4, 3);
  assert.equal(runFrames(control, 600, 17.4), 0);
  assert.equal(runFrames(control, 420, 1000 / 60), 0);
  assert.equal(runFrames(control, 1800, 1000 / 60), 3);
  assert.equal(control.level, 0);
});

test('a steady 55 FPS scene sheds work to meet the 60 FPS target', () => {
  const control = frameQuality(3);
  assert.equal(runFrames(control, 90, 1000 / 55), 1);
  assert.equal(control.level, 1);
});

test('a phone recovers from slow frames within its rendering budget', () => {
  const control = frameQuality(4, 2, 2);
  play(control, 7, (t, level) => 40 - level * 4);
  assert.equal(control.level, 4);
  runFrames(control, 2500, 1000 / 60);
  assert.equal(control.level, 2);
  runFrames(control, 2500, 1000 / 120);
  assert.equal(control.level, 2);
});

test('the scene is drawn smaller only where past frames can fill in the detail', () => {
  assert.equal(shadingScale(true, 3, 3_000_000), 0.6);
  assert.equal(shadingScale(true, 1, 400_000), 0.9);
  assert.equal(shadingScale(false, 1, 1920 * 1080), 1);
  assert.equal(shadingScale(false, 2, 3840 * 2160), 0.67);
  const between = shadingScale(false, 2, 4_500_000);
  assert(between > 0.67 && between < 1);
});

test('every step down draws a smaller scene, while the picture stays close to full size', () => {
  const screens = [
    { phone: true, maxRatio: 3, pixels: 4_300_000, width: 844, height: 390 },
    { phone: false, maxRatio: 2, pixels: 5_600_000, width: 1440, height: 860 },
    { phone: false, maxRatio: 1, pixels: 5_600_000, width: 1920, height: 1080 },
  ];
  for (const screen of screens) {
    const at = [0, 1, 2, 3, 4].map((level) => {
      const picture = pictureRatio(screen, level, screen.width, screen.height);
      const scale = shadingScale(screen.phone, picture, screen.width * screen.height * picture ** 2, level);
      return { picture, scene: picture * scale };
    });
    for (let level = 1; level < 5; level++) {
      assert(at[level].scene < at[level - 1].scene * 0.98, `${screen.maxRatio}x at level ${level}`);
      assert(at[level].picture >= at[0].picture * 0.74);
    }
  }
});
