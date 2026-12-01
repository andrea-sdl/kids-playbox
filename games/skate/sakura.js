// The tree forks low and carries blossoms on the outside of its scaffold
// branches. Each textured spray is a curled ribbon attached to a real twig.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

const TAU = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);

function surface() {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function addVertex(buffer, p, normal, u, v, color) {
  buffer.positions.push(p.x, p.y, p.z);
  buffer.normals.push(normal.x, normal.y, normal.z);
  buffer.uvs.push(u, v);
  buffer.colors.push(color.r, color.g, color.b);
}

function geometry(buffer) {
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(buffer.positions, 3));
  mesh.setAttribute('normal', new THREE.Float32BufferAttribute(buffer.normals, 3));
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uvs, 2));
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(buffer.colors, 3));
  mesh.setIndex(buffer.indices);
  mesh.computeBoundingSphere();
  return mesh;
}

function reach(start, angle, distance, rise) {
  return new THREE.Vector3(start.x + Math.cos(angle) * distance, start.y + rise, start.z + Math.sin(angle) * distance);
}

function woodyLimb(buffer, path, radii, sides, pigment) {
  if (sides >= 6) {
    const spine = new THREE.CatmullRomCurve3(path);
    path = spine.getPoints((path.length - 1) * 2);
    radii = radii.flatMap((r, i, ring) => i + 1 < ring.length ? [r, (r + ring[i + 1]) / 2] : [r]);
  }
  const start = buffer.positions.length / 3;
  const acrossBark = TAU * radii[0] * 8;
  const grain = path[0].x + path[0].z * 1.6;
  let length = 0;
  let across = new THREE.Vector3(1, 0, 0);
  for (let row = 0; row < path.length; row += 1) {
    const center = path[row];
    const axis = path[Math.min(path.length - 1, row + 1)].clone().sub(path[Math.max(0, row - 1)]).normalize();
    across.addScaledVector(axis, -axis.dot(across)).normalize();
    const around = axis.clone().cross(across);
    if (row) length += center.distanceTo(path[row - 1]);
    for (let col = 0; col <= sides; col += 1) {
      const t = TAU * col / sides;
      const n = across.clone().multiplyScalar(Math.cos(t)).addScaledVector(around, Math.sin(t));
      const radius = radii[row] * (1 + 0.09 * Math.cos(3 * t + 0.5 * row));
      addVertex(buffer, center.clone().addScaledVector(n, radius), n, grain + col / sides * acrossBark, length * 8, pigment);
      if (!row || !col) continue;
      const d = start + row * (sides + 1) + col;
      const a = d - sides - 2;
      buffer.indices.push(a, a + 1, d, a, d, d - 1);
    }
  }
}

function flowerSpray(buffer, start, end, width, roll, tile, color, distant) {
  const axis = end.clone().sub(start);
  const side = axis.clone().cross(up).normalize().applyAxisAngle(axis.clone().normalize(), roll);
  const facing = side.clone().cross(axis).normalize();
  const base = buffer.positions.length / 3;
  const rows = distant ? 1 : 2;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const twist = (t - 0.25) * 0.61 * Math.sin(start.x * 38 + end.y * 24);
    const across = side.clone().applyAxisAngle(axis.clone().normalize(), twist);
    const center = start.clone().addScaledVector(axis, t);
    center.y += Math.sin(Math.PI * t) * axis.length() * 0.13;
    for (let col = -1; col <= 1; col++) {
      // The cut stems in the photographs sit slightly left of tile centre.
      const offset = col + (tile % 2 ? 0.10 : 0.035);
      const point = center.clone().addScaledVector(across, width * offset * (0.62 + 0.38 * t));
      point.addScaledVector(facing, -width * Math.abs(col) * 0.28);
      const normal = new THREE.Vector3(point.x * 1.65 + side.x * col * 0.13,
        0.27 + point.y * 0.38, point.z * 1.65 + side.z * col * 0.13).normalize();
      const u = (tile % 2 + 0.006 + (col + 1) * 0.494) / 2;
      const v = (1 - Math.floor(tile / 2) + 0.018 + t * 0.976) / 2;
      addVertex(buffer, point, normal, u, v, color);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 2; col++) {
      const i = base + row * 3 + col;
      buffer.indices.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
    }
  }
}

