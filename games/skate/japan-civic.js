// Two working buildings along the shopping street. Their entrances are on
// the same level veranda as their neighbors; +z is the public frontage.
import * as THREE from '../../vendor/three/three.min.js';
import { buildingParts } from './architecture.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateZ(Math.PI / 2);
const tire = new THREE.TorusGeometry(0.467, 0.033, 8, 32);
const rim = new THREE.TorusGeometry(0.485, 0.015, 6, 32);
const signRim = rim.clone().rotateY(Math.PI / 2);
const gear = new THREE.CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2);
const frame = '#4d5554', cream = '#f1e8d2', red = '#d94234';
const silver = '#bec5be', rubber = '#302e32';

function shaft(add, part, a, b, diameter, color) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  add(part, tube, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
    diameter, Math.hypot(x, y, z), diameter, color, 0, Math.atan2(z, y), -Math.atan2(x, Math.hypot(y, z)));
}

function veranda(add) {
  add('walls', box, 0, -2.94, 0.27, 7.17, 5.90, 6.80, '#ada798', 2.2);
  add('big', box, 0, 0.075, 0.27, 7.20, 0.15, 6.90, '#c9c1b2');
}

// A clear pane sits behind the metal sash. Each bay can look into the
// interior or show closed blinds, depending on the room behind it.
function sash(add, x, y, z, width, height, divisions, blinds = false) {
  if (blinds) add('big', box, x, y, z - 0.017, width, height, 0.022, '#657d7e');
  add('windows', box, x, y, z, width, height, 0.025, '#b8d7dc');
  for (const edge of [-1, 1]) add('big', box, x, y + edge * height / 2, z + 0.029, width + 0.055, 0.06, 0.082, frame);
  for (let i = 0; i <= divisions; i += 1) {
    add('big', box, x + width * (i / divisions - 0.5), y, z + 0.031, 0.045, height, 0.082, frame);
  }
  if (blinds) {
    for (let i = 1; i < 8; i += 1) {
      add('small', box, x, y + height * (i / 9 - 0.48), z - 0.009, width - 0.05, 0.033, 0.018, '#d3cebc', 0, -0.25);
    }
  }
}

function postalMark(add, x, y, z, size, tint) {
  for (const row of [0.24, 0.025]) {
    add('big', box, x, y + row * size, z, size * 0.70, size * 0.107, size * 0.055, tint);
  }
  add('big', box, x, y - 0.17 * size, z, size * 0.12, size * 0.34, size * 0.055, tint);
}

function postbox(add) {
  const x = 2.51, z = 3.18;
  add('big', box, x, 0.22, z, 0.56, 0.14, 0.40, '#7b7f7b');
  add('big', box, x, 0.60, z, 0.26, 0.73, 0.27, '#ab3731');
  add('big', box, x, 1.20, z, 0.82, 0.81, 0.48, red);
  add('big', box, x, 1.616, z, 0.85, 0.05, 0.51, '#c93932');
  for (const side of [-1, 1]) {
    const center = x + side * 0.198;
    add('big', box, center, 1.487, z + 0.248, 0.307, 0.09, 0.022, '#433c39');
    add('small', box, center, 1.54, z + 0.271, 0.34, 0.033, 0.077, '#ac342c', 0, -0.12);
    add('small', box, center, 1.40, z + 0.244, 0.23, 0.048, 0.011, '#ece7d7');
  }
  postalMark(add, x, 1.10, z + 0.246, 0.39, '#fff0d6');
  add('small', box, x, 0.86, z + 0.243, 0.63, 0.017, 0.010, '#a1332c');
}

function postInterior(add) {
  add('plaster', box, 0, 1.73, -2.48, 6.85, 3.17, 0.24, cream, 2.2);
  add('big', box, 0.61, 0.77, -0.56, 4.77, 1.21, 0.76, '#cec6ad');
  add('timber', box, 0.61, 1.40, -0.51, 4.91, 0.10, 0.93, '#a78258', 1.4);
  for (const x of [-0.46, 1.53]) {
    add('windows', box, x, 1.99, -0.52, 1.91, 1.16, 0.025, '#c5d5d5');
    add('big', box, x + 0.92, 1.99, -0.52, 0.051, 1.19, 0.061, frame);
    add('small', box, x - 0.31, 1.47, -0.20, 0.34, 0.033, 0.21, '#43494b');
  }
  // Bank of small collection lockers behind the counter.
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const x = -0.89 + 0.576 * col, y = 1.23 + row * 0.43;
      add('small', box, x, y, -2.28, 0.56, 0.412, 0.14, '#b8beb2');
      add('small', box, x - 0.17, y + 0.09, -2.203, 0.12, 0.042, 0.012, '#6d756e');
    }
  }
}

