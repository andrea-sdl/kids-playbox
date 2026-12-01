// Detached homes on elevated lots above the shopping street.
import * as THREE from '../../vendor/three/three.min.js';
import { buildingParts } from './architecture.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const pipe = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const fan = new THREE.CylinderGeometry(0.5, 0.5, 1, 18).rotateX(Math.PI / 2);
const planter = new THREE.CylinderGeometry(0.5, 0.37, 1, 10);
const leaves = new THREE.IcosahedronGeometry(0.5, 1);

const finishes = [
  { wall: '#e0cfac', trim: '#665345', roof: '#748389', panels: '#c4b799', sash: '#746355' },
  { wall: '#f3e7d2', trim: '#42504e', roof: '#4e6067', panels: '#6a746e', sash: '#46514e' },
  { wall: '#e5d7bb', trim: '#754b39', roof: '#958782', panels: '#a5b1a0', sash: '#685951' },
  { wall: '#e1d9c6', trim: '#534b46', roof: '#665851', panels: '#8e7667', sash: '#4f4946' },
];

// Sliding windows look into the room from an angle on the downhill run.
// The back wall sits behind the curtains so their parallax changes as
// the rider passes. Light stays warm in the room and cool on the glass.
function windowInterior(add, x, lo, width, height, face, paint) {
  const cy = lo + height / 2;
  const depth = 1.06, back = face - depth, half = width / 2;
  add('big', box, x, cy, back, width, height, 0.045, '#777466');
  for (const side of [-1, 1]) {
    add('big', box, x + side * half, cy, face - depth / 2, 0.035, height, depth, '#a0957c');
  }
  add('big', box, x, lo + height, face - depth / 2, width, 0.045, depth, '#797565');
  add('big', box, x, lo, face - depth / 2, width, 0.05, depth, '#ae9b7d');
  if (width < 1.1) {
    // Narrow service windows have slatted blinds.
    for (let i = 0; i < 7; i += 1) {
      add('small', box, x, lo + height * (0.32 + 0.095 * i), face - 0.23,
        width - 0.04, height * 0.064, 0.033, paint.panels, 0, 0.24);
    }
    return;
  }
  for (const side of [-1, 1]) {
    const curtain = new THREE.PlaneGeometry(1, 1, 14, 4);
    const pos = curtain.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const u = pos.getX(i) + 0.5;
      const v = pos.getY(i) + 0.5;
      const tucked = Math.sin(Math.PI * v) ** 2;
      const breadth = width * (0.27 - 0.095 * tucked + 0.027 * side * Math.cos(x));
      const edge = side === 1 ? 1 - u : u;
      const ripple = Math.cos(7 * Math.PI * u + 0.34 * v);
      pos.setXYZ(i, side * (half - 0.025 - edge * breadth),
        (v - 0.5) * height * 0.95 - (1 - v) * 0.015 * ripple, 0.042 * ripple - 0.035 * tucked);
    }
    curtain.computeVertexNormals();
    add('big', curtain, x, cy + 0.014, face - 0.31, 1, 1, 1, '#d4cbbb');
    curtain.dispose();
  }
  if (height > 1.5 || x < 0) return;
  // A low shelf breaks the light along the far wall of the living room.
  add('small', box, x, lo + 0.33, back + 0.19, width * 0.71, 0.048, 0.31, '#946f50');
  for (const [i, cover] of ['#596e6c', '#9c7362', '#8e8b6a', '#b69b79'].entries()) {
    const spine = 0.22 + 0.029 * (i % 3);
    add('small', box, x - half * 0.45 + 0.078 * i, lo + 0.355 + spine / 2,
      back + 0.22, 0.072, spine, 0.16, cover);
  }
}

function glazing(add, x, lo, width, height, face, paint, door) {
  const cy = lo + height / 2, rear = face - 0.25;
  if (door) {
    add('big', box, x, cy, rear, width, height, 0.052, paint.trim);
    for (let i = 0; i < 10; i += 1) {
      add('small', box, x + width * ((i + 0.5) / 10 - 0.5), cy, rear + 0.053, 0.039, height - 0.15, 0.052, '#b49670');
    }
    add('big', box, x + width * 0.36, cy - 0.08, rear + 0.10, 0.035, 0.30, 0.063, '#c2b6a2');
  } else {
    windowInterior(add, x, lo, width, height, face, paint);
    add('windows', box, x, cy, face - 0.105, width - 0.06, height - 0.08, 0.026, '#bed4d3');
  }
  for (const offset of [-0.5, 0, 0.5]) {
    add('big', box, x + width * offset, cy, face - 0.078, 0.055, height, 0.11, paint.sash);
  }
  for (const end of [0, 1]) {
    add('big', box, x, lo + height * end, face - 0.055, width + 0.09, 0.065, 0.19, paint.sash);
  }
  add('big', box, x, lo - 0.038, face + 0.016, width + 0.16, 0.075, 0.21, '#a29b88');
}

