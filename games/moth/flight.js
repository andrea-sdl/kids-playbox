export const starts = [
  [0, 42],
  [24, 43],
  [-24, 45],
];
const paths = [
  [
    [0, 24],
    [0, 0],
    [-24, 0],
    [-24, -24],
    [-48, -24],
    [-48, -48],
    [0, -48],
  ],
  [
    [24, 24],
    [24, 0],
    [0, 0],
    [0, -24],
    [24, -24],
    [24, -48],
    [48, -48],
    [48, -24],
  ],
  [
    [-24, 24],
    [-48, 24],
    [-48, 0],
    [-24, 0],
    [-24, -24],
    [0, -24],
    [0, -48],
    [24, -48],
    [48, -48],
  ],
];
export function lightsFor(chapter, difficulty) {
  return paths[chapter]
    .slice(0, paths[chapter].length - 2 + difficulty)
    .map(([x, z], i) => ({ x, z, y: 4.2 + Math.sin(i * 1.3) * 0.95 }));
}
export function street(x, z) {
  if (Math.abs(x) > 51 || Math.abs(z) > 51) return false;
  const dx = Math.abs(x - 24 * Math.round(x / 24)),
    dz = Math.abs(z - 24 * Math.round(z / 24));
  return Math.min(dx, dz) <= 3.35;
}
export function slide(state, dx, dz) {
  if (street(state.x + dx, state.z)) state.x += dx;
  if (street(state.x, state.z + dz)) state.z += dz;
}

// Exponential responses make the same held controls feel consistent across
// frame rates. Gliding brakes and tightens turns, without auto-acceleration.
export function flightMotion({ speed, bank, glide }, { forward, turn, gliding, difficulty }, dt) {
  const damp = (from, to, k) => to + (from - to) * Math.exp(-k * dt);
  const desired = forward * (9 + difficulty * 1.6) * (gliding ? 0.56 : 1);
  const ease = damp(glide, Number(gliding), 6);
  return {
    speed: damp(speed, desired, gliding ? 5 : 4),
    bank: damp(bank, -turn * (gliding ? 0.72 : 0.52), 5),
    glide: ease,
    yawDelta: turn * (1.8 + ease * 0.55) * dt,
  };
}
