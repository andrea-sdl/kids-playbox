// The grocer and bakery face the road. Openings in the masonry reveal
// counters behind the glazing and the tables under their canvas awnings.
import * as THREE from '../../vendor/three/three.min.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const round = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const produce = new THREE.SphereGeometry(0.5, 9, 6);
const trim = '#393d38';
const timber = '#a48258';

function shopSign(bakery) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bakery ? '#3d4d4d' : '#385048';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#bfa872';
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, 754, 82);
  ctx.fillStyle = '#ebe3ca';
  ctx.font = '44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bakery ? 'P A N I F I C I O' : 'M E R C A T O', 384, 49);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function coastalShop({ big, small, walls, tiles, windows }, near, origin, bakery, signs) {
  const width = bakery ? 8.6 : 9.8;
  const front = 2.7;
  const accent = bakery ? '#a84e33' : '#55705c';
  const plaster = bakery ? '#bcb09a' : '#b4baa6';
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    euler = new THREE.Euler();
  const pos = new THREE.Vector3(),
    scale = new THREE.Vector3();
  function add(batch, shape, x, y, z, w, h, d, color, tilt = 0, tile = 0) {
    rotation.setFromEuler(euler.set(tilt, 0, 0));
    matrix.compose(pos.set(x, y, z), rotation, scale.set(w, h, d)).premultiply(origin);
    batch.add(shape, matrix, color, 0, tile);
  }
  function panel(x, y, z, w, h, d, color) {
    add(big, box, x, y, z, w, h, d, color);
  }
  add(walls, box, 0, -2.61, 0, width + 0.2, 5.25, 5.8, '#b7b2a7', 0, 2.2);
  add(walls, box, 0, -2.61, front + 0.57, width + 0.23, 5.25, 1.63, '#b7b2a7', 0, 2.2);
  panel(0, 0.07, front + 0.6, width + 0.32, 0.14, 1.64, '#aea99c');
  for (const edge of [-1, 1]) {
    const x = edge * (width / 2 + 0.02);
    for (const post of [0.18, 1.3]) {
      add(small, round, x, 0.59, front + post, 0.045, 0.92, 0.045, trim);
    }
    panel(x, 1.05, front + 0.75, 0.052, 0.058, 1.2, trim);
  }
  panel(0, 0.07, 0.05, width + 0.27, 0.14, 5.85, '#aaa59a');
  panel(0, 1.66, -2.57, width, 3.3, 0.25, plaster);
  for (const edge of [-1, 1]) {
    panel(edge * (width / 2 - 0.13), 1.68, 0, 0.26, 3.36, 5.55, plaster);
    panel(edge * (width / 2 - 0.24), 1.66, front, 0.46, 3.32, 0.4, plaster);
  }
  // Set the stockroom wall behind the cases. Window recesses and the
  // open doorway keep changing shape as the viewing angle changes.
  panel(0, 1.47, front - 1.42, width - 0.42, 2.94, 0.13, '#736d5d');
  panel(0, 3.19, front - 0.05, width - 0.31, 0.42, 0.36, plaster);
  const opening = (width - 2.25) / 2;
  for (const edge of [-1, 1]) {
    const center = edge * (0.78 + opening / 2);
    panel(center, 0.33, front, opening, 0.44, 0.24, plaster);
    panel(center, 0.58, front + 0.045, opening + 0.08, 0.085, 0.33, '#827c71');
    add(windows, box, center, 1.78, front, opening, 2.32, 0.025, '#acb8ae');
    for (const end of [-1, 0, 1]) panel(center + end * (opening / 2), 1.78, front + 0.04, 0.067, 2.37, 0.075, trim);
    panel(center, 2.51, front + 0.04, opening, 0.061, 0.073, trim);
    panel(center, 0.71, front - 0.5, opening - 0.1, 1.15, 0.54, timber);
    panel(center, 1.32, front - 0.5, opening, 0.095, 0.68, '#bba984');
    for (let shelf = 0; shelf < 2; shelf += 1) {
      panel(center, 1.75 + shelf * 0.46, front - 1.14, opening, 0.045, 0.38, '#ad9977');
      for (let jar = 0; jar < 7; jar += 1) {
        const x = center + ((jar - 3) * opening) / 8;
        add(small, round, x, 1.92 + shelf * 0.46, front - 1.14, 0.13, 0.28, 0.13, jar % 3 ? '#805e3b' : '#a2916b');
      }
    }
  }
  panel(0, 1.3, front - 0.48, 1.36, 2.61, 0.1, trim);
  add(windows, box, 0, 1.59, front - 0.414, 1.15, 1.52, 0.026, '#889d9c');
  panel(0.48, 1.12, front - 0.37, 0.045, 0.34, 0.045, '#a5a798');
  const slope = 0.23;
  for (let i = 0; i < 25; i += 1) {
    const strip = (width + 0.28) / 25;
    const x = (i - 12) * strip;
    const cloth = i % 2 ? '#dfd6bf' : accent;
    add(big, box, x, 2.87, front + 0.72, strip + 0.003, 0.035, 1.69, cloth, slope);
    panel(x, 2.59, front + 1.53, strip + 0.003, 0.2, 0.034, cloth);
  }
  for (const edge of [-1, 1]) {
    add(big, box, edge * (width / 2 - 0.19), 2.37, front + 0.76, 0.043, 0.043, 1.62, '#5b605a', -0.44);
  }
  panel(0, 3.44, front + 0.03, width + 0.05, 0.55, 0.21, trim);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.68, 0.46), signs[bakery ? 1 : 0]);
  sign.position.set(0, 3.44, front + 0.143);
  sign.applyMatrix4(origin);
  near.add(sign);
  add(tiles, box, 0, 3.75, 0, width + 0.52, 0.24, 5.99, '#9b8c76', 0, 1.6);
  panel(0, 3.99, -1.23, width - 0.42, 0.36, 2.24, plaster);
  if (bakery) {
    // The oven flue rises above the workroom at the rear.
    add(walls, box, -2.7, 4.7, -1.3, 0.78, 1.85, 0.7, '#b88b71', 0, 1.4);
    panel(-2.7, 5.66, -1.3, 0.93, 0.15, 0.86, '#726960');
    add(big, round, -2.7, 5.94, -1.3, 0.38, 0.49, 0.38, '#837c72');
  } else {
    // An apartment over the grocer has recessed, shuttered windows.
    const upperFront = 2.02;
    panel(0, 5.35, -0.87, width - 0.24, 2.96, 3.98, '#c7bdab');
    panel(0, 4.19, 1.54, width - 0.24, 0.64, 1.0, plaster);
    panel(0, 6.52, 1.54, width - 0.24, 0.62, 1.0, plaster);
    for (const x of [-3.15, 0, 3.15]) {
      add(windows, box, x, 5.36, upperFront - 0.39, 1.22, 1.8, 0.03, '#a8b7b2');
      panel(x, 5.36, upperFront - 0.34, 0.046, 1.81, 0.06, trim);
      panel(x, 4.46, upperFront, 1.52, 0.12, 0.31, '#b3aea2');
      for (const side of [-1, 1]) {
        panel(x + side * 1.08, 5.36, upperFront - 0.2, 0.89, 1.7, 0.39, plaster);
        panel(x + side * 0.98, 5.36, upperFront + 0.05, 0.56, 1.7, 0.08, accent);
        for (let slat = 0; slat < 6; slat += 1) {
          add(small, box, x + side * 0.98, 4.68 + slat * 0.26, upperFront + 0.11, 0.49, 0.055, 0.065, '#445446');
        }
      }
    }
    for (const side of [-1, 1]) {
      const wallX = side * (width / 2 - 0.12);
      for (const z of [-1.62, 0.31]) {
        panel(wallX + side * 0.02, 5.36, z, 0.09, 1.55, 0.9, '#605e53');
        add(windows, box, wallX + side * 0.08, 5.36, z, 0.035, 1.37, 0.74, '#b9c9c3');
        panel(wallX + side * 0.1, 5.36, z, 0.06, 1.42, 0.036, trim);
        panel(wallX + side * 0.07, 4.56, z, 0.22, 0.1, 1.05, '#b6ad98');
      }
      const pipeX = side * (width / 2 + 0.05);
      add(small, round, pipeX, 1.9, -1.96, 0.1, 3.54, 0.1, '#8e7962');
      add(small, round, wallX + side * 0.07, 5.36, -1.96, 0.1, 2.9, 0.1, '#8e7962');
    }
    add(tiles, box, 0, 6.94, -0.38, width + 0.15, 0.23, 5.28, '#b4a089', 0, 1.8);
    panel(0, 7.08, -0.4, width - 0.23, 0.14, 4.99, '#948b7c');
  }
  // Produce crates or bread trays on a display stand under the awning.
  for (const edge of [-1, 1]) {
    const x = edge * (width / 2 - 1.63),
      z = front + 0.66;
    for (const leg of [-1, 1]) panel(x + leg * 0.79, 0.42, z, 0.105, 0.73, 0.49, timber);
    panel(x, 0.83, z, 1.86, 0.15, 0.59, '#725c42');
    for (let bin = 0; bin < 3; bin += 1) {
      const px = x + (bin - 1) * 0.6;
      for (const end of [-1, 1]) panel(px, 0.97, z + end * 0.25, 0.56, 0.15, 0.045, timber);
      for (let item = 0; item < 6; item += 1) {
        const fruit = ['#b76d36', '#87934f', '#9a4f3d'][bin];
        add(
          small,
          produce,
          px + ((item % 3) - 1) * 0.15,
          1.02,
          z + (Math.floor(item / 3) - 0.5) * 0.2,
          0.13,
          bakery ? 0.12 : 0.15,
          bakery ? 0.3 : 0.14,
          bakery ? '#b68c54' : fruit,
        );
      }
    }
  }
}

export function shopSigns() {
  return [false, true].map((bakery) => new THREE.MeshStandardMaterial({ map: shopSign(bakery), roughness: 0.7 }));
}