// The facade is built around each opening, leaving jambs and recesses on
// all four elevations, including the gable the rider sees on approach.
function elevation(add, width, depth, base, height, openings, paint) {
  const face = depth / 2, top = base + height;
  const panel = (left, right, low, high) => {
    if (right <= left || high <= low) return;
    add('plaster', box, (left + right) / 2, (low + high) / 2, face - 0.13,
      right - left, high - low, 0.26, paint.wall, 2.1);
  };
  let edge = -width / 2;
  for (const [x, w, sill, h, door] of openings) {
    const low = base + sill, left = x - w / 2, right = x + w / 2;
    panel(edge, left, base, top);
    panel(left, right, base, low);
    panel(left, right, low + h, top);
    glazing(add, x, low, w, h, face, paint, door);
    edge = right;
  }
  panel(edge, width / 2, base, top);
}

function storey(batches, origin, { width, depth, base, height, forward, upper, modern, paint }) {
  const floors = origin.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, forward));
  const add = buildingParts(batches, floors);
  add('big', box, 0, base + 0.06, 0, width - 0.10, 0.12, depth - 0.1, '#948a76');
  for (let side = 0; side < 4; side += 1) {
    const local = floors.clone().multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2));
    const front = side === 0;
    const span = side % 2 === 0 ? width : depth;
    const run = side % 2 === 0 ? depth : width;
    const face = buildingParts(batches, local);
    let openings;
    if (front && !upper) {
      openings = [[-span * 0.24, 1.35, 0.05, 2.08, true], [span * 0.20, span * 0.33, 0.73, 1.35]];
    } else if (front) {
      openings = [[-span * 0.24, 1.43, 0.83, 1.22], [span * 0.20, 2.18, 0.12, 2.04]];
    } else {
      const secondSill = modern ? 1.44 : 0.92;
      openings = [[-span * 0.21, span * 0.30, 0.89, 1.21], [span * 0.25, 0.88, secondSill, 0.67]];
    }
    elevation(face, span, run, base, height, openings, paint);
    if (!modern) {
      face('timber', box, 0, base + height - 0.12, run / 2 + 0.014, span, 0.14, 0.11, paint.trim, 1.7);
      face('timber', box, span / 2 - 0.08, base + height / 2, run / 2 + 0.02, 0.13, height, 0.10, paint.trim, 1.7);
    }
  }
}

function hipRoof(width, depth, rise, topFraction) {
  const p = [], uv = [], indices = [];
  const hw = width / 2, hd = depth / 2;
  const corners = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]];
  const ridge = Math.max(0.33, hw - hd);
  const rows = Math.ceil(12 * topFraction);
  const peak = [[-ridge, 0.035], [ridge, 0.035], [ridge, -0.035], [-ridge, -0.035]];
  for (let face = 0; face < 4; face += 1) {
    const next = (face + 1) % 4;
    const start = p.length / 3;
    const columns = Math.ceil((face % 2 ? depth : width) * 9);
    for (let row = 0; row <= rows; row += 1) {
      const t = (row / rows) * topFraction;
      for (let col = 0; col <= columns; col += 1) {
        const u = col / columns;
        const x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(corners[face][0], corners[next][0], u), THREE.MathUtils.lerp(peak[face][0], peak[next][0], u), t);
        const z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(corners[face][1], corners[next][1], u), THREE.MathUtils.lerp(peak[face][1], peak[next][1], u), t);
        const rib = Math.cos((face % 2 ? z : x) * 2 * Math.PI / 0.31);
        p.push(x, rise * t + 0.036 * Math.max(0, rib) + 0.018 * (row % 2), z);
        uv.push((face % 2 ? z : x) / 2.1, t * 1.7);
        if (!row || !col) continue;
        const d = start + row * (columns + 1) + col, b = d - columns - 1;
        indices.push(b - 1, b, d - 1, b, d, d - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function traditionalRoof(add, width, depth, z, y, rise, paint, topFraction = 1) {
  const geo = hipRoof(width, depth, rise, topFraction);
  add('tiles', geo, 0, y, z, 1, 1, 1, paint.roof);
  geo.dispose();
  add('big', box, 0, y - 0.085, z, width, 0.17, depth, '#584d3f');
  if (topFraction === 1) {
    add('big', pipe, 0, y + rise + 0.06, z, 0.17, Math.max(0.66, width - depth) + 0.1, 0.17, paint.roof, 0, 0, Math.PI / 2);
  }
}

// The contemporary roof rises towards one gable. Close the triangular
// ends beneath the folded sheet metal and carry its seams over the eaves.
function shedRoof(add, width, depth, z, y, rise, paint) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, rise);
  shape.closePath();
  const gable = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  add('plaster', gable, 0, y, z - depth / 2, 1, 1, 1, paint.wall, 1.9);
  gable.dispose();
  const slope = Math.atan2(rise, width), span = Math.hypot(width, rise) + 0.61;
  add('big', box, 0, y + rise / 2 + 0.04, z, span, 0.15, depth + 0.67, paint.roof, 0, 0, slope);
  const seams = Math.ceil(depth / 0.40);
  for (let i = 0; i <= seams; i += 1) {
    add('small', box, 0, y + rise / 2 + 0.135, z + (depth + 0.56) * (i / seams - 0.5), span, 0.055, 0.047, '#819398', 0, 0, slope);
  }
}

