// A continuous sandstone fin. Wind exposes the softer beds below the cap.
// The opening and both abutments share vertices around the entire span.
import * as THREE from '../../vendor/three/three.min.js';

const section = [
  // Across the trail, top of the fin, underside, half depth.
  [-2.08, -3.2, -6.3, 0.6],
  [-1.94, 1.0, -6.0, 3.6],
  [-1.7, 5.2, -6.0, 4.8],
  [-1.48, 14.5, -5.8, 3.3],
  [-1.35, 16.4, -5.5, 3.1],
  [-1.22, 14.6, 2.8, 2.9],
  [-1.09, 14.3, 8.6, 2.5],
  [-0.86, 13.2, 10.1, 2.1],
  [-0.49, 13.4, 11.6, 1.75],
  [0, 13.8, 11.8, 1.65],
  [0.47, 14.5, 11.9, 1.95],
  [0.84, 15.4, 10.7, 2.6],
  [1.08, 16.9, 8.3, 3.1],
  [1.23, 18.4, 2.5, 3.5],
  [1.41, 18.0, -6.0, 4.6],
  [1.56, 12.1, -6.0, 5.2],
  [1.8, 8.0, -6.0, 4.1],
  [2.12, 4.3, -6.0, 3.4],
  [2.44, -3.5, -6.0, 0.65],
];

export function sandstoneArch(halfWidth, phase, mirrored) {
  const positions = [], uvs = [], indices = [];
  const rings = 146, sides = 48;
  const [start] = section[0], [end] = section.at(-1);
  let sample = 1;
  for (let ring = 0; ring <= rings; ring += 1) {
    const across = start + (end - start) * ring / rings;
    while (sample < section.length - 1 && section[sample][0] < across) sample += 1;
    const a = section[sample - 1], b = section[sample];
    const blend = THREE.MathUtils.smoothstep(across, a[0], b[0]);
    const profile = (column) => THREE.MathUtils.lerp(a[column], b[column], blend);
    const x = across * halfWidth;
    const grain = 0.23 * Math.sin(x * 1.4 + phase) + 0.11 * Math.sin(x * 3.4 - phase);
    const roof = profile(1) + grain + 0.34 * Math.sin(x * 0.64 + phase);
    const soffit = profile(2) + 0.21 * Math.cos(x * 0.9 + phase);
    const bend = 1.3 * Math.sin(across * 1.8 + phase) + 0.22 * x;
    for (let side = 0; side < sides; side += 1) {
      const t = side / sides * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const vertical = Math.sign(c) * Math.abs(c) ** 0.78;
      const y = soffit + (roof - soffit) * (vertical + 1) / 2;
      const bedding = y + 0.069 * x + 0.22 * Math.sin(x * 0.27 + phase);
      const shelf = 0.19 * Math.sin(bedding * 3.4) + 0.075 * Math.cos(bedding * 7.3);
      const flutes = 0.35 * Math.sin(x * 1.17 + y * 0.26 + phase) + 0.16 * Math.cos(x * 2.53 - y * 0.11);
      const z = bend + Math.sign(s) * Math.abs(s) ** 0.8 * (profile(3) + shelf + flutes);
      positions.push(mirrored ? -x : x, y, z);
      uvs.push(x / 4.8, (bedding + z * c * c * 0.78) / 4.8);
      if (!ring) continue;
      const prev = (ring - 1) * sides + side;
      const next = (ring - 1) * sides + (side + 1) % sides;
      if (mirrored) indices.push(prev, prev + sides, next, next, prev + sides, next + sides);
      else indices.push(prev, next, prev + sides, next, next + sides, prev + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
