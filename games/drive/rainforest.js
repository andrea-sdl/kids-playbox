// The plants share instanced meshes by district. Fern pinnae and heliconia
// blades have real folds. Only the small sprays at the ends of the giant
// trees use a cutout, wrapped over the spreading branch tips.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

const TAU = Math.PI * 2;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const offset = (p, angle, reach, height) =>
  vector(p.x + Math.cos(angle) * reach, p.y + height, p.z + Math.sin(angle) * reach);

class PlantGeometry {
  positions = [];
  colors = [];
  uvs = [];
  flex = [];
  indices = [];
  color = new THREE.Color();

  vertex(p, tint, light = 1, wind = 0, u = 0.1, v = 0.5) {
    this.positions.push(p.x, p.y, p.z);
    this.color.set(tint);
    this.colors.push(this.color.r * light, this.color.g * light, this.color.b * light);
    this.uvs.push(u, v);
    this.flex.push(wind);
    return this.flex.length - 1;
  }

  strip(start, rows, columns) {
    for (let j = 0; j < rows - 1; j += 1) {
      for (let i = 0; i < columns - 1; i += 1) {
        const a = start + j * columns + i;
        this.indices.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
      }
    }
  }

  stem(points, radii, tint, sides = 6) {
    const start = this.flex.length;
    const axis = points.at(-1).clone().sub(points[0]).normalize();
    const reference = Math.abs(axis.z) < 0.85 ? vector(0, 0, 1) : vector(1, 0, 0);
    const across = axis.clone().cross(reference).normalize();
    const other = axis.clone().cross(across).normalize();
    points.forEach((point, j) => {
      for (let i = 0; i <= sides; i += 1) {
        const angle = (TAU * i) / sides;
        const radius = radii[j] * (1 + 0.08 * Math.cos(angle * 3 + point.y));
        const p = point
          .clone()
          .addScaledVector(across, radius * Math.cos(angle))
          .addScaledVector(other, radius * Math.sin(angle));
        this.vertex(
          p,
          tint,
          0.84 + 0.16 * (0.5 + 0.5 * Math.sin(angle * 3)),
          0,
          0.005 + (i / sides) * 0.117,
          0.01 + (j / (points.length - 1)) * 0.98,
        );
      }
    });
    this.strip(start, points.length, sides + 1);
  }

  geometry() {
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    result.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    result.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    result.setAttribute('flex', new THREE.Float32BufferAttribute(this.flex, 1));
    result.setIndex(this.indices);
    result.computeVertexNormals();
    result.computeBoundingSphere();
    return result;
  }
}

// A folded, tapered blade rises from its petiole, then rolls over under
// its own weight. The narrow, raised middle vein catches direct sun.
function blade(mesh, root, angle, reach, rise, droop, width, tint, rows, wave = 0) {
  const start = mesh.flex.length;
  const dx = Math.cos(angle),
    dz = Math.sin(angle);
  for (let j = 0; j <= rows; j += 1) {
    const t = j / rows;
    const half = width * Math.max(0.008, Math.sin(Math.PI * t) ** 0.74);
    const mid = offset(root, angle, t * reach, t * rise - t * t * droop);
    for (const rib of [-1, -0.035, 0.035, 1]) {
      const rim = Math.abs(rib);
      const curl = half * (0.26 * rim - 0.1 * Math.sin(j * 2.4 + wave) * rim);
      const p = vector(mid.x - dz * rib * half, mid.y - curl, mid.z + dx * rib * half);
      let light = 0.71 + t * 0.32;
      if (rim < 0.1) light *= 1.21;
      if (rim > 0.9) light *= 0.93 + 0.05 * Math.sin(j + wave);
      mesh.vertex(p, tint, light, 0.014 + t * t * 0.024);
    }
  }
  mesh.strip(start, rows + 1, 4);
}

