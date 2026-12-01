// Spring planting along the lower banks. All foliage has a fixed world-space
// silhouette, including the simplified shrubs and fronds used across the road.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';
import { HALF_WIDTH, LAP } from './world.js';

const tau = Math.PI * 2;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vec(0, 1, 0);
const colors = {
  bark: '#65442d', stem: '#647333', shade: '#21452b', moss: '#416436',
  leaves: ['#37653a', '#41773e', '#518045', '#5a8441', '#718a43'],
  fern: ['#357047', '#47854d', '#588d4e', '#759d55'],
  petals: ['#d62b66', '#e73477', '#da205a', '#ee537f', '#f96788'],
};

function point(mesh, p, color, light = 1) {
  const c = new THREE.Color(color).multiplyScalar(light);
  mesh.positions.push(p.x, p.y, p.z);
  mesh.colors.push(c.r, c.g, c.b);
  return mesh.positions.length / 3 - 1;
}

function stem(mesh, a, b, low, high, color) {
  const axis = b.clone().sub(a).normalize();
  const right = vec(0, 0, 1).cross(axis).normalize();
  const across = axis.clone().cross(right);
  const first = mesh.positions.length / 3;
  for (const [center, radius] of [[a, low], [b, high]]) {
    for (let i = 0; i < 4; i++) {
      const p = center.clone().addScaledVector(right, radius * Math.cos(i * tau / 4))
        .addScaledVector(across, radius * Math.sin(i * tau / 4));
      point(mesh, p, color);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = first + i, b = first + (i + 1) % 4;
    mesh.indices.push(a, b, b + 4, a, b + 4, a + 4);
  }
}

// A folded lanceolate blade; the lighter ridge also separates the fern pinnae
// when the low sun shines through the underside of a frond.
function leaf(mesh, base, tip, halfWidth, color) {
  const side = tip.clone().sub(base).cross(up).normalize().multiplyScalar(halfWidth);
  const mid = base.clone().lerp(tip, 0.43);
  const a = point(mesh, base, color, 0.63);
  const b = point(mesh, mid.clone().add(side), color, 0.88);
  const c = point(mesh, tip, color, 1.07);
  const d = point(mesh, mid.clone().sub(side), color, 0.84);
  mid.y += halfWidth * 0.46;
  const ridge = point(mesh, mid, color, 1.14);
  mesh.indices.push(a, b, ridge, b, c, ridge, c, d, ridge, d, a, ridge);
}

function crownPad(mesh, center, size, phase, close) {
  const first = mesh.positions.length / 3;
  const sides = close ? 11 : 7;
  const lower = center.clone(); lower.y -= size * 0.48;
  const base = point(mesh, lower, colors.shade, 0.76);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < sides; i++) {
      const a = i * tau / sides + row * 0.19;
      const r = size * (1 + 0.14 * Math.sin(3 * a + phase) + 0.09 * Math.cos(5 * a - phase)) * (row ? 0.78 : 1);
      const p = center.clone().add(vec(Math.cos(a) * r, size * (row * 0.40 + 0.09 * Math.sin(2 * a + phase)), Math.sin(a) * r));
      point(mesh, p, row ? colors.moss : colors.shade, 0.83 + 0.15 * Math.cos(a + phase));
    }
  }
  const peak = center.clone(); peak.y += size * 0.67;
  const top = point(mesh, peak, colors.moss, 1.03);
  for (let i = 0; i < sides; i++) {
    const a = first + 1 + i, b = first + 1 + (i + 1) % sides;
    mesh.indices.push(base, a, b, a, a + sides, b, a + sides, b + sides, b, a + sides, top, b + sides);
  }
}

// Azalea corollas grow in small terminal groups. The five rim lobes overlap
// around a darker funnel, ending in a hint of pollen on the lower lip.
function flower(mesh, center, angle, radius, color, close) {
  const direction = vec(Math.cos(angle) * 0.72, 0.78, Math.sin(angle) * 0.72).normalize();
  const right = up.clone().cross(direction).normalize();
  const across = direction.clone().cross(right);
  const throat = point(mesh, center, '#8e1d48');
  const rim = [];
  const lobes = close ? [1, 0.91, 0.58, 0.91] : [1, 0.62];
  const count = 5 * lobes.length;
  for (let i = 0; i < count; i++) {
    const a = i * tau / count;
    const lobe = lobes[i % lobes.length];
    const r = radius * lobe;
    const p = center.clone().addScaledVector(direction, radius * (lobe * 0.86 - 0.29))
      .addScaledVector(right, Math.cos(a) * r).addScaledVector(across, Math.sin(a) * r);
    rim.push(point(mesh, p, color, i % 2 ? 0.87 : 1.12));
  }
  for (let i = 0; i < count; i++) mesh.indices.push(throat, rim[i], rim[(i + 1) % count]);
  if (close) {
    const pollen = center.clone().addScaledVector(direction, radius * 0.62);
    const base = point(mesh, pollen, '#ffde9a');
    point(mesh, pollen.clone().addScaledVector(right, radius * 0.15), '#ffd486');
    point(mesh, pollen.clone().addScaledVector(across, radius * 0.23), '#ffd486');
    mesh.indices.push(base, base + 1, base + 2);
  }
}

