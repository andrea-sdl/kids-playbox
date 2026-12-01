import * as THREE from '../../vendor/three/three.min.js';

// Painted shop fascia and hanging signs share one atlas and material.
const shops = [
  ['VELO', 'CYCLES', '#174c4b', '#e3ead3'],
  ['LUNA', 'CAFFÈ', '#753b35', '#f3e5c4'],
  ['SIDE B', 'RECORDS', '#323d55', '#d2ccad'],
];
export function shopLettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  shops.forEach(([name, trade, background, ink], i) => {
    const y = i * 128;
    ctx.fillStyle = background;
    ctx.fillRect(0, y, 1024, 128);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(7, y + 7, 1010, 114);
    ctx.fillStyle = ink;
    ctx.font = 'bold 76px system-ui, sans-serif';
    ctx.fillText(name, 452, y + 63);
    ctx.font = '500 29px system-ui, sans-serif';
    ctx.fillText(trade, 744, y + 65);
    ctx.fillRect(638, y + 39, 2, 50);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(173, y + 64, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText(name[0], 173, y + 65);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function shopFascia(batch, plane, matrix, kind) {
  batch.add(plane, matrix, '#ffffff', { uv: (i, u, v) => [u * 0.996 + 0.002, 1 - (kind + 1 - v * 0.97 - 0.015) / 4] });
}

// Display objects occupy actual space between the shop wall and the glass.
// Local x points out of the window, z follows the pavement.
const rim = new THREE.TorusGeometry(1, 0.065, 6, 24);
rim.rotateY(Math.PI / 2);
const dish = new THREE.CylinderGeometry(0.5, 0.45, 1, 16);
const disc = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
disc.rotateZ(Math.PI / 2);

export function windowDisplay(kind, span, along, frame, solid, lit, box) {
  function item(batch, geometry, out, up, z, width, tall, depth, color) {
    batch.add(geometry, frame(out, up, along + z, width, tall, depth), color, { shade: true });
  }
  if (kind === 0) {
    // A display bicycle on a raised plinth. Build the frame from its joints.
    item(solid, box, 0.71, 0.65, 0, 0.70, 0.35, span * 0.79, '#967f68');
    const axle = 1.49, r = 0.47;
    const tube = (y1, z1, y2, z2, color, thick) => {
      const matrix = frame(0.73, (y1 + y2) / 2, along + (z1 + z2) / 2, 1, 1, 1);
      const tilt = new THREE.Matrix4().makeRotationX(Math.atan2(z2 - z1, y2 - y1));
      matrix.multiply(tilt).scale(new THREE.Vector3(thick, Math.hypot(y2 - y1, z2 - z1), thick));
      matrix.multiply(new THREE.Matrix4().makeTranslation(0, -0.5, 0));
      solid.add(box, matrix, color);
    };
    for (const z of [-0.76, 0.76]) {
      item(solid, rim, 0.73, axle, z, 0.65, r, r, '#3a4242');
      item(lit, rim, 0.73, axle, z, 0.27, r - 0.04, r - 0.04, '#9ca5a1');
    }
    const paint = '#c67453';
    tube(axle, -0.76, 1.40, -0.07, paint, 0.07);
    tube(axle, -0.76, 2.03, -0.35, paint, 0.060);
    tube(1.40, -0.07, 2.03, -0.35, paint, 0.076);
    tube(1.40, -0.07, 2.02, 0.49, paint, 0.096);
    tube(2.03, -0.35, 2.02, 0.49, paint, 0.072);
    tube(axle, 0.76, 2.19, 0.43, '#515956', 0.069);
    item(solid, box, 0.73, 2.09, -0.38, 0.19, 0.066, 0.29, '#3e413b');
    item(solid, box, 0.73, 2.19, 0.43, 0.41, 0.055, 0.07, '#8a928e');
    return;
  }
  if (kind === 1) {
    item(solid, box, 0.58, 0.67, -0.18, 0.71, 0.94, span * 0.66, '#8c694e');
    item(lit, box, 0.58, 1.61, -0.18, 0.78, 0.085, span * 0.70, '#bcad96');
    item(solid, box, 0.55, 1.70, -0.56, 0.41, 0.44, 0.76, '#727e7a');
    item(solid, box, 0.65, 2.14, -0.56, 0.58, 0.15, 0.8, '#b6b5a7');
    for (let cup = 0; cup < 3; cup += 1) {
      item(lit, dish, 0.63, 2.35 + cup * 0.055, -0.53, 0.14, 0.10, 0.14, '#d6c9ad');
      item(lit, dish, 0.75, 1.75, 0.13 + cup * 0.22, 0.14, 0.12, 0.14, '#cebc97');
    }
    item(solid, dish, 0.91, 1.08, span * 0.29, 0.53, 0.09, 0.53, '#b08b65');
    item(solid, dish, 0.91, 0.86, span * 0.29, 0.10, 0.48, 0.10, '#65716d');
    return;
  }
  item(solid, box, 0.61, 0.65, 0, 0.83, 0.79, span * 0.77, '#997a60');
  for (let row = 0; row < 2; row += 1) {
    for (let sleeve = 0; sleeve < 3; sleeve += 1) {
      const z = (sleeve - 1) * 0.72;
      const y = 1.53 + row * 0.71;
      const color = ['#9c745d', '#a8a798', '#8a9b97'][(sleeve + row) % 3];
      item(lit, box, 0.53, y, z, 0.09, 0.55, 0.55, color);
      item(solid, disc, 0.592, y + 0.28, z, 0.024, 0.39, 0.39, '#36383a');
      item(lit, disc, 0.607, y + 0.28, z, 0.01, 0.115, 0.115, color);
    }
    item(solid, box, 0.55, 1.46 + row * 0.71, 0, 0.35, 0.07, 2.29, '#a99880');
  }
}
