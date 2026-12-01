import * as THREE from '../../vendor/three/three.min.js';
import { HALF_WIDTH, LAP } from './world.js';

const alloy = '#a4aaa8';
const netPole = '#ca6634';
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function meshSheet(rows, positions, uvs, indices, weights = null) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (weights) shape.setAttribute('flutter', new THREE.Float32BufferAttribute(weights, 1));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  rows.push(shape);
}

function joined(shapes) {
  const geometry = THREE.mergeGeometries(shapes);
  for (const shape of shapes) shape.dispose();
  return geometry;
}

function wovenNet(own) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#d66c39';
  ctx.beginPath();
  for (const x of [-128, 0, 128]) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 128, 128);
    ctx.moveTo(x + 128, 0);
    ctx.lineTo(x, 128);
  }
  ctx.stroke();
  ctx.fillStyle = '#aa582f';
  ctx.beginPath();
  ctx.arc(64, 64, 4.7, 0, Math.PI * 2);
  ctx.fill();
  const map = own(new THREE.CanvasTexture(canvas));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function safetyNet(beside, entrances, bar, upSlope, own) {
  const panels = [];
  for (const side of [-1, 1]) {
    for (let z = 0; z < LAP; z += 4) {
      const foot = beside(v(), z, side, 0.94);
      const top = foot.clone().add(v(side * 0.045, 1.24, 0));
      bar(foot, top, 0.055, netPole);
      if (side === upSlope && entrances.some((entry) => Math.abs(z + 2 - entry) < 3.2)) continue;
      const p = [],
        uv = [],
        idx = [];
      let last = null;
      for (let i = 0; i <= 4; i += 1) {
        const f = i / 4;
        const at = beside(v(), z + 4 * f, side, 0.94);
        const droop = Math.sin(f * Math.PI);
        for (const h of [0.19, 0.63, 1.12]) {
          p.push(at.x + side * (0.03 + h * 0.025 + 0.11 * droop), at.y + h - droop * 0.095, at.z);
          uv.push(f * 14, h * 3.5);
        }
        const edge = v(...p.slice(-3));
        if (last) bar(last, edge, 0.025, '#c16b40');
        last = edge;
        if (!i) continue;
        for (let j = 0; j < 2; j += 1) {
          const a = (i - 1) * 3 + j,
            b = a + 3;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      meshSheet(panels, p, uv, idx);
    }
  }
  const net = new THREE.Mesh(
    joined(panels),
    new THREE.MeshStandardMaterial({
      map: wovenNet(own),
      side: THREE.DoubleSide,
      roughness: 0.92,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
    }),
  );
  net.receiveShadow = true;
  return net;
}

function timingGate(hill, z, bar, solid) {
  const half = HALF_WIDTH + 1.58,
    x = hill.center(z),
    top = hill.base(z) + 6.95;
  for (const side of [-1, 1]) {
    const post = x + side * half,
      floor = hill.base(z) - 0.45;
    for (const dx of [-0.24, 0.24])
      for (const dz of [-0.24, 0.24]) {
        bar(v(post + dx, floor, z + dz), v(post + dx, top, z + dz), 0.086, alloy);
      }
    for (let i = 0; i < 6; i += 1) {
      const start = top - 6.6 + i * 1.1;
      const a = i % 2 ? -0.24 : 0.24;
      bar(v(post + a, start, z - 0.24), v(post - a, start + 1.1, z - 0.24), 0.047, alloy);
      bar(v(post - 0.24, start, z + a), v(post - 0.24, start + 1.1, z - a), 0.047, alloy);
    }
    const pad = side > 0 ? '#466c83' : '#af513e';
    solid(post, floor + 1.34, z, 0.83, 2.52, 0.89, pad);
    for (const up of [0.72, 1.92]) solid(post, floor + up, z, 0.85, 0.055, 0.91, '#424d50');
    solid(post - side * 0.49, floor + 1.47, z, 0.24, 0.28, 0.22, '#363e3e');
  }
  for (const dz of [-0.26, 0.26])
    for (const up of [0, 0.62]) {
      bar(v(x - half - 0.3, top + up, z + dz), v(x + half + 0.3, top + up, z + dz), 0.095, alloy);
    }
  for (let i = 0; i < 18; i += 1) {
    const a = x - half + (i * 2 * half) / 18,
      b = a + (2 * half) / 18;
    const rise = (i % 2) * 0.62;
    bar(v(a, top + rise, z - 0.26), v(b, top + 0.62 - rise, z - 0.26), 0.06, alloy);
    bar(v(a, top + 0.62 - rise, z + 0.26), v(b, top + rise, z + 0.26), 0.06, alloy);
    bar(v(a, top + 0.62, z - 0.26), v(a, top + 0.62, z + 0.26), 0.06, alloy);
  }
  return v(x, top - 0.075, z - 0.28);
}

function courseFabric(own) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e3ded2';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#365967';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(168, 0);
  ctx.lineTo(112, 128);
  ctx.lineTo(0, 128);
  ctx.fill();
  ctx.fillStyle = '#ab5745';
  ctx.beginPath();
  ctx.moveTo(512, 0);
  ctx.lineTo(402, 0);
  ctx.lineTo(346, 128);
  ctx.lineTo(512, 128);
  ctx.fill();
  ctx.strokeStyle = '#597077';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(198, 88);
  ctx.lineTo(236, 44);
  ctx.lineTo(252, 62);
  ctx.lineTo(275, 34);
  ctx.lineTo(320, 88);
  ctx.stroke();
  ctx.strokeStyle = '#a69f8e';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 3]);
  ctx.strokeRect(4, 4, 504, 120);
  const texture = own(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function fabricPanel(shapes, origin, width, height, banner) {
  const p = [],
    uv = [],
    idx = [],
    weights = [];
  const cols = 20;
  for (let row = 0; row <= 4; row += 1) {
    const v = row / 4;
    for (let col = 0; col <= cols; col += 1) {
      const u = col / cols;
      const loose = banner ? Math.sin(Math.PI * u) * (1 - 0.77 * v) : u;
      const fold = Math.sin(u * 15 + origin.z) * (0.065 + 0.033 * (1 - v));
      p.push(origin.x + width * u, origin.y - height * (1 - v) - loose * 0.12, origin.z + loose * fold);
      uv.push(u, v);
      weights.push(loose);
      if (!row || !col) continue;
      const a = (row - 1) * (cols + 1) + col - 1,
        b = a + cols + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  meshSheet(shapes, p, uv, idx, weights);
}

export function skiCourse({ group, hill, beside, entrances, props, own, windTime, cylinder, box, beam, place }) {
  const bar = (a, b, diameter, color) => props.add(cylinder, beam(a, b, diameter), color);
  const solid = (x, y, z, w, h, d, color) => props.add(box, place(x, y, z, 0, w, h, d), color);
  group.add(safetyNet(beside, entrances, bar, -1, own));
  const fabric = [];
  for (const z of [150, 370, 590]) {
    const at = timingGate(hill, z, bar, solid);
    at.x -= 5.2;
    fabricPanel(fabric, at, 10.4, 1.08, true);
  }
  for (let z = 30; z < LAP; z += 40)
    for (const side of [-1, 1]) {
      const at = beside(v(), z, side, 2.25);
      bar(at, at.clone().add(v(0, 2.72, 0)), 0.057, '#7c7770');
      at.y += 2.64;
      fabricPanel(fabric, at, -side * 1.12, 0.64, false);
    }
  const material = new THREE.MeshStandardMaterial({ map: courseFabric(own), side: THREE.DoubleSide, roughness: 0.91 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime; attribute float flutter;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.z += flutter * (.105 * sin(position.x * 2.6 + windTime * 2.3) + .043 * sin(position.x * 5.4 - windTime * 3.2 + position.z));
      `,
      );
  };
  const flags = new THREE.Mesh(joined(fabric), material);
  flags.receiveShadow = true;
  group.add(flags);
}
