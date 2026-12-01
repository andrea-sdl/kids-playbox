// Attached houses step down the coast road. The front and the exposed
// gable have deep window reveals; the first floor opens onto the balcony.
import { buildingParts } from './architecture.js';
import * as THREE from '../../vendor/three/three.min.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const pot = new THREE.CylinderGeometry(0.5, 0.35, 1, 14);
const iron = '#494a43';
const sill = '#c9bdab';
const palettes = [
  ['#eac0a2', '#546c5c'],
  ['#d3d9c8', '#536c75'],
  ['#e9dcb6', '#655548'],
  ['#cfa89a', '#54726e'],
  ['#ddd3b7', '#706c55'],
  ['#d4c3a9', '#485e59'],
];

export function terracePlots(x, z, variant, base) {
  return [-1, 1].map((side, index) => {
    const halfWidth = 2.85 + ((variant + index) % 3) * 0.15;
    const center = z + side * halfWidth;
    const floor = Math.max(base(center - halfWidth), base(center + halfWidth)) + 0.32;
    return { x: x + index * 0.85, z: center, halfWidth, front: 4.25, back: 3.2, floor, variant: variant + index, side };
  });
}

// Cloth pinned at the upper corners hangs in folds beneath the line.
function laundry() {
  const shape = new THREE.PlaneGeometry(1, 1, 14, 7);
  const position = shape.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i),
      y = position.getY(i),
      dip = 1 - 4 * x * x;
    position.setXYZ(
      i,
      x * (1 - 0.04 * (0.5 - y)),
      y - dip * (0.075 + (0.5 - y) * 0.025),
      dip * (0.055 + 0.035 * Math.cos(24 * x)) + (0.5 - y) * 0.04 * Math.sin(19 * x),
    );
  }
  shape.computeVertexNormals();
  return shape;
}
const cloth = laundry();

function shutter(add, x, mid, front, w, h, color) {
  add('big', box, x, mid, front, w, h, 0.068, color);
  for (let slat = 1; slat < 9; slat += 1) {
    add('small', box, x, mid - h / 2 + (slat * h) / 9, front + 0.044, w - 0.082, 0.041, 0.052, color, 0, -0.3);
  }
}

function windowBay(add, x, bottom, front, width, height, paint, shutters, curtains) {
  const mid = bottom + height / 2;
  add('big', box, x, mid, front - 0.31, width, height, 0.055, '#474840');
  if (curtains) {
    for (const sign of [-1, 1]) {
      add('small', cloth, x + sign * width * 0.33, mid, front - 0.25, width * 0.32, height * 0.95, 0.21, '#d4cdb9');
    }
  }
  add('windows', box, x, mid, front - 0.17, width, height, 0.026, '#b8c5bf');
  add('big', box, x, mid, front - 0.13, 0.052, height, 0.063, '#81796b');
  add('big', box, x, bottom + height * 0.74, front - 0.13, width, 0.05, 0.065, '#81796b');
  add('big', box, x, bottom - 0.04, front + 0.025, width + 0.18, 0.09, 0.53, sill);
  if (!shutters) return;
  for (const sign of [-1, 1]) shutter(add, x + sign * (width * 0.71), mid, front + 0.04, width * 0.39, height, paint);
}

function elevation(add, w, floors, front, paint, trim, street, variant) {
  const height = 2.75;
  const opening = street ? 1.24 : 0.94;
  const bays = street ? 2 : 1;
  for (let level = 0; level < floors; level += 1) {
    const y = level * height;
    const gap = street && level === 0;
    const bottom = gap ? 0.15 : level === 1 && street ? 0.2 : 0.8;
    const top = 2.24;
    add('plaster', box, 0, y + bottom / 2, front - 0.17, w, bottom, 0.34, paint, 2.4);
    add('plaster', box, 0, y + (top + height) / 2, front - 0.17, w, height - top, 0.34, paint, 2.4);
    const centers = bays === 2 ? [-w / 4, w / 4] : [0];
    let edge = -w / 2;
    for (const [i, x] of centers.entries()) {
      const left = x - opening / 2;
      add('plaster', box, (edge + left) / 2, y + (top + bottom) / 2, front - 0.17, left - edge, top - bottom, 0.34, paint, 2.4);
      edge = x + opening / 2;
      if (gap && i === 0) {
        add('big', box, x, y + 1.18, front - 0.29, opening, 2.12, 0.12, trim);
        for (const offset of [-0.26, 0.26]) {
          add('small', box, x + offset, y + 0.72, front - 0.2, 0.41, 0.8, 0.044, trim);
          add('windows', box, x + offset, y + 1.69, front - 0.2, 0.41, 0.55, 0.04, '#abb3a6');
        }
        add('small', tube, x + 0.42, y + 1.1, front - 0.15, 0.055, 0.16, 0.055, '#a99572');
      } else {
        windowBay(add, x, y + bottom, front, opening, top - bottom, trim, level > 0, (i + level + variant) % 3 !== 2);
      }
    }
    add('plaster', box, (w / 2 + edge) / 2, y + (top + bottom) / 2, front - 0.17, w / 2 - edge, top - bottom, 0.34, paint, 2.4);
  }
}

