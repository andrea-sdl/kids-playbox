import * as THREE from '../../vendor/three/three.min.js';
import { loadModel } from './packed-model.js';

const cache = new Map();

export function loadRock(name) {
  if (!cache.has(name)) {
    const url = new URL(name, import.meta.url);
    const request = loadModel(url).then(({ scene }) => {
      const levels = [0, 1, 2].map((level) => scene.getObjectByName(`LOD${level}`));
      const box = new THREE.Box3().setFromObject(levels[0]);
      const center = box.getCenter(new THREE.Vector3());
      for (const { geometry } of levels) geometry.translate(-center.x, -box.min.y, -center.z);
      return levels;
    }).catch((error) => {
      console.warn(`Could not load the ${name} model.`, error);
      cache.delete(name);
      return null;
    });
    cache.set(name, request);
  }
  return cache.get(name);
}

let coupe;
export function loadCoupe() {
  if (!coupe) {
    const url = new URL('./coupe.glb', import.meta.url);
    coupe = loadModel(url).then(({ scene }) => {
      scene.traverse((part) => {
        if (!part.isMesh) return;
        part.userData.sharedGeometry = true;
        part.userData.sharedMaterial = true;
        part.castShadow = !part.material.transparent;
        part.receiveShadow = true;
      });
      return scene;
    }).catch((error) => {
      console.warn('Could not load the parked coupe.', error);
      coupe = null;
      return null;
    });
  }
  return coupe;
}

// The near tree has solid wood and foliage baked into slices through the
// original canopy. Three silhouettes of that same tree cover distant groves.
let coastalTree;
export function loadCoastalTree() {
  if (!coastalTree) {
    const url = new URL('./coastal-tree.glb', import.meta.url);
    coastalTree = loadModel(url).then(({ scene }) => scene).catch((error) => {
      console.warn('Could not load the coastal tree.', error);
      coastalTree = null;
      return null;
    });
  }
  return coastalTree;
}

export function coastalGrove(template, level, spots, windTime) {
  const group = new THREE.Group();
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  template.getObjectByName(level).traverse((part) => {
    if (!part.isMesh) return;
    const material = part.material.clone();
    if (material.alphaTest > 0) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.windTime = windTime;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float windTime;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float bend = smoothstep(1.2, 4.9, position.y);
            transformed.x += bend * .033 * sin(windTime * 1.4 + instanceMatrix[3].z + position.z * 1.2);
          `);
        // The normals describe the crown volume on both sides of a slice.
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;');
      };
    }
    const mesh = new THREE.InstancedMesh(part.geometry, material, spots.length);
    mesh.userData.sharedGeometry = true;
    mesh.userData.sharedMaps = true;
    mesh.castShadow = level === 'Crown';
    mesh.receiveShadow = true;
    spots.forEach(({ x, y, z, tall, turn }, i) => {
      pose.position.set(x, y, z);
      pose.rotation.y = turn * 2;
      const scale = tall / 5.0;
      pose.scale.set(scale * (0.83 + 0.13 * Math.sin(turn)), scale, scale * (0.94 + 0.13 * Math.cos(turn)));
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      color.setRGB(0.86 + 0.10 * Math.sin(turn * 6), 0.93 + 0.06 * Math.cos(turn * 4), 0.88);
      mesh.setColorAt(i, color);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}
