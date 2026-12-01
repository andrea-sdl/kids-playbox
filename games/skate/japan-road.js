// Sakura Hill's crossings serve the temple approach and two shopping blocks.
import * as THREE from '../../vendor/three/three.min.js';

export const japanCrossings = [60, 246, 478];

// Utility trenches have different lengths and end at their access covers.
// The first two columns are the position of the cover in road coordinates.
const serviceCuts = [
  [-4.77, 31, 1.18, 6.7], [3.15, 119, 1.35, -4.5],
  [-4.77, 257, 1.42, 3.2], [3.15, 328, 1.10, 7.6],
  [-4.77, 461, 1.25, -5.3], [3.15, 604, 1.52, -3.4],
];

const slow = [514, 3, 500, 1015];
const diamond = [1032, 515, 494, 502];
const plainIron = [1543, 7, 126, 126];
const atlasUV = (region, u, v) => [
  (region[0] + region[2] * u) / 2048,
  1 - (region[1] + region[3] * (1 - v)) / 1024,
];

// Paint and cast iron follow the drawn road triangles all the way to the kerb.
function roadSurface(hill, terrain) {
  return (offset, z, lift) => {
    const row = Math.floor(z / 2) * 2;
    const t = (z - row) / 2;
    const x = THREE.MathUtils.lerp(hill.center(row), hill.center(row + 2), t) + offset;
    return [x, terrain(x, z) + 0.012 + lift, z];
  };
}

function batch() {
  return { position: [], uv: [], color: [], indices: [] };
}

function vertex(batch, p, uv, tone) {
  const i = batch.position.length / 3;
  batch.position.push(...p);
  batch.uv.push(...uv);
  batch.color.push(tone.r, tone.g, tone.b);
  return i;
}

