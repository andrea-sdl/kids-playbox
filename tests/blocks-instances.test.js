import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { createInstances } from '../games/blocks/instances.js';

const shapes = [new THREE.BoxGeometry(1, 1, 1), new THREE.BoxGeometry(2, 1, 1)];
const surfaces = [new THREE.MeshPhysicalMaterial(), new THREE.MeshStandardMaterial()];

function block(x, { shape = 0, surface = 0, color = '#e3342f', turn = 0 } = {}) {
  const mesh = new THREE.Mesh(shapes[shape], surfaces[surface]);
  mesh.position.set(x, 1.2, -x);
  mesh.rotation.y = -turn * (Math.PI / 2);
  mesh.userData.color = color;
  return mesh;
}

function described(geometry, material, matrix, color) {
  const numbers = [...matrix.elements, color.r, color.g, color.b].map((value) => value.toFixed(4));
  return [geometry.id, material.id, ...numbers].join(' ');
}

// Everything the group would draw, as one sorted list.
function drawn(group) {
  const list = [];
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  group.children.forEach((mesh) => {
    assert.ok(mesh.count <= mesh.instanceMatrix.count, 'never draws past its buffers');
    assert.equal(mesh.visible, mesh.count > 0);
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      mesh.getColorAt(i, color);
      list.push(described(mesh.geometry, mesh.material, matrix, color));
    }
  });
  return list.sort();
}

// What it should draw: every block once, where it is and in its own color.
function expected(blocks) {
  return [...blocks].map((mesh) => {
    mesh.updateMatrix();
    return described(mesh.geometry, mesh.material, mesh.matrix, new THREE.Color(mesh.userData.color));
  }).sort();
}

test('blocks of one shape and surface share a draw, whatever their color', () => {
  const group = new THREE.Group();
  const instances = createInstances(group);
  const blocks = [block(0), block(1, { color: '#3490dc', turn: 1 }), block(2, { surface: 1 }), block(3, { shape: 1, turn: 3 })];
  blocks.forEach(instances.add);
  assert.equal(group.children.length, 3);
  assert.deepEqual(drawn(group), expected(blocks));
});

test('a build keeps every block as it outgrows its buffers, and frees the old ones', () => {
  const group = new THREE.Group();
  const instances = createInstances(group);
  const blocks = [];
  let freed = 0;
  for (let i = 0; i < 300; i += 1) {
    const mesh = block(i, { color: i % 2 ? '#ffd23f' : '#233dab' });
    blocks.push(mesh);
    const [before] = group.children;
    if (before && !before.userData.watched) {
      before.userData.watched = true;
      before.addEventListener('dispose', () => { freed += 1; });
    }
    instances.add(mesh);
    assert.equal(group.children.length, 1);
  }
  assert.deepEqual(drawn(group), expected(blocks));
  assert.equal(freed, 4, '32, 64, 128 and 256 were each outgrown once');
});

test('nothing is hidden for being outside the outline of earlier blocks', () => {
  const group = new THREE.Group();
  const instances = createInstances(group);
  instances.add(block(0));
  const [mesh] = group.children;
  assert.equal(mesh.frustumCulled, false);
  assert.ok(mesh.castShadow && mesh.receiveShadow);
});

test('any order of placing, moving, painting, removing and clearing draws exactly the blocks left', () => {
  const group = new THREE.Group();
  const instances = createInstances(group);
  const blocks = new Set();
  let seed = 7;
  const rand = (below) => {
    seed = (seed * 16807) % 2147483647;
    return seed % below;
  };
  const any = () => [...blocks][rand(blocks.size)];
  for (let step = 0; step < 3000; step += 1) {
    const action = rand(20);
    if (action < 10 || blocks.size === 0) {
      const mesh = block(step, { shape: rand(2), surface: rand(2), turn: rand(4) });
      blocks.add(mesh);
      instances.add(mesh);
    } else if (action < 13) {
      const mesh = any();
      mesh.position.y += 1.5;
      mesh.scale.set(1.06, 1 / 1.06, 1.06);
      instances.update(mesh);
    } else if (action < 16) {
      const mesh = any();
      instances.remove(mesh);
      mesh.material = surfaces[rand(2)];
      mesh.userData.color = '#38c172';
      instances.add(mesh);
    } else if (action < 19 || step % 11) {
      const mesh = any();
      blocks.delete(mesh);
      instances.remove(mesh);
    } else {
      blocks.clear();
      instances.clear();
      assert.equal(group.children.length, 0);
    }
    if (step % 50 === 0) assert.deepEqual(drawn(group), expected(blocks));
  }
  assert.deepEqual(drawn(group), expected(blocks));
});
