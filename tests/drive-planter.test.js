import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { addPlanter } from '../games/drive/scene.js';

test('the glowing band overlaps the planter without sharing its top face', () => {
  for (const yaw of [0, 0.7, 1.4]) {
    const body = new THREE.Box3();
    const band = new THREE.Box3();
    function capture(bounds) {
      return {
        add(shape, matrix) {
          bounds.setFromBufferAttribute(shape.attributes.position).applyMatrix4(matrix);
        },
      };
    }
    addPlanter({ x: 1, z: 2, sample: { y: 3 }, yaw }, capture(body), capture(band), 0xffffff);
    assert.ok(body.intersectsBox(band));
    assert.ok(body.max.y - band.max.y > 0.001);
  }
});
