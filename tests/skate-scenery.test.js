import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { copyScenery, SceneryLap } from '../games/skate/scenery-lap.js';

test('repeated hills share tree placement and shadow materials, with independent viewing distances', () => {
  const hill = new THREE.LOD();
  const trees = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2);
  trees.setMatrixAt(1, new THREE.Matrix4().makeTranslation(15, 3, 10));
  trees.setColorAt(1, new THREE.Color('#526235'));
  trees.customDepthMaterial = new THREE.MeshDepthMaterial();
  hill.addLevel(trees, 0);
  hill.addLevel(new THREE.Group(), 80);
  const copy = copyScenery(hill);
  const grove = copy.levels[0].object;
  assert.notEqual(trees, grove);
  assert.equal(grove.instanceMatrix, trees.instanceMatrix);
  assert.equal(grove.instanceColor, trees.instanceColor);
  assert.equal(grove.customDepthMaterial, trees.customDepthMaterial);
  copy.levels[1].distance = 40;
  grove.visible = false;
  assert.equal(trees.visible, true);
  assert.equal(hill.levels[1].distance, 80);
});

test('stationary laps skip interior transforms and reposition their scenery at a seam', () => {
  const world = new THREE.Group(), lap = new SceneryLap(), shop = new THREE.Object3D();
  shop.position.set(6, 8, 39);
  let visits = 0;
  const update = shop.updateMatrixWorld.bind(shop);
  shop.updateMatrixWorld = (force) => { visits++; update(force); };
  lap.add(shop);
  world.add(lap);
  world.updateMatrixWorld(true);
  world.updateMatrixWorld(true);
  assert.equal(visits, 1);
  lap.position.set(0, -180, 640);
  lap.updateMatrix();
  world.updateMatrixWorld(true);
  assert.deepEqual(shop.matrixWorld.elements.slice(12, 15), [6, -172, 679]);
  world.position.x = 5;
  world.updateMatrixWorld(true);
  assert.equal(visits, 3);
  assert.deepEqual(shop.matrixWorld.elements.slice(12, 15), [11, -172, 679]);
});
