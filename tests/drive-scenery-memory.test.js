import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { ChunkedBatch } from '../games/drive/scene.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const at = (x, z) => new THREE.Matrix4().makeTranslation(x, 0, z);

function street(multiDraw, material) {
  const batch = new ChunkedBatch(multiDraw);
  batch.add(box, at(10, 10), '#ff0000');
  batch.add(box, at(500, 10), '#00ff00');
  // A shelf just inside a shop window, in front of a wall that faces +x.
  const wall = { x: 0, y: -5, z: 0, nx: 1, nz: 0, dx: 0, dz: 1, depth: 10, width: 14, height: 20 };
  batch.display(wall, true).add(box, at(1, 0), '#0000ff');
  return { batch, mesh: batch.mesh(material) };
}

function vertices(mesh) {
  if (mesh.isBatchedMesh) return Array.from(mesh.geometry.attributes.position.array);
  return mesh.children.flatMap((part) => Array.from(part.geometry.attributes.position.array));
}

test('a meshed district keeps every vertex but none of the arrays it was built from', () => {
  for (const multiDraw of [true, false]) {
    const { batch, mesh } = street(multiDraw, new THREE.MeshStandardMaterial());
    assert.equal(Boolean(mesh.isBatchedMesh), multiDraw);
    assert.equal(batch.chunks.size, 0);
    const expected = [at(10, 10), at(500, 10), at(1, 0)]
      .flatMap((matrix) => Array.from(box.clone().applyMatrix4(matrix).attributes.position.array));
    assert.deepEqual(vertices(mesh), expected);
  }
});

test('shop displays are still hidden behind their wall once the arrays are gone', () => {
  const { mesh } = street(true, new THREE.MeshStandardMaterial());
  const camera = new THREE.PerspectiveCamera(65, 1.77, 0.3, 1100);
  const drawn = (x) => {
    camera.position.set(x, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const list = [0, 1, 2].map((index) => ({ index, z: index }));
    mesh.customSort(list, camera);
    return list.map((item) => item.index);
  };
  assert.deepEqual([...mesh.userData.shopDisplays], [2]);
  assert.deepEqual(drawn(20), [0, 1, 2]);
  assert.deepEqual(drawn(-20), [0, 1]);
});
