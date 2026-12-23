import * as THREE from '../../vendor/three/three.min.js';
import { createCity, createMoth } from './city.js';
import { createPaperCity } from './paper-city.js';
import { street } from './flight.js';
import { lightTime } from './night-lights.js';
import { createPollen } from './pollen.js';
import { createLantern } from './lantern-view.js';

import { localLighting } from '../../gfx/local-lighting.js';
import { createPipeline } from '../../gfx/post.js';
import { surfaceBudget } from '../../gfx/surface-budget.js';
import { surroundings } from '../../gfx/surroundings.js';

const LOOK = {
  bloom: 0.5,
  threshold: 0.9,
  radius: 0.5,
  vignette: 0.26,
  grain: 0.02,
  aberration: 0.004,
  saturation: 1.05,
  contrast: 1.03,
  haze: 0.05,
  sunColor: '#5f7fc0',
  shadowTint: '#02040c',
};

// The city lights itself: a picture taken over one crossroads, with its
// lamps, windows and moon. An evening blue stands in until every texture is
// here.
function lightFromCity(renderer, scene, city, moth) {
  const take = surroundings(renderer, scene, 0x26374c);
  THREE.DefaultLoadingManager.onLoad = () => {
    take(new THREE.Vector3(0, 3, 0), 220, [moth]);
    scene.environmentIntensity = 1.7;
    city.ambient.intensity = 0.42;
  };
}

function renderer3d(canvas, budget) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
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
  const pipeline = createPipeline(renderer, scene, camera, { full: !budget.mobile });
  pipeline.look(LOOK);
  const city = createCity(THREE, scene),
    moth = createMoth(THREE);
  pipeline.setSun(city.moonDirection);
  scene.add(moth.group);
  pipeline.track(moth.group);
  const lantern = createLantern(THREE, scene);
  const pollen = createPollen(THREE, scene);
  localLighting(THREE)(scene);
  lightFromCity(renderer, scene, city, moth.group);
  let width = 0,
    height = 0,
    boomDistance = 2.65,
    previousTime;
  const direction = new THREE.Vector3();
  return {
    draw(s) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) { budget.reset(); return; }
      budget.update(w, h);
      if (renderer.getPixelRatio() !== budget.ratio) renderer.setPixelRatio(budget.ratio);
      pipeline.setPixelRatio(budget.ratio);
      pipeline.setDetail(budget.level);
      if (width !== w || height !== h) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        pipeline.setSize(w, h);
        camera.aspect = w / h;
        camera.fov = camera.aspect < 0.85 ? 66 : 59;
        camera.updateProjectionMatrix();
      }
      const dx = Math.sin(s.yaw),
        dz = -Math.cos(s.yaw);
      let boom = 2.65;
      while (boom > 0.72 && !street(s.x - dx * boom, s.z - dz * boom)) boom -= 0.15;
      // Contract immediately at masonry; ease only away from it as the street opens.
      const dt = Math.max(0, Math.min(0.1, s.time - (previousTime ?? s.time)));
      if (previousTime === undefined || s.time < previousTime) boomDistance = boom;
      previousTime = s.time;
      boomDistance = Math.min(boom, boomDistance + (boom - boomDistance) * (1 - Math.exp(-dt * 8)));
      direction.set(dx, 0, dz).multiplyScalar(boomDistance);
      camera.position.set(s.x - direction.x, s.y + 0.75, s.z - direction.z);
      camera.lookAt(s.x + dx * 3.3, s.y + 0.14, s.z + dz * 3.3);
      moth.group.position.set(s.x, s.y + Math.sin(lightTime(s.time) * 3) * 0.045 * (1 - s.glide), s.z);
      moth.group.rotation.y = -s.yaw;
      moth.group.scale.setScalar(1.48);
      moth.update(lightTime(s.time), s.bank, s.glide);
      city.update(s.time, moth.group.position);
      lantern(s, pipeline.target.height, camera);
      pollen(s, pipeline.target.height);
      city.reflect(renderer, camera, pipeline.target, s.time, budget.level, budget.mobile);
      pipeline.render(s.time);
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
