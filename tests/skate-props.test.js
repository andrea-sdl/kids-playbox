import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { Props } from '../games/skate/props.js';

test('a scenery batch preserves tile projection, shade, transforms and mixed triangle topology', () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  triangle.computeVertexNormals();
  const transform = new THREE.Matrix4().makeScale(3, 5, 2).setPosition(5, 2, -3);
  const transformed = box.clone().applyMatrix4(transform);
  const mat = new THREE.MeshBasicMaterial();
  const props = new Props();
  props.add(box, transform, '#ffffff', 0.4, 2);
  props.add(triangle, new THREE.Matrix4(), '#000000');
  assert.equal(props.parts[0].type, 'BoxGeometry');
  const mesh = props.mesh(mat, { cast: false });
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.receiveShadow, true);
  const output = mesh.geometry;
  const count = box.attributes.position.count;
  for (const channel of ['normal', 'position']) {
    assert.deepEqual(output.attributes[channel].array.slice(0, count * 3), transformed.attributes[channel].array);
  }
  for (let i = 0; i < count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(transformed.attributes.normal, i);
    const p = new THREE.Vector3().fromBufferAttribute(transformed.attributes.position, i);
    const u = Math.abs(n.x) > 0.9 ? p.z : p.x;
    const v = Math.abs(n.y) > 0.9 ? p.z : p.y;
    assert.equal(output.attributes.uv.getX(i), u / 2);
    assert.equal(output.attributes.uv.getY(i), v / 2);
    assert.equal(output.attributes.color.getX(i), Math.fround(1 - 0.4 * (0.5 - box.attributes.position.getY(i))));
  }
  assert.deepEqual([...output.index.array], [...box.index.array, count, count + 1, count + 2]);
  assert.deepEqual([...output.attributes.uv.array.slice(count * 2)], [0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...box.attributes.position.array.slice(0, 3)], [0.5, 0.5, 0.5]);
});

test('scenery crossing the 16-bit restart index retains all its triangles', () => {
  const part = new THREE.BufferGeometry();
  part.setAttribute('position', new THREE.BufferAttribute(new Float32Array(65538 * 3), 3));
  const props = new Props();
  props.parts.push(part);
  const { index } = props.mesh(new THREE.MeshBasicMaterial()).geometry;
  assert.ok(index.array instanceof Uint32Array);
  assert.equal(index.count, 65538);
  assert.equal(index.getX(65535), 65535);
  assert.equal(index.getX(65537), 65537);
});
