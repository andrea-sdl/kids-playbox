// Exposed sandstone shelves rise out of the reservoir. Each sloping scree
// apron meets a pale waterline before it climbs into stepped cliff bands.
import * as THREE from '../../vendor/three/three.min.js';

const beds = [
  // Height and remaining footprint from the flooded base to the cap.
  [-0.12, 1.14], [0.0, 1.09], [0.035, 1.03], [0.055, 1.0], [0.076, 0.99],
  [0.13, 0.95], [0.23, 0.78], [0.27, 0.75], [0.32, 0.75],
  [0.38, 0.71], [0.42, 0.66], [0.51, 0.61], [0.56, 0.61],
  [0.59, 0.55], [0.62, 0.54], [0.78, 0.52], [0.82, 0.49],
  [0.87, 0.48], [0.94, 0.48], [0.97, 0.49], [1, 0.45], [1.01, 0.28],
];

function butte(surface, x, z, width, length, height, phase, yaw) {
  const rim = 104;
  const start = surface.positions.length / 3;
  const tint = new THREE.Color();
  const dry = new THREE.Color('#a67151'), wet = new THREE.Color('#d7bb96');
  const top = new THREE.Color('#bd906c');
  for (const [level, scale] of beds) {
    for (let i = 0; i <= rim; i += 1) {
      const t = i / rim * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const gullies = Math.cos(5 * t + phase) + 0.47 * Math.cos(9 * t - phase) + 0.31 * Math.sin(16 * t + level);
      const erosion = scale * (1 + 0.09 * gullies + 0.019 * Math.sin(27 * t + level * 2.8));
      const dx = Math.sign(c) * Math.abs(c) ** 0.72 * width * erosion;
      const dz = Math.sign(s) * Math.abs(s) ** 0.72 * length * erosion;
      const px = x + dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const pz = z + dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const dip = 0.034 * Math.sin(t + phase) + 0.018 * Math.sin(3 * t + phase);
      const y = height * (level + dip * Math.max(level, 0) + 0.004 * gullies);
      surface.positions.push(px, y, pz);
      surface.uvs.push(i / rim * (width + length) * Math.PI / 11, y / 11 + erosion * 2.4);
      tint.copy(wet).lerp(dry, THREE.MathUtils.smoothstep(y, 4, 9));
      tint.lerp(top, THREE.MathUtils.smoothstep(level, 0.9, 1));
      tint.multiplyScalar(0.90 + 0.10 * Math.cos(level * 49) + 0.045 * gullies);
      surface.colors.push(tint.r, tint.g, tint.b);
    }
  }
  for (let row = 1; row < beds.length; row += 1) {
    for (let i = 0; i < rim; i += 1) {
      const a = start + (row - 1) * (rim + 1) + i;
      const b = a + rim + 1;
      surface.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const cap = surface.positions.length / 3;
  surface.positions.push(x, height * 1.028, z);
  surface.colors.push(top.r, top.g, top.b);
  surface.uvs.push(0, 0);
  const last = cap - rim - 1;
  for (let i = 0; i < rim; i += 1) surface.indices.push(last + i + 1, last + i, cap);
}

export function canyonMesas(side, period, map) {
  const land = { positions: [], colors: [], uvs: [], indices: [] };
  // Broad headlands, isolated remnants and low islands leave water channels
  // open to the distant shore in the panorama.
  const sites = [
    [415, 0.12, 127, 168, 128, 0.35], [286, 0.23, 48, 69, 42, -0.5],
    [865, 0.35, 217, 240, 240, -0.58], [720, 0.44, 75, 120, 98, 0.6],
    [320, 0.58, 88, 98, 73, 1.2], [518, 0.68, 61, 114, 94, 0.58],
    [1025, 0.85, 268, 178, 210, 0.87], [205, 0.90, 43, 82, 22, -0.36],
  ];
  sites.forEach(([x, along, w, l, h, yaw], i) => butte(land, side * x, period * along, w, l, h, i * 1.73, yaw));
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(land.indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(land.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(land.colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(land.uvs, 2));
  geometry.computeVertexNormals();
  // The hill fog is tuned for objects beside the rider. At reservoir
  // distances it would erase the cliff faces against the darker water.
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.canyonAir = { value: new THREE.Color('#a9848a') };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 canyonAir;')
      .replace('#include <opaque_fragment>', `
        float distanceHaze = 0.12 + 0.65 * smoothstep(450.0, 4700.0, length(vViewPosition));
        outgoingLight = mix(outgoingLight, canyonAir, distanceHaze);
        #include <opaque_fragment>
      `);
  };
  const group = new THREE.Group();
  for (const copy of [-1, 0, 1, 2]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = copy * period;
    group.add(mesh);
  }
  return group;
}
