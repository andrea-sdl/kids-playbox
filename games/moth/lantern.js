// Both renderers use the same lantern silhouette, movement and pickup timing.
export const lanternArt = new URL('./art/spirit-lantern.webp', import.meta.url).href;
export const catchDuration = 1.15;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const orbitCount = 7;
const catchCount = 24;
export const sparkCapacity = orbitCount + catchCount;

export function lanternPose(target, time) {
  const phase = reducedMotion.matches ? 0 : time + target.z * 0.13;
  return {
    x: target.x + 0.11 * Math.sin(phase * 0.85),
    y: target.y + 0.13 * Math.sin(phase * 1.65),
    z: target.z,
    width: 1.72 + 0.045 * Math.sin(phase * 2),
    tilt: 0.068 * Math.sin(phase * 1.18),
    phase,
  };
}

// A few cold and amber grains orbit the bell. On contact a separate shower
// opens like a seedpod, then winds inward to the moving moth.
export function lanternSparks(state, flower, emit) {
  if (!state.finished) {
    for (let i = 0; i < orbitCount; i++) {
      const t = flower.phase * 0.78 + i * 2.4;
      const r = 0.55 + (i % 3) * 0.12;
      emit(
        flower.x + Math.cos(t) * r,
        flower.y + Math.sin(t * 0.8 + i) * 0.82,
        flower.z + Math.sin(t) * r,
        0.055 + (i % 3) * 0.016,
        0.53 + 0.31 * Math.sin(t + i),
        i,
      );
    }
  }
  if (!state.catchLight) return;
  const origin = state.catchLight;
  const age = (state.time - origin.time) / catchDuration;
  if (age >= 1) return;
  const ease = age * age * (3 - 2 * age);
  const reach = reducedMotion.matches ? 0.2 : 1;
  for (let i = 0; i < catchCount; i++) {
    const angle = i * 2.4 + age * 3.2;
    const spread = Math.sin(Math.PI * age) * (0.46 + (i % 7) * 0.14) * reach;
    const x = origin.x + (state.x - origin.x) * ease + Math.cos(angle) * spread;
    const y = origin.y + (state.y - origin.y) * ease + Math.sin(angle * 1.2 + i) * spread;
    const z = origin.z + (state.z - origin.z) * ease + Math.sin(angle) * spread;
    emit(x, y, z, 0.08 + (i % 4) * 0.026, (1 - age * age) * 0.94, i);
  }
}
