import * as THREE from '../../vendor/three/three.min.js';
import { buildingParts } from './architecture.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const timber = '#aa967c';
const joinery = '#655344';
const snow = '#e9eff3';

function pitchedEnd() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0);
  shape.lineTo(0.5, 0);
  shape.lineTo(0, 1);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
}
const gable = pitchedEnd();

// A continuous slab with a rounded cornice. Its lower edge exposes the
// snow depth along the fascia and casts a broken shadow on the timber.
function roofSnow(width, depth, rise, side) {
  const geo = new THREE.BufferGeometry(),
    p = [],
    index = [];
  const profile = [
    [0, 0.12],
    [0, 0.31],
    [0.2, 0.32],
    [0.55, 0.29],
    [0.88, 0.31],
    [1, 0.28],
    [1.035, 0.18],
    [1.025, 0.06],
    [1, 0.02],
  ];
  const cols = profile.length;
  for (let i = 0; i <= 30; i += 1) {
    const z = depth * (i / 30 - 0.5);
    for (const [t, thick] of profile) {
      const wind = 0.065 * Math.sin(z * 1.47 + side * 0.9) + 0.034 * Math.sin(z * 3.18);
      const x = (t * width) / 2;
      p.push(side * (x + t ** 3 * wind), rise * (1 - t) + thick + (wind + 0.065) * t, z);
    }
    if (i === 0) continue;
    for (let j = 0; j < cols - 1; j += 1) {
      const a = (i - 1) * cols + j,
        b = a + cols;
      if (side > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // Close the two exposed sections over the gable ends.
  for (const end of [0, 30]) {
    const first = end * cols;
    const base = p.length / 3;
    for (let j = 0; j < cols; j += 1) p.push(...p.slice((first + j) * 3, (first + j) * 3 + 3));
    for (let j = 1; j < cols - 1; j += 1) {
      if ((end === 0) === side > 0) index.push(base, base + j, base + j + 1);
      else index.push(base, base + j + 1, base + j);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function skiProfile() {
  const geometry = new THREE.BufferGeometry(),
    p = [],
    indices = [];
  const sections = [
    [0, 0.047, 0.03],
    [0.045, 0.061, 0],
    [0.4, 0.055, 0],
    [0.82, 0.044, 0.015],
    [1.4, 0.058, 0],
    [1.63, 0.068, 0.025],
    [1.72, 0.057, 0.08],
    [1.78, 0.021, 0.12],
  ];
  for (const [y, w, z] of sections) p.push(-w, y, z, w, y, z, -w, y, z - 0.025, w, y, z - 0.025);
  for (let i = 0; i < sections.length - 1; i += 1) {
    const a = 4 * i,
      b = a + 4;
    indices.push(
      a,
      a + 1,
      b,
      b,
      a + 1,
      b + 1,
      a + 2,
      b + 2,
      a + 3,
      a + 3,
      b + 2,
      b + 3,
      a,
      b,
      a + 2,
      a + 2,
      b,
      b + 2,
      a + 1,
      a + 3,
      b + 1,
      b + 1,
      a + 3,
      b + 3,
    );
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const ski = skiProfile();

function skiRack(add, left, front) {
  for (const x of [left - 1.1, left + 1.1]) {
    add('big', box, x, 0.72, front, 0.105, 1.08, 0.11, joinery);
    add('big', box, x, 0.23, front, 0.15, 0.09, 0.68, joinery);
  }
  add('big', box, left, 1.12, front, 2.32, 0.11, 0.1, timber);
  for (let pair = 0; pair < 4; pair += 1) {
    const color = ['#a94937', '#658893', '#bd995a', '#547265'][pair];
    for (const offset of [-0.072, 0.072]) {
      const x = left - 0.8 + pair * 0.49 + offset,
        h = 0.93 + (pair % 3) * 0.065;
      add('small', ski, x, 0.19, front + 0.22, 0.9, h, 1, color, 0, -0.13);
      add('small', box, x, 0.9, front + 0.17, 0.09, 0.16, 0.09, '#444a49');
    }
  }
}

function window(add, x, y, front, w, h) {
  add('big', box, x, y, front - 0.31, w, h, 0.09, '#55574b');
  for (const off of [-0.32, 0.32]) add('small', box, x + w * off, y - 0.18, front - 0.25, 0.12, h * 0.72, 0.06, '#968c6c');
  add('windows', box, x, y, front - 0.11, w, h, 0.03, '#b4c7c8');
  for (const off of [-0.5, 0, 0.5]) add('big', box, x + w * off, y, front - 0.06, 0.081, h + 0.085, 0.115, joinery);
  for (const off of [-0.5, 0.22, 0.5]) add('big', box, x, y + h * off, front - 0.06, w, 0.085, 0.115, joinery);
  add('big', box, x, y - h / 2 - 0.08, front + 0.1, w + 0.28, 0.13, 0.44, timber);
  add('big', box, x, y - h / 2 + 0.01, front + 0.12, w + 0.32, 0.065, 0.44, snow);
}

export function alpineHut(batches, origin, patrol) {
  const w = patrol ? 6.7 : 9.3,
    depth = patrol ? 5.2 : 6.6;
  const front = depth / 2,
    h = patrol ? 3.12 : 3.65,
    edge = w / 2 + 0.64,
    pitch = patrol ? 0.52 : 0.37;
  const add = buildingParts(batches, origin);
  add('walls', box, 0, -2.36, 0.63, w + 0.79, 4.76, depth + 1.92, '#c1c6c5', 2.45);
  add('timber', box, 0, 0.1, 0.67, w + 0.92, 0.18, depth + 2.01, '#ab9a86', 1.45);
  // A cutout runs across the front wall for the windows and entry.
  const gapBottom = 0.92,
    gapTop = h - 0.64,
    inner = w - 0.66;
  add('timber', box, 0, h / 2, -front + 0.14, w, h, 0.28, timber, 1.7);
  for (const side of [-1, 1]) {
    add('timber', box, side * (w / 2 - 0.14), h / 2, 0, 0.28, h, depth, timber, 1.7);
    add('timber', box, side * (w / 2 - 0.16), h / 2, front, 0.34, h, 0.38, joinery, 1.4);
    for (let i = 0; i < Math.floor(h / 0.28); i += 1) {
      add('small', box, side * (w / 2 - 0.15), 0.17 + i * 0.28, front - 0.04, 0.42, 0.15, 0.64, timber);
    }
  }
  add('timber', box, 0, (gapTop + h) / 2, front, inner, h - gapTop, 0.32, timber, 1.7);
  const doorway = -w / 2 + 1.2,
    edgeOfDoor = doorway + 0.61,
    remaining = w / 2 - 0.33 - edgeOfDoor;
  add('timber', box, -w / 2 + 0.45, gapTop / 2, front, 0.32, gapTop, 0.32, timber, 1.7);
  add('timber', box, edgeOfDoor + remaining / 2, gapBottom / 2, front, remaining, gapBottom, 0.32, timber, 1.7);
  add('timber', box, doorway, 1.28, front - 0.19, 1.24, 2.52, 0.1, patrol ? '#783d31' : '#655745', 1.1);
  add('windows', box, doorway, 1.67, front - 0.113, 0.77, 0.69, 0.04, '#bac8c5');
  add('small', box, doorway + 0.43, 1.14, front - 0.06, 0.065, 0.19, 0.08, '#b6b5aa');
  const bay = remaining / 2;
  for (let i = 0; i < 2; i += 1) {
    const x = edgeOfDoor + bay * (i + 0.5);
    window(add, x, (gapBottom + gapTop) / 2, front + 0.04, bay - 0.19, gapTop - gapBottom);
    add('timber', box, x - bay / 2 + 0.055, (gapTop + gapBottom) / 2, front, 0.19, gapTop - gapBottom, 0.3, joinery, 1.4);
  }
  const rise = Math.tan(pitch) * edge;
  add('timber', gable, 0, h, -front, w, rise, depth, timber, 1.7);
  const roofDepth = depth + 1.55;
  for (const side of [-1, 1]) {
    add('timber', box, (side * edge) / 2, h + rise / 2, 0, edge / Math.cos(pitch), 0.23, roofDepth, '#97816c', 1.7, 0, -side * pitch);
    const cap = roofSnow(edge * 2, roofDepth + 0.12, rise, side);
    add('tiles', cap, 0, h + 0.1, 0, 1, 1, 1, snow, 2.4);
    cap.dispose();
    for (let i = -2; i <= 2; i += 1)
      add('big', box, side * (edge - 0.34), h - 0.07, (i * depth) / 5, 0.94, 0.16, 0.14, joinery, 0, 0, -side * pitch);
  }
  const rear = -depth * 0.26;
  add('walls', box, -w * 0.22, h + rise * 0.79, rear, 0.62, 1.62, 0.67, '#b0a599', 1.4);
  add('big', box, -w * 0.22, h + rise * 0.79 + 0.86, rear, 0.76, 0.13, 0.82, '#565e61');
  add('big', tube, -w * 0.22, h + rise * 0.79 + 1.13, rear, 0.27, 0.44, 0.27, '#828c8f');
  skiRack(add, w * 0.2, front + 0.85);
  // The workshop's crossed skis and the rescue hut's white cross can
  // be read from the trail without facing a billboard toward the camera.
  if (patrol) {
    add('big', box, 0, h + rise * 0.34, front + 0.075, 1.03, 1.03, 0.115, '#556958');
    add('small', box, 0, h + rise * 0.34, front + 0.15, 0.23, 0.69, 0.07, snow);
    add('small', box, 0, h + rise * 0.34, front + 0.16, 0.69, 0.23, 0.07, snow);
  } else {
    for (const side of [-1, 1]) add('big', ski, -side * 0.54, h + 0.23, front + 0.17, 1.22, 0.84, 1, '#decbb0', 0, 0, -side * 0.7);
  }
  return { entry: [doorway, 0.2, front + 1.51], height: h + rise };
}
