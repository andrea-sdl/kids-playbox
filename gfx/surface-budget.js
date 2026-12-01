import { frameQuality } from './frame-quality.js';

// Measure consecutive draws, independent of the simulation's clamped clock.
// The full profile allows native 4K. A sustained slow frame rate can scale
// that surface down and restore its original resolution after recovery.
export function surfaceBudget({ maxDpr = 3, highPixels = 8294400 } = {}) {
  const narrow = Math.min(window.innerWidth, screen.width, screen.height) < 700;
  const limited = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
  const mobile = narrow || limited || matchMedia('(pointer: coarse)').matches;
  const controller = frameQuality(3, mobile ? 1 : 0);
  const scales = [1, 0.84, 0.70, 0.56];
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
      const ceiling = Math.min(window.devicePixelRatio || 1, maxDpr, mobile ? 1.65 : maxDpr);
      ratio = Math.min(ceiling, Math.sqrt((mobile ? 1600000 : highPixels) / Math.max(1, width * height))) * scales[controller.level];
    },
    // Blocks can sit still for minutes. An idle RAF is not a slow draw.
    skip() { previous = null; },
  };
}
