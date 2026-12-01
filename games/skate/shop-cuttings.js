// Terraced planting beds retain the bank at the uphill ends of Sakura Hill's
// shop rows. Small weep outlets relieve water behind the stonework.
import * as THREE from '../../vendor/three/three.min.js';
import { teaPlotContains } from './tea-gardens.js';

const identity = new THREE.Matrix4();
const drain = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const canopy = new THREE.DodecahedronGeometry(0.5, 0);
const TAU = Math.PI * 2;

function shape(points, indices) {
  const part = new THREE.BufferGeometry().setFromPoints(points);
  part.setIndex(indices);
  part.computeVertexNormals();
  return part;
}

function leafSpray(flowers) {
  const points = [], indices = [];
  const count = flowers ? 5 : 14;
  for (let i = 0; i < count; i += 1) {
    const a = i * 2.39996, h = (i + 0.4) / count;
    const r = Math.sqrt(1 - h * h) * 0.51;
    const center = new THREE.Vector3(Math.cos(a) * r, h * 0.5, Math.sin(a) * r);
    const blades = flowers ? 5 : 2;
    for (let j = 0; j < blades; j += 1) {
      const turn = a + j * TAU / blades, dx = Math.cos(turn), dz = Math.sin(turn);
      const length = flowers ? 0.049 : 0.087, width = flowers ? 0.021 : 0.027;
      const k = points.length, mid = center.clone().add(new THREE.Vector3(dx * length * 0.55, length * 0.18, dz * length * 0.55));
      points.push(center.clone(), mid.clone().add(new THREE.Vector3(-dz * width, 0, dx * width)),
        mid.clone().add(new THREE.Vector3(0, width * 0.48, 0)), mid.clone().add(new THREE.Vector3(dz * width, 0, -dx * width)),
        center.clone().add(new THREE.Vector3(dx * length, length * 0.36, dz * length)));
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 1, k + 4, k + 2, k + 2, k + 4, k + 3);
    }
  }
  return shape(points, indices);
}
const foliage = leafSpray(false), bloom = leafSpray(true);

// Group the many small conforming panels before handing them to the shared
// scenery batches so adjoining faces use continuous stone UVs.
function surfaceBatch(target) {
  const panels = new Map();
  return {
    add(...args) { target.add(...args); },
    quad(a, b, c, d, tint, tile = 0) {
      if (!panels.has(tint)) panels.set(tint, { points: [], indices: [], tile });
      const panel = panels.get(tint), k = panel.points.length;
      panel.points.push(a, b, c, d);
      panel.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    },
    finish() {
      for (const [tint, panel] of panels) {
        const part = shape(panel.points, panel.indices);
        target.add(part, identity, tint, 0, panel.tile);
        part.dispose();
      }
    },
  };
}

function clippedAzalea(props, at, size, seed, flowering) {
  const mat = new THREE.Matrix4().makeRotationY(seed * 1.96);
  mat.scale(new THREE.Vector3(size * 1.17, size * 0.75, size * 1.04));
  at.y += size * 0.19;
  mat.setPosition(at);
  props.add(canopy, mat, '#537641', 0.38);
  props.add(foliage, mat, seed % 2 ? '#749249' : '#658642');
  if (flowering) {
    mat.setPosition(at.x, at.y + 0.026, at.z);
    props.add(bloom, mat, seed % 3 ? '#c36581' : '#e5c4ba');
  }
}

function weepHole(props, profile) {
  const lip = profile.toe.clone().lerp(profile.crest, 0.40);
  const normal = new THREE.Vector3(profile.toe.y - profile.crest.y, profile.crest.x - profile.toe.x, 0).normalize();
  const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  const m = new THREE.Matrix4().compose(lip.addScaledVector(normal, 0.025), face, new THREE.Vector3(0.18, 0.085, 0.18));
  props.add(drain, m, '#9f9e8d');
  m.compose(lip.addScaledVector(normal, 0.046), face, new THREE.Vector3(0.122, 0.007, 0.122));
  props.add(drain, m, '#383e37');
}

function profileAt(x, z, depth, terrain) {
  const base = terrain(x, z);
  const toe = new THREE.Vector3(x, base - 0.18, z);
  const back = new THREE.Vector3(x + depth, terrain(x + depth, z) + 0.038, z);
  let top = Math.max(base + 0.43, back.y + 0.12);
  for (let step = 1; step <= 4; step += 1) {
    top = Math.max(top, terrain(x + depth * step / 5, z) + 0.13);
  }
  const crest = new THREE.Vector3(x + 0.28 + Math.min(0.51, (top - base) * 0.19), top, z);
  const sill = crest.clone();
  sill.x += 0.27;
  sill.y += 0.035;
  return { toe, crest, sill, back };
}

