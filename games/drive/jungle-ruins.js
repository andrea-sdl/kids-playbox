import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

// These compounds face the road across a short forecourt. The nearest one
// is visible before the first bend. Reject plots that overlap another bend.
export function templeSites(samples, clearance, groundY) {
  const sites = [];
  for (const [t, side, setback, scale] of [
    [0.061, -1, 35, 1.05],
    [0.26, -1, 47, 1.22],
    [0.41, 1, 44, 0.85],
    [0.64, -1, 42, 0.97],
    [0.76, 1, 51, 1.28],
    [0.93, -1, 43, 0.92],
  ]) {
    const s = samples[Math.floor(t * samples.length)];
    const x = s.x + s.nx * side * setback,
      z = s.z + s.nz * side * setback;
    if (!clearance.isClear(x, z, 17.4 * scale)) continue;
    const turn = Math.atan2(-side * s.nx - 0.29 * s.dx, -side * s.nz - 0.29 * s.dz);
    const y = groundY(x + Math.sin(turn) * 13 * scale, z + Math.cos(turn) * 13 * scale) - 0.18;
    sites.push({ x, y, z, turn, scale });
  }
  return sites;
}

export function outsideTemple(sites, x, z, margin = 0) {
  return sites.every((site) => {
    const dx = x - site.x,
      dz = z - site.z;
    const side = dx * Math.cos(site.turn) - dz * Math.sin(site.turn);
    const front = dx * Math.sin(site.turn) + dz * Math.cos(site.turn);
    return Math.abs(side) > 15.4 * site.scale + margin || front < -12.4 * site.scale - margin || front > 20 * site.scale + margin;
  });
}

