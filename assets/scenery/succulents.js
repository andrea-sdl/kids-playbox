import * as THREE from '../../vendor/three/three.min.js';

// A saguaro has longitudinal ribs which run around the elbow of each arm.
export function cacti(spots, rand) {
  const stems = [];
  const wax = new THREE.Color();
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  function stem(path, radius, ribs, tint) {
    const curve = new THREE.CatmullRomCurve3(path);
    const rings = 18, sides = ribs * 3;
    const tube = new THREE.TubeGeometry(curve, rings, 1, sides, false);
    const vertices = tube.attributes.position;
    const colors = [];
    for (let ring = 0; ring <= rings; ring += 1) {
      const t = ring / rings;
      curve.getPointAt(t, point);
      const cap = Math.sqrt(Math.max(0.0001, 1 - Math.max(0, (t - 0.89) / 0.11) ** 2));
      for (let j = 0; j <= sides; j += 1) {
        const index = ring * (sides + 1) + j;
        const rib = 0.5 + 0.5 * Math.cos(j / sides * Math.PI * 2 * ribs);
        const r = radius * (0.82 + rib * 0.18) * (1 - 0.16 * t) * cap;
        normal.fromBufferAttribute(vertices, index).sub(point).multiplyScalar(r).add(point);
        vertices.setXYZ(index, normal.x, normal.y, normal.z);
        wax.copy(tint).multiplyScalar(0.76 + rib * 0.24 + 0.055 * Math.sin(t * 8));
        colors.push(wax.r, wax.g, wax.b);
      }
    }
    tube.computeVertexNormals();
    tube.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    stems.push(tube);
  }
  for (const { x, y, z, tall, turn } of spots) {
    const tilt = rand() * 0.055;
    const at = (height, reach = 0, angle = turn) => new THREE.Vector3(
      x + tall * (tilt * height + reach * Math.cos(angle)), y + height * tall, z + reach * tall * Math.sin(angle));
    const tint = new THREE.Color().setHSL(0.21 + rand() * 0.04, 0.18 + rand() * 0.09, 0.38 + rand() * 0.09, THREE.SRGBColorSpace);
    stem([at(-0.08), at(0.24), at(0.73), at(1)], tall * 0.054, 14, tint);
    const count = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = turn + i * 2.4;
      const start = 0.25 + rand() * 0.27;
      const reach = 0.12 + rand() * 0.08;
      stem([at(start), at(start + 0.035, reach * 0.72, angle),
        at(start + 0.095, reach, angle), at(start + 0.23 + rand() * 0.16, reach * 1.04, angle)], tall * 0.035, 10, tint);
    }
  }
  const model = new THREE.Mesh(THREE.mergeGeometries(stems), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 }));
  stems.forEach((part) => part.dispose());
  model.castShadow = true;
  model.receiveShadow = true;
  return model;
}

// A low rosette has wide, hollow-backed outer leaves and narrow erect
// leaves at its heart. All rosettes share one indexed mesh per lap.
export function agaves(spots, rand) {
  const positions = [], colors = [], indices = [];
  const green = new THREE.Color('#7e9484'), pale = new THREE.Color('#c5b898');
  for (const { x, y, z, tall, turn } of spots) {
    for (let i = 0; i < 19; i += 1) {
      const layer = i / 19;
      const angle = turn + i * 2.4 + rand() * 0.12;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const radius = tall * (0.97 - layer * 0.76);
      const height = tall * (0.35 + layer * 0.72);
      const base = positions.length / 3;
      for (const t of [0, 0.38, 0.75, 1]) {
        const wide = tall * 0.094 * Math.sin(Math.PI * (0.10 + t * 0.90));
        for (const edge of [-1, 0, 1]) {
          const reach = radius * t ** 1.30;
          positions.push(x + dx * reach - edge * wide * dz,
            y - 0.035 + height * t + Math.abs(edge) * wide * 0.46, z + dz * reach + edge * wide * dx);
          const tone = i < 3 || t === 1 ? pale : green;
          const shade = 0.57 + 0.37 * t + Math.abs(edge) * 0.08;
          colors.push(tone.r * shade, tone.g * shade, tone.b * shade);
        }
      }
      for (let row = 0; row < 3; row += 1) {
        const k = base + row * 3;
        indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
