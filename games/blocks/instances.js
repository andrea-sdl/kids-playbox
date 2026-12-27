// Draws every block of the same shape and surface in one go, so a big build
// costs a few dozen draw calls instead of thousands. The scene keeps a plain
// mesh per block for picking and for the drop animation; those are never
// drawn, their place and color are copied here.

import * as THREE from '../../vendor/three/three.min.js';

const FIRST_ROOM = 32;

export function createInstances(group) {
  const pools = new Map(); // shape + surface -> { drawn, members }
  const places = new Map(); // mesh -> { pool, slot }
  const tint = new THREE.Color();

  function drawnMesh({ geometry, material }, room) {
    const drawn = new THREE.InstancedMesh(geometry, material, room);
    // There from the start, so the shader is compiled with colors.
    drawn.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
    drawn.castShadow = true;
    drawn.receiveShadow = true;
    // Three.js would keep checking the outline of the first blocks, and hide
    // the ones added outside it.
    drawn.frustumCulled = false;
    drawn.count = 0;
    group.add(drawn);
    return drawn;
  }

  function poolFor(mesh) {
    const key = `${mesh.geometry.id}-${mesh.material.id}`;
    if (!pools.has(key)) {
      pools.set(key, { drawn: drawnMesh(mesh, FIRST_ROOM), members: [] });
    }
    return pools.get(key);
  }

  // Room for twice as many. The old buffers are freed on the graphics card.
  function grow(pool) {
    const old = pool.drawn;
    pool.drawn = drawnMesh(old, old.instanceMatrix.count * 2);
    pool.drawn.instanceMatrix.array.set(old.instanceMatrix.array);
    pool.drawn.instanceColor.array.set(old.instanceColor.array);
    group.remove(old);
    old.dispose();
  }

  // Copies where a block is and its color, after either changed.
  function update(mesh) {
    const { pool, slot } = places.get(mesh);
    mesh.updateMatrixWorld();
    pool.drawn.setMatrixAt(slot, mesh.matrixWorld);
    pool.drawn.setColorAt(slot, tint.set(mesh.userData.color));
    pool.drawn.instanceMatrix.needsUpdate = true;
    pool.drawn.instanceColor.needsUpdate = true;
  }

  function resize(pool) {
    pool.drawn.count = pool.members.length;
    pool.drawn.visible = pool.members.length > 0;
  }

  function add(mesh) {
    const pool = poolFor(mesh);
    const slot = pool.members.length;
    if (slot === pool.drawn.instanceMatrix.count) grow(pool);
    pool.members.push(mesh);
    places.set(mesh, { pool, slot });
    resize(pool);
    update(mesh);
  }

  // The last block takes the free slot, so there are never gaps.
  function remove(mesh) {
    const { pool, slot } = places.get(mesh);
    places.delete(mesh);
    const last = pool.members.pop();
    if (last !== mesh) {
      pool.members[slot] = last;
      places.set(last, { pool, slot });
      update(last);
    }
    resize(pool);
  }

  function clear() {
    pools.forEach(({ drawn }) => {
      group.remove(drawn);
      drawn.dispose();
    });
    pools.clear();
    places.clear();
  }

  return { add, remove, update, clear };
}