function balcony(add, face, base, x, width, modern, paint) {
  const nose = face + 1.04;
  add('big', box, x, base - 0.055, face + 0.47, width + 0.17, 0.22, 1.28, '#a29d91');
  for (const s of [-1, 1]) {
    add('big', box, x + s * width / 2, base + 0.5, face + 0.52, 0.11, 0.99, 1.13, paint.trim);
    add('big', box, x + s * width / 2, base + 1.05, face + 0.52, 0.105, 0.083, 1.18, '#7b817d');
  }
  if (modern) {
    add('plaster', box, x, base + 0.26, nose, width, 0.49, 0.14, paint.wall, 2.1);
    add('windows', box, x, base + 0.75, nose, width, 0.49, 0.04, '#90a9ac');
  } else {
    for (let i = 0; i <= 16; i += 1) add('big', box, x + width * (i / 16 - 0.5), base + 0.52, nose, 0.042, 0.99, 0.044, '#63574e');
  }
  for (const s of [-0.5, 0, 0.5]) add('big', box, x + width * s, base + 0.54, nose, 0.073, 1.06, 0.075, paint.trim);
  add('big', box, x, base + 1.06, nose, width + 0.10, 0.083, 0.108, '#727a77');
}

function compressor(add, x, y, z) {
  for (const dx of [-0.31, 0.31]) add('big', box, x + dx, y + 0.08, z, 0.09, 0.15, 0.47, '#656962');
  add('big', box, x, y + 0.43, z, 0.99, 0.59, 0.37, '#d7d2c2');
  add('big', fan, x - 0.13, y + 0.43, z + 0.196, 0.48, 0.48, 0.025, '#646a61');
  for (let blade = -3; blade <= 3; blade += 1) {
    const w = Math.sqrt(0.24 ** 2 - (0.057 * blade) ** 2) * 2;
    add('small', box, x - 0.13, y + 0.43 + 0.057 * blade, z + 0.22, w, 0.022, 0.031, '#b6baaa');
  }
  add('small', box, x + 0.32, y + 0.43, z + 0.201, 0.11, 0.41, 0.045, '#b3b5a9');
}

function aerial(add, x, y, z) {
  add('big', pipe, x, y + 0.65, z, 0.052, 1.63, 0.052, '#747972');
  add('big', box, x + 0.15, y + 1.39, z, 1.43, 0.046, 0.052, '#777d79');
  for (let i = 0; i < 6; i += 1) {
    add('small', box, x - 0.47 + i * 0.23, y + 1.445, z, 0.031, 0.029, 0.74 - i * 0.075, '#8e9390');
  }
}

