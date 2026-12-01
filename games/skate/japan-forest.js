// The same scaffold grows through all three resolutions. Nearby crowns have
// individual shoots; distant crowns retain the projecting terminal branches.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

const turn = Math.PI * 2;
const boughColor = new THREE.Color('#9c826c');

function arrays() {
  return { positions: [], colors: [], uv: [], indices: [] };
}

function vertex(out, p, color, u, v) {
  const index = out.positions.length / 3;
  out.positions.push(p.x, p.y, p.z);
  out.colors.push(color.r, color.g, color.b);
  out.uv.push(u, v);
  return index;
}

function between(p, a, reach, rise) {
  return new THREE.Vector3(p.x + Math.cos(a) * reach, p.y + rise, p.z + Math.sin(a) * reach);
}

// Bark and the two foliage cutouts share one material and one draw call.
function limb(out, points, radii, count) {
  const first = out.positions.length / 3;
  let length = 0;
  let across = new THREE.Vector3(1, 0, 0);
  for (const [j, p] of points.entries()) {
    const next = points[Math.min(j + 1, points.length - 1)];
    const prev = points[Math.max(0, j - 1)];
    const axis = next.clone().sub(prev).normalize();
    across.addScaledVector(axis, -axis.dot(across)).normalize();
    const around = axis.clone().cross(across);
    if (j) length += p.distanceTo(prev);
    for (let k = 0; k <= count; k += 1) {
      const t = (k / count) * turn;
      const r = radii[j] * (1 + 0.13 * Math.sin(3 * t) + 0.047 * Math.cos(5 * t + j));
      const point = p
        .clone()
        .addScaledVector(across, r * Math.cos(t))
        .addScaledVector(around, r * Math.sin(t));
      const col = boughColor.clone().multiplyScalar(0.9 + 0.11 * Math.cos(3 * t - 0.8 * j));
      vertex(out, point, col, 0.005 + (0.24 * k) / count, length * 1.52);
      if (!j || !k) continue;
      const d = first + j * (count + 1) + k;
      const a = d - count - 2;
      out.indices.push(a, a + 1, d, a, d, d - 1);
    }
  }
}

function cedarSkeleton(rand) {
  const limbs = [],
    pads = [];
  const lean = 0.036 + rand() * 0.03;
  const stem = [
    new THREE.Vector3(0, -0.064, 0),
    new THREE.Vector3(-0.006, 0.04, 0.015),
    new THREE.Vector3(0.008, 0.29, 0.019),
    new THREE.Vector3(lean, 0.59, -0.006),
    new THREE.Vector3(lean * 0.68, 0.97, -0.016),
  ];
  limbs.push({ path: stem, radii: [0.049, 0.028, 0.021, 0.013, 0.0026], sides: 9 });
  const drift = rand() * turn;
  for (let i = 0; i < 49; i += 1) {
    const h = 0.24 + (i / 49) * 0.73;
    const spread = Math.pow(Math.sin(Math.PI * Math.min(1, (h - 0.11) / 0.93)), 0.69) * (1.07 - h * 0.69);
    const radius = spread * (0.205 + rand() * 0.057);
    const angle = drift + i * 2.4 + rand() * 0.3;
    const root = new THREE.Vector3(lean * Math.sin(h * Math.PI), h + 0.03 * Math.sin(1.7 * i + drift), 0.02 * (1 - 2 * h));
    const joint = between(root, angle, radius * 0.55, -0.031 + 0.042 * h + 0.016 * Math.sin(i * 2.7));
    const end = between(joint, angle + 0.1 * Math.sin(i), radius * 0.53, 0.021);
    limbs.push({ path: [root, joint, end], radii: [0.0075 * (1.15 - h * 0.6), 0.0032, 0.00065], sides: 4 });
    // The branch ends curve back up. Fine side shoots droop below the pad.
    const center = joint.clone().lerp(end, 0.26);
    pads.push({
      center,
      angle,
      width: radius * 0.43,
      length: radius * 0.7,
      height: 0.017 + 0.02 * spread,
      tilt: 0.1 + 0.31 * rand(),
      seed: rand(),
      shade: h,
    });
  }
  pads.push({
    center: new THREE.Vector3(lean * 0.68, 0.948, -0.016),
    angle: drift,
    width: 0.036,
    length: 0.04,
    height: 0.062,
    tilt: 0.05,
    seed: 0.3,
    shade: 1,
  });
  return { limbs, pads };
}