function postOffice(add, batches, origin) {
  veranda(add);
  postInterior(add);
  // A low brick plinth and projecting flat roof surround a two-storey
  // plaster office. The street corner is glazed around the entrance.
  add('plaster', box, 0, 4.78, -0.17, 6.96, 2.87, 5.71, cream, 2.6);
  add('big', box, 0, 6.28, -0.16, 7.25, 0.19, 5.99, '#777c72');
  for (const z of [-2.99, 2.67]) add('plaster', box, 0, 6.52, z, 7.05, 0.36, 0.14, cream, 2.3);
  for (const x of [-3.44, 3.44]) add('plaster', box, x, 6.52, -0.16, 0.16, 0.36, 5.76, cream, 2.3);
  for (const [x, width] of [[-1.83, 2.45], [1.32, 2.64]]) {
    sash(add, x, 4.79, 2.711, width, 1.39, 3, true);
    add('big', box, x, 4.05, 2.78, width + 0.21, 0.11, 0.31, '#a6a99b');
  }
  add('big', box, 0, 3.23, 0.16, 7.15, 0.28, 6.25, '#b7bbaa');
  add('big', box, -0.02, 3.23, 3.12, 7.16, 0.144, 0.78, red);
  for (const x of [-3.38, -0.80, 3.39]) add('plaster', box, x, 1.65, 2.65, 0.18, 3.0, 0.32, '#dacbb4', 2.0);
  add('big', box, 1.29, 0.57, 2.61, 4.07, 0.84, 0.30, '#a46750');
  sash(add, 1.28, 1.95, 2.67, 3.99, 1.80, 3);
  sash(add, -2.11, 1.49, 2.08, 2.25, 2.68, 2);
  for (const x of [-2.22, -2.02]) add('small', box, x, 1.30, 2.146, 0.023, 0.38, 0.045, silver);
  for (const side of [-1, 1]) {
    const facing = origin.clone().multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2));
    const edge = buildingParts(batches, facing);
    edge('plaster', box, side * 0.65, 1.64, 3.36, 4.11, 2.98, 0.20, cream, 2.2);
    edge('big', box, 0, 0.61, 3.39, 5.49, 0.9, 0.18, '#ad7257');
    sash(edge, -side * 1.75, 1.93, 3.42, 1.52, 1.63, 2, true);
    sash(edge, 0.63, 4.78, 3.51, 2.18, 1.23, 2, true);
    // Blade sign faces each direction of travel.
    edge('big', box, -side * 2.87, 4.35, 3.54, 0.80, 1.02, 0.08, '#ebeadb');
    postalMark(edge, -side * 2.87, 4.38, 3.588, 0.85, red);
  }
  add('big', box, -2.08, 3.65, 2.81, 2.25, 0.59, 0.18, '#f4ecda');
  postalMark(add, -2.08, 3.65, 2.918, 0.7, red);
  postbox(add);
}

function spokedWheel(add, x, y, z, diameter) {
  add('big', tire, x, y, z, diameter, diameter, diameter, rubber);
  add('big', rim, x, y, z + 0.004, diameter * 0.91, diameter * 0.91, diameter * 0.91, silver);
  for (let i = 0; i < 8; i += 1) {
    const t = i * Math.PI / 8, dx = Math.cos(t) * diameter * 0.44, dy = Math.sin(t) * diameter * 0.44;
    shaft(add, 'small', [x - dx, y - dy, z], [x + dx, y + dy, z], 0.004, silver);
  }
}

function repairStand(add) {
  const x = 0.90, z = 1.53;
  // A city bicycle is clamped by the seatpost with its front wheel removed.
  add('big', box, x, 0.232, z, 0.80, 0.12, 0.55, '#575c56');
  add('big', tube, x - 0.13, 0.96, z - 0.22, 0.068, 1.45, 0.068, '#376c77');
  shaft(add, 'big', [x - 0.13, 1.56, z - 0.22], [x - 0.19, 1.67, z], 0.048, frame);
  spokedWheel(add, x - 0.53, 1.19, z, 0.67);
  const pedal = [x - 0.025, 1.11, z], seat = [x - 0.20, 1.68, z], head = [x + 0.29, 1.66, z];
  const rear = [x - 0.53, 1.19, z], fork = [x + 0.52, 1.17, z];
  for (const [a, b] of [[rear, pedal], [rear, seat], [pedal, seat], [pedal, head], [seat, head], [head, fork]]) {
    shaft(add, 'big', a, b, 0.034, '#3c8288');
  }
  shaft(add, 'big', seat, [x - 0.23, 1.77, z], 0.025, silver);
  add('big', box, x - 0.20, 1.79, z, 0.23, 0.057, 0.11, '#53463e');
  shaft(add, 'big', head, [x + 0.27, 1.78, z], 0.028, silver);
  shaft(add, 'big', [x + 0.27, 1.78, z - 0.22], [x + 0.27, 1.78, z + 0.22], 0.018, silver);
  add('small', gear, x - 0.025, 1.11, z + 0.04, 0.146, 0.146, 0.033, silver);
  spokedWheel(add, x + 1.15, 0.495, z + 0.47, 0.69);
}