function fern(mesh, detailed, rng) {
  const root = vector(0, 0.035, 0);
  const count = detailed ? 10 : 7,
    pairs = detailed ? 10 : 6;
  for (let i = 0; i < count; i += 1) {
    const a = i * 2.39996 + rng() * 0.3;
    const reach = 0.55 + rng() * 0.53,
      height = 0.68 + rng() * 0.53;
    const rib = (t) => offset(root, a, reach * t, height * (1.85 * t - 1.44 * t * t));
    const tint = ['#578443', '#729748', '#426b37', '#849d4b'][i % 4];
    const spine = [0, 0.33, 0.66, 1].map(rib);
    mesh.stem(spine, [0.015, 0.012, 0.008, 0.003], '#7a9952', 4);
    for (let j = 1; j <= pairs; j += 1) {
      const t = 0.12 + (0.84 * j) / pairs;
      const span = (0.047 + 0.2 * Math.sin(t * Math.PI) ** 0.76) * reach;
      for (const side of [-1, 1]) {
        const start = rib(t - (side > 0 ? 0.021 : 0));
        const head = a + side * (0.8 + 0.41 * (1 - t));
        const tip = offset(start, head, span, 0.01 - 0.1 * span);
        const mid = start.clone().lerp(tip, 0.49);
        const width = (0.026 + 0.028 * (1 - t)) * (detailed ? 1 : 1.45);
        const left = offset(mid, head - Math.PI / 2, width, 0.008);
        const right = offset(mid, head + Math.PI / 2, width, -0.004);
        mid.y += 0.024;
        const k = mesh.vertex(start, tint, 0.72, 0.012);
        mesh.vertex(left, tint, 0.9, 0.02);
        mesh.vertex(mid, tint, 1.13, 0.02);
        mesh.vertex(right, tint, 0.84, 0.02);
        mesh.vertex(tip, tint, 1.01, 0.031);
        mesh.indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 1, k + 4, k + 2, k + 2, k + 4, k + 3);
      }
    }
  }
}

function heliconia(mesh, detailed, rng) {
  const stems = detailed ? 5 : 4;
  for (let i = 0; i < stems; i += 1) {
    const a = i * 2.4 + rng() * 0.43;
    const base = offset(vector(0, -0.03, 0), a, rng() * 0.18, 0);
    const joint = offset(base, a, 0.12 + rng() * 0.22, 0.53 + rng() * 0.48);
    mesh.stem([base, joint], [0.04, 0.023], '#7f965a', 5);
    blade(
      mesh,
      joint,
      a,
      0.4 + rng() * 0.56,
      0.84 + rng() * 0.43,
      0.42 + rng() * 0.38,
      0.105 + rng() * 0.088,
      i % 2 ? '#527944' : '#739052',
      detailed ? 6 : 3,
      i,
    );
  }
  const flower = vector(0.12, 0.89, -0.08);
  mesh.stem([vector(0, -0.02, 0), flower, vector(0.19, 1.49, -0.08)], [0.027, 0.019, 0.01], '#8f8451', 5);
  for (let j = 0; j < 4; j += 1) {
    const root = vector(0.12 + j * 0.018, 0.97 + j * 0.126, -0.08);
    const direction = j % 2 ? 0.47 : Math.PI + 0.34;
    blade(
      mesh,
      root,
      direction,
      0.28 - 0.035 * j,
      0.085 + j * 0.005,
      -0.065,
      0.043,
      j % 2 ? '#d2703b' : '#ba5839',
      3,
    );
  }
}

function understoryShrub(mesh, detailed, rng) {
  const count = detailed ? 7 : 5;
  for (let i = 0; i < count; i += 1) {
    const angle = i * 2.4 + rng() * 0.27;
    const root = offset(vector(0, -0.03, 0), angle, 0.1, 0);
    const top = offset(root, angle, 0.45 + 0.28 * rng(), 0.6 + 0.43 * rng());
    const mid = root.clone().lerp(top, 0.52);
    mid.y += 0.15;
    mesh.stem([root, mid, top], [0.023, 0.014, 0.005], '#797b52', 5);
    const nodes = detailed ? 5 : 3;
    for (let node = 1; node <= nodes; node += 1) {
      const t = node / nodes;
      const position = mid.clone().lerp(top, t);
      for (const side of [-1, 1]) {
        const width = 0.083 - 0.035 * t;
        blade(
          mesh,
          position,
          angle + side * (0.79 + 0.15 * node),
          0.31 - 0.12 * t,
          0.12,
          0.14,
          width,
          node === nodes ? '#8e9f5d' : '#5a804a',
          detailed ? 3 : 2,
        );
      }
    }
  }
}

function crownSpray(mesh, root, angle, length, width, rise, tint, detailed) {
  const first = mesh.flex.length;
  const rows = detailed ? [0, 0.52, 1] : [0, 1];
  for (const t of rows) {
    const spread = width * (0.67 + 0.33 * Math.sin(Math.PI * t));
    const center = offset(root, angle, t * length, rise * t + Math.sin(Math.PI * t) * width * 0.42);
    for (const side of [-1, 0, 1]) {
      const p = offset(center, angle + Math.PI / 2, side * spread, -Math.abs(side) * width * 0.27);
      mesh.vertex(
        p,
        tint,
        0.76 + 0.22 * t + 0.07 * (1 - Math.abs(side)),
        t * 0.007,
        0.256 + (side + 1) * 0.366,
        0.015 + t * 0.97,
      );
    }
  }
  mesh.strip(first, rows.length, 3);
}