// Chip the corners and incline the faces of the larger dressed stones.
// Their proportions still come from the individual courses below.
function ashlar() {
  const shape = new THREE.Shape();
  const points = [
    [-0.44, -0.5],
    [0.44, -0.5],
    [0.5, -0.42],
    [0.5, 0.44],
    [0.42, 0.5],
    [-0.45, 0.5],
    [-0.5, 0.43],
    [-0.5, -0.44],
  ];
  shape.setFromPoints(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const taper = 1 - pos.getY(i) * 0.054;
    pos.setXYZ(i, pos.getX(i) * taper, pos.getY(i), pos.getZ(i) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function stoneUv(geo, width, height, depth, shift) {
  const p = geo.attributes.position,
    n = geo.attributes.normal;
  return (i) => {
    const top = Math.abs(n.getY(i)) > 0.65;
    let u = p.getX(i) * width,
      v = p.getY(i) * height;
    if (top) v = p.getZ(i) * depth;
    else if (Math.abs(n.getX(i)) > Math.abs(n.getZ(i))) u = p.getZ(i) * depth;
    return [u / 5.2 + shift, v / 4.2 + shift * 0.31];
  };
}

const granite = ['#b2ad90', '#aaa789', '#c4b79b', '#a8a38b', '#b9b29a'];
const foliage = ['#436247', '#586e3f', '#6a784b', '#4a6446'];

function addCreeper(path, radius, transform, growth, rng) {
  const vine = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))),
    path.length * 2,
    radius,
    5,
    false,
  );
  growth.add(vine, transform, '#655a47', { shade: true });
  vine.dispose();
  const p = [];
  for (let j = 1; j < path.length; j += 1) {
    const [ax, ay, az] = path[j - 1],
      [bx, by, bz] = path[j];
    for (let leaf = 1; leaf <= 3; leaf += 1) {
      const t = leaf / 4,
        lx = ax + (bx - ax) * t,
        ly = ay + (by - ay) * t,
        lz = az + (bz - az) * t;
      const dx = (leaf % 2 ? 1 : -1) * (0.18 + rng() * 0.16),
        tip = ly - 0.15 - rng() * 0.13;
      p.push(
        lx,
        ly,
        lz,
        lx + dx * 0.74,
        ly - 0.04,
        lz + 0.12,
        lx + dx,
        tip,
        lz + 0.14,
        lx,
        ly,
        lz,
        lx + dx,
        tip,
        lz + 0.14,
        lx + dx * 0.23,
        ly - 0.18,
        lz + 0.13,
      );
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  leaves.computeVertexNormals();
  growth.add(leaves, transform, foliage[Math.floor(rng() * foliage.length)], { shade: true });
  leaves.dispose();
}

function masonryAt(site, block, { stone, growth }, place, rng) {
  const { x, y, z, turn, scale } = site;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  function matrix(lx, ly, lz, w, h, d, angle = 0, tilt = 0, roll = 0) {
    return place(
      x + (lx * cos + lz * sin) * scale,
      y + ly * scale,
      z + (-lx * sin + lz * cos) * scale,
      turn + angle,
      w * scale,
      h * scale,
      d * scale,
      tilt,
      roll,
    );
  }
  function sill(lx, ly, lz, w, h, d, tint, angle = 0, tilt = 0, roll = 0) {
    const color = tint || granite[Math.floor(rng() * granite.length)];
    stone.add(block, matrix(lx, ly, lz, w, h, d, angle, tilt, roll), color, {
      uv: stoneUv(block, w, h, d, rng() * 8),
    });
  }
  const transform = matrix(0, 0, 0, 1, 1, 1);
  const creeper = (path, radius) => addCreeper(path, radius, transform, growth, rng);
  return { sill, matrix, creeper };
}

function terraces(sill) {
  // The front stair connects the forecourt to both terraces. The rear
  // walls and deep side returns enclose an actual sanctuary chamber.
  sill(0, -2.5, -1, 25.1, 3.8, 18);
  sill(0, 1.3, -1, 25.5, 0.48, 18.3, '#bdb59a');
  sill(0, 1.78, -1.7, 20.7, 2.1, 14.4);
  sill(0, 3.88, -1.7, 21.0, 0.48, 14.7, '#c7bea5');
  sill(0, 4.36, -2.4, 15.2, 2.0, 10.8);
  sill(0, 6.36, -2.4, 15.7, 0.53, 11.1, '#c4b99e');
  for (let i = 0; i < 24; i += 1) {
    const top = ((i + 1) * 6.89) / 24;
    const front = 17.1 - i * 0.602;
    sill(0, -0.23, front, 6.15, top + 0.23, 0.7, i % 3 ? '#aea98f' : '#c3ba9a');
    if (i % 3 === 0)
      for (const side of [-1, 1]) {
        sill(side * 3.48, top - 0.3, front - 0.43, 0.87, 1.03, 1.87);
        sill(side * 3.48, top + 0.73, front - 0.43, 0.96, 0.21, 1.9, '#b2b299');
      }
  }
}

function sanctuary(sill, rng) {
  // A shadowed gallery surrounds the inner shrine. A damaged rear
  // corner opens onto the sky, while the surviving tower keeps its ribs.
  sill(0, 10.62, -4.65, 10.2, 0.52, 1.45);
  for (const side of [-1, 1]) {
    sill(side * 3.92, 6.89, -4.65, 2.36, 3.73, 1.45);
    sill(side * 4.77, 6.89, -3.64, 1.05, 4.25, 1.68);
    for (const row of [-1.5, 1.72]) {
      sill(side * 3.64, 6.89, row, 1.7, 0.47, 1.63);
      sill(side * 3.64, 7.36, row, 1.12, 3.2, 1.06);
      sill(side * 3.64, 10.56, row, 1.64, 0.53, 1.53, '#bfba9f');
    }
    sill(side * 2.65, 6.89, -0.48, 1.65, 4.06, 1.3);
    sill(side * 3.51, 11.09, -1.9, 3.06, 0.72, 7.33);
  }
  sill(0, 10.91, 0.11, 7.94, 0.72, 1.51, '#c6b99b');
  sill(0, 11.56, -2, 10.7, 0.46, 7.91);
  // Corbel courses are tied by narrow drip ledges. At the crown the
  // missing lintel leaves a visible daylight opening between two posts.
  const courses = 4 + Math.floor(rng() * 3);
  for (let h = 0; h < courses; h += 1) {
    const width = 8.5 - h * 1.04,
      deep = 6.6 - h * 0.67,
      base = 12.02 + h * 1.07;
    sill(0, base, -2, width, 0.74, deep);
    sill(0, base + 0.74, -2, width + 0.33, 0.33, deep + 0.27, '#b4b198');
    for (const side of [-1, 1]) sill(side * width * 0.33, base, -2 + deep * 0.5, 0.71, 0.83, 0.47);
  }
  const crown = 12.02 + courses * 1.07;
  for (const side of [-1, 1]) sill(side * 1.02, crown, -2, 0.67, 1.27, 1.55);
  sill(-0.35, crown + 1.27, -2, 2.28, 0.4, 1.69, '#b2ad95');
}

function forecourt({ sill, creeper }, rng) {
  // Weathered stelae, fallen voussoirs and partial terrace retaining
  // walls break the symmetry of the approach.
  for (const side of [-1, 1]) {
    sill(side * 7.8, -1.2, 10.1, 3.2, 2.2, 3);
    sill(side * 7.8, 1, 10.1, 2.35, 0.48, 2.22);
    sill(side * 7.8, 1.48, 10.1, 1.15, side > 0 ? 4.7 : 2.6, 0.89, '#b8af98', side * 0.12);
    for (let i = 0; i < 4; i++) sill(side * (6.1 + i * 1.75), 0.03, 7.8, 1.64, 0.52 + rng() * 0.42, 1.19);
  }
  for (let i = 0; i < 7; i++) {
    const lx = 7 + rng() * 4,
      lz = 9 + rng() * 3;
    sill(lx, 0.05, lz, 0.8 + rng(), 0.42 + rng() * 0.28, 0.66, undefined, rng() * 2, rng() * 0.26, rng() * 0.2);
  }
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1,
      lx = side * (4.3 + rng() * 2.9),
      lz = 3.1 + rng() * 0.13;
    creeper(
      [
        [lx * 0.88, 8.0, lz - 0.6],
        [lx, 6.9, lz],
        [lx + 0.13, 6.38, lz + 0.07],
        [lx + 0.32, 5.57, lz - 0.12],
        [lx + 0.18, 4.42, lz - 0.06],
        [lx + 0.24, 3.77, lz + 0.34],
      ],
      0.045 + rng() * 0.036,
    );
  }
}