function soilPoint(profile, fraction, terrain) {
  const pos = profile.sill.clone().lerp(profile.back, fraction);
  pos.y = Math.max(pos.y, terrain(pos.x, pos.z) + 0.038);
  return pos;
}

function endFace(masonry, p, reverse, terrain) {
  const bottom = new THREE.Vector3(p.sill.x, terrain(p.sill.x, p.sill.z) - 0.18, p.sill.z);
  const far = new THREE.Vector3(p.back.x, p.back.y - 0.18, p.back.z);
  const points = [p.toe, p.crest, p.sill, bottom];
  const bed = [bottom, p.sill, p.back, far];
  if (reverse) { points.reverse(); bed.reverse(); }
  masonry.quad(...points, '#b7b3a0', 1.85);
  masonry.quad(...bed, '#b7b3a0', 1.85);
}

function terrace(props, masonry, terrain, hill, halfWidth, lot, index, level) {
  const end = lot.z - lot.halfWidth - 0.44 - level * 0.62;
  const length = (level ? 8.15 : 9.65) + Math.sin(index * 3.6);
  const begin = Math.max(0.45, end - length);
  const stations = [begin];
  // Include each two-metre terrain row and subdivide the sharply cut faces.
  for (let z = (Math.floor(begin * 2) + 1) / 2; z < end - 0.05; z += 0.5) stations.push(z);
  stations.push(end);
  const setback = level ? 9.6 + Math.sin(index) * 0.8 : 4.65;
  const depth = level ? 3.65 : 3.42;
  let previous, seed = index * 6 + level, nextPlant = begin + 0.95, nextDrain = begin + 1.6;
  for (const z of stations) {
    const t = (z - begin) / (end - begin);
    const bow = Math.cos(t * Math.PI) * (level ? 0.92 : 0.47);
    const x = hill.center(z) + halfWidth + setback + bow;
    const p = profileAt(x, z, depth, terrain);
    if (!previous) endFace(masonry, p, false, terrain);
    if (previous) {
      const a = previous;
      masonry.quad(a.toe, p.toe, p.crest, a.crest, '#c2c1ae', 1.85);
      props.quad(a.crest, p.crest, p.sill, a.sill, '#aaa697');
      for (let j = 0; j < 4; j += 1) {
        props.quad(soilPoint(a, j / 4, terrain), soilPoint(p, j / 4, terrain),
          soilPoint(p, (j + 1) / 4, terrain), soilPoint(a, (j + 1) / 4, terrain), '#766e55');
      }
    }
    if (z >= nextDrain && p.crest.y - p.toe.y > 0.75) {
      weepHole(props, p);
      nextDrain += 3.8;
    }
    if (z >= nextPlant && z < end - 0.48) {
      const fraction = 0.30 + 0.34 * Math.abs(Math.sin(seed * 1.79));
      const at = soilPoint(p, fraction, terrain);
      clippedAzalea(props, at, 0.76 + 0.41 * Math.abs(Math.sin(seed * 6.7)), seed, level === index % 2 && seed % 3);
      seed += 1;
      nextPlant += 1.48 + 0.22 * Math.sin(seed);
    }
    previous = p;
  }
  endFace(masonry, previous, true, terrain);
}

export function shopCuttings(sites, hill, halfWidth, terrain, props, masonry) {
  const storefronts = sites.filter((lot) => lot.side === 1 && !lot.house && !lot.temple);
  const rowStarts = storefronts.filter((lot) => !storefronts.some((other) => lot.z > other.z && lot.z - other.z < 10));
  const garden = surfaceBatch(props), stone = surfaceBatch(masonry);
  for (const [i, lot] of rowStarts.entries()) {
    // The tea rows occupy the bank up to the shoulder before this block.
    const z = lot.z - lot.halfWidth - 7;
    if (teaPlotContains(hill, halfWidth, hill.center(z) + halfWidth + 9.6, z)) continue;
    terrace(garden, stone, terrain, hill, halfWidth, lot, i, 0);
    terrace(garden, stone, terrain, hill, halfWidth, lot, i, 1);
  }
  garden.finish();
  stone.finish();
}