// A branch ends in a loose fan. Its inside shoots reach up for light,
// while older wood droops below the rim. Gaps remain visible from below.
function crownLobe(mesh, center, width, height, angle, tint, shoots) {
  for (let i = 0; i < shoots; i += 1) {
    const bearing = angle + i * 2.4;
    const outward = (i + 0.4) / shoots;
    const root = offset(center, bearing, width * outward * 0.32, height * (0.32 - outward));
    const length = width * (0.52 + outward * 0.74);
    const rise = height * (1.42 - outward * 2.08);
    crownSpray(mesh, root, bearing, length, width * (0.63 + 0.20 * Math.sin(bearing)), rise, tint, shoots > 5);
  }
}

// The outer forest keeps the stepped profile and the gaps between boughs.
function distantCanopy(mesh, rng) {
  const base = vector(0, -0.03, 0),
    fork = vector(0.01, 0.47, 0.01);
  mesh.stem([base, fork, vector(0.02, 0.88, 0.03)], [0.051, 0.025, 0.01], '#b1aa89', 5);
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5,
      a = i * 2.39996 + rng() * 0.43;
    const tip = offset(fork, a, 0.25 - 0.18 * t, 0.16 + 0.35 * t);
    mesh.stem([fork, tip], [0.021, 0.006], '#b5ad8e', 3);
    crownLobe(mesh, tip, 0.18 + 0.065 * rng(), 0.096 + rng() * 0.04, a, '#f3f6d8', 5);
    for (let side = 0; side < 2; side += 1) {
      const direction = a + side * 2.15;
      const root = offset(tip, direction, 0.11, 0.005);
      crownSpray(mesh, root, direction, 0.18, 0.12, 0.018 - side * 0.032, '#d3e2be', false);
    }
  }
}

function canopyTree(mesh, detailed, rng) {
  const wood = '#ada58b';
  const base = vector(0, -0.02, 0),
    fork = vector(0.026, 0.52, 0.008);
  mesh.stem(
    [base, vector(-0.02, 0.17, 0.016), vector(0.016, 0.34, -0.01), fork, vector(0.006, 0.85, 0.05)],
    [0.062, 0.045, 0.033, 0.028, 0.009],
    wood,
    detailed ? 10 : 7,
  );
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * TAU) / 6 + rng() * 0.31;
    const foot = offset(base, angle, 0.13 + rng() * 0.06, 0);
    const knee = offset(base, angle, 0.068, 0.059);
    const join = offset(base, angle, 0.021, 0.21 + rng() * 0.1);
    const start = mesh.flex.length;
    for (const [p, width, height] of [
      [foot, 0.01, 0.019],
      [knee, 0.024, 0.07],
      [join, 0.025, 0.043],
    ]) {
      for (const side of [-1, 0, 1]) {
        const point = offset(p, angle + Math.PI / 2, side * width, side === 0 ? height : 0);
        mesh.vertex(
          point,
          wood,
          0.69 + 0.2 * (side === 0),
          0,
          0.013 + 0.05 * (1 + side),
          Math.max(0.02, point.y * 3),
        );
      }
    }
    mesh.strip(start, 3, 3);
  }
  const branches = detailed ? 13 : 9;
  for (let i = 0; i < branches; i += 1) {
    const t = i / branches,
      a = i * 2.39996 + rng() * 0.36;
    const reach = 0.29 - t * 0.14 + rng() * 0.045;
    const from = vector(0.02, 0.37 + 0.43 * t, 0.01);
    const elbow = offset(from, a, reach * 0.51, 0.11);
    const tip = offset(elbow, a + (rng() - 0.5) * 0.44, reach * 0.52, 0.054 + 0.053 * t);
    mesh.stem([from, elbow, tip], [0.021 - 0.01 * t, 0.012, 0.006], wood, detailed ? 6 : 4);
    const lobe = offset(tip, a, 0.02, 0.053);
    crownLobe(mesh, lobe, 0.147 + rng() * 0.055, 0.084 + rng() * 0.044, a, '#e1ecc7', detailed ? 8 : 6);
    if (i % 3 === 0) {
      // Aerial roots hang from the larger lateral branches. The mature
      // root reaches the ground and the younger strands end in the air.
      const hanging = i === 0 ? 0.004 : 0.22 + 0.05 * (i % 4);
      const middle = offset(tip, a + 0.34, 0.012, -0.18);
      const foot = vector(middle.x + 0.012, hanging, middle.z - 0.012);
      mesh.stem([foot, middle, tip], [i === 0 ? 0.0062 : 0.0016, 0.003, 0.0046], '#a6a281', 4);
      const epiphyte = offset(tip, a, 0.071, 0.046);
      crownSpray(mesh, epiphyte, a, 0.035, 0.048, -0.2, '#b3d6a0', detailed);
      crownSpray(mesh, epiphyte, a + 1.23, 0.057, 0.036, -0.14, '#c7dda5', detailed);
    }
    for (const side of [-1, 1]) {
      const azimuth = a + side * 0.76;
      const cluster = offset(tip, azimuth, 0.055, 0.038 + rng() * 0.026);
      mesh.stem([elbow, cluster], [0.009, 0.004], wood, 4);
      const fans = detailed ? 9 : 5;
      for (let leaf = 0; leaf < fans; leaf += 1) {
        const direction = leaf * 2.39996 + azimuth;
        const root = offset(cluster, direction, 0.027 * (leaf % 3), 0.021 * (leaf % 3));
        const length = (detailed ? 0.118 : 0.154) + rng() * 0.055;
        const width = (detailed ? 0.067 : 0.1) + rng() * 0.02;
        crownSpray(
          mesh,
          root,
          direction,
          length,
          width,
          0.051 - (leaf % 3) * 0.054,
          ['#ced6b1', '#bfc9a3', '#bac49c', '#dde2bf'][leaf % 4],
          detailed,
        );
      }
    }
  }
}

