import { roofAt } from './plan.js';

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

// The moth may go anywhere above the ground: along the streets, over the
// roofs, around the towers and a little way out over the bay.
export const LOWEST = 1.3;
export const HIGHEST = 40;
export const FARTHEST = 90;
const WINGS = 1; // kept free beside a wall
const CORNER = 0.55;
const TOUCHING = 0.3; // above a roof
const HOVERING = 0.85;
const CLIMB = 6.5; // meters each second
const damp = (from, to, k, dt) => to + (from - to) * Math.exp(-k * dt);
const within = (n, limit) => Math.min(limit, Math.max(-limit, n));

// Walls hold the moth back but let it slide along, and slip around a corner
// that sticks out a little. A slope that rises no faster than the moth moves
// is a roof to follow, not a wall. Returns whether a wall stopped it.
export function slide(state, dx, dz) {
  const distance = Math.hypot(dx, dz);
  const step = 0.1 + 1.4 * distance;
  const from = { x: state.x, z: state.z };
  let wall = false;
  function move(change) {
    const x = within(change.x ?? state.x, FARTHEST),
      z = within(change.z ?? state.z, FARTHEST);
    if (roofAt(x, z, WINGS) + TOUCHING > state.y + step) {
      wall = true;
      return false;
    }
    Object.assign(state, { x, z });
    return true;
  }
  function slip(axis, other, d) {
    const goal = state[axis] + d;
    if (!d || move({ [axis]: goal })) return;
    const start = { x: state.x, z: state.z };
    for (const side of [-1, 1]) {
      const free = move({ [axis]: goal, [other]: start[other] + side * CORNER });
      Object.assign(state, start);
      if (!free) continue;
      if (move({ [other]: start[other] + side * Math.abs(d) })) move({ [axis]: goal });
      return;
    }
  }
  slip('x', 'z', dx);
  slip('z', 'x', dz);
  return wall && Math.hypot(state.x - from.x, state.z - from.z) < 0.35 * distance;
}

// Up and down. `lift` is the player's wish, from -1 to 1. Without one, the
// moth rises over a wall it flies into, settles to the height of a light
// close by, and otherwise keeps its height.
export function soar(state, { lift, wallAhead }, dt) {
  const { target } = state;
  const nearLight = Math.hypot(state.x - target.x, state.z - target.z) < 13 && Math.abs(state.y - target.y) < 13;
  let wish = 0;
  if (lift) wish = lift * CLIMB;
  else if (wallAhead) wish = CLIMB;
  else if (nearLight) wish = within((target.y - state.y) * 1.6, 5);
  state.climb = damp(state.climb, wish, 5, dt);
  state.y = Math.min(HIGHEST, Math.max(LOWEST, state.y + state.climb * dt));
  const roof = roofAt(state.x, state.z, WINGS);
  if (!roof || state.y >= roof + HOVERING) return;
  state.y = Math.max(roof + TOUCHING, damp(state.y, roof + HOVERING, 8, dt));
  state.climb = Math.max(0, state.climb);
}

// Exponential responses make the same held controls feel consistent across
// frame rates. Gliding brakes and tightens turns, without auto-acceleration.
export function flightMotion({ speed, bank, glide }, { forward, turn, gliding, difficulty }, dt) {
  const desired = forward * (9 + difficulty * 1.6) * (gliding ? 0.56 : 1);
  const ease = damp(glide, Number(gliding), 6, dt);
  return {
    speed: damp(speed, desired, gliding ? 5 : 4, dt),
    bank: damp(bank, -turn * (gliding ? 0.72 : 0.52), 5, dt),
    glide: ease,
    yawDelta: turn * (1.8 + ease * 0.55) * dt,
  };
}
