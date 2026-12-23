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

// First shed trackside detail at native resolution. Only a second
// sustained slowdown reduces the number of pixels drawn.
const RETINA_SCALE = [1, 1, 0.8, 0.58, 0.36];
export function retinaPixelRatio(profile, level, width, height) {
  const native = Math.min(profile.maxRatio, Math.sqrt(profile.pixels / Math.max(1, width * height)));
  return native * RETINA_SCALE[level];
}

// The 3D scene can be drawn smaller than the screen: past frames fill in
// the rest (see `temporal.js`). Dense phone screens gain the most, because
// drawing the scene costs far more than enlarging it.
const PHONE_SHADING = 0.6;
const COMPUTER_PIXELS = 3_400_000;
export function shadingScale(phone, ratio, pixels) {
  if (phone) return Math.min(0.9, Math.max(PHONE_SHADING, 1.15 / ratio));
  return Math.min(1, Math.max(0.67, Math.sqrt(COMPUTER_PIXELS / pixels)));
}

export function frameQuality(maxLevel, initialLevel = 0, bestLevel = 0) {
  let level = initialLevel;
  let frames = 0, elapsed = 0, slowWindows = 0, fastWindows = 0;
  function reset() {
    frames = 0;
    elapsed = 0;
    slowWindows = 0;
    fastWindows = 0;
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
      // Aim for the 60 Hz frame budget. Allow a little timing jitter;
      // require more headroom and a longer run before increasing detail.
      slowWindows = mean > FRAME_BUDGET + 0.6 ? slowWindows + 1 : 0;
      fastWindows = mean < FRAME_BUDGET + 0.2 ? fastWindows + 1 : 0;
      if (slowWindows >= 2 && level < maxLevel) level++;
      else if (fastWindows >= 10 && level > bestLevel) level--;
      else return false;
      reset();
      return true;
    },
  };
}
