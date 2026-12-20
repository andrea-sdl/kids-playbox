import * as THREE from '../../vendor/three/three.min.js';
import { createCity, createMoth } from './city.js';
import { createPaperCity } from './paper-city.js';
import { cameraClearance } from './flight.js';
import { lightTime } from './night-lights.js';
import { createPollen } from './pollen.js';
import { createLantern } from './lantern-view.js';

import { localLighting } from '../../gfx/local-lighting.js';
import { surfaceBudget } from '../../gfx/surface-budget.js';

function renderer3d(canvas, budget) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: budget.mobile ? 'default' : 'high-performance',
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
    height = 0,
    boomDistance = 2.65,
    previousTime;
  const direction = new THREE.Vector3();
  return {
    world: city.world,
    draw(s) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) { budget.reset(); return; }
      budget.update(w, h);
      if (renderer.getPixelRatio() !== budget.ratio) renderer.setPixelRatio(budget.ratio);
      if (width !== w || height !== h) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = camera.aspect < 0.85 ? 66 : 59;
        camera.updateProjectionMatrix();
      }
      const dx = Math.sin(s.yaw),
        dz = -Math.cos(s.yaw);
      const high = Math.min(1, Math.max(0, (s.y - 7) / 17));
      const distance = 2.65 + high * 1.15;
      const rise = 0.75 + high * 0.85;
      const boom = distance * cameraClearance(city.world, s, -dx * distance, rise, -dz * distance);
      // Contract immediately at masonry; ease out again when it clears.
      const dt = Math.max(0, Math.min(0.1, s.time - (previousTime ?? s.time)));
      if (previousTime === undefined || s.time < previousTime) boomDistance = boom;
      previousTime = s.time;
      boomDistance = Math.min(boom, boomDistance + (boom - boomDistance) * (1 - Math.exp(-dt * 8)));
      direction.set(dx, 0, dz).multiplyScalar(boomDistance);
      camera.position.set(s.x - direction.x, s.y + rise * (boomDistance / distance), s.z - direction.z);
      camera.lookAt(s.x + dx * 3.3, s.y + 0.14 - high * 1.25, s.z + dz * 3.3);
      moth.group.visible = boomDistance > 0.53;
      moth.group.position.set(s.x, s.y + Math.sin(lightTime(s.time) * 3) * 0.045 * (1 - s.glide), s.z);
      moth.group.rotation.y = -s.yaw;
      moth.group.scale.setScalar(1.48);
      moth.update(lightTime(s.time), s.bank, s.glide);
      city.update(s.time, moth.group.position);
      lantern(s, canvas.height, camera);
      pollen(s, canvas.height);
      city.reflect(renderer, camera, s.time, budget.level, budget.mobile);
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
    get world() { return view.world; },
    draw(state) {
      view.draw(state);
    },
  };
}