function evergreenSkeleton(rand) {
  const limbs = [],
    pads = [];
  const treeBase = new THREE.Vector3(0, -0.065, 0),
    heel = new THREE.Vector3(-0.013, 0.09, 0.005);
  const fork = new THREE.Vector3(0.025, 0.33, 0.017);
  limbs.push({ path: [treeBase, heel, fork], radii: [0.061, 0.035, 0.031], sides: 9 });
  for (let i = 0; i < 8; i += 1) {
    const a = i * 2.4 + rand() * 0.39;
    const start = heel.clone().lerp(fork, 0.77 + 0.23 * rand());
    const reach = 0.11 + 0.16 * Math.sin(((i + 1) / 10) * Math.PI);
    const joint = between(start, a - 0.12, reach * 0.52, 0.14 + 0.085 * rand());
    const tip = between(joint, a + 0.18, reach * 0.51, 0.17 + 0.061 * rand());
    limbs.push({ path: [start, joint, tip], radii: [0.019 + 0.004 * rand(), 0.014, 0.005], sides: 7 });
    for (let j = 0; j < 4; j += 1) {
      const az = a + (j - 1.5) * 0.64;
      const from = joint.clone().lerp(tip, j * 0.28);
      const outward = 0.052 + 0.087 * rand();
      const pinch = between(from, az - 0.12, outward * 0.65, 0.044);
      const toward = between(pinch, az + 0.14, outward * 0.53, 0.072 + 0.058 * rand());
      limbs.push({ path: [from, pinch, toward], radii: [0.0078, 0.004, 0.0015], sides: 5 });
      pads.push({
        center: toward,
        angle: az,
        width: 0.089 + 0.044 * rand(),
        length: 0.1 + 0.064 * rand(),
        height: 0.07 + 0.047 * rand(),
        tilt: 0.13,
        seed: rand(),
        shade: toward.y,
      });
    }
  }
  // The upright leader fills the crown without closing every gap in it.
  const leader = between(fork, 1, 0.045, 0.51);
  limbs.push({ path: [fork, fork.clone().lerp(leader, 0.54), leader], radii: [0.022, 0.013, 0.0035], sides: 6 });
  for (let k = 0; k < 4; k += 1) {
    const a = k * 2.4;
    pads.push({
      center: between(leader, a, 0.06, 0.025 + 0.018 * Math.sin(k)),
      angle: a,
      width: 0.105,
      length: 0.117,
      height: 0.084,
      tilt: 0.12,
      seed: rand(),
      shade: 1,
    });
  }
  return { limbs, pads };
}

