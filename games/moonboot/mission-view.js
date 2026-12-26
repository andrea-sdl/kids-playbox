import * as T from '../../vendor/three/three.min.js';
import { localLighting } from '../../gfx/local-lighting.js';
import { earlyView, firstFrame, layerOver } from '../../gfx/early-view.js';
import { createPipeline } from '../../gfx/post.js';
import { surfaceBudget } from '../../gfx/surface-budget.js';
import { surroundings } from '../../gfx/surroundings.js';
import { createLunarWorld } from './lunar-world.js';
import { createRescueModels } from './rescue-models.js';
import { adjustOverview, followCapsule, frameTrajectory, moonX, moonY } from './flight-camera.js';
import { plume } from './capsule-light.js';
import { rangeShadows } from './range-shadows.js';
import { flightEffects } from './flight-effects.js';
import { trajectoryGuide } from './trajectory-guide.js';
import { opticalView } from './optical-view.js';

// Without air there is no haze, and the shadows stay deep.
const LOOK = {
  bloom: 0.45,
  threshold: 1.1,
  radius: 0.45,
  vignette: 0.24,
  grain: 0.02,
  aberration: 0.002,
  saturation: 1.05,
  contrast: 1.03,
  shadowTint: '#010208',
};

function startRenderer(canvas, budget) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: budget.mobile ? 'default' : 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  return renderer;
}

function* lunarRange(renderer, camera, budget) {
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x6a7281, 95, 300);
  const pipeline = createPipeline(renderer, scene, camera, { full: !budget.mobile });
  pipeline.look(LOOK);
  const takeSurroundings = surroundings(renderer, scene, 0x3a3634);
  // The crater lights the capsule: its picture is taken again whenever a new
  // range and its textures have arrived.
  const early = firstFrame(renderer, scene, {
    pipeline,
    relight() {
      if (!environment) return;
      takeSurroundings(new T.Vector3(moonX(site.gate.x) * 0.4, 3, 2), 400, [...actors, ...ice]);
    },
  });
  const prepareLighting = localLighting(T);
  const shadows = rangeShadows(T);
  scene.add(shadows.scenery);
  const exhaust = plume(T, scene);
  yield;
  const models = yield* createRescueModels(T);
  shadows.scenery.add(models.habitat);
  scene.add(models.pod, models.launcher, models.explorer);
  const actors = [models.pod, models.launcher, models.explorer];
  for (const part of actors) {
    shadows.track(part);
    pipeline.track(part);
  }
  const ice = [];
  const effects = flightEffects(T, scene);
  let environment,
    site,
    width = 0,
    height = 0,
    previousTime = 0;
  let lastPitch, lastCharge, lastMode, shadowFrame = 0;
  function resize(w, h) {
    budget.update(w, h);
    pipeline.setDetail(budget.level);
    if (w === width && h === height && renderer.getPixelRatio() === budget.ratio) return;
    width = w;
    height = h;
    if (renderer.getPixelRatio() !== budget.ratio) renderer.setPixelRatio(budget.ratio);
    renderer.setSize(w, h, false);
    pipeline.setPixelRatio(budget.ratio);
    pipeline.setSize(w, h);
  }
  function changeRange(s) {
    environment?.dispose();
    site = s.site;
    lastMode = null;
    environment = createLunarWorld(T, shadows.scenery, s.chapter, moonX(site.gate.x) + 17, { mobile: budget.mobile });
    const { sunlight } = environment;
    shadows.setSun(sunlight);
    pipeline.setSun(sunlight.position.clone().sub(sunlight.target.position));
    pipeline.cut();
    models.setPayload?.(s.chapter);
    models.habitat.position.set(moonX(site.gate.x), 0, 0);
    models.launcher.position.set(11.6, 0, 0);
    while (ice.length < s.blocks.length) {
      const block = models.makeIce();
      scene.add(block);
      shadows.track(block);
      pipeline.track(block);
      ice.push(block);
    }
    prepareLighting(scene);
  }
  // Puts everything where it belongs.
  function pose(s, subject) {
    if (site !== s.site) changeRange(s);
    models.pod.position.copy(subject);
    const roll = s.reducedMotion || s.mode !== 'flight' ? 0 : 0.52 * s.sweep.strength;
    models.pod.rotation.set(roll, 0, s.pitch, 'ZYX');
    models.explorer.position.set(moonX(site.friend.x), moonY(site.friend.y), 0);
    models.explorer.visible = !s.aboard;
    models.update(s.time, s.mode, s.charge);
    ice.forEach((mesh, i) => {
      const b = s.blocks[i];
      mesh.visible = Boolean(b);
      if (!b) return;
      mesh.position.set(moonX(b.x), moonY(b.y), b.loose ? Math.sin(b.a) * 0.65 : 0);
      mesh.rotation.set(b.a * 0.35, b.a * 0.5, b.a);
    });
    const elapsed = Math.max(0, Math.min(0.08, s.time - previousTime));
    previousTime = s.time;
    environment.update(s.time);
    effects(s, subject, camera, elapsed);
    exhaust(s, subject);
  }
  function draw(s, subject) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) { budget.reset(); return; }
    resize(w, h);
    pose(s, subject);
    early.compile();
    // Camera motion and blinking lamps do not move a shadow. Reuse the
    // complete solar depth map while the launcher and ice remain still.
    const aiming = s.mode === 'aim' && (s.pitch !== lastPitch || s.charge !== lastCharge);
    const changed = s.mode !== lastMode || aiming;
    const moving = s.mode === 'flight' || ((s.mode === 'landed' || s.mode === 'impact') && Math.abs(s.pitch) > 0.005) || s.blocks.some((piece) => piece.loose);
    const observe = changed || (moving && shadowFrame % (1 + budget.level) === 0);
    renderer.shadowMap.needsUpdate = observe && shadows.update(s.charge !== lastCharge ? models.launcher : null);
    lastPitch = s.pitch;
    lastCharge = s.charge;
    lastMode = s.mode;
    shadowFrame++;
    pipeline.render(s.time);
  }
  return {
    draw,
    show: early.show,
    *prepare({ frame, place }) {
      pose(frame, place(frame));
      yield;
      yield* early.prepare(() => draw(frame, place(frame)));
    },
  };
}

