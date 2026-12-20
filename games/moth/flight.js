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
// The whole built quarter is playable, from the canal to above the spires.
export const cityEdge = 68;
export const floor = 1.65;
export const ceiling = 34;
const sample = 0.18;
const cell = 8;
const mothRadius = 0.31;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Renderers register obstacles from their own scenery dimensions. Buckets
// keep each movement/camera probe local, even on a large city flyover.
export function flightWorld() {
  const tiles = new Map();
  const key = (x, z) => x + z * 32;
  function add(x, z, halfWidth, halfDepth, top, { yaw = 0, bottom = 0, rise = 0 } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const w = Math.abs(c) * halfWidth + Math.abs(s) * halfDepth + mothRadius * 2;
    const d = Math.abs(s) * halfWidth + Math.abs(c) * halfDepth + mothRadius * 2;
    const obstacle = { x, z, halfWidth, halfDepth, top, c, s, bottom, rise };
    for (let ix = Math.floor((x - w) / cell); ix <= Math.floor((x + w) / cell); ix++) {
      for (let iz = Math.floor((z - d) / cell); iz <= Math.floor((z + d) / cell); iz++) {
        const k = key(ix, iz);
        if (!tiles.has(k)) tiles.set(k, []);
        tiles.get(k).push(obstacle);
      }
    }
  }
  function blocked(x, y, z, radius = mothRadius) {
    const local = tiles.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    if (!local) return false;
    for (const o of local) {
      if (y + radius < o.bottom || y - radius > o.top + o.rise) continue;
      const dx = x - o.x, dz = z - o.z;
      const u = Math.abs(o.c * dx - o.s * dz), v = Math.abs(o.s * dx + o.c * dz);
      if (u > o.halfWidth + radius || v > o.halfDepth + radius) continue;
      // Use the higher side of a pitched roof within reach of the moth.
      const surface = o.top + o.rise * Math.max(0, 1 - Math.max(0, v - radius) / o.halfDepth);
      if (y - radius <= surface) return true;
    }
    return false;
  }
  return { add, blocked };
}

export function fly(state, world, dx, dy, dz) {
  // Moving axis by axis lets the moth slip along walls rather than sticking.
  // Substeps also keep quick approaches from skipping across narrow props.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / sample));
  for (let i = 0; i < steps; i++) {
    const x = clamp(state.x + dx / steps, -cityEdge, cityEdge);
    const y = clamp(state.y + dy / steps, floor, ceiling);
    const z = clamp(state.z + dz / steps, -cityEdge, cityEdge);
    if (!world.blocked(state.x, y, state.z)) state.y = y;
    if (!world.blocked(x, state.y, state.z)) state.x = x;
    if (!world.blocked(state.x, state.y, z)) state.z = z;
  }
}

// Trace the boom, not just its end: the camera can't jump through a wall
// while swinging around a chimney or a roof edge.
export function cameraClearance(world, state, dx, dy, dz) {
  const steps = Math.ceil(Math.hypot(dx, dy, dz) / sample);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (world.blocked(state.x + dx * t, state.y + dy * t, state.z + dz * t, 0.13))
      return (i - 1) / steps;
  }
  return 1;
}

// A lost WebGL context can replace the scenery with the illustrated city.
// If the old position lies inside alternate geometry, rejoin from above.
export function clearSpawn(state, world) {
  while (state.y < ceiling && world.blocked(state.x, state.y, state.z))
    state.y = Math.min(ceiling, state.y + 0.5);
}

export function climbRate(previous, lift, dt) {
  const desired = lift * (lift < 0 ? 6.5 : 6);
  return desired + (previous - desired) * Math.exp(-7 * dt);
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
