// Four trades share the market street. Each store has its own upper
// structure and roof above the open counters, cloth and lanterns.
import * as THREE from '../../vendor/three/three.min.js';
import { buildingParts } from './architecture.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const ridge = new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2);
const ceramic = new THREE.CylinderGeometry(0.43, 0.32, 1, 12);
const globe = new THREE.SphereGeometry(0.5, 10, 7);
const dish = new THREE.LatheGeometry(
  [[0, 0], [0.23, 0], [0.25, 0.07], [0.39, 0.22], [0.5, 0.47], [0.48, 0.48], [0.40, 0.34], [0.26, 0.12], [0, 0.08]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 14,
);
const timber = '#a06d48', dark = '#51372d';
const paints = [
  { cloth: '#08846b', light: '#ffe6ad', height: 5.38 },
  { cloth: '#284c9c', light: '#ed5538', height: 6.05 },
  { cloth: '#c92d54', light: '#fe9272', height: 5.64 },
  { cloth: '#79469c', light: '#ffcb68', height: 6.18 },
];

function grid(rows, cols, vertex, uv) {
  const pos = [], tex = [], indices = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let col = 0; col <= cols; col += 1) {
      const u = col / cols, v = row / rows;
      pos.push(...vertex(u, v));
      tex.push(...uv(u, v));
      if (!row || !col) continue;
      const i = row * (cols + 1) + col;
      indices.push(i - cols - 2, i - cols - 1, i, i - cols - 2, i, i - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  geo.computeVertexNormals();
  return geo;
}

const regions = {
  curtain: [2, 2, 508, 256], name: [3, 269, 506, 120],
  blade: [3, 401, 246, 571], paper: [262, 402, 246, 294], poster: [262, 714, 245, 258],
  label: [2, 1026, 507, 180], menu: [3, 1219, 505, 169], textile: [3, 1402, 505, 129],
};

function printUV(variant, region, u, v) {
  const [x, y, w, h] = regions[region];
  return [(variant * 512 + x + w * u) / 2048, 1 - (y + h * (1 - v)) / 1536];
}

function lettering(variant, region, slice = 0) {
  const cloth = region === 'curtain';
  const position = (u, v) => {
    if (!cloth) return [u - 0.5, v - 0.5, 0];
    const ripple = Math.cos(10 * u + slice) - 0.54 * Math.cos(19 * u + slice);
    const hem = 0.043 * Math.sin(slice + 3.2 * u) * (1 - v);
    return [u - 0.5 + 0.028 * Math.sin(3 * v + slice) * (1 - v), v - 0.5 + hem, (0.023 + 0.048 * (1 - v)) * ripple];
  };
  return grid(cloth ? 6 : 1, cloth ? 14 : 1, position, (u, v) => {
    const s = cloth ? (slice + u) / 3 : u;
    return printUV(variant, region, s, v);
  });
}

const artwork = paints.map((_, v) => ({
  curtain: [0, 1, 2].map((slice) => lettering(v, 'curtain', slice)),
  name: lettering(v, 'name'), paper: lettering(v, 'paper'),
  menu: lettering(v, 'menu'), label: lettering(v, 'label'),
  teaTin: grid(1, 16, (u, t) => [0.5 * Math.cos(2 * Math.PI * u), t - 0.5, -0.5 * Math.sin(2 * Math.PI * u)], (u, t) => printUV(v, 'label', u, t)),
  fabric: grid(6, 18, (u, t) => [u - 0.5, t - 0.5, 0.09 * Math.cos(u * 15 + t * 1.4) + 0.018 * Math.sin(t * 7)], (u, t) => printUV(v, 'textile', u, t)),
  // Face both directions along the street, so the lettering reads correctly.
  sign: [-1, 1].map((s) => lettering(v, 'blade').rotateY(s * Math.PI / 2)),
  poster: [-1, 1].map((s) => lettering(v, 'poster').rotateY(s * Math.PI / 2)),
}));

// Stepped overlaps across the pitch and rounded caps down it give each
// ceramic roof a corrugated silhouette, including the row of eave ends.
function roofSurface(tiles, courses, pitch, run, halfWidth, direction) {
  return grid(courses * 2, tiles * 5, (u, v) => {
    const x = (u - 0.5) * 2 * halfWidth, outward = (1 - v) * run;
    const bead = Math.max(0, Math.cos(u * tiles * 2 * Math.PI)) ** 1.15;
    const overlap = Math.round(v * courses * 2) % 2 * 0.029;
    const upturn = 0.11 * Math.abs(2 * u - 1) ** 5 * (1 - v);
    const y = -outward * pitch + 0.11 * (1 - v) ** 3 + upturn + 0.072 * bead + overlap;
    return [x, y, outward];
  }, (u, v) => [u * tiles / 8, v * run / 2.45]).rotateY(direction < 0 ? Math.PI : 0);
}

const roofFront = roofSurface(27, 5, 0.36, 3.25, 3.74, 1);
const roofBack = roofSurface(27, 3, 0.36, 3.25, 3.74, -1);
const shopEave = roofSurface(24, 2, 0.29, 1.42, 3.68, 1);
const gable = new THREE.BufferGeometry();
gable.setAttribute('position', new THREE.Float32BufferAttribute([
  0, 0, -2.83, 0, 0, 2.83, 0, 0.98, 0,
  0, 0, 2.83, 0, 0, -2.83, 0, 0.98, 0,
], 3));
gable.computeVertexNormals();

const lanternProfile = [];
for (let row = 0; row <= 18; row += 1) {
  const t = row / 18;
  const radius = 0.32 + 0.17 * Math.sin(Math.PI * t) ** 0.57 - 0.015 * (row % 2);
  lanternProfile.push(new THREE.Vector2(radius, t - 0.5));
}
const lantern = new THREE.LatheGeometry(lanternProfile, 12);

function paperLantern(add, x, y, z, diameter, color) {
  add('big', lantern, x, y, z, diameter, diameter * 1.28, diameter, color);
  for (const end of [-1, 1]) {
    add('big', tube, x, y + end * diameter * 0.635, z, diameter * 0.68, 0.045, diameter * 0.68, '#42332e');
  }
  add('small', tube, x, y + diameter * 0.79, z, 0.017, diameter * 0.27, 0.017, dark);
}

function roofDeck(add, width, ridgeY, ridgeZ, run, drop) {
  const pitch = Math.atan(drop / run);
  add('timber', box, 0, ridgeY - drop / 2 - 0.045, ridgeZ + run / 2, width, 0.12, Math.hypot(run, drop), '#7e6551', 2.2, pitch);
}

function roofAndGables(add, height, wall, alternate) {
  const ridgeY = height + 1.03;
  roofDeck(add, 7.43, ridgeY, -0.02, 3.60, 1.14);
  roofDeck(add, 7.43, ridgeY, -0.02, -3.21, 1.14);
  for (const side of [-1, 1]) {
    add('plaster', gable, side * 3.49, height, -0.02, 1, 1, 1, wall, 2.6);
    add('timber', box, side * 3.49, height + 0.45, -0.02, 0.13, 0.92, 0.13, timber, 1.5);
    add('timber', box, 0, height - 0.01, -0.02 + side * 2.83, 7.3, 0.15, 0.22, timber, 2.2);
    // A continuous deep fascia beneath the tile ends hides the rafters' tops.
    const fascia = side > 0 ? 3.51 : -3.16;
    add('big', box, 0, ridgeY - 1.10, fascia, 7.43, 0.14, 0.16, '#524740');
  }
  add('tiles', roofFront, 0, ridgeY, -0.02, 1, 1, 1.12, alternate ? '#b29387' : '#a8bbcf');
  add('tiles', roofBack, 0, ridgeY, -0.02, 1, 1, 1, alternate ? '#bea096' : '#b4c3ce');
  add('big', box, 0, ridgeY + 0.095, -0.02, 7.5, 0.16, 0.28, '#64717b');
  add('big', ridge, 0, ridgeY + 0.20, -0.02, 7.52, 0.16, 0.20, '#53606b');
}

// Actual openings through the outer wall reveal the splayed jambs and the
// depth of the sash. The rear of the room is visible from oblique views.
function upperRoom(add, height, front, color, kind, sill, head, aperture, frame) {
  const rear = -2.80, bottom = 3.10;
  const long = front - rear;
  const mid = (front + rear) / 2;
  const openingZ = -0.46;
  add('timber', box, 0, bottom + 0.09, mid, 6.97, 0.18, long, dark, 2.2);
  add(kind, box, 0, (bottom + height) / 2, rear, 6.97, height - bottom, 0.20, color, 2.3);
  add('timber', box, 0, height - 0.05, mid, 6.97, 0.10, long, '#765a43', 2.4);
  for (const s of [-1, 1]) {
    const x = s * 3.40;
    for (const [low, high] of [[bottom, sill], [head, height]]) {
      add(kind, box, x, (low + high) / 2, mid, 0.18, high - low, long, color, 2.3);
    }
    for (const [a, b] of [[rear, openingZ - aperture / 2], [openingZ + aperture / 2, front]]) {
      add(kind, box, x, (head + sill) / 2, (a + b) / 2, 0.18, head - sill, b - a, color, 2.3);
    }
    const glassY = (sill + head) / 2;
    add('windows', box, s * 3.29, glassY, openingZ, 0.025, head - sill, aperture, '#b8d5cf');
    for (const edge of [-1, 0, 1]) {
      add('big', box, x, glassY, openingZ + edge * aperture * 0.5, 0.16, head - sill, 0.07, frame);
    }
    for (const y of [sill, head]) add('big', box, x, y, openingZ, 0.24, 0.10, aperture + 0.15, frame);
  }
}

// A tea warehouse with a street-facing plaster gable, miniature tiled
// window hoods and paired heavy shutters on the store room upstairs.
const kuraRoof = [roofFront, roofBack].map((face) => face.clone().rotateY(Math.PI / 2));
const kuraGable = gable.clone().rotateY(Math.PI / 2);
const crossRidge = ridge.clone().rotateY(Math.PI / 2);
const smallHood = roofSurface(11, 1, 0.38, 0.56, 1.39, 1);
function teaWarehouse(add, height, alternate) {
  const chalk = alternate ? '#d9af75' : '#f0e5c7';
  const board = alternate ? '#664539' : '#434643';
  const slate = alternate ? '#605547' : '#495a5d';
  const face = 2.63, sill = 4.12, head = 5.06;
  upperRoom(add, height, face, chalk, 'plaster', 4.21, 4.96, 1.11, board);
  for (const [bottom, top] of [[3.10, sill], [head, height]]) {
    add('plaster', box, 0, (top + bottom) / 2, face, 6.98, top - bottom, 0.30, chalk, 2.25);
  }
  for (const [x, width] of [[0, 2.02], [-2.84, 1.30], [2.84, 1.30]]) {
    add('plaster', box, x, (sill + head) / 2, face, width, head - sill, 0.30, chalk, 2.25);
  }
  for (const x of [-1.60, 1.60]) {
    add('windows', box, x, (sill + head) / 2, 2.43, 1.17, head - sill, 0.03, '#a1beb8');
    add('big', box, x, sill - 0.03, 2.72, 1.42, 0.15, 0.50, '#aaa799');
    for (const side of [-1, 1]) {
      const closed = alternate && x > 0;
      const swung = x + side * (closed ? 0.286 : 0.86);
      add('timber', box, swung, 4.59, 2.84, 0.55, 1.06, 0.16, alternate ? '#965f42' : '#56605b', 1.8);
      for (const y of [4.27, 4.91]) add('small', box, swung - side * 0.06, y, 2.931, 0.47, 0.056, 0.04, '#2c3b38');
    }
    for (let slat = -2; slat <= 2; slat++) add('big', box, x + slat * 0.205, 4.59, 2.57, 0.055, 0.94, 0.084, board);
    add('timber', box, x, 5.17, 3.01, 2.66, 0.071, 0.55, board, 1.6, 0.32);
    add('tiles', smallHood, x, 5.28, 2.74, 0.97, 1, 1, alternate ? '#b69b83' : '#a2b3bc');
  }
  // Dark square tiles with thick lime joints protect the projecting plinth.
  add('big', box, 0, 3.70, 2.82, 6.94, 0.55, 0.11, '#4d5758');
  for (let i = -7; i <= 7; i++) {
    for (const slant of [-1, 1]) add('small', box, i * 0.45, 3.70, 2.884, 0.026, 0.61, 0.019, '#dad6bd', 0, 0, slant * 0.64);
  }
  const ridgeY = height + 1.53;
  for (const side of [-1, 1]) {
    const z = side > 0 ? 2.68 : -2.78;
    add(alternate ? 'timber' : 'plaster', kuraGable, 0, height - 0.005, z, 1.24, 1.57, 1, alternate ? '#82634c' : chalk, 2.2);
    for (const roofSide of [-1, 1]) {
      add('big', box, roofSide * 1.78, height + 0.72, z, 3.92, 0.17, 0.25, '#a4a69e', 0, 0, -roofSide * 0.41);
    }
    add('timber', box, side * 3.55, height - 0.02, -0.04, 0.20, 0.18, 5.98, board, 1.8);
    add('timber', box, side * 1.84, ridgeY - 0.79, -0.025, 4.01, 0.15, 6.35, board, 1.75, 0, -side * 0.409);
  }
  // The projecting seal is cast relief high on the plaster, below the ridge.
  add('big', tube, 0, height + 0.55, 2.71, 0.54, 0.07, 0.54, slate, 0, Math.PI / 2);
  for (const a of [-0.58, 0.58]) add('big', globe, Math.sign(a) * 0.064, height + 0.55, 2.758, 0.099, 0.26, 0.045, '#dadbc3', 0, 0, a);
  for (const roof of kuraRoof) add('tiles', roof, 0, ridgeY, -0.025, 1.14, 1.38, 0.86, alternate ? '#a28469' : '#94a1af');
  add('big', crossRidge, 0, ridgeY + 0.17, -0.025, 0.26, 0.23, 6.47, slate);
  return ridgeY + 0.29;
}

// Projecting timber lattice bays shelter the soba shop's living quarters.
function sobaTownhouse(add, skin, height, alternate) {
  const houseWood = alternate ? '#bc9571' : '#916b4c';
  const lattice = alternate ? '#c29c72' : '#a3784f';
  upperRoom(add, height, 2.65, houseWood, 'timber', 4.03, 5.52, 2.02, dark);
  add('timber', box, 0, 3.65, 2.65, 6.98, 1.10, 0.18, '#72503b', 2.0);
  add('timber', box, 0, (height + 5.52) / 2, 2.65, 6.98, height - 5.52, 0.18, '#72503b', 2.0);
  for (const x of [-2.28, 0, 2.28]) {
    add('japanSigns', skin.paper, x, 4.83, 2.41, 2.08, 1.55, 1, '#b28a5c');
    for (const s of [-1, 1]) add('timber', box, x + s * 1.09, 4.84, 2.79, 0.11, 1.60, 0.47, dark, 1.7);
    for (let i = -5; i <= 5; i++) add('timber', box, x + i * 0.186, 4.83, 3.045, 0.068, 1.50, 0.095, lattice, 1.9);
    for (const y of [4.09, 4.64, 5.55]) add('timber', box, x, y, 2.95, 2.28, 0.083, 0.33, dark, 1.75);
  }
  for (const s of [-1, 1]) {
    for (let i = -5; i <= 5; i++) add('timber', box, s * 3.54, 4.77, -0.46 + i * 0.186, 0.12, 1.42, 0.058, lattice, 1.9);
    for (const y of [3.71, 4.80, 5.60]) add('timber', box, s * 3.50, y, -0.03, 0.095, 0.090, 5.45, dark, 1.9);
  }
  if (alternate) {
    // A rolled reed blind shades the western bay above the dining room.
    add('big', ridge, -2.28, 5.50, 3.14, 2.07, 0.15, 0.15, '#c19e67');
    for (let i = 0; i < 13; i++) add('big', box, -2.28, 5.40 - i * 0.08, 3.15, 1.99, 0.059, 0.036, '#c2a678');
    for (const x of [-3.08, -1.48]) add('small', box, x, 4.94, 3.17, 0.019, 1.04, 0.016, '#655a47');
  }
  roofAndGables(add, height, alternate ? '#e5c49e' : '#cfb897', alternate);
  // Rain-darkened lower rafters are exposed under the deeper front pitch.
  add('timber', box, 0, height - 0.12, 3.11, 7.31, 0.13, 0.74, '#70503b', 2.1);
  for (let i = -5; i <= 5; i++) add('small', box, i * 0.66, height - 0.13, 3.01, 0.085, 0.13, 0.99, '#8a6344', 0, 0.32);
  add('big', tube, -2.17, height + 1.07, -1.42, 0.23, 1.21, 0.23, '#746d61');
  add('big', tube, -2.17, height + 1.67, -1.42, 0.37, 0.065, 0.37, '#605d53');
  return height + 1.71;
}

// Enamelled sheet-metal shop front in the early Showa tradition. A low
// standing-seam roof drains to the rear behind the stepped street parapet.
function sweetShop(add, height, alternate) {
  const enamel = alternate ? '#ac6455' : '#5c9085';
  const seam = alternate ? '#deaf84' : '#89ab95', bronze = '#474c46';
  const coping = alternate ? '#d7bc9a' : '#b8c2a8';
  upperRoom(add, height - 0.12, 2.53, alternate ? '#dcc09e' : '#e5cbaa', 'plaster', 4.10, 5.01, 1.87, bronze);
  const front = 2.65, sill = 3.89, head = 5.08;
  for (const [bottom, top] of [[3.10, sill], [head, height + 0.45]]) {
    add('big', box, 0, (bottom + top) / 2, front, 7.02, top - bottom, 0.29, enamel);
  }
  for (const s of [-1, 1]) add('big', box, s * 3.26, (sill + head) / 2, front, 0.50, head - sill, 0.29, enamel);
  // Warm interior blinds across the back leave the frames, glazing and
  // sill cheek visible in relief from the rider's shallow viewing angle.
  add('plaster', box, 0, 4.52, 1.04, 6.0, 1.42, 0.09, '#e3ceb0', 2.0);
  add('timber', box, 0.80, 4.16, 1.77, 3.92, 0.10, 0.59, '#977252', 1.7);
  for (const [i, color] of ['#bf7b69', '#e3bb80', '#b9c9ad'].entries()) {
    for (let tier = 0; tier < i + 1; tier++)
      add('big', box, 0.08 + i * 0.87, 4.27 + tier * 0.14, 1.78, 0.65, 0.11, 0.43, color);
  }
  for (const [i, tint] of ['#ad9c76', '#527974', '#9d8771', '#65594b'].entries()) {
    const px = (i - 1.5) * 1.50;
    add('windows', box, px, 4.50, 2.59, 1.46, 1.21, 0.025, '#b7eee5');
    add('big', box, px, 4.98, 2.28, 1.40, 0.20 + i * 0.11, 0.055, tint);
    add('big', box, px, 4.83, 2.73, 1.47, 0.052, 0.085, bronze);
    add('small', box, px, 4.45, 2.73, 0.04, 0.77, 0.085, '#909887');
  }
  for (let i = -2; i <= 2; i++) add('big', box, i * 1.50, 4.48, 2.74, 0.077, 1.24, 0.13, bronze);
  for (const y of [sill, head]) add('big', box, 0, y, 2.80, 6.14, 0.10, 0.20, '#d6cbb0');
  for (const s of [-1, 1]) {
    for (const y of [3.91, 4.81, 5.56]) add('small', box, s * 3.27, y, 2.815, 0.47, 0.025, 0.028, seam);
    add('big', box, s * 3.38, height + 0.02, -0.04, 0.24, 0.24, 5.91, '#6d7f72', 0, -0.057);
    add('big', box, s * 2.57, height + 0.55, 2.68, 1.83, 0.14, 0.38, coping);
  }
  add('big', box, 0, height + 0.48, 2.65, 3.55, 0.36, 0.30, enamel);
  add('big', box, 0, height + 0.67, 2.68, 3.65, 0.10, 0.42, coping);
  add('big', box, 0, height + 0.07, 2.82, 6.94, 0.08, 0.13, seam);
  if (alternate) {
    for (const x of [-0.38, 0, 0.38]) add('big', box, x, height + 0.30, 2.84, 0.21, 0.21, 0.065, '#e2c99a', 0, 0, Math.PI / 4);
  } else {
    for (const r of [0.61, 0.42]) add('big', tube, 0, height + 0.28, 2.83 + (0.61 - r) * 0.2, r, 0.06, r, r > 0.5 ? '#d4c896' : enamel, 0, Math.PI / 2);
  }
  add('big', box, 0, height - 0.06, -0.14, 7.09, 0.15, 5.75, alternate ? '#86735f' : '#75796b', 0, -0.057);
  for (let i = -5; i <= 5; i++) add('big', box, i * 0.61, height + 0.035, -0.14, 0.045, 0.055, 5.75, '#8b9082', 0, -0.057);
  return height + 0.72;
}

const loftCheeks = [-1, 1].map((side) => grid(1, 2, (u, v) => {
  const depths = [-2.80, -1.49, 1.18], tops = [0.09, 0.72, 0.073];
  const i = (side < 0 ? u : 1 - u) * 2;
  return [0, -0.04 + v * (tops[i] + 0.04), depths[i]];
}, (u, v) => [u * 1.8, v]));

// The dyer's drying loft opens onto a deep working balcony. Long swatches
// pass over bamboo poles; hands can reach them from behind the guardrail.
function dyeLoft(add, skin, height, alternate) {
  const wall = alternate ? '#cab58b' : '#e4d3ad', timber = alternate ? '#645246' : '#846144';
  upperRoom(add, height, 1.18, wall, 'plaster', 4.18, 5.49, 1.81, dark);
  for (const [i, s] of [-1, 1].entries()) {
    add('plaster', loftCheeks[i], s * 3.45, height, 0, 1, 1, 1, wall, 2.35);
    add('plaster', box, s * 2.86, (3.10 + height) / 2, 1.18, 1.25, height - 3.10, 0.16, wall, 2.4);
    add('timber', box, s * 2.27, 4.78, 1.29, 0.13, 2.73, 0.17, dark, 1.7);
    add('japanSigns', skin.paper, s * 1.55, 4.75, 1.09, 1.30, 2.33, 1, '#d8d1b3');
  }
  add('big', box, 0, height - 0.31, 1.18, 4.52, 0.62, 0.16, wall);
  add('timber', box, 0, 3.58, 2.12, 6.92, 0.25, 2.01, timber, 1.66);
  for (const s of [-1, 1]) {
    add('timber', box, s * 3.35, 4.67, 3.00, 0.17, 2.39, 0.17, dark, 1.8);
    add('timber', box, s * 3.35, 4.38, 2.14, 0.10, 0.10, 1.79, timber, 1.7);
    for (const z of [1.50, 2.02, 2.54]) add('small', box, s * 3.35, 4.00, z, 0.06, 0.72, 0.065, '#795c45');
  }
  for (const y of [3.78, 4.38]) add('timber', box, 0, y, 3.01, 6.80, 0.09, 0.11, dark, 1.85);
  for (let i = -8; i <= 8; i++) add('small', box, i * 0.38, 4.08, 3.01, 0.049, 0.62, 0.055, timber);
  for (const s of [-1, 1]) add('big', box, s * 3.28, 5.64, 2.28, 0.08, 0.11, 1.53, dark);
  add('big', ridge, 0, 5.68, 2.78, 6.71, 0.064, 0.065, '#b39b6a');
  const cloth = alternate ? [0, 3, 0] : [3, 0, 3, 2, 1];
  for (const [i, v] of cloth.entries()) {
    const x = (i - (cloth.length - 1) / 2) * (alternate ? 1.78 : 1.17) - 0.03;
    const length = alternate ? [1.33, 1.17, 1.40][i] : [1.16, 0.83, 0.99, 1.25, 0.86][i];
    const width = alternate ? 1.16 : 0.83;
    add('japanSigns', artwork[v].fabric, x, 5.67 - length / 2, 2.80, width, length, 0.75, '#f4ecd8');
    add('small', ridge, x, 5.687, 2.78, width + 0.01, 0.098, 0.096, paints[v].cloth);
  }
  const ridgeY = height + 0.76;
  // A shallow asymmetric roof reaches over the drying rack and drops to a
  // short pitch at the back. Its open sides are framed with diagonal rafters.
  roofDeck(add, 7.43, ridgeY, -1.49, 4.97, 1.20);
  roofDeck(add, 7.43, ridgeY, -1.49, -1.69, 0.82);
  add('tiles', roofFront, 0, ridgeY, -1.49, 1, 1.05, 1.54, alternate ? '#74869b' : '#91a5a9');
  add('tiles', roofBack, 0, ridgeY, -1.49, 1, 0.72, 0.53, alternate ? '#8b94a7' : '#a3b6b7');
  add('big', ridge, 0, ridgeY + 0.17, -1.49, 7.51, 0.20, 0.22, '#596867');
  for (const s of [-1, 1]) {
    add('timber', box, s * 3.46, ridgeY - 0.64, 1.02, 0.17, 0.17, 5.18, timber, 1.8, 0.23);
    add('timber', box, s * 3.46, ridgeY - 0.44, -2.37, 0.17, 0.14, 1.93, timber, 1.8, -0.43);
  }
  add('timber', box, 0, ridgeY - 1.15, 3.38, 7.41, 0.14, 0.19, dark, 1.8);
  return ridgeY + 0.28;
}

function merchantFront(add, skin, v) {
  const door = v % 2 ? -1.67 : 1.67;
  const display = -door;
  // The door is slid aside under the curtain. Both the counter and the
  // room behind it remain visible from a rider's oblique angle of approach.
  add('plaster', box, 0, 1.61, -1.32, 6.84, 3.04, 0.16, '#efcd9b', 2.2);
  add('timber', box, 0, 0.19, 0.49, 6.68, 0.07, 3.55, '#daba88', 2.0);
  add('timber', box, 0, 3.03, 0.5, 6.86, 0.13, 3.8, timber, 1.7);
  const stack = door + Math.sign(door) * 0.73;
  add('timber', box, stack, 1.42, 1.86, 0.78, 2.35, 0.09, dark, 1.6);
  add('japanSigns', skin.paper, stack, 1.43, 1.915, 0.69, 2.13, 1, '#e8d4af');
  for (const y of [0.46, 2.55]) add('timber', box, display, y, 2.49, 2.76, 0.09, 0.14, timber, 1.75);
  for (const edge of [-1, 1]) add('timber', box, display + edge * 1.4, 1.49, 2.50, 0.074, 2.22, 0.1, dark, 1.7);
  add('windows', box, display, 2.34, 2.51, 2.72, 0.35, 0.022, '#dfefdc');
  for (const x of [-3.42, 0, 3.42]) add('timber', box, x, 1.6, 2.56, 0.16, 3, 0.18, timber, 1.8);
  add('big', box, 0, 3.12, 2.58, 7.11, 0.2, 0.32, dark);
  add('big', box, door, 2.54, 2.83, 2.34, 0.047, 0.06, '#946e46');
  skin.curtain.forEach((fabric, i) => {
    add('japanSigns', fabric, door + (i - 1) * 0.72, 2.12, 2.88, 0.714, 0.82, 0.91, '#fffaf0');
  });
  add('timber', box, display, 2.84, 2.54, 2.79, 0.49, 0.12, dark, 2);
  add('japanSigns', skin.name, display, 2.84, 2.608, 2.71, 0.42, 1, '#fff6e8');
  return door;
}

function vendingMachine(add, x, z, enamel) {
  add('big', box, x, 1.13, z, 0.91, 1.88, 0.62, enamel);
  add('big', box, x - 0.07, 1.49, z + 0.33, 0.68, 0.86, 0.035, '#dae9df');
  const paint = ['#d24937', '#e3b52d', '#4b8cb4', '#468256', '#ece7d6'];
  for (let shelf = 0; shelf < 3; shelf += 1) {
    for (let item = 0; item < 5; item += 1) {
      add('small', tube, x - 0.32 + 0.12 * item, 1.22 + 0.25 * shelf, z + 0.355, 0.065, 0.13, 0.065, paint[(shelf + item) % paint.length]);
    }
    add('small', box, x - 0.07, 1.13 + 0.25 * shelf, z + 0.36, 0.63, 0.031, 0.04, '#7898a2');
  }
  add('big', box, x + 0.33, 1.33, z + 0.336, 0.12, 0.33, 0.035, '#34434b');
  add('big', box, x - 0.04, 0.47, z + 0.334, 0.55, 0.17, 0.028, '#353d44');
}

function teaCounter(add, x, skin) {
  function can(px, base, z, diameter, height, color) {
    add('japanSigns', skin.teaTin, px, base + height / 2, z, diameter, height, diameter, color);
    for (const y of [base + 0.015, base + height]) add('small', tube, px, y, z, diameter * 1.035, 0.032, diameter * 1.035, '#b49a65');
  }
  for (const [layer, y] of [1.01, 1.67].entries()) {
    for (let i = 0; i < 6; i += 1) {
      const color = ['#fff8cd', '#badcc5', '#edd2a6'][(i + layer) % 3];
      can(x + (i - 2.5) * 0.41, y, -0.75, 0.28 + 0.045 * (i % 2), 0.39 + 0.085 * ((i + layer) % 2), color);
    }
  }
  for (const [i, color] of ['#5b8974', '#d4b28d', '#a5734e'].entries()) {
    const px = x - 0.93 + i * 0.72;
    add('small', dish, px, 1.14, 1.68, 0.36, 0.31, 0.36, color);
    add('small', tube, px, 1.254, 1.68, 0.294, 0.012, 0.294, '#977a42');
    can(px + 0.15, 1.14, 1.28, 0.27, 0.47, '#efdda7');
  }
}

function sobaBar(add, x) {
  for (let i = -1; i <= 1; i += 1) {
    const px = x + i * 0.80;
    add('small', box, px, 1.155, 1.53, 0.64, 0.045, 0.45, '#773827');
    add('small', dish, px, 1.18, 1.53, 0.40, 0.34, 0.40, '#d9e6d9');
    add('small', tube, px, 1.30, 1.53, 0.325, 0.014, 0.325, '#91643a');
    for (const finger of [-1, 1]) add('small', box, px + 0.22, 1.205, 1.52 + finger * 0.014, 0.021, 0.016, 0.33, '#e1c59a');
    // Tall ceramic bowls nest behind the serving ledge.
    for (let n = 0; n < 3; n += 1) add('small', dish, px, 1.01 + n * 0.066, -0.74, 0.39, 0.34, 0.39, '#91aebf');
  }
  for (const off of [-0.74, 0.42]) {
    const px = x + off;
    add('big', tube, px, 0.69, 2.27, 0.41, 0.13, 0.41, '#b5734f');
    for (const s of [-1, 1]) add('small', box, px + s * 0.12, 0.41, 2.27, 0.075, 0.53, 0.19, '#6d4934');
  }
  add('small', tube, x - 0.63, 1.84, -0.73, 0.36, 0.32, 0.36, '#a8afaa');
  add('small', tube, x - 0.63, 2.015, -0.73, 0.38, 0.046, 0.38, '#babfb5');
}

function sweetsCase(add, x, skin) {
  const tones = ['#ecabb1', '#adc08a', '#f4deaa'];
  for (const edge of [-1, 1]) {
    add('windows', box, x + edge * 1.14, 1.39, 1.54, 0.018, 0.51, 0.60, '#c6ddd4');
    add('small', box, x + edge * 1.14, 1.39, 1.84, 0.033, 0.53, 0.033, '#ac8c63');
  }
  add('windows', box, x, 1.65, 1.55, 2.30, 0.018, 0.62, '#caddd3');
  add('windows', box, x, 1.39, 1.85, 2.30, 0.51, 0.018, '#caddd3');
  for (let tray = 0; tray < 3; tray += 1) {
    const px = x + (tray - 1) * 0.71;
    add('small', box, px, 1.165, 1.53, 0.65, 0.055, 0.47, '#8e4034');
    for (let item = 0; item < 6; item += 1) {
      add('small', globe, px + (item % 3 - 1) * 0.18, 1.255, 1.42 + Math.floor(item / 3) * 0.18, 0.14, 0.11, 0.14, tones[tray]);
    }
    for (let level = 0; level < 3; level += 1) {
      const y = 1.085 + level * 0.144;
      add('big', box, px, y, -0.74, 0.59, 0.134, 0.42, tones[tray]);
      add('japanSigns', skin.label, px, y, -0.524, 0.54, 0.105, 1, '#fff0d4');
    }
  }
}

function dyeCounter(add, x) {
  for (let i = 0; i < 5; i += 1) {
    const px = x + (i - 2) * 0.48;
    const swatch = artwork[i % artwork.length];
    add('japanSigns', swatch.fabric, px, 1.65, -0.25 + 0.075 * (i % 2), 0.46, 1.50 - 0.14 * (i % 2), 0.75, '#fff8ec');
    add('small', ridge, px, 2.40 - 0.07 * (i % 2), -0.26, 0.45, 0.15, 0.15, '#cfb99a');
    add('small', ridge, px, 1.27, 1.41, 0.40, 0.25, 0.25, paints[i % paints.length].cloth);
    add('japanSigns', swatch.fabric, px, 1.19, 1.55, 0.42, 0.28, 0.53, '#fff8e9');
  }
  add('big', ridge, x, 2.45, -0.26, 2.76, 0.06, 0.06, '#957749');
}

function retailInterior(add, x, v, skin) {
  const face = ['#886945', '#a9754d', '#905343', '#80654f'][v];
  add('timber', box, x, 0.65, 1.45, 2.70, 0.85, 0.66, face, 1.8);
  add('big', box, x, 1.09, 1.50, 2.84, 0.10, 0.82, '#be9367');
  add('timber', box, x, 0.53, -0.83, 2.92, 0.60, 0.62, '#96704e', 1.8);
  for (const level of [0.97, 1.63]) {
    add('big', box, x, level, -0.75, 2.86, 0.08, 0.54, '#b18b5f');
    add('shopLights', box, x, level - 0.052, -0.55, 2.61, 0.017, 0.047, '#ffcc84');
  }
  for (const side of [-1, 1]) add('timber', box, x + side * 1.42, 1.46, -0.83, 0.072, 1.38, 0.42, timber, 1.7);
  const menuX = v === 3 ? -x : x;
  add('japanSigns', skin.menu, menuX, 2.37, -1.210, 2.46, 0.83, 1, '#fff3d4');
  for (const px of [x - 0.69, x + 0.69]) {
    add('small', tube, px, 2.76, 1.15, 0.025, 0.45, 0.025, '#5e5144');
    add('small', ceramic, px, 2.51, 1.15, 0.30, 0.19, 0.30, '#a48158', 0, Math.PI);
    add('shopLights', tube, px, 2.42, 1.15, 0.24, 0.026, 0.24, '#ffe4aa');
  }
  const dress = [teaCounter, sobaBar, sweetsCase, dyeCounter][v];
  dress(add, x, skin);
}

function shopFittings(add, skin, tone, v, door, alternate) {
  const tileColor = alternate ? ['#aa957b', '#b69a88', '#a69a86', '#8899b0'][v] : '#aec0cc';
  add('tiles', shopEave, 0, 3.64, 2.32, 1, 1, 1, tileColor);
  add('timber', box, 0, 3.28, 3.60, 7.34, 0.12, 0.14, timber, 1.9);
  for (let i = -5; i <= 5; i += 1) add('small', box, i * 0.66, 3.38, 3.00, 0.076, 0.11, 1.37, '#8e694a', 0, 0.25);
  for (const side of [-1, 1]) {
    // A window wraps around the corner. A passing rider can see the
    // shelves through the return even before the front counter comes into view.
    add('timber', box, side * 3.44, 1.69, -1.41, 0.14, 3.31, 3.18, '#ba936c', 2.4);
    for (let plank = 0; plank < 13; plank += 1) {
      add('small', box, side * 3.52, 0.27 + plank * 0.23, -1.41, 0.033, 0.029, 3.18, '#88664c');
    }
    for (const y of [0.40, 2.88]) add('timber', box, side * 3.44, y, 1.46, 0.14, 0.60, 2.57, '#b48b69', 1.8);
    add('windows', box, side * 3.41, 1.63, 1.46, 0.022, 1.86, 2.52, '#c6d9cd');
    for (const z of [0.22, 1.05, 2.70]) add('small', box, side * 3.47, 1.63, z, 0.10, 1.91, 0.066, dark);
    add('timber', box, side * 3.55, 1.88, -0.91, 0.08, 1.4, 1.22, dark, 1.6);
    add('japanSigns', skin.poster[(side + 1) / 2], side * 3.599, 1.88, -0.91, 1, 1.28, 1.1, '#f7eacb');
  }
  const hanging = Math.sign(door) * 3.2;
  add('big', box, hanging, 4.42, 2.93, 0.07, 0.09, 1, '#53463a');
  add('big', box, hanging, 3.95, 3.26, 0.10, 1.03, 0.53, tone.cloth);
  for (const side of [-1, 1]) {
    add('japanSigns', skin.sign[(side + 1) / 2], hanging + side * 0.057, 3.95, 3.26, 1, 0.99, 0.49, '#fff4df');
  }
  for (const x of [-3.03, 0.12, 3.02]) paperLantern(add, x, 2.80, 3.43, x === 0.12 ? 0.47 : 0.36, tone.light);
  if (v === 1 || v === 3) {
    vendingMachine(add, -Math.sign(door) * 2.55, 2.94, v === 1 ? '#c13536' : '#25759c');
  } else {
    add('timber', box, -door, 0.65, 3.06, 2.44, 0.15, 0.56, timber, 1.7);
    for (const x of [-0.88, 0.88]) add('big', box, -door + x, 0.39, 3.06, 0.12, 0.50, 0.47, dark);
    for (let j = -2; j <= 2; j += 1) add('small', ceramic, -door + j * 0.35, 0.90, 3.06, 0.23, 0.36, 0.23, j % 2 ? '#447d73' : '#d99961');
  }
}

export function japanShop(batches, origin, variant) {
  const v = variant % paints.length;
  const alternate = variant >= paints.length;
  const add = buildingParts(batches, origin);
  const tone = paints[v], skin = artwork[v];
  add('walls', box, 0, -2.94, 0.27, 7.17, 5.90, 6.80, '#afaa97', 2.2);
  add('big', box, 0, 0.075, 0.27, 7.20, 0.15, 6.9, '#b9b1a0');
  const door = merchantFront(add, skin, v);
  retailInterior(add, -door, v, skin);
  let top;
  if (v === 0) top = teaWarehouse(add, tone.height, alternate);
  else if (v === 1) top = sobaTownhouse(add, skin, tone.height, alternate);
  else if (v === 2) top = sweetShop(add, tone.height, alternate);
  else top = dyeLoft(add, skin, tone.height, alternate);
  shopFittings(add, skin, tone, v, door, alternate);
  return top;
}