export function missionView(canvas) {
  const budget = surfaceBudget();
  const camera = new T.PerspectiveCamera(54, 1, 0.08, 1400);
  const subject = new T.Vector3();
  const ray = new T.Vector3();
  const fitted = camera.clone();
  const overview = camera.clone(),
    start = new T.Vector3();
  const guide = trajectoryGuide(canvas.parentElement);
  let previousArc, previousAspect, previousYaw, previousTilt, previousZoom;
  const early = earlyView(canvas, {
    renderer: (surface) => startRenderer(surface, budget),
    build: (renderer) => lunarRange(renderer, camera, budget),
    backup: (surface) => ({ draw: opticalView(T, layerOver(surface, 'optical-view'), camera, budget) }),
  });
  // Points the camera, and returns where the capsule is.
  function place(s) {
    const point = s.position;
    subject.set(moonX(point.x), moonY(point.y), 0);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const fitChanged = previousArc !== s.framingArc || previousAspect !== aspect;
    if (fitChanged) {
      frameTrajectory(fitted, s.site, s.framingArc, aspect);
      previousArc = s.framingArc;
      previousAspect = aspect;
    }
    const { yaw, tilt, zoom } = s.cameraSettings;
    const viewChanged = fitChanged || yaw !== previousYaw || tilt !== previousTilt || zoom !== previousZoom;
    if (viewChanged) {
      adjustOverview(overview, fitted, s.cameraSettings);
      previousYaw = yaw;
      previousTilt = tilt;
      previousZoom = zoom;
    }
    if (s.mode === 'aim') camera.copy(overview);
    else {
      followCapsule(camera, subject, s, aspect);
      const blend = 1 - T.MathUtils.smoothstep(s.flightTime, 0, 0.82);
      if (blend > 0) {
        start.copy(overview.position).add(subject);
        start.x -= moonX(s.arc[0].x);
        start.y -= moonY(s.arc[0].y);
        camera.position.lerp(start, blend);
        camera.quaternion.slerp(overview.quaternion, blend);
        camera.fov = T.MathUtils.lerp(camera.fov, overview.fov, blend);
        camera.updateProjectionMatrix();
      }
    }
    camera.updateMatrixWorld();
    guide(s, camera, viewChanged);
    return subject;
  }
  function draw(s) {
    early.show().draw(s, place(s));
  }
  draw.prepare = (frame) => early.prepare({ frame, place });
  draw.targetAt = (clientX, clientY) => {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    ray.set(
      2 * (clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (clientY - bounds.top) / bounds.height,
      0.5,
    ).unproject(camera).sub(camera.position).normalize();
    if (ray.z >= -0.0001) return null;
    ray.multiplyScalar(-camera.position.z / ray.z).add(camera.position);
    return { x: ray.x * 10, y: 350 - ray.y * 10 };
  };
  draw.resetTiming = budget.reset;
  return draw;
}
