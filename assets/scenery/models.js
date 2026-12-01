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
