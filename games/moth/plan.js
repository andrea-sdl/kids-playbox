// Where every house, tree and tower stands. The city is drawn from this plan
// and the moth flies around it, so walls and roofs are where they look.

export const STREETS = [-48, -24, 0, 24, 48];
export const BLOCKS = [-60, -36, -12, 12, 36, 60];
export const CANAL = 24;
// The quay around the city. Beyond it is the bay.
export const SHORE = 73.3;

const BLOCK_SIZE = 24;
const TOWERS = [
  { x: -12, z: -62, height: 21 },
  { x: 59, z: -35, height: 19 },
  { x: -61, z: 34, height: 16 },
];

function randomSequence(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// A local coordinate system keeps cornices, gutters and shutters attached to
// the wall when a house turns around a corner.
export function frame(x, z, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return (along, out) => [x + c * along + s * out, z - s * along + c * out];
}

// The order of the random numbers decides how the city looks. Keep it.
function house(x, z, yaw, random) {
  const width = 6.6 + random() * 0.7,
    depth = 6.5 + random() * 0.8;
  const height = 5.2 + random() * 1.5,
    base = 0.24;
  const extra = random() > 0.53 ? 2.45 + random() * 0.9 : 0;
  const eaves = base + height + extra,
    pitch = 1.7 + random() * 1.3;
  const style = Math.floor(random() * 4);
  const windows = Array.from({ length: 4 }, () => Math.floor(random() * 3));
  const [chimneyX, chimneyZ] = frame(x, z, yaw)((random() - 0.5) * width * 0.73, -depth * 0.2);
  return { x, z, yaw, width, depth, height, base, extra, eaves, pitch, style, windows, chimneyX, chimneyZ };
}

function plan() {
  const random = randomSequence(52735);
  const houses = [],
    courtyards = [],
    trees = [];
  for (const x of BLOCKS)
    for (const z of BLOCKS)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const facing = sz < 0 ? Math.PI : 0;
          const turn = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
          const yaw = random() < 0.5 ? facing : turn;
          const hx = x + sx * 3.86,
            hz = z + sz * 3.86;
          const open = sx === 1 && sz === -1 && Math.abs(x) < 40 && (x + 2 * z + 108) % 72 === 0;
          if (open) courtyards.push({ x: hx, z: hz, yaw });
          else houses.push(house(hx, hz, yaw, random));
        }
  for (const x of STREETS)
    for (const z of STREETS) if (x !== CANAL) trees.push({ x: x + 5.28, z: z - 5.0, height: 4.1 + random() * 2 });
  for (const { x, z, yaw } of courtyards) {
    const [treeX, treeZ] = frame(x, z, yaw)(0.9, -1.7);
    trees.push({ x: treeX, z: treeZ, height: 6.2, inCourtyard: true });
  }
  return { houses, courtyards, trees, towers: TOWERS };
}

export const city = plan();

// What can't be flown through: upright boxes, some with a roof on top. The
// roof rises from the eaves to a ridge along the box, or to a point.
function solids() {
  const boxes = [];
  for (const { x, z, yaw, width, depth, eaves, pitch, chimneyX, chimneyZ } of city.houses) {
    const turned = Math.abs(Math.sin(yaw)) > 0.5;
    boxes.push({ x, z, turned, along: width / 2, across: depth / 2, eaves, rise: pitch });
    boxes.push({ x: chimneyX, z: chimneyZ, along: 0.3, across: 0.3, eaves: eaves + pitch * 0.76 + 0.9, rise: 0 });
  }
  for (const { x, z, height } of city.towers)
    boxes.push({ x, z, along: 2.3, across: 2.3, eaves: height + 3.3, rise: 4.8, pointed: true });
  // Street trees grow against the houses. Only courtyard ones stand free.
  for (const { x, z, height } of city.trees.filter((tree) => tree.inCourtyard))
    boxes.push({ x, z, along: 0.9, across: 0.9, eaves: height, rise: 0 });
  return boxes;
}

const cell = (x, z) => Math.floor(x / BLOCK_SIZE) + ':' + Math.floor(z / BLOCK_SIZE);
const byBlock = new Map();
for (const box of solids()) {
  const key = cell(box.x, box.z);
  if (!byBlock.has(key)) byBlock.set(key, []);
  byBlock.get(key).push(box);
}

// The height of whatever stands here, 0 over open ground. `margin` widens
// everything, to keep wings and the camera off the walls.
export function roofAt(x, z, margin = 0) {
  let top = 0;
  for (const box of byBlock.get(cell(x, z)) || []) {
    const dx = Math.abs(x - box.x),
      dz = Math.abs(z - box.z);
    const along = (box.turned ? dz : dx) / box.along,
      across = (box.turned ? dx : dz) / box.across;
    if (along > 1 + margin / box.along || across > 1 + margin / box.across) continue;
    const slope = box.pointed ? Math.max(along, across) : across;
    top = Math.max(top, box.eaves + box.rise * Math.max(0, 1 - slope));
  }
  return top;
}