function azalea(mesh, close) {
  const rand = random(854);
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.40 + rand() * 0.28;
    const skirt = i >= 10;
    const reach = skirt ? 0.39 + 0.13 * rand() : 0.14 + 0.46 * Math.sqrt(i / 10);
    const h = skirt ? 0.16 + rand() * 0.10 : 0.81 - reach * 0.86 + rand() * 0.11;
    const pad = vec(Math.cos(angle) * reach, h, Math.sin(angle) * reach);
    const knee = vec(pad.x * 0.33 + 0.06 * Math.sin(angle), h * 0.52, pad.z * 0.33 + 0.05 * Math.cos(angle));
    stem(mesh, vec(pad.x * 0.16, -0.07, pad.z * 0.11), knee, 0.021, 0.015, colors.bark);
    stem(mesh, knee, pad, 0.015, 0.008, colors.bark);
    const spread = 0.20 + rand() * 0.08;
    crownPad(mesh, pad, spread, angle, close);
    // Keep the shoot positions consistent when switching resolutions.
    for (let j = 0; j < 9; j++) {
      const a = j * 2.40 + angle;
      const lower = j % 3 === 0;
      const out = lower ? 0.97 : Math.sqrt((j + 0.5) / 9);
      const rise = lower ? 0.07 : 0.77 - 0.46 * out;
      const shoot = pad.clone().add(vec(Math.cos(a) * spread * out, spread * rise, Math.sin(a) * spread * out));
      if (close) {
        for (let k = 0; k < 4; k++) {
          const yaw = a + k * 1.57;
          const lift = lower ? -0.035 : 0.021;
          const tip = shoot.clone().add(vec(Math.cos(yaw) * 0.093, lift + 0.018 * Math.sin(yaw), Math.sin(yaw) * 0.093));
          leaf(mesh, shoot, tip, 0.023, colors.leaves[(i + j + k) % colors.leaves.length]);
        }
      }
      if (i % 4 === 1 || j % 4 !== i % 3) continue;
      const petal = colors.petals[(i + j) % colors.petals.length];
      flower(mesh, shoot, a, close ? 0.045 : 0.063, petal, close);
      if (close) flower(mesh, shoot.clone().add(vec(Math.cos(a) * 0.042, 0.021, Math.sin(a) * 0.042)), a + 1.1, 0.038, petal, true);
    }
  }
}

function fern(mesh, close) {
  const rand = random(274);
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.40 + rand() * 0.24;
    const reach = 0.28 + rand() * 0.34;
    const height = 0.44 + rand() * 0.31;
    const along = vec(Math.cos(angle), 0, Math.sin(angle));
    const lateral = vec(-along.z, 0, along.x);
    const steps = close ? 9 : 5;
    let last = vec(0, -0.047, 0);
    let edges;
    if (!close) {
      edges = [-1, 1].map((side) => point(mesh, last.clone().addScaledVector(lateral, side * 0.016), colors.stem));
    }
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      const next = along.clone().multiplyScalar(reach * Math.pow(t, 1.4));
      next.y = -0.03 + height * (1.85 * t - 1.37 * t * t);
      if (close) {
        stem(mesh, last, next, 0.009 * (1.1 - t) + 0.002, 0.008 * (1.1 - t) + 0.001, colors.stem);
      } else {
        const nextEdges = [-1, 1].map((side) => point(mesh, next.clone().addScaledVector(lateral, side * 0.016 * (1.05 - t)), colors.stem));
        mesh.indices.push(edges[0], edges[1], nextEdges[0], edges[1], nextEdges[1], nextEdges[0]);
        edges = nextEdges;
      }
      for (const side of [-1, 1]) {
        const pinna = next.clone().lerp(last, side > 0 ? 0.39 : 0.16);
        const len = 0.17 * Math.pow(Math.sin(Math.PI * (0.03 + t * 0.91)), 0.78);
        const tip = pinna.clone().addScaledVector(lateral, side * len).addScaledVector(along, len * 0.63);
        tip.y += len * (0.37 - t * 0.9);
        const color = colors.fern[(i + j) % 4];
        if (close) {
          leaf(mesh, pinna, tip, len * 0.14, color);
        } else {
          const first = point(mesh, pinna, color, 0.74);
          point(mesh, pinna.clone().lerp(tip, 0.46).addScaledVector(along, len * 0.24), color);
          point(mesh, tip, color, 1.10);
          if (side > 0) mesh.indices.push(first, first + 2, first + 1);
          else mesh.indices.push(first, first + 1, first + 2);
        }
      }
      last = next;
    }
    const tip = last.clone().addScaledVector(along, close ? 0.081 : 0.070);
    tip.y -= 0.039;
    leaf(mesh, last, tip, 0.013, colors.fern[i % 4]);
  }
}