// Lightweight bark and leaves while the photographic atlas loads. The same
// UVs and alpha cutouts work when the picture is unavailable.
export function crownTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d'),
    rng = random(991);
  ctx.fillStyle = '#918b75';
  ctx.fillRect(0, 0, 66, 512);
  for (let i = 0; i < 500; i += 1) {
    const x = rng() * 66,
      y = rng() * 550 - 35;
    ctx.strokeStyle = i % 3 ? 'rgba(75,70,53,.42)' : 'rgba(187,182,145,.62)';
    ctx.lineWidth = 0.6 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 3, y + 11, x + (rng() - 0.5) * 8, y + 8 + rng() * 52);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(129, 0);
  ctx.scale(381 / 256, 2);
  function twig(x, y, tx, ty, w) {
    ctx.strokeStyle = '#768357';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  function leaf(x, y, tx, ty, width, shade) {
    const dx = tx - x,
      dy = ty - y,
      length = Math.hypot(dx, dy),
      nx = (-dy / length) * width,
      ny = (dx / length) * width;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(
      x + dx * 0.32 + nx,
      y + dy * 0.32 + ny,
      x + dx * 0.72 + nx * 0.65,
      y + dy * 0.72 + ny * 0.65,
      tx,
      ty,
    );
    ctx.bezierCurveTo(
      x + dx * 0.65 - nx,
      y + dy * 0.65 - ny,
      x + dx * 0.2 - nx * 0.68,
      y + dy * 0.2 - ny * 0.68,
      x,
      y,
    );
    ctx.fill();
    twig(x, y, x + dx * 0.82, y + dy * 0.82, 0.51);
  }
  const shades = ['#628442', '#85a35a', '#6b914c', '#78984f', '#8ba35d', '#547a43'];
  twig(129, 250, 124, 20, 2.1);
  for (let row = 0; row < 8; row += 1) {
    const y = 224 - row * 25;
    for (const side of [-1, 1]) {
      const reach = (48 + 42 * Math.sin(((row + 0.7) * Math.PI) / 9)) * side;
      const ex = 126 + reach,
        ey = y - 45 - rng() * 15;
      twig(126, y, ex, ey, 1.3);
      for (let j = 0; j < 7; j += 1) {
        const t = (j + 0.25) / 7,
          x = 126 + reach * t,
          sy = y + (ey - y) * t;
        const direction = j % 2 ? 1 : -1;
        leaf(
          x,
          sy,
          x + side * (12 + rng() * 16),
          sy - 12 + direction * (13 + rng() * 11),
          6.5 + rng() * 5.8,
          shades[(row + j + (side > 0 ? 0 : 1)) % shades.length],
        );
      }
    }
  }
  ctx.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function windShader(shader, wind) {
  shader.uniforms.windTime = wind;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float flex; uniform float windTime;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float gust = sin(windTime * 1.1 + 0.21 * instanceMatrix[3].x + 0.14 * instanceMatrix[3].z + position.y);
      transformed.x += flex * gust;
      transformed.z += flex * 0.37 * sin(windTime * 1.7 + position.x * 2.0);`,
    );
}

// The local cutoff is per district rather than per specimen, keeping the
// submission count bounded. Opaque/cutout depth never needs sorting.
export function rainforestPlants(spots, giants, low, wind, map = null) {
  const group = new THREE.Group();
  if (!spots.length) return group;
  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.88,
    side: THREE.DoubleSide,
    alphaTest: map ? 0.31 : 0,
    alphaToCoverage: Boolean(map),
    envMapIntensity: 0.4,
  });
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map,
    alphaTest: material.alphaTest,
    side: THREE.DoubleSide,
  });
  if (map) {
    // All districts and detail levels share this lit/depth pair.
    group.userData.atlasMaterials = [material, depth];
  }
  depth.onBeforeCompile = (shader) => windShader(shader, wind);
  material.onBeforeCompile = (shader) => {
    windShader(shader, wind);
    if (giants)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nif(vMapUv.x > 0.25) normal *= faceDirection;',
      );
  };
  const species = giants ? [canopyTree] : [fern, heliconia, understoryShrub];
  const geometries = species.map((grow, k) =>
    [true, false].map((detailed) => {
      const mesh = new PlantGeometry();
      grow(mesh, detailed, random(209 + 31 * k));
      return mesh.geometry();
    }),
  );
  if (giants) {
    const mesh = new PlantGeometry();
    distantCanopy(mesh, random(209));
    geometries[0].push(mesh.geometry());
  }
  const levels = giants ? [0, low ? 32 : 56, low ? 76 : 110] : [0, low ? 28 : 47];
  const cells = new Map(),
    cellSize = giants ? 90 : 48;
  for (const spot of spots) {
    const key = Math.floor(spot.x / cellSize) + ',' + Math.floor(spot.z / cellSize);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(spot);
  }
  const pose = new THREE.Object3D(),
    tint = new THREE.Color();
  for (const cell of cells.values()) {
    const center = cell.reduce((p, s) => p.add(vector(s.x, s.y, s.z)), vector(0, 0, 0)).divideScalar(cell.length);
    const lod = new THREE.LOD();
    lod.position.copy(center);
    const bySpecies = species.map(() => []);
    for (const spot of cell) {
      const pattern = Math.abs(Math.sin(spot.x * 0.087 + spot.z * 0.121));
      let kind = 0;
      if (!giants && pattern > 0.52) kind = pattern > 0.91 ? 1 : 2;
      bySpecies[kind].push(spot);
    }
    for (const [detail, distance] of levels.entries()) {
      const level = new THREE.Group();
      bySpecies.forEach((locations, kind) => {
        if (!locations.length) return;
        const mesh = new THREE.InstancedMesh(geometries[kind][detail], material, locations.length);
        mesh.customDepthMaterial = depth;
        mesh.castShadow = detail === 0 && !low;
        mesh.receiveShadow = true;
        locations.forEach((spot, i) => {
          const phase = Math.sin(spot.x * 0.59 + spot.z * 0.27);
          const height = giants ? spot.canopyHeight ?? 21.0 + 4.0 * phase : spot.height ?? 1.35 + 0.36 * phase;
          pose.position.set(spot.x - center.x, spot.y - center.y, spot.z - center.z);
          pose.rotation.set(0, spot.x * 0.28 + spot.z * 0.65, 0);
          const span = height * (spot.crownSpan ?? 1);
          pose.scale.set(span * (0.95 + 0.09 * Math.sin(spot.x)), height, span);
          pose.updateMatrix();
          mesh.setMatrixAt(i, pose.matrix);
          tint.setRGB(0.91 + 0.06 * phase, 0.96 + 0.04 * phase, 0.9 + 0.06 * Math.cos(spot.z));
          mesh.setColorAt(i, tint);
        });
        mesh.computeBoundingSphere();
        mesh.boundingSphere.radius += giants ? 0.22 : 0.055;
        level.add(mesh);
      });
      lod.addLevel(level, distance, 0.12);
    }
    lod.addLevel(new THREE.Group(), giants ? (low ? 330 : 460) : low ? 130 : 175, 0.1);
    group.add(lod);
  }
  return group;
}