function dryingRack(add, floor, streetFace, x, width) {
  const y = floor + 1.65, z = streetFace + 0.81;
  for (const side of [-1, 1]) {
    add('small', box, x + side * width * 0.43, y - 0.35, z - 0.03, 0.061, 0.76, 0.062, '#839092');
    add('small', box, x + side * width * 0.43, y - 0.04, z, 0.094, 0.086, 0.15, '#738285');
  }
  add('small', pipe, x, y, z, 0.039, width * 0.95, 0.039, '#9da9a7', 0, 0, Math.PI / 2);
  for (const [offset, color, length] of [[-0.23, '#e8e4d7', 0.65], [0.09, '#8eafbe', 0.51]]) {
    const towel = new THREE.PlaneGeometry(0.52, length, 8, 8);
    const verts = towel.attributes.position;
    for (let i = 0; i < verts.count; i += 1) {
      const u = verts.getX(i), down = 0.5 - verts.getY(i) / length;
      verts.setZ(i, 0.022 * Math.cos(u * 39 + down) + down * down * 0.054);
    }
    towel.computeVertexNormals();
    add('small', towel, x + width * offset, y - length / 2, z + 0.029, 1, 1, 1, color);
    towel.dispose();
  }
}

export function japaneseHouse(batches, origin, variant) {
  const paint = finishes[variant % finishes.length];
  const modern = variant % 2 === 1;
  const add = buildingParts(batches, origin);
  const w = modern ? 6.95 : 7.24, d = modern ? 5.85 : 5.65;
  const upperW = modern ? 6.77 : 5.63, upperD = modern ? 5.64 : 4.82, shift = modern ? 0.12 : -0.44;
  const base = 0.46, upper = 3.38, cap = 6.12;
  add('walls', box, 0, -1.84, 0.15, w + 0.68, 4.4, d + 0.76, '#acaa97', 2.15);
  add('big', box, 0, 0.35, 0.05, w + 0.72, 0.19, d + 0.82, '#c0bcb1');
  for (let i = 0; i < 3; i += 1) {
    const top = base - i * 0.145;
    add('big', box, -w * 0.24, top / 2, d / 2 + 0.33 + i * 0.22, 1.67, top, 0.38, '#bdb8a9');
  }
  storey(batches, origin, { width: w, depth: d, base, height: upper - base, forward: 0, upper: false, modern, paint });
  storey(batches, origin, { width: upperW, depth: upperD, base: upper, height: cap - upper, forward: shift, upper: true, modern, paint });
  if (modern) {
    add('big', box, 0, upper - 0.10, 0.03, w + 0.18, 0.23, d + 0.32, paint.trim);
    shedRoof(add, upperW, upperD, shift, cap, 1.18, paint);
    add('timber', box, -w * 0.24, base + 2.32, d / 2 + 0.39, 2.43, 0.13, 1.09, '#856f56', 1.9);
  } else {
    traditionalRoof(add, w + 0.86, d + 0.86, 0, upper - 0.45, 1.27, paint, 0.5);
    traditionalRoof(add, upperW + 0.97, upperD + 0.94, shift, cap, 1.43, paint);
    add('timber', box, 0, upper + 0.08, shift, upperW + 0.14, 0.18, upperD + 0.12, paint.trim, 1.4);
  }
  const upperFront = shift + upperD / 2;
  balcony(add, upperFront, upper + 0.13, upperW * 0.19, upperW * 0.54, modern, paint);
  if (variant === 1 || variant === 2) dryingRack(add, upper + 0.13, upperFront, upperW * 0.19, upperW * 0.54);
  const right = origin.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  const side = buildingParts(batches, right);
  compressor(side, -0.65, base + 0.04, w / 2 + 0.18);
  add('big', pipe, w / 2 + 0.06, 1.77, d / 2 - 0.13, 0.092, 2.78, 0.092, '#8e8d80');
  add('big', pipe, upperW / 2 + 0.07, 4.81, shift + upperD / 2 - 0.16, 0.085, 2.9, 0.085, '#8e8d80');
  const aerialY = modern ? 7.04 : 7.50;
  aerial(add, modern ? 1.62 : 0.31, aerialY, shift);
  // A pruned evergreen and the entry box anchor the entrance to the lot.
  const potX = -w * 0.42, potZ = d / 2 + 0.29;
  add('big', planter, potX, 0.66, potZ, 0.52, 0.42, 0.52, '#a87b61');
  for (const [dx, dy, dz, r] of [[0, 0.98, 0, 0.69], [0.09, 1.13, -0.02, 0.56], [-0.06, 1.26, 0.01, 0.42]]) {
    add('big', leaves, potX + dx, dy, potZ + dz, r, r * 0.7, r * 0.9, '#52674b');
  }
  add('big', box, -w * 0.24 - 0.89, 1.57, d / 2 + 0.09, 0.31, 0.28, 0.20, '#8b6555');
  return aerialY + 1.465;
}