// A cupped five-petal flower around a photographed centre. All flowers
// share the spray atlas and the same draw as the larger blossom clusters.
function floret(buffer, center, face, radius, turn, color) {
  const right = face.clone().cross(up).normalize().applyAxisAngle(face, turn);
  const along = face.clone().cross(right);
  const first = buffer.positions.length / 3;
  function point(x, y, depth) {
    const p = center.clone().addScaledVector(right, x * radius).addScaledVector(along, y * radius).addScaledVector(face, depth * radius);
    const n = face.clone().addScaledVector(right, -0.36 * x).addScaledVector(along, -0.36 * y).normalize();
    addVertex(buffer, p, n, (340 + 32 * x) / 1254, 1 - (108 - 32 * y) / 1254, color);
    return buffer.positions.length / 3 - 1;
  }
  point(0, 0, 0);
  for (let petal = 0; petal < 5; petal++) {
    const angle = 0.40 + petal * TAU / 5;
    const c = Math.cos(angle), s = Math.sin(angle);
    const mid = point(c * 0.56, s * 0.56, 0.085);
    for (const [wide, reach, cup] of [[-0.30, 0.36, 0.12], [-0.40, 0.74, 0.24],
      [-0.19, 0.99, 0.26], [0, 0.91, 0.18], [0.20, 1.0, 0.24], [0.40, 0.73, 0.22], [0.30, 0.36, 0.12]]) {
      point(c * reach - s * wide, s * reach + c * wide, cup);
    }
    buffer.indices.push(first, mid + 1, mid, first, mid, mid + 7);
    for (let k = 1; k < 7; k++) buffer.indices.push(mid, mid + k, mid + k + 1);
  }
}

// The weight of the flowers bends the outside branches. Shorter upright
// spurs near each fork fill the crown without hiding the older timber.
function floweringBranch(wood, petals, joint, shoulder, tip, angle, bark, rand, level, photo) {
  const cool = new THREE.Color('#f4b7c8'), pale = new THREE.Color('#fff6ed');
  for (let fan = 0; fan < 5; fan++) {
    const stop = fan / 4;
    const at = stop < 0.5 ? joint.clone().lerp(shoulder, stop * 2) : shoulder.clone().lerp(tip, 2 * stop - 1);
    const bearing = angle + (fan % 2 ? 1 : -1) * (0.42 + rand() * 0.79);
    const elbow = reach(at, bearing, 0.074 + rand() * 0.072, 0.048 + rand() * 0.072);
    const twig = reach(elbow, bearing + 0.15, 0.045 + rand() * 0.085, 0.045 - 0.082 * stop + rand() * 0.042);
    if (level < 2) woodyLimb(wood, [at, elbow, twig], [0.008, 0.0044, 0.0015], level ? 3 : 5, bark);
    if (level === 0 && photo) {
      // Short flower stalks hang from last year's wood, outside the denser sprays.
      for (let i = 0; i < 4; i++) {
        const direction = bearing + i * 1.80 + fan;
        const spur = elbow.clone().lerp(twig, 0.46 + i * 0.16);
        const flower = reach(spur, direction, 0.009 + i * 0.0016, -0.011 + 0.004 * Math.cos(direction));
        woodyLimb(wood, [spur, flower], [0.00094, 0.00049], 3, cool);
        const face = new THREE.Vector3(Math.cos(direction), -0.38 + i * 0.14, Math.sin(direction)).normalize();
        floret(petals, flower, face, 0.0031 + i * 0.00042, direction * 2.7, pale);
      }
    }
    for (let sprig = 0; sprig < 7; sprig++) {
      const f = sprig / 6;
      const azimuth = bearing + (sprig % 2 ? 1 : -1) * (0.23 + rand() * 1.2);
      const base = elbow.clone().lerp(twig, 0.04 + 0.94 * f);
      const size = 0.066 + rand() * 0.063;
      const length = size * (1 + level * 0.23);
      const rise = 0.073 * (1 - stop) + (rand() - 0.48 - f * 0.36) * 0.116;
      const end = reach(base, azimuth, length, rise);
      const width = length * (0.51 + rand() * 0.21);
      const roll = (rand() - 0.50) * 2.85;
      const tile = Math.floor(rand() * 4);
      const color = cool.clone().lerp(pale, rand()).multiplyScalar(0.79 + 0.21 * stop + rand() * 0.12);
      if (sprig % (level + 1) === 0) flowerSpray(petals, base, end, width, roll, tile, color, level === 2);
    }
  }
}

function treeModel(seed, level, barkMap, photo) {
  const rand = random(seed), wood = surface(), petals = surface();
  const bark = new THREE.Color(barkMap ? '#e5d6cd' : '#65504f');
  const foot = new THREE.Vector3(0, -0.07, 0);
  const knee = new THREE.Vector3(0.018 + 0.040 * rand(), 0.18, -0.025);
  const fork = new THREE.Vector3(knee.x + 0.035, 0.29 + 0.05 * rand(), -0.008);
  const trunk = [foot, new THREE.Vector3(-0.005, 0.02, 0), knee, fork];
  woodyLimb(wood, trunk, [0.075, 0.046, 0.035, 0.032], level === 2 ? 6 : 12, bark);
  for (let arm = 0; arm < 7; arm++) {
    const angle = arm * 2.4 + rand() * 0.52;
    const root = knee.clone().lerp(fork, (arm + 1) / 7);
    const upright = arm > 4;
    const joint = reach(root, angle - 0.27, 0.072 + 0.083 * rand(), 0.13 + 0.10 * rand());
    const shoulder = reach(joint, angle + 0.18, upright ? 0.054 : 0.145, upright ? 0.24 : 0.092);
    const tip = reach(shoulder, angle - 0.27, upright ? 0.091 : 0.16, upright ? 0.11 : 0.027);
    const radius = 0.016 + rand() * 0.009;
    woodyLimb(wood, [root, joint, shoulder, tip], [radius, radius * 0.79, 0.009, 0.0025], level === 2 ? 4 : 7, bark);
    floweringBranch(wood, petals, joint, shoulder, tip, angle, bark, rand, level, photo);
  }
  return [geometry(wood), geometry(petals)];
}

