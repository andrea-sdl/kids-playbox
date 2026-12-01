// Model the nearby trees in three dimensions. Each crown is built from
// individual branch sprays. The whole grove shares two draw calls per lap.
import * as THREE from '../../vendor/three/three.min.js';

const UP = new THREE.Vector3(0, 1, 0);

export function grove(spots, scenario, rand, foliageMap, barkMap, windTime) {
  const limbs = [];
  const positions = [];
  const normals = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  function limb(from, to, base, tip) {
    const direction = to.clone().sub(from);
    const segment = new THREE.CylinderGeometry(tip, base, direction.length(), 8);
    segment.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()));
    const center = from.clone().lerp(to, 0.5);
    segment.translate(center.x, center.y, center.z);
    limbs.push(segment);
  }

  function spray(root, angle, radius, rise, width, tile, tone) {
    // Two sloping faces share a lifted midrib. At grazing angles the
    // midrib and separated branches give the crown depth and parallax.
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const first = positions.length / 3;
    for (const t of [0, 1]) {
      for (const across of [-1, 0, 1]) {
        const rim = Math.abs(across);
        const out = radius * t - rim * 0.12 * radius;
        positions.push(root.x + dx * out - dz * width * across, root.y + rise * t - rim * width * 0.23, root.z + dz * out + dx * width * across);
        normals.push(dx * 0.42, 0.9, dz * 0.42);
        const light = tone * (0.70 + 0.30 * t);
        colors.push(light, light, light);
        uvs.push(((tile % 2) + 0.01 + (across + 1) * 0.49) / 2, (1 - Math.floor(tile / 2) + 0.015 + t * 0.97) / 2);
      }
    }
    indices.push(first, first + 1, first + 3, first + 1, first + 4, first + 3, first + 1, first + 2, first + 4, first + 2, first + 5, first + 4);
  }

  for (const tree of spots) {
    const { x, y, z, tall, turn } = tree;
    const spruce = scenario === 'mountain';
    let tile = 0;
    if (spruce) tile = 2;
    if (scenario === 'sea') tile = rand() < 0.2 ? 3 : 1;
    const foot = new THREE.Vector3(x, y - 0.3, z);
    const fork = new THREE.Vector3(x + Math.sin(turn) * 0.3, y + tall * 0.34, z + Math.cos(turn) * 0.32);
    const crown = new THREE.Vector3(x + Math.sin(turn + 0.5) * 0.6, y + tall * 0.95, z + Math.cos(turn + 0.5) * 0.6);
    limb(foot, fork, tall * 0.031, tall * 0.021);
    limb(fork, crown, tall * 0.022, tall * 0.003);
    const count = spruce ? 34 : 19;
    for (let i = 0; i < count; i += 1) {
      const t = i / count;
      const angle = turn + i * 2.39996 + rand() * 0.29;
      const start = fork.clone().lerp(crown, t);
      if (spruce) start.y -= tall * 0.18 * (1 - t);
      const crownWidth = spruce ? (1 - t) * 0.27 + 0.025 : 0.15 + 0.18 * Math.sin((t + 0.12) * Math.PI);
      const radius = tall * crownWidth * (0.81 + rand() * 0.32);
      const rise = tall * (spruce ? -0.07 : 0.16);
      const elbow = start.clone().add(new THREE.Vector3(Math.cos(angle) * radius * 0.54, rise * 0.66, Math.sin(angle) * radius * 0.54));
      limb(start, elbow, tall * 0.008 * (1 - t * 0.5), tall * 0.003);
      for (const spread of [-0.58, 0, 0.58]) {
        const width = spruce ? radius * 0.50 : tall * (0.11 + 0.035 * rand());
        spray(elbow, angle + spread, radius * 0.75, rise * (0.4 + rand()), width, tile, 0.70 + rand() * 0.27);
      }
    }
  }

  const group = new THREE.Group();
  const bark = new THREE.Mesh(THREE.mergeGeometries(limbs), new THREE.MeshStandardMaterial({
    map: barkMap, color: barkMap ? '#b0a599' : '#655440', roughness: 1,
  }));
  limbs.forEach((geometry) => geometry.dispose());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const leaves = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map: foliageMap, vertexColors: true, alphaTest: 0.48, side: THREE.DoubleSide, roughness: 0.94, envMapIntensity: 0.30,
  }));
  // Both passes bend the tips. Roots and structural limbs stay anchored.
  const bend = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float tip = fract(uv.y * 2.0);
        float gust = sin(windTime * 1.45 + position.x * .34 + position.z * .12);
        transformed.x += tip * tip * (gust * .06 + sin(windTime * 2.7 + position.y) * .018);
      `);
  };
  leaves.material.onBeforeCompile = bend;
  leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: foliageMap, alphaTest: 0.48 });
  leaves.customDepthMaterial.onBeforeCompile = bend;
  for (const mesh of [bark, leaves]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// Narrow leaves with a midrib pick up different light on each side. Bake
// each patch in one draw call and keep only the patches near the rider.
export function grassPatch(spots, rand, windTime, dry) {
  const positions = [], colors = [], indices = [];
  const base = new THREE.Color(), tip = new THREE.Color();
  const tones = dry ? ['#a69165', '#a59677', '#958764'] : ['#78824f', '#91885a', '#687647', '#9d985c'];
  for (const { x, y, z, tall } of spots) {
    base.set(tones[Math.floor(rand() * tones.length)]);
    tip.copy(base).lerp(new THREE.Color('#c2b871'), 0.37);
    for (let leaf = 0; leaf < 6; leaf += 1) {
      const a = rand() * 2 * Math.PI;
      const dx = Math.cos(a), dz = Math.sin(a);
      const h = (0.6 + rand() * 0.6) * tall;
      const w = h * (0.033 + rand() * 0.035);
      const offset = h * rand() * 0.24;
      const start = positions.length / 3;
      for (const t of [0, 0.55, 1]) {
        const spread = (offset + t * t * h * 0.5);
        const width = w * (1.001 - t);
        const px = x + dx * spread, py = y + h * t, pz = z + dz * spread;
        positions.push(px - dz * width, py, pz + dx * width, px + dx * width * 0.55, py, pz + dz * width * 0.55, px + dz * width, py, pz - dx * width);
        const color = t > 0 ? tip : base;
        for (let i = 0; i < 3; i += 1) colors.push(color.r, color.g, color.b);
      }
      for (let row = 0; row < 2; row += 1) {
        const i = start + row * 3;
        indices.push(i,i+3,i+1,i+1,i+3,i+4,i+1,i+4,i+2,i+2,i+4,i+5);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float height = float((gl_VertexID % 9) / 3) * 0.5;
        transformed.x += height * height * 0.036 * sin(windTime * 1.9 + position.x * 0.31 + position.z * 0.13);`);
  };
  const patch = new THREE.Mesh(geometry, material);
  patch.receiveShadow = true;
  return patch;
}
