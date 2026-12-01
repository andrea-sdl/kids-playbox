import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { belowWater, terrainOcclusion, prepareScenery, sceneryCamera } from '../games/skate/scenery-lap.js';

function bounds(x, y, z, size = 1) {
  return new THREE.Box3(new THREE.Vector3(x, y, z), new THREE.Vector3(x + size, y + size, z + size));
}

test('water only hides fully submerged bounds covered by the opaque annulus', () => {
  const view = new THREE.PerspectiveCamera(60, 2, .2, 1000);
  view.position.set(0, 5, 0);
  const center = new THREE.Vector3();
  assert.ok(belowWater(bounds(0, -6, 12), view, center, 0, 100));
  assert.equal(belowWater(bounds(-.5, -6, -.5), view, center, 0, 100), false);
  assert.equal(belowWater(bounds(96, -6, 50), view, center, 0, 100), false);
  assert.equal(belowWater(bounds(0, -.5, 12), view, center, 0, 100), false);
  view.position.y = .1;
  assert.equal(belowWater(bounds(0, -6, 12), view, center, 0, 100), false);
});

test('a hillside occludes the full projected box only across a continuous part of the current lap', () => {
  const data = [];
  for (let z = 0; z <= 60; z += 2) {
    for (const x of [-10, 0, 10]) {
      const height = z >= 10 && z <= 30 ? 6 : 0;
      data.push(x, height, z);
    }
  }
  const hidden = terrainOcclusion(new Float32Array(data), 3, 2, 0);
  const camera = new THREE.PerspectiveCamera(60, 1, .2, 100);
  camera.position.set(0, 2, 1);
  assert.ok(hidden(bounds(0, 1, 41), camera));
  assert.equal(hidden(bounds(0, 16, 41), camera), false);
  assert.equal(hidden(bounds(90, 1, 41), camera), false);
  camera.position.z = 56;
  assert.equal(hidden(bounds(0, 1, 90), camera), false);
});

test('camera and shadow ranges preserve source order and restore the shared mesh after each pass', () => {
  const geometry = new THREE.BufferGeometry();
  const positions = [], indices = [];
  for (const [x, z] of [[0, -5], [500, -30], [0, -120]]) {
    const base = positions.length / 3;
    positions.push(x, 0, z, x + .2, 0, z, x, .2, z);
    for (let i = 0; i < 1000; i++) indices.push(base, base + 1, base + 2);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  const group = new THREE.Group();
  group.add(mesh);
  const camera = new THREE.PerspectiveCamera(60, 1, .2, 300);
  const light = new THREE.DirectionalLight();
  const view = sceneryCamera(camera, light, true);
  prepareScenery(group, view, () => false);
  view.update();

  mesh.onBeforeRender(null, null, camera);
  const drawn = [{ ...geometry.drawRange }];
  const renderer = { renderBufferDirect() { drawn.push({ ...geometry.drawRange }); } };
  mesh.onAfterRender(renderer, null, camera, geometry, mesh.material, null);
  assert.deepEqual(drawn, [{ start: 0, count: 3000 }, { start: 6000, count: 3000 }]);
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });

  // Keep the hidden middle stretch in a single native draw, trim the
  // invisible leading and trailing stretches, then restore the geometry.
  const large = geometry.clone(), longIndex = [];
  for (const base of [3, 0, 3, 6, 3]) {
    for (let i = 0; i < 5000; i++) longIndex.push(base, base + 1, base + 2);
  }
  large.setIndex(longIndex);
  const nativeMesh = new THREE.Mesh(large, mesh.material);
  const native = sceneryCamera(camera, light);
  prepareScenery(new THREE.Group().add(nativeMesh), native, () => false);
  native.update();
  nativeMesh.onBeforeRender(null, null, camera);
  assert.deepEqual(large.drawRange, { start: 15000, count: 45000 });
  nativeMesh.onAfterRender(renderer, null, camera, large, mesh.material, null);
  assert.equal(drawn.length, 2);
  assert.deepEqual(large.drawRange, { start: 0, count: Infinity });

  // A phone can also trim medium-sized batches without adding draw calls.
  const medium = geometry.clone();
  const mediumIndex = [];
  for (const base of [3, 0, 3]) {
    for (let i = 0; i < 1200; i++) mediumIndex.push(base, base + 1, base + 2);
  }
  medium.setIndex(mediumIndex);
  const mobileMesh = new THREE.Mesh(medium, mesh.material);
  const mobile = sceneryCamera(camera, light, false, true);
  prepareScenery(new THREE.Group().add(mobileMesh), mobile, () => false);
  mobile.update();
  mobileMesh.onBeforeRender(null, null, camera);
  assert.deepEqual(medium.drawRange, { start: 3600, count: 3600 });
  mobileMesh.onAfterRender(renderer, null, camera, medium, mesh.material, null);
  assert.deepEqual(medium.drawRange, { start: 0, count: Infinity });
  assert.equal(drawn.length, 2);

  const lightCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
  lightCamera.position.x = 500;
  lightCamera.updateMatrixWorld();
  mesh.onBeforeShadow(renderer, mesh, camera, lightCamera);
  assert.deepEqual(geometry.drawRange, { start: 3000, count: 3000 });
  mesh.onAfterShadow(renderer, mesh, camera, lightCamera, geometry, mesh.material, null);
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity });
});

test('visible instances keep their original transforms and tints, and auxiliary camera passes recover all instances', () => {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial(), 3);
  const initial = mesh.instanceMatrix;
  for (const [i, x] of [-1, 50, 1].entries()) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, -8));
    mesh.setColorAt(i, new THREE.Color(i / 2, .5, 1));
  }
  mesh.computeBoundingSphere();
  const group = new THREE.Group();
  group.add(mesh);
  const cam = new THREE.PerspectiveCamera(60, 1, .2, 100);
  const view = sceneryCamera(cam, new THREE.DirectionalLight(), true);
  prepareScenery(group, view, () => false);
  view.update();
  const f = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix);
  assert.ok(mesh.intersectsFrustum(f));
  assert.equal(mesh.count, 2);
  assert.equal(mesh.instanceMatrix.getComponent(1, 12), 1);
  assert.equal(mesh.instanceColor.getX(1), 1);
  assert.equal(initial.getComponent(1, 12), 50);
  view.close();
  assert.ok(mesh.intersectsFrustum(f));
  assert.equal(mesh.count, 3);
  assert.equal(mesh.instanceMatrix.getComponent(1, 12), 50);
});
