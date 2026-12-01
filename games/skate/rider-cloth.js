// Rest-space folds follow the skeleton in both the beauty and shadow passes.
import * as THREE from '../../vendor/three/three.min.js';

// A raised fold rolls into a shallow trough. Bias the crease across the
// fabric so it follows tension between seams rather than circling the body.
function crease(distance, width) {
  const d = distance / width;
  return Math.exp(-d * d) - 0.53 * Math.exp(-((d - 1.65) ** 2));
}

export function movingHem(mesh, hipHeight, hipBone, chestBone, bicycle, sleeve) {
  const geo = mesh.geometry;
  const { position, skinIndex, skinWeight } = geo.attributes;
  const shapes = Array.from({ length: sleeve ? 6 : 4 }, () => new THREE.Float32BufferAttribute(position.count * 3, 3));
  for (let i = 0; i < position.count; i += 1) {
    let trunk = 0;
    for (let j = 0; j < skinWeight.itemSize; j += 1) {
      const bone = skinIndex.getComponent(i, j);
      if (bone === hipBone || bone === chestBone) trunk += skinWeight.getComponent(i, j);
    }
    const x = position.getX(i), y = position.getY(i) - hipHeight, z = position.getZ(i);
    const loose = trunk * (1 - THREE.MathUtils.smoothstep(y, -0.035, 0.235));
    const radius = Math.max(0.06, Math.hypot(x, z));
    const nx = x / radius, nz = z / radius;
    // Forward flexion bunches the abdomen, especially along the side seams.
    const wrap = Math.atan2(z, x);
    const front = 0.26 + 0.74 * THREE.MathUtils.smoothstep(nx, -0.5, 0.75);
    const waist = 0.10 + 0.045 * Math.cos(wrap * 2 - 0.32) + 0.018 * nz;
    const bunch = trunk * front * (0.012 * crease(y - waist, 0.023)
      + 0.007 * crease(y - waist - 0.075 + 0.024 * nz, 0.019));
    shapes[3].setXYZ(i, nx * bunch, -0.31 * bunch, nz * bunch);
    if (sleeve && trunk < 0.999) {
      const side = Math.sign(z);
      const sz = z - side * sleeve.center;
      const armRadius = Math.max(0.026, Math.hypot(x, sz));
      const across = sz / armRadius;
      const offset = y - sleeve.elbow + 0.027 * across * side;
      // Most slack gathers on the inside of a bent elbow. The outside
      // stretches across the joint and keeps a continuous silhouette.
      const inner = THREE.MathUtils.smoothstep(x / armRadius, -0.8, 0.78);
      const pinch = (1 - trunk) * (0.25 + 0.75 * inner) *
        (0.009 * crease(offset - 0.02, 0.020) + 0.007 * crease(offset + 0.043, 0.017));
      shapes[side < 0 ? 4 : 5].setXYZ(i, x / armRadius * pinch, -0.2 * pinch, across * pinch);
    }
    const sheltered = THREE.MathUtils.smoothstep(bicycle ? -nx : -nz, -0.35, 0.85);
    const pocket = loose * (0.25 + 0.75 * sheltered);
    shapes[0].setXYZ(i, pocket * (0.011 * nx - (bicycle ? 0.020 : 0)), pocket * 0.015,
      pocket * (0.011 * nz - (bicycle ? 0 : 0.020)));
    const phase = 3 * Math.atan2(z, x) + y * 12;
    const amplitude = loose * (0.003 + sheltered * 0.011);
    for (let j = 1; j <= 2; j += 1) {
      const wave = amplitude * Math.sin(phase + (j - 1) * Math.PI / 2);
      shapes[j].setXYZ(i, nx * wave, wave * 0.69, nz * wave);
    }
  }

  // Calculate the lighting of the folded cloth once. Normals and positions
  // then blend together, without rebuilding a skinned mesh during a ride.
  const sample = new THREE.BufferGeometry().setIndex(geo.index);
  sample.setAttribute('position', position);
  sample.computeVertexNormals();
  const rest = sample.attributes.normal.clone();
  geo.morphAttributes.position = shapes;
  geo.morphAttributes.normal = shapes.map((shape) => {
    const displaced = position.clone();
    for (let i = 0; i < position.count; i += 1) {
      displaced.setXYZ(i, position.getX(i) + shape.getX(i), position.getY(i) + shape.getY(i), position.getZ(i) + shape.getZ(i));
    }
    sample.setAttribute('position', displaced);
    sample.computeVertexNormals();
    const delta = sample.attributes.normal.clone();
    for (let i = 0; i < rest.count; i += 1) {
      delta.setXYZ(i, delta.getX(i) - rest.getX(i), delta.getY(i) - rest.getY(i), delta.getZ(i) - rest.getZ(i));
    }
    return delta;
  });
  sample.dispose();
  geo.morphTargetsRelative = true;
  mesh.updateMorphTargets();
  return mesh.morphTargetInfluences;
}
