// Three narrowing timber halls, each sheltered by a separate tiled hip roof.
import * as THREE from '../../vendor/three/three.min.js';
import { buildingParts } from './architecture.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const column = new THREE.CylinderGeometry(0.5, 0.53, 1, 12);
const ridge = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true);
const red = '#bc3c23';
const lacquer = '#df4d28';
const wood = '#783820';
const plaster = '#f6e5cb';
const bronze = '#99845d';
const slate = '#465966';

function roofPoint(span, rise, top, across, t) {
  const radius = span + (top - span) * t;
  const corner = Math.abs(across) ** 3.8 * (1 - t) ** 1.8;
  const y = rise * (0.32 * t + 0.68 * t * t) + span * 0.13 * corner;
  return [across * radius, y, radius];
}

// Tile ends project over the fascia. Each course has a lap and the convex
// cover tiles run down the pitch, which keeps the ridges visible in profile.
function roofFace(span, rise, top, underside = false) {
  const positions = [], uvs = [], indices = [];
  const columns = underside ? 16 : Math.ceil(2 * span / 0.30) * 3;
  const courses = Math.ceil((span - top) / 0.34);
  const rows = underside ? 5 : courses * 2;
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    for (let col = 0; col <= columns; col += 1) {
      const across = (2 * col) / columns - 1;
      const [x, y, z] = roofPoint(span, rise, top, across, t);
      const rib = Math.max(0, Math.cos(x * 2 * Math.PI / 0.30)) ** 1.3;
      const surface = underside ? -0.17 : 0.044 * rib + (row % 2 === 0 ? 0.028 : 0);
      positions.push(x, y + surface, z);
      uvs.push(x / 2, z / 2);
      if (row && col) {
        const d = row * (columns + 1) + col, b = d - columns - 1;
        if (underside) indices.push(b - 1, d - 1, b, b, d - 1, d);
        else indices.push(b - 1, b, d - 1, b, d, d - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function rod(add, a, b, width, tint, round = false) {
  const delta = new THREE.Vector3().subVectors(b, a);
  const mid = a.clone().lerp(b, 0.5);
  const tilt = Math.atan2(delta.z, delta.y);
  const roll = -Math.atan2(delta.x, Math.hypot(delta.y, delta.z));
  add('big', round ? ridge : box, mid.x, mid.y, mid.z, width, delta.length() + 0.014, width, tint, 0, tilt, roll);
}

function eaves(add, y, span, rise, top, face, soffit) {
  add('big', face, 0, y, 0, 1, 1, 1, slate);
  const rim = (u, dz, dy) => {
    const [x, lift, z] = roofPoint(span, rise, top, u, 0);
    return new THREE.Vector3(x, y + lift + dy, z + dz);
  };
  for (let k = 0; k < 18; k += 1) {
    const left = 2 * k / 18 - 1, right = 2 * (k + 1) / 18 - 1;
    rod(add, rim(left, -0.07, -0.13), rim(right, -0.07, -0.13), 0.23, '#643b2c');
    rod(add, rim(left, 0.035, -0.01), rim(right, 0.035, -0.01), 0.09, '#7b8c87', true);
  }
  let lower = rim(1, 0, 0.13);
  for (let k = 1; k <= 8; k += 1) {
    const point = roofPoint(span, rise, top, 1, k / 8);
    const next = new THREE.Vector3(point[0], y + point[1] + 0.12, point[2]);
    rod(add, lower, next, 0.19, '#687879', true);
    lower = next;
  }
  // Soffit boards give the broad overhang a closed, shadowed underside.
  add('big', soffit, 0, y, 0, 1, 1, 1, wood);
  for (let k = -6; k <= 6; k += 1) {
    const u = k / 6.3;
    const a = rim(u, -0.14, -0.23);
    const p = roofPoint(span, rise, top, u, 0.38);
    rod(add, a, new THREE.Vector3(p[0], y + p[1] - 0.21, p[2]), 0.10, '#b26644');
  }
}

function bay(add, base, height, radius) {
  const front = radius + 0.07, across = radius * 2 / 3;
  for (const [i, offset] of [-1, 0, 1].entries()) {
    const x = offset * across;
    const panels = 0.78 * across;
    add('big', box, x, base + height * 0.46, front, panels, height * 0.76, 0.10, '#594236');
    for (const door of [-1, 1]) {
      const center = x + door * panels * 0.238;
      add('big', box, center, base + height * 0.48, front + 0.06, panels * 0.45, height * 0.67, 0.09, i === 1 ? '#864b32' : '#dbbb91');
      for (const side of [-1, 1]) {
        add('small', box, center + side * panels * 0.081, base + height * 0.53, front + 0.116,
          0.041, height * 0.53, 0.04, wood);
      }
      for (const h of [0.30, 0.47, 0.63, 0.77]) add('small', box, center, base + height * h, front + 0.116, panels * 0.45, 0.045, 0.04, wood);
    }
  }
  for (const offset of [-1, -1 / 3, 1 / 3, 1]) {
    const x = radius * offset;
    add('big', column, x, base + height / 2, radius + 0.15, 0.25, height, 0.25, lacquer);
    // Stacked bracket arms step out from each supporting pillar.
    for (let level = 0; level < 3; level += 1) {
      const z = radius + 0.25 + 0.19 * level;
      const y = base + height - 0.42 + level * 0.17;
      add('big', box, x, y, z, 0.42 + 0.21 * level, 0.15, 0.48, red);
      for (const end of [-1, 1]) {
        add('small', box, x + end * (0.14 + 0.1 * level), y + 0.1, z, 0.145, 0.105, 0.26, '#d7a47a');
      }
    }
  }
  add('big', box, 0, base + height * 0.85, radius + 0.16, radius * 2 + 0.28, 0.18, 0.17, red);
}

function veranda(add, y, radius, groundFloor) {
  const edge = radius + 0.61;
  add('timber', box, 0, y, edge - 0.35, 2 * edge + 0.06, 0.19, 0.78, '#bd7958', 1.1);
  // A break in the ground floor railing leaves access from the stairs.
  const width = groundFloor ? edge - 0.86 : 2 * edge;
  const segments = groundFloor ? [-0.5 * (edge + 0.86), 0.5 * (edge + 0.86)] : [0];
  for (const x of segments) {
    for (const h of [0.29, 0.68]) add('big', box, x, y + h, edge - 0.06, width, 0.09, 0.10, lacquer);
    const posts = Math.ceil(width / 0.77);
    for (let k = 0; k <= posts; k += 1) {
      add('small', box, x + width * (k / posts - 0.5), y + 0.37, edge - 0.06, 0.11, 0.73, 0.11, red);
    }
  }
}

export function pagoda(batches, origin) {
  const add = buildingParts(batches, origin);
  add('walls', box, 0, -2.0, 0, 7.64, 5.1, 7.64, '#bbb8a6', 2.8);
  add('big', box, 0, 0.57, 0, 7.82, 0.20, 7.82, '#a9aaa0');
  for (let step = 0; step < 4; step += 1) {
    const h = 0.17 * (4 - step);
    add('walls', box, 0, h / 2, 4.0 + step * 0.28, 2.02, h, 0.32, '#c6c5b6', 2);
  }
  const halls = [
    { base: 0.76, wall: 4.18, radius: 2.98, span: 4.77, rise: 2.46, top: 1.91 },
    { base: 6.34, wall: 3.05, radius: 2.17, span: 3.77, rise: 2.07, top: 1.34 },
    { base: 10.50, wall: 2.73, radius: 1.56, span: 2.97, rise: 2.37, top: 0.32 },
  ];
  for (const [level, hall] of halls.entries()) {
    const { base, wall, radius, span, rise, top } = hall;
    add('plaster', box, 0, base + wall / 2, 0, 2 * radius, wall, 2 * radius, plaster, 2.4);
    const face = roofFace(span, rise, top);
    const soffit = roofFace(span, rise, top, true);
    for (let side = 0; side < 4; side += 1) {
      const local = origin.clone().multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2));
      const place = buildingParts(batches, local);
      bay(place, base, wall, radius);
      veranda(place, base, radius, side === 0 && level === 0);
      eaves(place, base + wall, span, rise, top, face, soffit);
    }
    face.dispose();
    soffit.dispose();
  }
  // A stepped bronze finial rises above the square ridge cap.
  const spike = new THREE.ConeGeometry(0.5, 1, 16);
  add('big', box, 0, 15.64, 0, 0.83, 0.23, 0.83, '#637670');
  add('big', column, 0, 17.45, 0, 0.15, 3.57, 0.15, bronze);
  for (let i = 0; i < 9; i += 1) {
    const width = 0.93 - i * 0.063;
    add('big', spike, 0, 16.02 + i * 0.27, 0, width, 0.17, width, '#989069');
  }
  add('big', spike, 0, 19.16, 0, 0.28, 0.92, 0.28, '#b39b62');
  spike.dispose();
  return 19.62;
}