function geometry(grow, close) {
  const data = { positions: [], colors: [], indices: [] };
  grow(data, close);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  geo.setIndex(data.indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function japanUnderstory(hill, density, surface, allows, shade) {
  const rand = random(hill.spec.seed + 712);
  const cells = new Map();
  const group = new THREE.Group();
  group.name = 'Azaleas and fern colonies';
  for (let patch = 0; patch < Math.round(158 * density); patch++) {
    const along = 3 + rand() * (LAP - 6);
    const side = rand() < 0.5 ? -1 : 1;
    const setback = 3.75 + rand() ** 2 * 15;
    const azaleas = rand() < 0.47;
    const size = 0.75 + rand() * 0.45;
    const count = 3 + Math.floor(rand() * 4);
    const patchHue = rand();
    for (let i = 0; i < count; i++) {
      const z = along + (rand() - 0.5) * 6.2;
      if (z < 1 || z >= LAP - 1) continue;
      const out = setback + (rand() - 0.5) * 2.8;
      const scale = size * (0.75 + rand() * 0.46);
      const species = azaleas && i < count - 1 ? 'azalea' : 'fern';
      const radius = scale * (species === 'azalea' ? 0.96 : 0.66);
      if (out < 2.65 + radius) continue;
      const x = hill.center(z) + side * (HALF_WIDTH + out);
      const y = surface(x, z);
      if (!allows(x, y, z, radius)) continue;
      const rise = Math.max(Math.abs(surface(x + radius, z) - surface(x - radius, z)), Math.abs(surface(x, z + radius) - surface(x, z - radius)));
      if (rise > radius * 1.48) continue;
      const key = Math.floor(z / 30);
      if (!cells.has(key)) cells.set(key, { azalea: [], fern: [] });
      const cell = cells.get(key);
      if (cell[species].some((root) => Math.hypot(x - root.x, z - root.z) < 0.65 * radius)) continue;
      const root = { x, y, z, scale, turn: rand() * tau, hue: patchHue };
      cell[species].push(root);
      shade.tree({ ...root, tall: scale * (species === 'azalea' ? 0.72 : 0.37) }, radius * 0.80);
    }
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  const models = { azalea: [geometry(azalea, true), geometry(azalea, false)], fern: [geometry(fern, true), geometry(fern, false)] };
  const transform = new THREE.Object3D();
  for (const [key, cell] of cells) {
    const center = key * 30 + 15;
    const lod = new THREE.LOD();
    lod.position.set(hill.center(center), hill.base(center), center);
    for (let level = 0; level < 2; level++) {
      const layer = new THREE.Group();
      for (const species of ['azalea', 'fern']) {
        const roots = cell[species];
        if (!roots.length) continue;
        const plants = new THREE.InstancedMesh(models[species][level], material, roots.length);
        plants.name = species;
        for (const [i, root] of roots.entries()) {
          transform.position.set(root.x, root.y, root.z).sub(lod.position);
          transform.scale.set(root.scale, root.scale * (0.93 + 0.14 * root.hue), root.scale);
          transform.rotation.y = root.turn;
          transform.updateMatrix();
          plants.setMatrixAt(i, transform.matrix);
          plants.setColorAt(i, new THREE.Color(0.82 + root.hue * 0.18, 0.90 + root.hue * 0.10, 0.88 + 0.12 * (1 - root.hue)));
        }
        plants.computeBoundingSphere();
        plants.castShadow = level === 0;
        plants.receiveShadow = true;
        layer.add(plants);
      }
      lod.addLevel(layer, level === 0 ? 0 : (density < 1 ? 25 : 36), 0.12);
    }
    lod.addLevel(new THREE.Group(), density < 1 ? 62 : 83, 0.12);
    group.add(lod);
  }
  return group;
}
