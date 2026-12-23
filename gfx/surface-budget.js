import { frameQuality, pictureRatio } from './frame-quality.js';

// Measure consecutive draws, independent of the simulation's clamped clock.
// The full profile allows native 4K. A sustained slow frame rate can scale
// that surface down and restore its original resolution after recovery.
// Pass `scales` for a surface that is drawn directly, without the 3D
// pipeline to fill in the detail it loses.
export function surfaceBudget({ maxDpr = 3, highPixels = 8294400, scales = null } = {}) {
  const narrow = Math.min(window.innerWidth, screen.width, screen.height) < 700;
  const limited = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
  const mobile = narrow || limited || matchMedia('(pointer: coarse)').matches;
  const controller = frameQuality(3, mobile ? 1 : 0);
  let previous = null;
  let ratio = 1;
  function reset() {
    previous = null;
    controller.reset();
  }
  document.addEventListener('visibilitychange', reset);
  return {
    mobile,
    get level() { return controller.level; },
    get ratio() { return ratio; },
    reset,
    update(width, height, now = performance.now()) {
      // A null timestamp sizes an intentionally still frame without timing it.
      if (now !== null && previous !== null) controller.sample(now - previous);
      else controller.reset();
      previous = now;
      const profile = {
        maxRatio: Math.min(window.devicePixelRatio || 1, maxDpr, mobile ? 1.65 : maxDpr),
        pixels: mobile ? 1600000 : highPixels,
      };
      ratio = scales ? pictureRatio(profile, 0, width, height) * scales[controller.level]
        : pictureRatio(profile, controller.level, width, height);
    },
    // Blocks can sit still for minutes. An idle RAF is not a slow draw.
    skip() { previous = null; },
  };
}
