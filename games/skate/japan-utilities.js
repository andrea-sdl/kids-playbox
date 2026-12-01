// Sakura Hill's distribution line stays on the uphill side. The three
// primaries ride on porcelain pins, with a bundled secondary cable below.
import * as THREE from '../../vendor/three/three.min.js';
import { DROP, HALF_WIDTH, LAP } from './world.js';
import { SHRINE_STATIONS } from './shrine-gates.js';

const stations = [7, 38, 69, 92, 119, 147, 177, 205, 225, 257, 288, 316, 334, 365, 397, 426, 447, 484, 515, 542, 576, 607];
const phases = [-0.84, 0.06, 0.93];
const box = new THREE.BoxGeometry(1, 1, 1);
const shaft = new THREE.CylinderGeometry(0.35, 0.5, 1, 12);
const barrel = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const pin = new THREE.LatheGeometry([
  [0.040, 0], [0.041, 0.062], [0.092, 0.08], [0.045, 0.115],
  [0.085, 0.148], [0.043, 0.183], [0.067, 0.216], [0.028, 0.248],
].map(([r, y]) => new THREE.Vector2(r, y)), 6);
const identity = new THREE.Matrix4();
const steel = '#687571', concrete = '#b0b3a5', ceramic = '#c9d4c3';

function hazardStripes() {
  const pos = [], indices = [];
  for (let band = 0; band < 3; band++) {
    for (let k = 0; k <= 18; k++) {
      const t = k / 18 * Math.PI * 2;
      const h = 0.24 + band * 0.225 + Math.cos(t - 0.4) * 0.11;
      for (const y of [h, h + 0.113]) pos.push(Math.cos(t) * 0.170, y, Math.sin(t) * 0.170);
      const n = pos.length / 3 - 2;
      if (k) indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}
const stripes = hazardStripes();

function labels() {
  const masks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
  const bars = [[0, 0.048, 0.041, 0.009], [0.022, 0.025, 0.009, 0.041], [0.022, -0.025, 0.009, 0.041],
    [0, -0.048, 0.041, 0.009], [-0.022, -0.025, 0.009, 0.041], [-0.022, 0.025, 0.009, 0.041], [0, 0, 0.041, 0.009]];
  return masks.map((mask) => {
    const pos = [], indices = [];
    for (const [i, [z, y, w, h]] of bars.entries()) {
      if (!(mask & (1 << i))) continue;
      const a = pos.length / 3;
      pos.push(0, y - h/2, z - w/2, 0, y - h/2, z + w/2, 0, y + h/2, z + w/2, 0, y + h/2, z - w/2);
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    return geo;
  });
}
const digits = labels();

function wireBatch() {
  const pos = [], indices = [], sides = 4;
  return {
    add(start, end, sag, radius, count) {
      const line = end.clone().sub(start);
      const across = new THREE.Vector3(line.z, 0, -line.x).normalize();
      const first = pos.length / 3;
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const center = start.clone().lerp(end, t);
        center.y -= 4 * sag * t * (1 - t);
        const tangent = line.clone(); tangent.y -= 4 * sag * (1 - 2 * t);
        const vertical = tangent.cross(across).normalize();
        for (let k = 0; k < sides; k++) {
          const a = Math.PI * 2 * k / sides;
          const p = center.clone().addScaledVector(across, radius * Math.cos(a)).addScaledVector(vertical, radius * Math.sin(a));
          pos.push(p.x, p.y, p.z);
          if (!i) continue;
          const lo = first + (i - 1) * sides + k, next = first + (i - 1) * sides + (k + 1) % sides;
          indices.push(lo, next, lo + sides, next, next + sides, lo + sides);
        }
      }
    },
    finish(props) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(indices); geo.computeVertexNormals();
      props.add(geo, identity, '#383937'); geo.dispose();
    },
  };
}

function polesFor(hill, terrain, rail) {
  const poles = stations.map((z, i) => {
    const x = hill.center(z) + HALF_WIDTH + 3.18 + 0.16 * Math.sin(i * 2);
    const base = terrain(x, z);
    return { x, z, base, low: base + 7.12 + 0.16 * Math.cos(i * 1.8) };
  });
  const first = poles[0];
  poles.push({ ...first, z: first.z + LAP, base: first.base - DROP, low: first.low - DROP });
  // Lift both ends of a crossing span above the highest rail wire. The
  // extra allowance covers cable sag and the contact-wire support arms.
  for (const p of rail.path.getPoints(144)) {
    const i = poles.findIndex((mast) => mast.z >= p.z);
    if (i < 1) continue;
    const a = poles[i - 1], b = poles[i];
    const x = THREE.MathUtils.lerp(a.x, b.x, (p.z - a.z) / (b.z - a.z));
    if (Math.abs(x - p.x) > 5.3) continue;
    a.low = Math.max(a.low, p.y + 8.18);
    b.low = Math.max(b.low, p.y + 8.18);
  }
  for (const p of poles) p.arm = p.low + 2.26;
  // The upper conductors cross the projecting copper and stone lintels.
  // Raise those crossarms while keeping the secondary at the shop supply height.
  for (const z of SHRINE_STATIONS) {
    const end = poles.findIndex((p) => p.z >= z);
    for (const p of [poles[end - 1], poles[end]]) p.arm = p.low + 4.46;
  }
  return poles;
}

function transformer(props, pole, top, place, beam, wires) {
  const { x, z, low } = pole, cx = x + 0.58, y = low + 0.99;
  props.add(box, place(x + 0.30, y - 0.59, z, 0, 0.94, 0.11, 0.40), steel);
  props.add(box, beam(new THREE.Vector3(x, y - 1.03, z), new THREE.Vector3(cx + 0.21, y - 0.57, z), 0.07), steel);
  props.add(barrel, place(cx, y, z, 0, 0.62, 1.01, 0.62), '#9da69f');
  for (const offset of [-0.49, 0.49]) props.add(barrel, place(cx, y + offset, z, 0, 0.67, 0.065, 0.67), '#75837d');
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI / 5;
    props.add(box, place(cx + Math.sin(a) * 0.327, y - 0.045, z + Math.cos(a) * 0.327, a, 0.037, 0.72, 0.095), '#80918b');
  }
  for (const dz of [-0.16, 0.16]) props.add(pin, place(cx, y + 0.505, z + dz), '#a4ae9e');
  wires.add(new THREE.Vector3(x + phases[2], top + 0.248, z), new THREE.Vector3(cx, y + 0.75, z + 0.16), 0.15, 0.015, 5);
  wires.add(new THREE.Vector3(cx, y + 0.75, z - 0.16), new THREE.Vector3(x - 0.30, low, z), 0.27, 0.018, 6);
}

