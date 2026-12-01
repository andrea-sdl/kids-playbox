// The snow beside a takeoff follows the same rounded profile as the board.
import * as THREE from '../../vendor/three/three.min.js';
import { kickerHeight, snowBankProfile } from './world.js';

export function snowBanks(piece, corner) {
  const shape = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];
  const sides = 8;
  const length = 16;
  const lift = (t) => (piece.type === 'kicker' ? kickerHeight(piece.h, t) : piece.h);
  function vertex(t, across, height, u, v) {
    const at = corner(piece, (t - 0.5) * piece.l, across, height);
    positions.push(at.x, at.y, at.z);
    uvs.push(u, v);
  }
  for (const sign of [-1, 1]) {
    const start = positions.length / 3;
    for (let i = 0; i <= length; i += 1) {
      const t = i / length;
      for (let j = 0; j <= sides; j += 1) {
        const f = j / sides;
        const across = sign * (piece.w / 2 + piece.bankWidth * f);
        vertex(t, across, lift(t) * snowBankProfile(f) - 0.005 * f, across / 2.5, (t * piece.l) / 2.5);
        if (!i || !j) continue;
        const d = start + i * (sides + 1) + j;
        const a = d - sides - 2;
        if (sign > 0) indices.push(a, d - 1, d, a, d, a + 1);
        else indices.push(a, d, d - 1, a, a + 1, d);
      }
    }
  }
  // The cut face at the lip extends all the way across both shoulders.
  for (const t of [0, 1]) {
    if (!lift(t)) continue;
    const start = positions.length / 3;
    for (let j = -sides - 1; j <= sides + 1; j += 1) {
      const f = Math.max(0, Math.abs(j) - 1) / sides;
      const across = Math.sign(j) * (piece.w / 2 + f * piece.bankWidth);
      const h = lift(t) * snowBankProfile(f);
      vertex(t, across, h, across / 2.5, h / 2.5);
      vertex(t, across, -0.02, across / 2.5, 0);
      if (j === -sides - 1) continue;
      const b = start + 2 * (j + sides + 1);
      if (t) indices.push(b - 2, b - 1, b, b, b - 1, b + 1);
      else indices.push(b - 2, b, b - 1, b, b + 1, b - 1);
    }
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  // Skirts for the other obstacles are batched as triangle lists.
  const skirt = shape.toNonIndexed();
  shape.dispose();
  return skirt;
}