// A botanical spray grows outward from the mass of foliage, with two
// folded faces on either side of the twig. Its ends remain feathered against
// the sky. Each shoot has its own bearing and pitch in three dimensions.
function fringe(out, pad, cedar, level, rand) {
  // Every branch carries an outward terminal spray surrounded by lateral shoots.
  // Distant branches keep their projected silhouette with one folded spray.
  const count = [5, 3, 1][level];
  const stem = new THREE.Color('#a9b5a0');
  const tips = new THREE.Color('#e3e5b9');
  const phase = pad.seed * turn;
  for (let i = 0; i < count; i += 1) {
    const terminal = i === 0;
    const a = terminal ? 0 : phase + ((i - 1) / (count - 1)) * turn + rand() * 0.39;
    const az = pad.angle + a;
    const dx = terminal ? -pad.length * 0.97 : Math.cos(a) * pad.length * 0.13;
    const dz = terminal ? 0 : Math.sin(a) * pad.width * 0.16;
    const ca = Math.cos(pad.angle),
      sa = Math.sin(pad.angle);
    const root = new THREE.Vector3(
      pad.center.x + ca * dx - sa * dz,
      pad.center.y + dx * pad.tilt - pad.height * (terminal ? 0.6 : 0.21),
      pad.center.z + sa * dx + ca * dz
    );
    const span = terminal ? pad.length * 2.65 : pad.length * (0.95 + 0.41 * rand());
    const drop = terminal ? pad.height * (cedar ? 0.83 : 1.45) : span * (rand() * 0.82 - 0.21);
    const width = terminal ? pad.width * 1.51 : span * (cedar ? 0.52 : 0.62);
    const twist = (rand() - 0.5) * (terminal ? 1.6 : 2.68);
    const axis = new THREE.Vector3(Math.cos(az) * span, drop, Math.sin(az) * span);
    const cross = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)).applyAxisAngle(axis.clone().normalize(), twist);
    const pigment = stem.clone().lerp(tips, 0.24 + rand() * 0.62);
    const first = out.positions.length / 3,
      u0 = cedar ? 0.502 : 0.752;
    for (const t of [0, 1]) {
      for (let col = -1; col <= 1; col += 1) {
        const p = root
          .clone()
          .addScaledVector(axis, t)
          .addScaledVector(cross, col * width * (0.72 + 0.28 * t));
        p.y -= Math.abs(col) * width * 0.36;
        vertex(out, p, pigment, u0 + (0.246 * (col + 1)) / 2, 0.004 + 0.992 * t);
      }
    }
    out.indices.push(
      first,
      first + 1,
      first + 3,
      first + 1,
      first + 4,
      first + 3,
      first + 1,
      first + 2,
      first + 4,
      first + 2,
      first + 5,
      first + 4
    );
  }
}