// InstancedMesh.copy omits customDepthMaterial. Keep the same wind and
// flower cutouts in shadow maps when the endless hill clones its scenery.
class CherryMesh extends THREE.InstancedMesh {
  copy(source, recursive) {
    super.copy(source, recursive);
    this.customDepthMaterial = source.customDepthMaterial;
    return this;
  }
}

function cherryWind(shader, clock) {
  shader.uniforms.orchardTime = clock;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float orchardTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 location = instanceMatrix[3].xz;
      float phase = dot(location, vec2(-.12, .031));
      float gust = sin(orchardTime * 1.35 + phase) + .42 * sin(orchardTime * 2.43 + phase * .71);
      float bend = smoothstep(.18, .96, position.y);
      vec2 breeze = normalize(vec2(-1., .32));
      vec2 local = vec2(dot(normalize(instanceMatrix[0].xz), breeze), dot(normalize(instanceMatrix[2].xz), breeze));
      transformed.xz += local * gust * bend * bend * .011;
    `);
}

// A distant, lightly pinked crown in the same position if the atlas cannot
// load. Coverage stays on the branches even on a failed network request.
function blossomFallback() {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  const rand = random(511);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4 % 32 + 0.5) / 16 - 1;
    const y = (Math.floor(i / 4 / size) % 32 + 0.5) / 32;
    const spread = Math.sin(Math.PI * y) * 0.95;
    pixels[i] = 252;
    pixels[i + 1] = 175 + rand() * 52;
    pixels[i + 2] = 200 + rand() * 40;
    pixels[i + 3] = Math.abs(x) < spread && rand() < 0.37 ? 255 : 0;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.needsUpdate = true;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function sakuraGrove(spots, blossomMap, barkMap, clock) {
  const group = new THREE.Group();
  if (!spots.length) return group;
  const atlas = blossomMap || blossomFallback();
  const bark = new THREE.MeshStandardMaterial({ map: barkMap || null, vertexColors: true, roughness: 0.92 });
  const flowers = new THREE.MeshStandardMaterial({
    map: atlas, vertexColors: true, alphaTest: 0.29, side: THREE.DoubleSide, roughness: 0.91, envMapIntensity: 0.42,
  });
  const woodDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const petalDepth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: flowers.alphaTest, side: THREE.DoubleSide,
  });
  for (const material of [woodDepth, petalDepth, bark, flowers]) {
    material.onBeforeCompile = (shader) => {
      cherryWind(shader, clock);
      if (material === flowers) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;');
      }
    };
  }
  if (!blossomMap) flowers.addEventListener('dispose', () => atlas.dispose());
  const templates = [0, 1, 2].map((level) => [71, 329].map((seed) => treeModel(seed, level, barkMap, blossomMap)));
  const cells = new Map();
  spots.forEach((spot, i) => {
    const cell = Math.floor(spot.z / 58);
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push({ ...spot, variant: i % 2 });
  });
  const pose = new THREE.Object3D();
  for (const trees of cells.values()) {
    const lod = new THREE.LOD();
    trees.forEach(({ x, y, z }) => lod.position.add(new THREE.Vector3(x, y, z)));
    lod.position.divideScalar(trees.length);
    for (const [level, shapes] of templates.entries()) {
      const detail = new THREE.Group();
      for (const [variant, pair] of shapes.entries()) {
        const placed = trees.filter((tree) => tree.variant === variant);
        if (!placed.length) continue;
        pair.forEach((shape, i) => {
          const mesh = new CherryMesh(shape, i === 0 ? bark : flowers, placed.length);
          mesh.customDepthMaterial = i === 0 ? woodDepth : petalDepth;
          placed.forEach(({ x, y, z, turn, tall }, j) => {
            pose.position.set(x, y, z).sub(lod.position);
            pose.rotation.y = turn;
            const width = tall * (0.99 + 0.11 * Math.sin(z * 0.53 + x));
            pose.scale.set(width, tall, width);
            pose.updateMatrix();
            mesh.setMatrixAt(j, pose.matrix);
          });
          mesh.castShadow = level === 0;
          mesh.receiveShadow = true;
          mesh.computeBoundingSphere();
          detail.add(mesh);
        });
      }
      lod.addLevel(detail, [0, 48, 149][level], 0.1);
    }
    group.add(lod);
  }
  return group;
}