function balcony(add, width, front, variant) {
  const w = width - 0.45,
    rail = front + 1.02,
    y = 2.82;
  add('big', box, 0, y, front + 0.42, w, 0.16, 1.36, sill);
  for (const x of [-w / 2, w / 2]) {
    add('big', box, x, y + 0.98, front + 0.52, 0.046, 0.048, 1.05, iron);
    add('big', tube, x, y + 0.52, rail, 0.061, 0.99, 0.061, iron);
    add('big', box, x * 0.72, y - 0.29, front + 0.36, 0.13, 0.14, 0.96, '#9d9587', 0, -0.55);
  }
  for (const h of [0.19, 0.86, 0.99]) add('big', box, 0, y + h, rail, w, 0.042, 0.05, iron);
  const count = Math.ceil(w / 0.21);
  for (let i = 1; i < count; i += 1) {
    add('small', box, w * (i / count - 0.5), y + 0.51, rail, 0.024, 0.93, 0.029, iron);
  }
  if (variant % 2 === 0) {
    for (const side of [-1, 1]) {
      add('big', tube, side * w * 0.46, y + 1.09, rail - 0.12, 0.043, 1.95, 0.043, iron);
    }
    add('small', box, 0, y + 2.05, rail - 0.12, w * 0.92, 0.014, 0.014, '#a89a87');
    for (const [i, color] of ['#d7cdb5', '#93a5a1', '#c4b0a7'].entries()) {
      add('big', cloth, (i - 1) * 0.94, y + 1.65, rail - 0.12, 0.74, 0.8, 1, color);
    }
  } else {
    for (const x of [-w * 0.4, w * 0.32]) {
      add('big', pot, x, y + 0.3, rail - 0.29, 0.45, 0.44, 0.45, '#a06b50');
      add('small', pot, x, y + 0.57, rail - 0.29, 0.31, 0.16, 0.31, '#596143');
    }
  }
}

function roofDeck(add, width, height, variant, paint) {
  add('big', box, 0, height + 0.06, 0, width + 0.24, 0.17, 5.94, sill);
  for (const z of [-2.78, 2.78]) add('plaster', box, 0, height + 0.39, z, width, 0.62, 0.16, paint, 2.4);
  for (const x of [-width / 2 + 0.08, width / 2 - 0.08]) add('plaster', box, x, height + 0.39, 0, 0.16, 0.62, 5.5, paint, 2.4);
  const w = width * 0.64;
  for (const x of [-w / 2, w / 2]) {
    for (const z of [-2.12, 0.89]) add('big', box, x, height + 1.36, z, 0.12, 2.55, 0.12, '#746d59');
    add('big', box, x, height + 2.63, -0.62, 0.15, 0.16, 3.39, '#695b49');
  }
  for (let i = 0; i < 7; i += 1) add('big', box, 0, height + 2.75, -2.13 + i * 0.51, w + 0.46, 0.12, 0.18, '#817560');
  if (variant % 3 === 1) add('big', box, 0, height + 2.83, -0.88, w + 0.24, 0.037, 2.35, '#cfc8ad');
}

export function terraceHouse(batches, origin, lot) {
  const { variant, side, halfWidth } = lot,
    w = halfWidth * 2 - 0.035,
    depth = 5.7;
  const floors = 2 + Number(variant % 3 === 0);
  const h = floors * 2.75,
    [paint, trim] = palettes[variant % palettes.length];
  const add = buildingParts(batches, origin);
  add('walls', box, 0, -2.42, 0.25, w, 4.88, depth + 1.08, '#b9afa1', 2.6);
  add('big', box, 0, 0.07, 0.25, w + 0.1, 0.17, depth + 1.12, sill);
  // A dark inner volume is set back from the glazing on all street faces.
  add('big', box, 0, h / 2, 0, w - 0.87, h - 0.07, depth - 0.87, '#514f47');
  elevation(add, w, floors, depth / 2, paint, trim, true, variant);
  for (const sign of [-1, 1]) {
    const end = origin.clone().multiply(new THREE.Matrix4().makeRotationY((sign * Math.PI) / 2));
    elevation(buildingParts(batches, end), depth - 0.67, floors, w / 2, paint, trim, false, variant);
  }
  add('plaster', box, 0, h / 2, -depth / 2 + 0.17, w, h, 0.34, paint, 2.4);
  balcony(add, w, depth / 2, variant);
  if (variant % 2 === 0) {
    roofDeck(add, w, h, variant, paint);
  } else {
    const pitch = 0.3,
      slope = (depth / 2 + 0.25) / Math.cos(pitch);
    // Closed gables meet the tiled planes at the eaves.
    const triangle = new THREE.Shape();
    triangle.moveTo(-depth / 2, 0);
    triangle.lineTo(depth / 2, 0);
    triangle.lineTo(0, (Math.tan(pitch) * depth) / 2);
    triangle.closePath();
    const gable = new THREE.ExtrudeGeometry(triangle, { depth: w, bevelEnabled: false });
    gable.translate(0, 0, -w / 2);
    gable.rotateY(Math.PI / 2);
    add('plaster', gable, 0, h, 0, 1, 1, 1, paint, 2.4);
    gable.dispose();
    for (const sign of [-1, 1])
      add('tiles', box, 0, h + 0.48, (sign * (depth / 2 + 0.25)) / 2, w + 0.28, 0.15, slope, '#c99f85', 1.6, sign * pitch);
    add('small', box, 0, h + 1.01, 0, w + 0.31, 0.13, 0.17, '#9a7462');
    add('plaster', box, side * w * 0.28, h + 1.06, -0.74, 0.53, 1.58, 0.58, paint, 2.4);
    add('big', box, side * w * 0.28, h + 1.89, -0.74, 0.68, 0.13, 0.71, sill);
  }
  return h;
}
