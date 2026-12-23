// Use consecutive windows of rendered frames. One long shader compile or
// a tab returning to the foreground should not decide the picture quality.
const FRAME_BUDGET = 1000 / 60;

// Keep geometry density independent of the Retina drawing surface. A phone
// can resolve the rider and road markings without drawing desktop scenery.
export function phoneRenderProfile(dpr, constrained) {
  if (constrained) {
    return { retina: false, maxRatio: Math.min(dpr, 1.15), pixels: 900_000, initial: 3, bestLevel: 2 };
  }
  if (dpr < 2) {
    return { retina: false, maxRatio: Math.min(dpr, 1.5), pixels: 1_250_000, initial: 2, bestLevel: 2 };
  }
  return { retina: true, maxRatio: Math.min(dpr, 3), pixels: 4_300_000, initial: 0, bestLevel: 0 };
}

// What each step down draws, as shares of the best picture. The scene costs
// most, so it shrinks first; past frames fill in the rest (see
// `temporal.js`). The picture itself stays as large as it can, because a
// small one looks blurry.
const PICTURE_SHARE = [1, 1, 0.92, 0.84, 0.74];
const SCENE_SHARE = [1, 0.86, 0.75, 0.64, 0.54];

// Pixels of the picture per CSS pixel.
export function pictureRatio(profile, level, width, height) {
  const native = Math.min(profile.maxRatio, Math.sqrt(profile.pixels / Math.max(1, width * height)));
  return native * PICTURE_SHARE[level];
}

// The scene is drawn smaller than the picture by this much. Dense phone
// screens gain the most, because drawing the scene costs far more than
// enlarging it.
const PHONE_SHADING = 0.6;
const COMPUTER_PIXELS = 3_400_000;
const SMALLEST_SCENE = 0.5;
export function shadingScale(phone, ratio, pixels, level = 0) {
  const share = PICTURE_SHARE[level];
  const best = phone
    ? Math.min(0.9, Math.max(PHONE_SHADING, 1.15 * share / ratio))
    : Math.min(1, Math.max(0.67, Math.sqrt(COMPUTER_PIXELS / pixels) * share));
  return Math.max(SMALLEST_SCENE, best * SCENE_SHARE[level] / share);
}

// Frames later than this (as a share of the target) are slow, and frames
// under the other limit leave room for more detail. In between are the few
// late frames any device has now and then; they change nothing.
const SLOW = 1.07;
const GOOD = 1.024;
const PATIENCE = 10;
const LONGEST_PATIENCE = 160;
const TOO_SOON = 6;

// Picks a level of detail from the time between frames. It steps down when
// frames stay late, but only for as long as that helps: some screens are
// held at 30 or 50 frames a second to save power, and then less detail buys
// nothing.
export function frameQuality(maxLevel, initialLevel = 0, bestLevel = 0) {
  let level = initialLevel;
  let target = FRAME_BUDGET;
  let frames = 0, elapsed = 0, slowWindows = 0, goodWindows = 0;
  // How many good windows a step up takes. It doubles each time the step
  // turns out to be too much.
  let patience = PATIENCE;
  let sinceStepUp = Infinity;
  // Where the current way down began, and how slow it was there.
  let descent = null;

  function reset() {
    frames = 0;
    elapsed = 0;
    slowWindows = 0;
    goodWindows = 0;
  }

  function stepDown(mean) {
    if (sinceStepUp <= TOO_SOON) patience = Math.min(LONGEST_PATIENCE, patience * 2);
    sinceStepUp = Infinity;
    descent ??= { level, mean };
    level++;
    reset();
    return true;
  }

  // At the lowest level and still slow. If all the steps down made no
  // difference, this is as fast as the screen goes: put the detail back.
  function settle(mean) {
    if (!descent) return false;
    const { level: from, mean: before } = descent;
    descent = null;
    if (mean < before * 0.9) return false;
    target = mean;
    level = from;
    reset();
    return true;
  }

  function stepUp() {
    level--;
    sinceStepUp = 0;
    reset();
    return true;
  }

  return {
    get level() { return level; },
    reset,
    sample(frameMs) {
      if (!Number.isFinite(frameMs) || frameMs <= 0) return false;
      elapsed += Math.min(frameMs, 100);
      frames++;
      if (elapsed < 800 || frames < 8) return false;
      const mean = elapsed / frames;
      frames = 0;
      elapsed = 0;
      sinceStepUp++;
      if (sinceStepUp === TOO_SOON + 1) patience = PATIENCE;
      if (mean < target * 0.9) target = Math.max(FRAME_BUDGET, mean);
      if (mean > target * SLOW) {
        slowWindows++;
        goodWindows = 0;
      } else {
        slowWindows = 0;
        descent = null;
        if (mean < target * GOOD) goodWindows++;
      }
      if (slowWindows >= 2) return level < maxLevel ? stepDown(mean) : settle(mean);
      if (goodWindows >= patience && level > bestLevel) return stepUp();
      return false;
    },
  };
}
