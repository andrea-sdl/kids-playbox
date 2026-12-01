// Both glTFs carry three resolutions of the same scanned surface and share
// their albedo, tangent normal and packed occlusion/roughness textures.
import * as THREE from '../../vendor/three/three.min.js';

export function rockField(levels, placements, hill, highQuality, tint) {
  const field = new THREE.Group();
  const material = levels[0].material.clone();
  material.color.set(tint);
  material.envMapIntensity = 0.55;
  const sections = new Map();
  for (const matrix of placements) {
    const cell = Math.floor(matrix.elements[14] / 64);
    if (!sections.has(cell)) sections.set(cell, []);
    sections.get(cell).push(matrix);
  }
  for (const [cell, matrices] of sections) {
    const lod = new THREE.LOD();
    const center = cell * 64 + 32;
    lod.position.set(hill.center(center), hill.base(center), center);
    const local = new THREE.Matrix4().makeTranslation(-lod.position.x, -lod.position.y, -lod.position.z);
    const at = new THREE.Matrix4();
    const distances = highQuality ? [0, 76, 195] : [0, 48, 118];
    levels.forEach(({ geometry }, i) => {
      const batch = new THREE.InstancedMesh(geometry, material, matrices.length);
      batch.userData.sharedGeometry = true;
      batch.castShadow = i < 2;
      batch.receiveShadow = true;
      matrices.forEach((matrix, j) => batch.setMatrixAt(j, at.multiplyMatrices(local, matrix)));
      batch.computeBoundingSphere();
      lod.addLevel(batch, distances[i], 0.09);
    });
    field.add(lod);
  }
  return field;
}