// Along the cut, the dark bitumen joint and weathered edge surround
// fresh aggregate. Each row samples the street grade beneath the repair.
function repairs(surface, asphalt) {
  const patch = batch();
  for (const [site, [x, z, width, length]] of serviceCuts.entries()) {
    const start = z + Math.min(-0.74, length);
    const end = z + Math.max(0.74, length);
    const steps = Math.ceil((end - start) / 0.38);
    const stations = [start, start + 0.047];
    for (let i = 1; i < steps; i += 1) stations.push(start + (end - start) * i / steps);
    stations.push(end - 0.047, end);
    const half = width / 2;
    for (const [row, along] of stations.entries()) {
      const endJoint = row === 0 || row === stations.length - 1;
      const drift = 0.026 * Math.sin(along * 2.8) + 0.012 * Math.cos(along * 6.5);
      for (const [column, side] of [-half, -half + 0.052, half - 0.052, half].entries()) {
        const offset = x + side + drift;
        const joint = endJoint || column === 0 || column === 3;
        const tint = new THREE.Color(joint ? '#838181' : '#c7c5c3');
        const id = vertex(patch, surface(offset, along, 0.0025), [offset / 2.1 + site, along / 2.1], tint);
        if (row && column) patch.indices.push(id - 5, id - 1, id - 4, id - 4, id - 1, id);
      }
    }
  }
  const material = new THREE.MeshStandardMaterial({
    map: asphalt, vertexColors: true, roughness: 0.82, depthWrite: false,
    transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  return mesh(patch, material);
}

// U increases toward screen right and V toward the top of a rider's view.
// Turning both coordinates through 180 degrees marks the opposing lane.
function rectangle(batch, surface, region, x, z, w, l, tone, lift, direction = 1) {
  const steps = Math.max(1, Math.ceil(l / 0.45));
  const color = new THREE.Color(tone);
  for (let j = 0; j <= steps; j += 1) {
    const v = j / steps;
    const along = z + (v - 0.5) * l * direction;
    const a = vertex(batch, surface(x + w * direction / 2, along, lift), atlasUV(region, 0, v), color);
    vertex(batch, surface(x - w * direction / 2, along, lift), atlasUV(region, 1, v), color);
    if (j) batch.indices.push(a - 2, a - 1, a, a, a - 1, a + 1);
  }
}

function markings(paint, surface) {
  for (const [site, z] of japanCrossings.entries()) {
    for (let i = -8; i <= 8; i += 1) {
      const print = (i + 8 + site) % 4;
      const strip = [128 * print + 1, 2, 126, 1018];
      const scuffed = Math.abs(i) === 3 || Math.abs(i) === 6;
      rectangle(paint, surface, strip, i * 0.98, z, 0.53, 4, scuffed ? '#d4ccb7' : '#f1ebda', 0.006);
    }
    for (const direction of [-1, 1]) {
      // The stop bar only crosses the lane that approaches this crossing.
      rectangle(paint, surface, [12, 72, 104, 858], direction * 4.20, z - direction * 3.55, 7.52, 0.29, '#ede7d6', 0.006);
    }
  }
  rectangle(paint, surface, slow, 4.34, 45, 1.14, 3.95, '#e8e4d7', 0.006);
  rectangle(paint, surface, diamond, 4.11, 233, 1.13, 2.85, '#e5e2d7', 0.006);
  rectangle(paint, surface, slow, -4.30, 259.5, 1.13, 3.94, '#e5e2d7', 0.006, -1);
  rectangle(paint, surface, diamond, 4.14, 464.5, 1.11, 2.86, '#e5e2d7', 0.006);
}

function utilityCover(iron, surface, x, z, turn) {
  const radius = 0.36, segments = 48;
  const tone = new THREE.Color('#eeeae0'), center = vertex(iron, surface(x, z, 0.013), atlasUV([1024, 0, 512, 512], 0.5, 0.5), tone);
  for (let i = 0; i <= segments; i += 1) {
    const a = i / segments * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    const u = 0.5 + 0.496 * Math.cos(a + turn), v = 0.5 + 0.496 * Math.sin(a + turn);
    const edge = vertex(iron, surface(x + c * radius, z + s * radius, 0.012), atlasUV([1024, 0, 512, 512], u, v), tone);
    if (i) iron.indices.push(center, edge, edge - 1);
  }
}

function gutterGrate(iron, surface, x, z) {
  rectangle(iron, surface, plainIron, x, z, 0.42, 0.74, '#98968e', 0.011);
  rectangle(iron, surface, plainIron, x, z, 0.355, 0.665, '#353735', 0.014);
  for (let i = -4; i <= 4; i += 1) {
    rectangle(iron, surface, plainIron, x, z + i * 0.070, 0.35, 0.033, '#dfded2', 0.018);
  }
  rectangle(iron, surface, plainIron, x, z, 0.030, 0.68, '#d7d4ca', 0.020);
}

function mesh(batch, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(batch.indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(batch.color, 3));
  geometry.computeVertexNormals();
  const result = new THREE.Mesh(geometry, material);
  result.receiveShadow = true;
  return result;
}

export function japanRoad(hill, halfWidth, terrain, map, asphalt) {
  const group = new THREE.Group();
  if (!map) return group;
  const surface = roadSurface(hill, terrain);
  if (asphalt) group.add(repairs(surface, asphalt));
  const paint = batch();
  markings(paint, surface);
  const pigment = new THREE.MeshStandardMaterial({
    map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.94,
  });
  group.add(mesh(paint, pigment));
  const iron = batch();
  for (const [index, [x, z]] of serviceCuts.entries()) {
    utilityCover(iron, surface, x, z, index * 1.71);
  }
  // Existing drainage runs along the bank side. These inlets drain the
  // opposite gutter below the shop verandas on the reservoir side.
  for (const z of [38, 123, 184, 254, 315, 397, 468, 536, 612]) {
    gutterGrate(iron, surface, -halfWidth + 0.34, z);
  }
  group.add(mesh(iron, new THREE.MeshStandardMaterial({
    map, vertexColors: true, roughness: 0.73, metalness: 0.40,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  })));
  return group;
}
