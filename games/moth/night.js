import * as THREE from '../../vendor/three/three.min.js';
import { createCity, createMoth } from './city.js';
import { createPaperCity } from './paper-city.js';
import { street } from './flight.js';
import { createPollen } from './pollen.js';
import { createLantern } from './lantern-view.js';

import { localLighting } from '../../gfx/local-lighting.js';
import { surfaceBudget } from '../../gfx/surface-budget.js';

function renderer3d(canvas, budget) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Buildings and moonlight are fixed. Render their depth map once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(59, 1, 0.08, 220);
  const city = createCity(THREE, scene),
    moth = createMoth(THREE);
  scene.add(moth.group);
  const lantern = createLantern(THREE, scene);
  const pollen = createPollen(THREE, scene);
  localLighting(THREE)(scene);
  let width = 0,
    height = 0;
  return {
    draw(s) {
      budget.update(canvas.clientWidth, canvas.clientHeight);
      if (renderer.getPixelRatio() !== budget.ratio) renderer.setPixelRatio(budget.ratio);
      if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        renderer.setSize(width, height, false);
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
      const dx = Math.sin(s.yaw),
        dz = -Math.cos(s.yaw);
      let boom = 2.65;
      while (boom > 0.72 && !street(s.x - dx * boom, s.z - dz * boom)) boom -= 0.15;
      camera.position.set(s.x - dx * boom, s.y + 0.75, s.z - dz * boom);
      camera.lookAt(s.x + dx * 3.3, s.y + 0.14, s.z + dz * 3.3);
      moth.group.position.set(s.x, s.y + Math.sin(s.time * 3) * 0.045, s.z);
      moth.group.rotation.y = -s.yaw;
      moth.group.scale.setScalar(1.48);
      moth.update(s.time, s.bank);
      city.update(s.time, moth.group.position);
      lantern(s, canvas.height, camera);
      pollen(s, canvas.height);
      city.reflect(renderer, camera, s.time, budget.level);
      renderer.render(scene, camera);
    },
  };
}
export function flightView(canvas) {
  let view;
  const budget = surfaceBudget();
  function paper() {
    // A canvas can own only one context type. Keep the input surface and
    // accessibility focus intact if the browser loses its WebGL context.
    const backup = document.createElement('canvas');
    backup.className = 'view backup';
    backup.setAttribute('aria-hidden', 'true');
    backup.style.pointerEvents = 'none';
    canvas.after(backup);
    view = createPaperCity(backup, budget);
  }
  try {
    view = renderer3d(canvas, budget);
  } catch {
    paper();
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (!canvas.nextElementSibling?.classList.contains('backup')) paper();
  });
  return {
    resetTiming: budget.reset,
    draw(state) {
      view.draw(state);
    },
  };
}