function repairBench(add) {
  add('timber', box, 0.15, 1.11, -1.49, 4.94, 0.12, 1.05, '#aa7954', 1.6);
  for (const x of [-2, 1.44]) add('big', box, x, 0.63, -1.49, 0.71, 0.84, 0.82, '#617b7d');
  add('big', box, -0.04, 2.05, -2.18, 3.68, 1.57, 0.14, '#a18061');
  for (let i = 0; i < 7; i += 1) {
    const x = -1.38 + i * 0.41, y = 2.12 + (i % 3) * 0.13;
    shaft(add, 'small', [x, y, -2.05], [x - 0.04, y - 0.30, -2.05], 0.030, silver);
    for (const side of [-1, 1]) {
      shaft(add, 'small', [x, y, -2.05], [x + side * 0.045, y + 0.08, -2.05], 0.027, silver);
    }
  }
  for (const x of [-2.9, 2.96]) {
    for (const side of [-1, 1]) add('big', box, x + side * 0.34, 1.40, -0.31, 0.048, 2.42, 0.62, frame);
    for (let row = 0; row < 4; row += 1) {
      const y = 0.35 + row * 0.57;
      add('big', box, x, y, -0.31, 0.75, 0.045, 0.65, '#999e91');
      const finishes = ['#759799', '#a48059', '#b6ad91'];
      for (let j = 0; j < 3; j += 1) {
        add('small', tube, x + (j - 1) * 0.20, y + 0.166, -0.20, 0.15, 0.28, 0.15, finishes[(row + j) % 3]);
      }
    }
  }
  repairStand(add);
}

function bicycleWorkshop(add) {
  veranda(add);
  const enamel = '#537e80', sheet = '#a4ada3';
  // The upper dwelling and its single-slope metal roof are set back from
  // the workshop. The overhanging canopy shades the open roller shutter.
  add('plaster', box, 0, 1.71, -2.54, 6.90, 3.11, 0.20, '#dfcfad', 2.2);
  for (const x of [-3.4, 3.4]) {
    add('plaster', box, x, 1.70, -0.68, 0.20, 3.08, 4.07, '#d8d1b3', 2.3);
    add('big', box, x, 0.49, 1.79, 0.18, 0.69, 1.64, enamel);
    add('big', box, x, 1.81, 2.53, 0.21, 3.35, 0.22, enamel);
  }
  add('big', box, 0, 3.31, -0.14, 7.06, 0.25, 5.51, enamel);
  add('plaster', box, -0.55, 4.63, -0.78, 5.77, 2.42, 4.32, '#e3d7b6', 2.4);
  add('plaster', box, -0.55, 5.735, -0.78, 5.75, 0.36, 4.30, '#e3d7b6', 2.4, 0, 0.064);
  sash(add, -0.43, 4.73, 1.414, 4.05, 1.31, 5, true);
  add('big', box, -0.55, 5.99, -0.78, 6.17, 0.18, 4.77, sheet, 0, 0, 0.064);
  for (let i = -7; i <= 7; i += 1) {
    const x = -0.55 + i * 0.405;
    add('small', box, x, 6.105 + (x + 0.55) * 0.064, -0.78, 0.037, 0.062, 4.71, '#748581');
  }
  for (const x of [-3.19, 3.17]) add('big', box, x, 1.75, 2.48, 0.11, 3.18, 0.18, '#747f78');
  add('big', drum, 0, 3.10, 2.44, 6.42, 0.37, 0.37, '#9ba29a');
  for (let row = 0; row < 4; row += 1) {
    add('big', box, 0, 2.88 + 0.075 * row, 2.59, 6.32, 0.071, 0.06, row % 2 ? '#9ea6a1' : '#c1c5b7');
  }
  add('big', box, 0, 3.61, 2.69, 7.16, 0.12, 1.52, '#cca44e', 0, 0.11);
  add('big', box, 0, 3.49, 3.42, 7.18, 0.20, 0.09, '#c99840');
  // A simple projecting wheel sign is legible from either direction.
  add('big', box, -2.53, 4.31, 2.62, 0.10, 0.09, 1.47, enamel);
  add('big', box, -2.53, 3.92, 3.14, 0.10, 0.74, 0.93, '#e7d4a3');
  for (const side of [-1, 1]) {
    add('big', signRim, -2.53 + side * 0.061, 3.93, 3.14, 0.49, 0.49, 0.49, enamel);
    for (let i = 0; i < 3; i += 1) {
      const angle = i * Math.PI / 3;
      const dy = 0.23 * Math.cos(angle), dz = 0.23 * Math.sin(angle), x = -2.53 + side * 0.063;
      shaft(add, 'small', [x, 3.93 - dy, 3.14 - dz], [x, 3.93 + dy, 3.14 + dz], 0.022, enamel);
    }
  }
  repairBench(add);
}

export function civicShop(batches, origin, tenant) {
  const add = buildingParts(batches, origin);
  if (tenant === 'post') postOffice(add, batches, origin);
  else bicycleWorkshop(add);
}