function treeShape(skeleton, cedar, level) {
  const out = arrays(),
    rand = random(cedar ? 199 : 713);
  skeleton.limbs.forEach(({ path, radii, sides }, i) => {
    if (i > 0 && (radii[0] < 0.005 || (level && radii[0] < 0.015))) return;
    limb(out, path, radii, Math.max(3, sides - level * 2));
  });
  skeleton.pads.forEach((pad) => fringe(out, pad, cedar, level, rand));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  geometry.setIndex(out.indices);
  geometry.computeVertexNormals();
  // Both faces of a spray share the soft, outward lighting of its crown.
  const normals = geometry.attributes.normal,
    uv = geometry.attributes.uv,
    p = geometry.attributes.position;
  for (let i = 0; i < normals.count; i += 1) {
    if (uv.getX(i) < 0.5) continue;
    const normal = new THREE.Vector3(p.getX(i), 0.125, p.getZ(i)).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

function surfaceAtlas(source) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    rand = random(640);
  // Bark uses an opaque tile alongside the two photographic branch cutouts.
  ctx.fillStyle = '#c1af9c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 950; i += 1) {
    const x = rand() * 256,
      y = rand() * 256,
      delta = 2 + 21 * rand();
    ctx.strokeStyle = rand() < 0.5 ? '#927e69' : '#ddcab7';
    ctx.lineWidth = 0.5 + rand() * 1.5;
    for (const oy of [0, -256, 256]) {
      ctx.beginPath();
      ctx.moveTo(x, y + oy);
      ctx.quadraticCurveTo(x + 2, y + oy + delta * 0.5, x + rand() * 3 - 1.5, y + oy + delta);
      ctx.stroke();
    }
  }
  const image = source?.image || source;
  if (image) {
    const w = image.width / 2,
      h = image.height / 2;
    ctx.drawImage(image, w, 0, w, h, 512, 0, 256, 256);
    ctx.drawImage(image, 0, 0, w, h, 768, 0, 256, 256);
    // Retain bark and leaf detail from the photo. The input's broadleaf
    // pigments have nearly equal red and green and very little blue. Fit
    // their measured luminance to separate evergreen shadow and tip colors.
    const picture = ctx.getImageData(512, 0, 512, 256);
    const pixels = picture.data;
    const palettes = [
      [[24, 49, 37], [90, 124, 66]],
      [[30, 52, 33], [112, 137, 69]],
    ];
    for (let i = 0; i < pixels.length; i += 4) {
      const cedar = (i / 4) % 512 < 256;
      const [shadow, tip] = palettes[cedar ? 0 : 1];
      const lum = pixels[i] * 0.25 + pixels[i + 1] * 0.62 + pixels[i + 2] * 0.13;
      const tone = THREE.MathUtils.smoothstep(lum, cedar ? 25 : 39, cedar ? 170 : 181);
      for (let c = 0; c < 3; c += 1) pixels[i + c] = shadow[c] + (tip[c] - shadow[c]) * tone;
      // Preserve wispy needles after mip filtering at the far detail level.
      pixels[i + 3] = Math.min(255, pixels[i + 3] * 1.27);
    }
    ctx.putImageData(picture, 512, 0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function japanForest(trees, windTime, foliageMap) {
  const group = new THREE.Group();
  if (!trees.length) return group;
  const map = surfaceAtlas(foliageMap);
  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    roughness: 0.93,
    envMapIntensity: 0.12,
  });
  if (map) material.addEventListener('dispose', () => map.dispose());
  if (windTime)
    material.onBeforeCompile = (shader) => {
      shader.uniforms.treeWindTime = windTime;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
      #ifdef USE_MAP
      if(vMapUv.x>.5) normal *= faceDirection;
      #endif
    `
      );
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float treeWindTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float height = clamp(position.y,0.,1.1);
        vec2 phase = instanceMatrix[3].xz;
        transformed.x += .006*height*height*sin(treeWindTime*1.1+phase.y*.019+phase.x*.033);
      `
      );
    };
  const species = [cedarSkeleton(random(733)), evergreenSkeleton(random(721))];
  const shapes = species.map((s, i) => [0, 1, 2].map((level) => treeShape(s, i === 0, level)));
  const clusters = new Map();
  trees.forEach((tree, i) => {
    const cell = Math.floor(tree.z / 82) + ',' + Math.floor(tree.x / 63);
    if (!clusters.has(cell)) clusters.set(cell, [[], []]);
    const variety = Math.sin(tree.z * 0.049 + tree.x * 0.017) * 0.22 + 0.57;
    const cedar = random(123 + i * 71)() < variety;
    clusters.get(cell)[cedar ? 0 : 1].push(tree);
  });
  const pose = new THREE.Object3D(),
    tint = new THREE.Color();
  for (const local of clusters.values()) {
    const lod = new THREE.LOD(),
      count = local[0].length + local[1].length;
    local.flat().forEach(({ x, y, z }) => lod.position.add(new THREE.Vector3(x, y, z)));
    lod.position.divideScalar(count);
    for (const [level, distance] of [0, 42, 110].entries()) {
      const detail = new THREE.Group();
      local.forEach((placed, species) => {
        if (!placed.length) return;
        const mesh = new THREE.InstancedMesh(shapes[species][level], material, placed.length);
        placed.forEach(({ x, y, z, tall, turn }, i) => {
          const variety = Math.sin(x * 0.71 + z * 2.13);
          pose.position.set(x, y, z).sub(lod.position);
          pose.rotation.set(0.025 * variety, turn, -0.034 * Math.cos(z * 1.65));
          const width = tall * (0.99 + 0.12 * variety);
          pose.scale.set(width, tall, width);
          pose.updateMatrix();
          mesh.setMatrixAt(i, pose.matrix);
          tint.setRGB(0.86 + 0.11 * variety, 0.92 + 0.067 * variety, 0.83 - 0.062 * variety);
          mesh.setColorAt(i, tint);
        });
        mesh.castShadow = level === 0 && Math.abs(lod.position.x) < 32;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        detail.add(mesh);
      });
      lod.addLevel(detail, distance, 0.13);
    }
    group.add(lod);
  }
  return group;
}