function fittings(props, p, i, wires, place, beam) {
  const { x, z, base, low } = p;
  const arm = p.arm, height = arm + 0.05 - base;
  props.add(shaft, place(x, base + height / 2 - 0.12, z, 0, 0.32, height + 0.24, 0.32), concrete);
  props.add(box, place(x + 0.05, arm, z, 0, 2.18, 0.12, 0.125), steel);
  for (const dx of [-0.78, 0.78]) {
    props.add(box, beam(new THREE.Vector3(x, arm - 0.59, z), new THREE.Vector3(x + dx, arm - 0.05, z), 0.05), steel);
  }
  for (const dx of phases) props.add(pin, place(x + dx, arm + 0.06, z), ceramic);
  props.add(box, place(x - 0.18, low - 0.08, z, 0, 0.43, 0.095, 0.115), steel);
  props.add(barrel, place(x - 0.30, low - 0.016, z, 0, 0.108, 0.18, 0.108), '#6f7a73');
  if (i % 3 === 0 || i === 4) {
    props.add(barrel, place(x, base + 0.97, z, 0, 0.335, 0.96, 0.335), '#d5a545');
    props.add(stripes, place(x, base + 0.50, z), '#484740');
  }
  const labelY = base + 2.2;
  props.add(box, place(x - 0.158, labelY, z, 0, 0.036, 0.25, 0.176), '#e4dfc9');
  props.add(box, place(x - 0.179, labelY + 0.085, z, 0, 0.010, 0.034, 0.159), '#586f77');
  const id = i + 1;
  for (const [j, number] of [Math.floor(id / 10), id % 10].entries()) {
    props.add(digits[number], place(x - 0.179, labelY - 0.016, z + (j - 0.5) * 0.069), '#434c49');
  }
  if (i % 4 === 1) transformer(props, p, arm + 0.06, place, beam, wires);
}

function serviceDrops(shops, poles, props, wires, place) {
  const served = [];
  for (const lot of shops.filter((s) => s.side === 1 && !s.temple && !s.house)) {
    if (served.some((z) => Math.abs(z - lot.z) < 22)) continue;
    const pole = poles.find((p) => Math.abs(p.z - lot.z) >= 5.6 && Math.abs(p.z - lot.z) < 12.5
      && p.low - p.base < 9.0);
    if (!pole) continue;
    const side = Math.sign(pole.z - lot.z);
    // Attach to a solid upstairs side jamb. Keep the span on the exposed
    // end of the row so it cannot pass through an adjoining shop roof.
    if (shops.some((s) => s.side === 1 && !s.house && s !== lot && (s.z - lot.z) * side > 0 && Math.abs(s.z - lot.z) < 10)) continue;
    const anchor = new THREE.Vector3(lot.x - 1.11, lot.floor + 4.36, lot.z + side * 3.66);
    props.add(box, place(anchor.x, anchor.y, lot.z + side * 3.53, 0, 0.13, 0.23, 0.29), '#707b74');
    props.add(barrel, place(anchor.x, anchor.y, anchor.z, 0, 0.128, 0.135, 0.128), '#a2a998');
    wires.add(new THREE.Vector3(pole.x - 0.30, pole.low, pole.z), anchor, 0.39, 0.024, 6);
    served.push(lot.z);
  }
}

export function japanUtilities(props, hill, terrain, sites, rail, place, beam) {
  const wires = wireBatch(), poles = polesFor(hill, terrain, rail);
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    fittings(props, a, i, wires, place, beam);
    for (const dx of phases) {
      wires.add(new THREE.Vector3(a.x + dx, a.arm + 0.308, a.z), new THREE.Vector3(b.x + dx, b.arm + 0.308, b.z), 0.61, 0.018, 6);
    }
    const start = new THREE.Vector3(a.x - 0.30, a.low, a.z), end = new THREE.Vector3(b.x - 0.30, b.low, b.z);
    wires.add(start, end, 0.82, 0.034, 7);
    start.y += 0.07;
    end.y += 0.07;
    wires.add(start, end, 0.79, 0.016, 7);
  }
  serviceDrops(sites, poles, props, wires, place);
  wires.finish(props);
}