// The stones of each crossing are separate voussoirs. The barrel
// vault rests on substantial piers outside the traffic barriers.
function crossing({ sill, matrix, creeper }, stone) {
  for (const side of [-1, 1]) {
    sill(side * 11.9, -1, 0, 4.4, 2.03, 5.25);
    sill(side * 11.9, 1.03, 0, 3.8, 5.72, 4.48);
    sill(side * 11.9, 6.75, 0, 4.23, 0.56, 4.86);
    sill(side * 13.85, 1.03, 0, 1.8, 3.87, 3.93);
  }
  for (let i = 0; i < 21; i++) {
    const angle = (Math.PI * i) / 21 + 0.002,
      end = (Math.PI * (i + 1)) / 21 - 0.002;
    const shape = new THREE.Shape(),
      outer = i === 10 ? 1.69 : 1.4;
    shape.moveTo(10.28 * Math.cos(angle), 7.31 + 3.68 * Math.sin(angle));
    shape.lineTo(10.28 * Math.cos(end), 7.31 + 3.68 * Math.sin(end));
    shape.lineTo((10.28 + outer) * Math.cos(end), 7.31 + (3.68 + outer) * Math.sin(end));
    shape.lineTo((10.28 + outer) * Math.cos(angle), 7.31 + (3.68 + outer) * Math.sin(angle));
    shape.closePath();
    const key = new THREE.ExtrudeGeometry(shape, { depth: 3.74, bevelEnabled: false });
    stone.add(key, matrix(0, 0, -1.87, 1, 1, 1), granite[i % granite.length], {
      uv: stoneUv(key, 1, 1, 1, i * 0.26),
    });
    key.dispose();
  }
  for (const side of [-1, 1])
    creeper(
      [
        [side * 10.0, 9.12, -1.93],
        [side * 10.4, 8.6, -1.94],
        [side * 10.7, 7.74, -1.95],
        [side * 10.5, 6.88, -2.25],
        [side * 10.82, 5.9, -2.29],
      ],
      0.066,
    );
}

export function jungleMasonry(sites, gates, batches, place) {
  const block = ashlar();
  const rng = random(461);
  for (const site of sites) {
    const tools = masonryAt(site, block, batches, place, rng);
    terraces(tools.sill);
    sanctuary(tools.sill, rng);
    forecourt(tools, rng);
  }
  for (const gate of gates) {
    crossing(masonryAt(gate, block, batches, place, rng), batches.stone);
  }
  block.dispose();
}
