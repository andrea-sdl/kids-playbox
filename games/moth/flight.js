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
