// Use consecutive windows of rendered frames. One long shader compile or
// a tab returning to the foreground should not decide the picture quality.
const FRAME_BUDGET = 1000 / 60;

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
