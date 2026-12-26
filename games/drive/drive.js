import { firstGameFrame, loadedStep, trackLoad } from '../../shared/game-loader.js';
import { registerServiceWorker, setupFavoriteButton, setupFullscreen, setupLanguage, STAR_SVG } from '../../shared/chrome.js';
import { t } from '../../shared/i18n.js';
import './strings.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import { recordPlay } from '../../shared/progress.js';
import * as THREE from '../../vendor/three/three.min.js';
import {
  CARS,
  CUSTOM_OPTIONS,
  DIFFICULTIES,
  PRESETS,
  PAINTS,
  ROAD_WIDTH,
  SCENARIOS,
  bestKey,
  formatTime,
  lapChange,
  nearestSample,
  normalizeSave,
  placeBoosts,
  placePoints,
  presetCustom,
  sideMeters,
  sideOffset,
} from './world.js';
import { loadModelsForCar } from './vehicle-model.js';
import { tireRoadHeight } from './suspension.js';
import { buildCar, carOutline } from './cars.js';
import { createScene } from './scene.js';
import { createSounds } from './sound.js';
import { createMusic } from './music.js';
import { normalizeTracks, trackPoints } from './tracks.js';
import { createBuilder } from './editor.js';
import { createDrift, MINI_BOOST_TIME } from './drift.js';
import { turnPreview } from './turn-guide.js';
import { createTilt, tiltAvailable } from '../../shared/tilt.js';
import { controlText, createThumbstick, createTiltIndicator, touchControlsAvailable } from '../../shared/thumbstick.js';
import { brakeAmount, steeringFromControls } from './mobile-controls.js';

const GAME_ID = 'drive';
const STORE_KEY = 'game:drive';

// Speeds in meters per second. The speedometer shows a bit more, for fun.
const TOP_SPEED = 38;
const NITRO_SPEED = 54;
const ACCELERATION = 13;
const NITRO_ACCELERATION = 26;
// How fast the car slows to a stop after the finish.
const FINISH_SLOWDOWN = 13;
// A boost pad gives this many seconds of nitro.
const BOOST_SECONDS = 2.4;
const SPEEDO_SCALE = 3.6 * 1.6;
const PICKUP_RADIUS = 3.6;
const CAR_HALF_WIDTH = 1.1;
const WALL = ROAD_WIDTH / 2 - CAR_HALF_WIDTH;
const STREAK_SECONDS = 4;
// Top speed while scraping a barrier (meters per second).
const SCRAPE_SPEED = 4;

registerServiceWorker(GAME_ID);
setupLanguage();

const $ = (selector) => document.querySelector(selector);

const els = {
  holder: $('.canvas-holder'),
  loading: $('.loading'),
  garage: $('.garage'),
  scenarioOptions: $('.scenario-options'),
  carOptions: $('.car-options'),
  carStatus: $('.car-status'),
  paintOptions: $('.paint-options'),
  customRows: $('.custom-rows'),
  steeringPick: $('.steering-pick'),
  controlOptions: $('.control-options'),
  controlNote: $('.control-note'),
  view: $('.view'),
  difficultyOptions: $('.difficulty-options'),
  difficultyBlurb: $('.difficulty-blurb'),
  bestLine: $('.best-line'),
  trackOptions: $('.track-options'),
  buildTrack: $('.build-button'),
  editTrack: $('.edit-button'),
  builder: $('.builder'),
  go: $('.garage .go-button'),
  hud: $('.hud'),
  points: $('.points-count'),
  pointsCard: $('.hud-points'),
  pointsBar: $('.points-bar'),
  time: $('.time-value'),
  lap: $('.lap-value'),
  best: $('.best-value'),
  streak: $('.streak'),
  streakCount: $('.streak-count'),
  streakBar: $('.streak-bar'),
  gauge: $('.gauge'),
  gear: $('.gear-value'),
  minimap: $('.minimap'),
  toast: $('.toast'),
  countdown: $('.countdown'),
  speed: $('.speed-value'),
  boostBar: $('.boost-bar i'),
  speedo: $('.speedo'),
  controls: $('.controls'),
  steerLeft: $('.steer-left'),
  steerRight: $('.steer-right'),
  drift: $('.drift-pad'),
  pause: $('.pause-button'),
  pausePanel: $('.pause-panel'),
  resume: $('.resume-button'),
  restart: $('.restart-button'),
  finishPanel: $('.finish-panel'),
  finishTime: $('.finish-time'),
  finishBest: $('.finish-best'),
  again: $('.again-button'),
  changeButtons: document.querySelectorAll('.change-button'),
  sound: $('.sound-button'),
  music: $('.music-button'),
  favorite: $('.favorite-button'),
};

const stored = readJSON(STORE_KEY, null);
let save = normalizeSave(stored);
// Tracks people built (see tracks.js). A selected track that's gone falls
// back to the scenario's own circuit.
save.tracks = normalizeTracks(stored?.tracks, t('drive.defaultName'));
if (!save.tracks.some((built) => built.id === save.track)) {
  save.track = null;
}

function builtTrack() {
  return save.tracks.find((built) => built.id === save.track) || null;
}
const sounds = createSounds();
const music = createMusic();
// Browsers only play sound after the first tap or key press.
let heardTap = false;
const view = createScene(els.holder);
loadedStep('renderer');

function store() {
  writeJSON(STORE_KEY, save);
}

/* ---------- Game state ---------- */

// 'garage' | 'countdown' | 'driving' | 'paused' | 'finished'
let mode = 'garage';
let track = null;
let points = [];
let car = null;
let pendingCar = null;
let scenarioRequest = 0;
const state = {
  x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0,
  index: 0, lap: 0, time: 0, collected: 0, boost: 0,
  usingNitro: false, streak: 0, lastPickup: -10, wallTouch: false, wrongWay: 0, shake: 0, rush: 0,
};
const input = { left: new Set(), right: new Set(), drift: new Set(), keys: new Set() };
const drift = createDrift();
let drifting = { slip: 0, charge: 0, active: false, boost: false };
// Boost pads on the road: [{ index, side, armed }].
let boosts = [];
let toastTimer = null;
let countdownTimer = null;

/* ---------- Building the world and the car ---------- */

function setCar(design = save.car) {
  const next = buildCar(design, save.paint, save.custom);
  next.setHeadlights(view.headlights, view.quality === 'high');
  if (car) {
    view.forget(car.group);
    view.scene.remove(car.group);
    car.dispose();
  }
  car = next;
  view.scene.add(view.track(car.group));
  placeCarAtStart();
}

function placeCarAtStart() {
  if (!track || !car) {
    return;
  }
  const start = track.samples[track.samples.length - 6];
  state.x = start.x;
  state.z = start.z;
  state.y = start.y;
  state.heading = Math.atan2(start.dx, start.dz);
  state.index = track.samples.length - 6;
  state.speed = 0;
  state.steer = 0;
  resetDrift();
  syncCar(0);
}

async function loadScenario() {
  const request = ++scenarioRequest;
  els.loading.hidden = false;
  els.go.disabled = true;
  document.body.dataset.scenario = save.scenario;
  const built = builtTrack();
  const scenario = built?.scenario || save.scenario;
  const assets = view.prepareScenario(scenario);
  // Let the "building" message show before the work starts.
  await firstGameFrame();
  if (request !== scenarioRequest) return;
  track = view.setScenario(scenario, built ? trackPoints(built.pieces) : undefined, assets);
  car?.setHeadlights(view.headlights, view.quality === 'high');
  updateMusic();
  placeCarAtStart();
  // Points and boosts from the lap before don't fit this one: the map
  // would look for places that aren't on the new road.
  points = placePoints(track.samples, save.difficulty).map((point) => ({ ...point, collected: false }));
  boosts = placeBoosts(track.samples).map((boost) => ({ ...boost, armed: true }));
  drawMinimap();
  await view.sceneryReady;
  if (request !== scenarioRequest) return;
  els.loading.hidden = true;
  els.go.disabled = !car || Boolean(pendingCar);
}

/* ---------- Driving ---------- */

function forward() {
  return { x: Math.sin(state.heading), z: Math.cos(state.heading) };
}

function angleBetween(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function drive(dt) {
  const samples = track.samples;

  // Steering: smooth, and weaker when slow (you can't turn standing still).
  // Tilting the phone steers smoothly; keys and buttons still work.
  const joystick = joystickOn();
  const analog = joystick ? thumbstick.x : tiltOn() ? tilt.steer() : 0;
  const left = input.left.size > 0 || input.keys.has('ArrowLeft') || input.keys.has('KeyA');
  const right = input.right.size > 0 || input.keys.has('ArrowRight') || input.keys.has('KeyD');
  const steerInput = steeringFromControls(left, right, analog);
  const braking = joystick && mode === 'driving' ? brakeAmount(thumbstick.y) : 0;
  // Exponential response is consistent when rendering moves between tiers.
  state.steer += (steerInput - state.steer) * (1 - Math.exp(-dt * (steerInput ? 8.5 : 10)));
  const headingSample = samples[state.index];
  const alignment = Math.sin(state.heading) * headingSample.dx + Math.cos(state.heading) * headingSample.dz;
  drifting = drift.step(dt, {
    held: mode === 'driving' && state.boost <= 0.03 && (input.drift.size > 0 || input.keys.has('Space')),
    steer: steerInput, speed: state.speed, aligned: mode === 'driving' && alignment > 0.64, wall: state.wallTouch,
  });
  const grip = Math.min(1, state.speed / 6);
  const turnRate = (1.9 - 0.55 * Math.min(1, state.speed / TOP_SPEED)) * grip;
  state.heading -= state.steer * turnRate * (drifting.active ? 1.24 : 1) * dt;

  // Speed: the car always accelerates (like Asphalt); boost pads add nitro.
  state.boost = Math.max(0, state.boost - dt);
  const nitroOn = state.boost > 0 && mode === 'driving';
  state.usingNitro = nitroOn;
  let target = TOP_SPEED;
  let accel = ACCELERATION;
  if (nitroOn) {
    target = NITRO_SPEED;
    accel = NITRO_ACCELERATION;
  }
  if (drifting.active) {
    target = Math.min(target, TOP_SPEED * 0.7);
    accel *= 0.68;
  }
  if (braking) target *= 1 - braking;
  if (mode === 'finished') {
    target = 0;
    accel = FINISH_SLOWDOWN;
  }
  if (state.speed < target) {
    state.speed = Math.min(target, state.speed + accel * dt * (1 - 0.5 * (state.speed / target)));
  } else {
    state.speed = Math.max(target, state.speed - (18 + 14 * braking) * dt);
  }

  const velocityHeading = state.heading + drifting.slip;
  state.x += Math.sin(velocityHeading) * state.speed * dt;
  state.z += Math.cos(velocityHeading) * state.speed * dt;

  // Where is the car on the road now?
  const previous = state.index;
  state.index = nearestSample(samples, state.x, state.z, state.index);
  const lapStep = lapChange(previous, state.index, samples.length);
  state.lap = Math.max(0, state.lap + lapStep);
  const here = samples[state.index];
  state.y += (here.y - state.y) * Math.min(1, dt * 10);

  // The barriers stop the car going through, and scraping one slows it to
  // a crawl. They never turn the car: steering away is up to the driver.
  const side = sideOffset(here, state.x, state.z);
  if (Math.abs(side) > WALL) {
    const push = side - Math.sign(side) * WALL;
    state.x -= here.nx * push;
    state.z -= here.nz * push;
    const hereHeading = Math.atan2(here.dx, here.dz);
    if (!state.wallTouch) {
      const hit = Math.abs(Math.sin(angleBetween(hereHeading, state.heading)));
      state.speed *= 1 - Math.min(0.45, hit * 0.9 + 0.08);
      state.shake = 0.35;
      sounds.bump();
    }
    state.wallTouch = true;
    resetDrift();
    // Sparks where the car's side meets the barrier.
    if (state.speed > 8) {
      const edge = Math.sign(side) * (WALL + CAR_HALF_WIDTH);
      const direction = forward();
      view.effects.sparks(here.x + here.nx * edge, state.y + 0.5, here.z + here.nz * edge, direction.x * state.speed, direction.z * state.speed);
    }
    state.speed = Math.min(state.speed, SCRAPE_SPEED + Math.cos(angleBetween(hereHeading, state.heading)) ** 2 * 3);
  } else {
    state.wallTouch = false;
  }

  if (drifting.boost && !state.wallTouch && state.boost === 0) {
    state.boost = MINI_BOOST_TIME;
    sounds.nitro();
    toast(t('drive.cleanDrift'), 1200);
  }

  // Driving backwards?
  const wrong = Math.cos(angleBetween(Math.atan2(here.dx, here.dz), state.heading)) < -0.3 && state.speed > 4;
  if (wrong) {
    state.wrongWay += dt;
  } else {
    state.wrongWay = 0;
  }
  if (state.wrongWay > 1.2 && mode === 'driving') {
    toast(t('drive.wrongWay'), 1500);
    state.wrongWay = -2;
  }
}

function collectPoints() {
  points.forEach((point, i) => {
    if (point.collected) {
      return;
    }
    const position = view.pointPosition(i);
    if (!position) {
      return;
    }
    const distanceSquared = (position.x - state.x) ** 2 + (position.z - state.z) ** 2;
    if (distanceSquared > PICKUP_RADIUS ** 2 || Math.abs(position.y - 1.5 - state.y) > 3) {
      return;
    }
    point.collected = true;
    view.collectPoint(i);
    state.collected += 1;
    if (state.time - state.lastPickup < STREAK_SECONDS) {
      state.streak += 1;
    } else {
      state.streak = 0;
    }
    state.lastPickup = state.time;
    sounds.collect(state.streak);
    els.pointsCard.classList.remove('is-bump');
    void els.pointsCard.offsetWidth;
    els.pointsCard.classList.add('is-bump');
    if (state.collected === points.length) {
      finish();
    }
  });
}

// Driving over a boost pad gives a burst of nitro. Each pad works once per
// pass: it re-arms when the car is well away from it.
function hitBoosts() {
  const count = track.samples.length;
  const sample = track.samples[state.index];
  const side = sideOffset(sample, state.x, state.z);
  boosts.forEach((boost, i) => {
    const apart = Math.abs(state.index - boost.index);
    const along = Math.min(apart, count - apart);
    if (along > 20) {
      boost.armed = true;
      return;
    }
    if (!boost.armed || along > 3 || Math.abs(side - sideMeters(boost.side)) > 3.6) {
      return;
    }
    boost.armed = false;
    if (state.boost === 0) {
      sounds.nitro();
    }
    state.boost = BOOST_SECONDS;
    view.hitBoost(i);
  });
}

/* ---------- Car and camera ---------- */

const cameraTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let cameraBend = 0;
let showroomOffset = null;

// 0 on wide screens, up to 1 on a tall phone: the camera pulls back and
// widens its view there, or the car would fill the screen.
function portrait() {
  return Math.min(1, Math.max(0, (1 - view.camera.aspect) / 0.55));
}

function roadUnderTire(x, z) {
  return tireRoadHeight(track.samples, state.index, x, z);
}

function syncCar(dt) {
  if (!car || !track) return;
  car.group.position.set(state.x, state.y, state.z);
  car.group.rotation.y = state.heading;
  car.update(dt, { speed: state.speed, steer: state.steer, nitro: state.usingNitro, roadHeight: roadUnderTire });
  view.follow(state.x, state.y, state.z);
}

// Smoke, dust, sand or snow from the rear tires, more when sliding.
function kickUp(dt) {
  const slide = Math.min(1, Math.abs(drifting.slip) * 2.8 + Math.abs(state.steer) * (state.speed / TOP_SPEED) * 1.4 + (state.wallTouch ? 0.6 : 0));
  view.effects.wheels(dt, {
    ...car.emitters(state.heading),
    speed: state.speed,
    slide,
    kind: view.groundKind(track.samples[state.index].t),
    nitro: state.usingNitro,
  });
}

function chaseCamera(dt, snap = false) {
  const steady = prefersTilt();
  const calm = reducedMotion.matches || steady;
  const cameraHeading = state.heading + (calm ? 0 : drifting.slip * 0.55);
  const x = Math.sin(cameraHeading);
  const z = Math.cos(cameraHeading);
  const speedShare = Math.min(1.25, state.speed / TOP_SPEED);
  const tall = portrait();
  const cameraSpeed = steady ? 0.55 : speedShare;
  const distance = 6.7 + cameraSpeed * 1.15 + tall * 0.75;
  cameraTarget.set(state.x - x * distance, state.y + 2.85 + cameraSpeed * 0.37 + tall * 0.45, state.z - z * distance);
  view.camera.position.lerp(cameraTarget, snap ? 1 : 1 - Math.exp(-dt * 8));
  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - dt);
    if (!calm) {
      // A damped motion is more legible than a new random offset per frame.
      view.camera.position.x += Math.sin(state.shake * 79) * state.shake * 0.25;
      view.camera.position.y += Math.sin(state.shake * 110) * state.shake * 0.15;
    }
  }
  const bend = calm ? 0 : turnPreview(track.samples, state.index, state.heading, speedShare);
  cameraBend = snap ? bend : cameraBend + (bend - cameraBend) * (1 - Math.exp(-dt * 4));
  const lead = 5.3 + cameraSpeed * 2.4;
  // Look through the car's center in tilt mode, even while the chase
  // position is catching up after steering. Keep world up as the horizon.
  lookTarget.set(
    state.x + (steady ? (state.x - view.camera.position.x) * lead / distance : x * lead + z * cameraBend * 1.5),
    state.y + 1.2,
    state.z + (steady ? (state.z - view.camera.position.z) * lead / distance : z * lead - x * cameraBend * 1.5),
  );
  view.camera.lookAt(lookTarget);
  const fov = 58 + tall * 9 + (calm ? 0 : speedShare * 8 + (state.usingNitro ? 5 : 0));
  const nextFov = snap ? fov : view.camera.fov + (fov - view.camera.fov) * (1 - Math.exp(-dt * 4));
  if (Math.abs(view.camera.fov - nextFov) > 0.003) {
    view.camera.fov = nextFov;
    view.camera.updateProjectionMatrix();
  }
}

function measureShowroom() {
  const holder = els.holder.getBoundingClientRect();
  const panel = els.garage.getBoundingClientRect();
  if (holder.width <= 0 || holder.height <= 0) return;
  const bottomPanel = panel.top > holder.top + 40;
  showroomOffset = [holder.width, holder.height,
    bottomPanel ? 0 : -(panel.right - holder.left) / 2,
    bottomPanel ? (holder.bottom - panel.top) / 2 : 0];
}

function showroomCamera(time) {
  const tall = portrait();
  const angle = state.heading + (reducedMotion.matches ? 0.32 : Math.sin(time * 0.4) * 0.9 + 0.5);
  const radius = 7 + tall * 3;
  view.camera.position.set(state.x + Math.sin(angle) * radius, state.y + 2 + tall, state.z + Math.cos(angle) * radius);
  lookTarget.set(state.x, state.y + 0.7, state.z);
  view.camera.lookAt(lookTarget);
  const fov = 48 + tall * 14;
  if (showroomOffset) {
    const [width, height, x, y] = showroomOffset;
    view.camera.fov = fov;
    view.camera.setViewOffset(width, height, x, y, width, height);
    showroomOffset = null;
  } else if (view.camera.fov !== fov) {
    view.camera.fov = fov;
    view.camera.updateProjectionMatrix();
  }
}

/* ---------- HUD ---------- */

function toast(text, ms = 1600) {
  els.toast.textContent = text;
  els.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-on'), ms);
}

// The dial reads up to this (the speedometer's own, livelier km/h).
const GAUGE_MAX = 320;
// The dial is an arc of this many degrees, open at the bottom.
const GAUGE_SWEEP = 240;
const GEARS = 6;

function gaugePoint(share, radius) {
  const angle = ((150 + share * GAUGE_SWEEP) * Math.PI) / 180;
  return `${(100 + Math.cos(angle) * radius).toFixed(1)} ${(100 + Math.sin(angle) * radius).toFixed(1)}`;
}

function gaugeArc(from, to, radius) {
  const large = (to - from) * GAUGE_SWEEP > 180 ? 1 : 0;
  return `M${gaugePoint(from, radius)} A${radius} ${radius} 0 ${large} 1 ${gaugePoint(to, radius)}`;
}

// Drawn once: the track, the part past top speed that only nitro reaches,
// tick marks with numbers, the arc that fills with speed, and the needle.
function drawGauge() {
  const nitroFrom = (TOP_SPEED * SPEEDO_SCALE) / GAUGE_MAX;
  let ticks = '';
  for (let speed = 0; speed <= GAUGE_MAX; speed += 20) {
    const share = speed / GAUGE_MAX;
    const major = speed % 80 === 0;
    ticks += `<path class="gauge-tick${major ? ' is-major' : ''}" d="M${gaugePoint(share, major ? 70 : 74)} L${gaugePoint(share, 79)}"/>`;
    if (major) {
      const [x, y] = gaugePoint(share, 58).split(' ');
      ticks += `<text class="gauge-number" x="${x}" y="${y}">${speed}</text>`;
    }
  }
  els.gauge.innerHTML = `
    <defs>
      <linearGradient id="gauge-paint" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" class="gauge-stop-1"/><stop offset="1" class="gauge-stop-2"/>
      </linearGradient>
    </defs>
    <path class="gauge-track" d="${gaugeArc(0, 1, 88)}"/>
    <path class="gauge-zone" d="${gaugeArc(nitroFrom, 1, 96)}"/>
    <path class="gauge-fill" pathLength="100" d="${gaugeArc(0, 1, 88)}"/>
    ${ticks}
    <path class="gauge-needle" d="M100 100 L${gaugePoint(0, 84)}"/>`;
  els.gaugeFill = els.gauge.querySelector('.gauge-fill');
  els.needle = els.gauge.querySelector('.gauge-needle');
}

drawGauge();

// What the HUD showed last, so the page only changes when a value does.
const shown = {};

function show(key, element, text) {
  if (shown[key] !== text) {
    shown[key] = text;
    element.textContent = text;
  }
}

let hudElapsed = 0;
function showStyle(key, element, property, value) {
  if (shown[key] === value) return;
  shown[key] = value;
  element.style.setProperty(property, value);
}

function renderHud() {
  show('points', els.points, `${state.collected}/${points.length}`);
  showStyle('progress', els.pointsBar, '--done', (state.collected / Math.max(1, points.length)).toFixed(3));
  show('time', els.time, formatTime(state.time));
  // The car starts just behind the line; lap 1 begins when it crosses.
  show('lap', els.lap, t('drive.lap', { lap: Math.max(1, state.lap) }));

  const speed = state.speed * SPEEDO_SCALE;
  const share = Math.min(1, speed / GAUGE_MAX);
  show('speed', els.speed, String(Math.round(speed)));
  showStyle('gaugeFill', els.gaugeFill, 'stroke-dashoffset', (100 - share * 100).toFixed(1));
  const needle = (share * GAUGE_SWEEP).toFixed(1);
  if (shown.needle !== needle) els.needle.setAttribute('transform', `rotate(${(share * GAUGE_SWEEP).toFixed(1)} 100 100)`);
  shown.needle = needle;
  let gear = Math.min(GEARS - 1, 1 + Math.floor((state.speed / TOP_SPEED) * (GEARS - 1)));
  if (state.usingNitro) {
    gear = GEARS;
  }
  show('gear', els.gear, String(gear));
  showStyle('boost', els.boostBar, 'transform', `scaleX(${(state.boost / BOOST_SECONDS).toFixed(3)})`);
  els.speedo.classList.toggle('is-boosting', state.usingNitro);
  const slide = mode === 'driving' && drifting.active;
  els.drift.classList.toggle('is-sliding', slide);
  showStyle('charge', els.drift, '--drift-charge', drifting.charge.toFixed(2));
  if (shown.sliding !== slide) {
    shown.sliding = slide;
    els.drift.setAttribute('aria-pressed', String(slide));
  }

  // Points picked up quickly one after another make a streak; the bar
  // shows how long is left to keep it going.
  const left = STREAK_SECONDS - (state.time - state.lastPickup);
  const streaking = state.streak > 0 && left > 0 && mode === 'driving';
  els.streak.classList.toggle('is-on', streaking);
  if (streaking) {
    show('streak', els.streakCount, `×${state.streak + 1}`);
    els.streakBar.style.transform = `scaleX(${(left / STREAK_SECONDS).toFixed(2)})`;
  }

  syncControlHUD();
  if (tiltOn()) tiltIndicator.set(tilt.steer());
  document.body.classList.toggle('is-nitro', state.usingNitro);
}

// The minimap: the road, the points still to get, and you.
let mapBox = null;

function drawMinimap() {
  const samples = track.samples;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  samples.forEach((sample) => {
    minX = Math.min(minX, sample.x);
    maxX = Math.max(maxX, sample.x);
    minZ = Math.min(minZ, sample.z);
    maxZ = Math.max(maxZ, sample.z);
  });
  const pad = 30;
  mapBox = { minX: minX - pad, minZ: minZ - pad, width: maxX - minX + pad * 2, height: maxZ - minZ + pad * 2 };
  els.minimap.setAttribute('viewBox', `${mapBox.minX} ${mapBox.minZ} ${mapBox.width} ${mapBox.height}`);
  const road = samples.filter((sample, i) => i % 4 === 0).map((sample) => `${sample.x.toFixed(1)},${sample.z.toFixed(1)}`).join(' ');
  const dots = points.map((point, i) => {
    const sample = samples[point.index];
    return `<circle class="map-point" data-i="${i}" cx="${sample.x.toFixed(1)}" cy="${sample.z.toFixed(1)}" r="${(mapBox.width / 55).toFixed(1)}"/>`;
  }).join('');
  const pads = boosts.map((boost) => {
    const sample = samples[boost.index];
    return `<circle class="map-boost" cx="${sample.x.toFixed(1)}" cy="${sample.z.toFixed(1)}" r="${(mapBox.width / 70).toFixed(1)}"/>`;
  }).join('');
  const start = samples[0];
  els.minimap.innerHTML = `
    <polygon class="map-road-edge" points="${road}"/>
    <polygon class="map-road" points="${road}"/>
    <circle class="map-start" cx="${start.x}" cy="${start.z}" r="${(mapBox.width / 50).toFixed(1)}"/>
    ${pads}
    ${dots}
    <g class="map-car">
      <circle class="map-ping" r="${(mapBox.width / 16).toFixed(1)}"/>
      <path d="M0 -1.3 L0.95 1 L0 0.45 L-0.95 1 Z" transform="scale(${(mapBox.width / 24).toFixed(1)})"/>
    </g>`;
  els.minimap.style.setProperty('--map-stroke', `${(mapBox.width / 26).toFixed(1)}px`);
}

function updateMinimap() {
  // An arrow that points the way the car faces (north is up on the map).
  const arrow = els.minimap.querySelector('.map-car');
  if (arrow) {
    const turn = (Math.atan2(Math.sin(state.heading), -Math.cos(state.heading)) * 180) / Math.PI;
    arrow.setAttribute('transform', `translate(${state.x.toFixed(1)} ${state.z.toFixed(1)}) rotate(${turn.toFixed(0)})`);
  }
  points.forEach((point, i) => {
    if (point.collected) {
      els.minimap.querySelector(`[data-i="${i}"]`)?.remove();
    }
  });
}

/* ---------- Game flow ---------- */

function setMode(next) {
  mode = next;
  view.resetFrameSamples();
  if (next !== 'driving') {
    clearDriveInput();
    resetDrift();
  }
  hudElapsed = 0;
  if (next !== 'garage') {
    view.camera.clearViewOffset();
  }
  document.body.classList.toggle('is-garage', next === 'garage');
  els.garage.hidden = next !== 'garage';
  if (next === 'garage') measureShowroom();
  els.builder.hidden = next !== 'builder';
  els.hud.hidden = next === 'garage' || next === 'builder';
  els.pause.hidden = next !== 'driving' && next !== 'countdown';
  els.pausePanel.hidden = next !== 'paused';
  els.finishPanel.hidden = next !== 'finished' || !els.finishPanel.dataset.ready;
  syncControlHUD();
  if (next === 'driving') {
    sounds.startEngine();
  }
  if (next === 'garage' || next === 'paused') {
    sounds.stopEngine();
  }
}

function resetRun() {
  view.resetTraffic();
  points = placePoints(track.samples, save.difficulty).map((point) => ({ ...point, collected: false }));
  view.setPoints(points);
  boosts = placeBoosts(track.samples).map((boost) => ({ ...boost, armed: true }));
  view.setBoosts(boosts);
  placeCarAtStart();
  Object.assign(state, {
    lap: 0, time: 0, collected: 0, boost: 0, usingNitro: false, streak: 0, lastPickup: -10,
    wallTouch: false, wrongWay: 0, shake: 0, rush: 0,
  });
  view.setRush(0);
  drawMinimap();
  updateMinimap();
  els.pointsBar.style.setProperty('--count', String(points.length));
  const best = save.best[bestKey(save.scenario, save.difficulty, save.track)];
  els.best.textContent = best ? formatTime(best) : '–';
  delete els.finishPanel.dataset.ready;
  renderHud();
}

async function startRun() {
  if (els.go.disabled || !car || !track) return;
  sounds.unlock();
  // iPhones only allow the motion sensor after a tap, each visit.
  if (prefersTilt() && !tilt.ready) {
    const allowed = await tilt.enable();
    if (!allowed) {
      useButtons();
      toast(t('drive.tiltDenied'), 3500);
    }
  }
  resetRun();
  setMode('countdown');
  chaseCamera(0, true);
  let count = 3;
  els.countdown.textContent = String(count);
  els.countdown.classList.add('is-on');
  sounds.count(false);
  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    count -= 1;
    if (count > 0) {
      els.countdown.textContent = String(count);
      sounds.count(false);
      return;
    }
    clearInterval(countdownTimer);
    els.countdown.textContent = t('drive.countGo');
    sounds.count(true);
    setMode('driving');
    tilt.recenter();
    if (tiltOn()) {
      toast(t('drive.tiltHint'), 2600);
    } else if (joystickOn()) {
      toast(t('drive.joystickNote'), 3500);
    } else {
      toast(t('drive.collectAll'), 2200);
    }
    setTimeout(() => els.countdown.classList.remove('is-on'), 700);
  }, 800);
}

function finish() {
  setMode('finished');
  sounds.stopEngine();
  sounds.finish();
  const key = bestKey(save.scenario, save.difficulty, save.track);
  const previous = save.best[key];
  const isBest = !previous || state.time < previous;
  if (isBest) {
    save.best[key] = Math.round(state.time * 10) / 10;
    store();
  }
  recordPlay(GAME_ID, { key: 'progress.drive', vars: { count: points.length, time: formatTime(state.time) } });
  els.finishTime.textContent = t('drive.finishTime', { time: formatTime(state.time) });
  els.finishBest.textContent = '';
  if (isBest) {
    els.finishBest.textContent = t('drive.newBest');
  } else {
    els.finishBest.textContent = t('drive.best', { time: formatTime(previous) });
  }
  setTimeout(() => {
    if (mode !== 'finished') {
      return;
    }
    els.finishPanel.dataset.ready = 'yes';
    els.finishPanel.hidden = false;
    els.again.focus({ preventScroll: true });
  }, 1400);
}

function pause() {
  if (mode !== 'driving' && mode !== 'countdown') {
    return;
  }
  clearInterval(countdownTimer);
  els.countdown.classList.remove('is-on');
  setMode('paused');
  els.resume.focus({ preventScroll: true });
}

function resume() {
  setMode('driving');
  tilt.recenter();
}

function toGarage() {
  clearInterval(countdownTimer);
  els.countdown.classList.remove('is-on');
  placeCarAtStart();
  setMode('garage');
  renderGarage();
}

/* ---------- The loop ---------- */

let last = performance.now();
let clock = 0;
let frame = 0;

// Add ?stats to the address to see how hard the device is working.
const statsBox = createStatsBox();
let statsFrames = 0;
let statsTime = 0;

function createStatsBox() {
  if (!new URLSearchParams(location.search).has('stats')) {
    return null;
  }
  const box = document.createElement('pre');
  box.className = 'stats-box';
  document.querySelector('.view').append(box);
  return box;
}

function onOff(value) {
  if (value) {
    return 'on';
  }
  return 'off';
}

function showStats(elapsed) {
  statsFrames += 1;
  statsTime += elapsed;
  if (statsTime < 500) {
    return;
  }
  const info = view.stats();
  const fps = Math.round((statsFrames * 1000) / statsTime);
  const ms = (statsTime / statsFrames).toFixed(1);
  statsBox.textContent = [
    `${fps} fps · ${ms} ms`,
    `${info.calls} draws · ${Math.round(info.triangles / 1000)}k tris`,
    `res ×${info.ratio} · ${view.quality}/${info.tier}`,
    `glow ${onOff(info.bloom)} · shadows ${info.shadows ? `every ${info.shadowInterval}f` : 'off'}`,
  ].join('\n');
  statsFrames = 0;
  statsTime = 0;
}

function loop(now) {
  const elapsed = now - last;
  const dt = Math.min(0.05, elapsed / 1000);
  last = now;
  const visible = document.visibilityState === 'visible';
  // A track still loading keeps the last picture: drawing it would wait for
  // its shaders.
  const built = track && car && els.loading.hidden;
  const rendering = visible && built && mode !== 'paused' && mode !== 'builder';
  const renderedMs = rendering ? view.measureFrame(now) : 0;
  if (visible) step(dt, built);
  if (statsBox) {
    if (renderedMs > 0) {
      showStats(renderedMs);
    } else {
      statsTime = 0;
      statsFrames = 0;
      if (statsBox.textContent) statsBox.textContent = '';
    }
  }
  requestAnimationFrame(loop);
}

function step(dt, built) {
  clock += dt;
  frame += 1;
  if (built) {
    if (mode === 'driving' || mode === 'finished') {
      if (mode === 'driving') {
        state.time += dt;
      }
      drive(dt);
      collectPoints();
      hitBoosts();
      syncCar(dt);
      kickUp(dt);
      chaseCamera(dt);
      sounds.engine(Math.min(1.3, state.speed / TOP_SPEED), state.usingNitro, drifting.slip);
      // Nitro streaks the edges of the picture; it eases in and out.
      state.rush += ((state.usingNitro ? 1 : 0) - state.rush) * Math.min(1, dt * 5);
      view.setRush(reducedMotion.matches || prefersTilt() ? 0 : state.rush);
      hudElapsed += dt;
      if (hudElapsed >= 1 / 30 || shown.boosting !== state.usingNitro) {
        hudElapsed %= 1 / 30;
        shown.boosting = state.usingNitro;
        renderHud();
      }
      if (frame % 4 === 0) {
        updateMinimap();
      }
    } else if (mode === 'countdown') {
      syncCar(dt);
      chaseCamera(dt);
    } else if (mode === 'garage') {
      syncCar(dt);
      showroomCamera(clock);
    }
    // The builder covers the view, so the 3D scene can rest.
    if (mode !== 'paused' && mode !== 'builder') {
      view.animate(dt, clock, track.samples[state.index].t, view.camera.position);
      view.render();
    }
  }
}

/* ---------- Controls ---------- */

const KEYS = new Set(['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space']);

function resetDrift() {
  drift.reset();
  drifting = { slip: 0, active: false, charge: 0, boost: false };
}

function clearDriveInput() {
  thumbstick.reset();
  tiltIndicator.set(0);
  input.keys.clear();
  input.left.clear();
  input.right.clear();
  input.drift.clear();
  els.drift.classList.remove('is-held', 'is-sliding');
  els.drift.setAttribute('aria-pressed', 'false');
  shown.sliding = false;
  els.steerLeft.classList.remove('is-held');
  els.steerRight.classList.remove('is-held');
}

document.addEventListener('keydown', (event) => {
  if (event.target.closest('input, select, textarea')) {
    return;
  }
  if ((event.code === 'Escape' || event.code === 'KeyP') && (mode === 'driving' || mode === 'countdown')) {
    pause();
    return;
  }
  if (event.code === 'Space' && event.target.closest('button:not(.drift-pad), a, summary')) return;
  if (!KEYS.has(event.code) || (mode !== 'driving' && mode !== 'countdown')) {
    return;
  }
  event.preventDefault();
  input.keys.add(event.code);
});

document.addEventListener('keyup', (event) => {
  input.keys.delete(event.code);
});

// Touch pads: held while the finger stays down.
function holdPad(button, name) {
  const release = (event) => {
    input[name].delete(event.pointerId);
    button.classList.toggle('is-held', input[name].size > 0);
  };
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || (mode !== 'driving' && mode !== 'countdown')) return;
    event.preventDefault();
    sounds.unlock();
    button.setPointerCapture(event.pointerId);
    input[name].add(event.pointerId);
    button.classList.add('is-held');
  });
  button.addEventListener('pointerup', release);
  const cancel = (event) => {
    // Browser gestures or focus changes aren't a clean drift release.
    if (name === 'drift' && input[name].has(event.pointerId)) resetDrift();
    release(event);
  };
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('lostpointercapture', cancel);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

holdPad(els.steerLeft, 'left');
holdPad(els.steerRight, 'right');
holdPad(els.drift, 'drift');

els.pause.addEventListener('click', pause);
els.resume.addEventListener('click', resume);
els.restart.addEventListener('click', startRun);
els.again.addEventListener('click', startRun);
els.changeButtons.forEach((button) => button.addEventListener('click', toGarage));
els.go.addEventListener('click', startRun);

window.addEventListener('blur', () => {
  clearDriveInput();
  resetDrift();
});

document.addEventListener('visibilitychange', () => {
  view.resetFrameSamples();
  if (document.visibilityState === 'hidden') {
    clearForLayoutChange();
    pause();
  }
  updateMusic();
});

// Each track has its own song, playing in the garage and on the road.
function updateMusic() {
  if (save.music && heardTap && document.visibilityState === 'visible') {
    music.play(save.scenario);
    return;
  }
  music.stop();
}

function firstTap() {
  if (heardTap) {
    return;
  }
  heardTap = true;
  sounds.unlock();
  updateMusic();
}

document.addEventListener('pointerdown', firstTap);
document.addEventListener('keydown', firstTap);

function clearForLayoutChange() {
  clearDriveInput();
  resetDrift();
}

window.addEventListener('orientationchange', clearForLayoutChange);
window.screen.orientation?.addEventListener('change', clearForLayoutChange);
window.addEventListener('pagehide', clearForLayoutChange);

/* ---------- Garage ---------- */

function radioCard(name, value, checked, inner, onPick) {
  const label = document.createElement('label');
  label.className = `card card-${name}`;
  label.innerHTML = `<input type="radio" name="${name}" value="${value}">${inner}`;
  const radio = label.querySelector('input');
  radio.checked = checked;
  radio.addEventListener('change', () => {
    if (radio.checked) {
      onPick(value);
    }
  });
  return label;
}

function carSilhouette(design) {
  const shape = carOutline(design);
  const wheelY = -shape.wheel;
  return `
    <svg viewBox="-2.7 -2 5.4 2.3" aria-hidden="true">
      <path class="sil-body" d="${shape.body}"/>
      <path class="sil-cabin" d="${shape.cabin}"/>
      <circle class="sil-wheel" cx="${shape.wheelBase}" cy="${wheelY}" r="${shape.wheel}"/>
      <circle class="sil-wheel" cx="${-shape.wheelBase}" cy="${wheelY}" r="${shape.wheel}"/>
    </svg>`;
}

async function chooseCar(design) {
  const selection = { design };
  pendingCar = selection;
  els.go.disabled = true;
  els.carStatus.hidden = false;
  els.carStatus.textContent = t('drive.loadingCar', { car: t(`drive.car.${design}`) });
  try {
    await loadModelsForCar(design);
    if (pendingCar !== selection) return;
    if (design !== save.car) {
      setCar(design);
      save.car = design;
      store();
    }
    els.carStatus.hidden = true;
  } catch (error) {
    if (pendingCar !== selection) return;
    els.carStatus.textContent = t('drive.carFailed', { car: t(`drive.car.${design}`) });
    for (const radio of els.carOptions.querySelectorAll('input')) radio.checked = radio.value === save.car;
    console.warn('Turbo Drive could not load the selected car.', error);
  } finally {
    if (pendingCar === selection) {
      pendingCar = null;
      els.go.disabled = !els.loading.hidden;
    }
  }
}

function renderGarage() {
  els.scenarioOptions.replaceChildren(...SCENARIOS.map((scenario) => radioCard(
    'scenario',
    scenario,
    !save.track && save.scenario === scenario,
    `<span class="card-art art-${scenario}" aria-hidden="true"></span><strong>${t(`drive.scenario.${scenario}`)}</strong><small>${t(`drive.scenarioBlurb.${scenario}`)}</small>`,
    async (value) => {
      save.scenario = value;
      save.track = null;
      store();
      renderGarage();
      await loadScenario();
    },
  )));
  renderMyTracks();
  renderCustom();
  renderControls();
  els.carOptions.replaceChildren(...CARS.map((design) => radioCard(
    'car',
    design,
    (pendingCar?.design || save.car) === design,
    `${carSilhouette(design)}<strong>${t(`drive.car.${design}`)}</strong>`,
    chooseCar,
  )));
  els.paintOptions.replaceChildren(...PAINTS.map((paint, i) => {
    const swatch = radioCard('paint', paint, save.paint === paint, `<span class="swatch" style="--paint: ${paint}"></span>`, (value) => {
      save.paint = value;
      store();
      car.setColor(value);
      renderGarage();
    });
    swatch.setAttribute('aria-label', t('drive.paintColor', { number: i + 1 }));
    swatch.title = t('drive.paintColor', { number: i + 1 });
    return swatch;
  }));
  els.difficultyOptions.replaceChildren(...DIFFICULTIES.map((difficulty) => radioCard(
    'difficulty',
    difficulty,
    save.difficulty === difficulty,
    `<strong>${t(`drive.difficulty.${difficulty}`)}</strong>`,
    (value) => {
      save.difficulty = value;
      store();
      renderGarage();
    },
  )));
  els.difficultyBlurb.textContent = t(`drive.difficultyBlurb.${save.difficulty}`);
  const best = save.best[bestKey(save.scenario, save.difficulty, save.track)];
  els.bestLine.textContent = t('drive.noBest');
  if (best) {
    els.bestLine.textContent = t('drive.best', { time: formatTime(best) });
  }
}

/* ---------- Car extras ---------- */

// A row of choices for one extra: words, or color dots for colors.
function customRow(key) {
  const row = document.createElement('div');
  row.className = 'custom-row';
  const title = document.createElement('p');
  title.textContent = t(`drive.custom.${key}`);
  const options = document.createElement('div');
  options.className = 'custom-options';
  options.setAttribute('role', 'radiogroup');
  options.setAttribute('aria-label', title.textContent);
  options.append(...CUSTOM_OPTIONS[key].map((value, i) => {
    let inner = `<strong>${t(`drive.${key}.${value}`)}</strong>`;
    if (value.startsWith('#')) {
      inner = `<span class="swatch" style="--paint: ${value}"></span>`;
    }
    const card = radioCard(`custom-${key}`, value, save.custom[key] === value, inner, () => {
      save.custom[key] = value;
      store();
      setCar();
      renderCustom();
    });
    card.classList.add('card-custom');
    if (value.startsWith('#')) {
      card.classList.add('card-paint');
      card.setAttribute('aria-label', t('drive.colorChoice', { number: i + 1 }));
    }
    return card;
  }));
  row.append(title, options);
  return row;
}

// Ready-made looks: one tap sets the paint and every extra.
function presetRow() {
  const row = document.createElement('div');
  row.className = 'custom-row';
  const title = document.createElement('p');
  title.textContent = t('drive.presets');
  const options = document.createElement('div');
  options.className = 'custom-options';
  options.append(...PRESETS.map((preset) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card card-custom card-preset';
    const accent = preset.custom.decalColor ?? preset.custom.stripeColor ?? preset.paint;
    button.innerHTML = `<span class="preset-dot" style="--paint: ${preset.paint}; --accent: ${accent}" aria-hidden="true"></span><strong></strong>`;
    button.querySelector('strong').textContent = t(`drive.preset.${preset.id}`);
    button.addEventListener('click', () => {
      save.paint = preset.paint;
      save.custom = presetCustom(preset);
      store();
      setCar();
      renderGarage();
    });
    return button;
  }));
  row.append(title, options);
  return row;
}

function renderCustom() {
  const keys = Object.keys(CUSTOM_OPTIONS).filter((key) => {
    if (key === 'stripeColor') {
      return save.custom.stripes !== 'none';
    }
    // Flames have their own fiery colors.
    if (key === 'decalColor') {
      return save.custom.decal !== 'none' && save.custom.decal !== 'flames';
    }
    return true;
  });
  els.customRows.replaceChildren(presetRow(), ...keys.map(customRow));
}

/* ---------- Steering ---------- */

const tilt = createTilt();
const touch = touchControlsAvailable();
const hasTilt = tiltAvailable();
const thumbstick = createThumbstick(controlText('stick'));
const tiltIndicator = createTiltIndicator(controlText('indicator'));
els.controls.prepend(thumbstick.element, tiltIndicator.element);
let shownControl = null;
let controlRequest = 0;

function joystickOn() {
  return touch && save.control === 'joystick';
}

function prefersTilt() {
  return hasTilt && save.control === 'tilt';
}

function tiltOn() {
  return prefersTilt() && tilt.ready;
}

function syncControlHUD() {
  // Until actual sensor readings arrive, leave the steering pads available.
  const active = joystickOn() ? 'joystick' : tiltOn() ? 'tilt' : 'buttons';
  if (active === shownControl) return;
  shownControl = active;
  clearDriveInput();
  resetDrift();
  const buttons = active === 'buttons';
  els.steerLeft.hidden = !buttons;
  els.steerRight.hidden = !buttons;
  thumbstick.element.hidden = active !== 'joystick';
  tiltIndicator.element.hidden = active !== 'tilt';
  document.body.classList.toggle('is-joystick', active === 'joystick');
  document.body.classList.toggle('is-tilt', active === 'tilt');
}

function setControl(control) {
  save.control = control;
  if (control !== 'tilt') tilt.disable();
  store();
  clearDriveInput();
  resetDrift();
  renderControls();
}

function useButtons() {
  controlRequest += 1;
  setControl('buttons');
}

// Ask for motion permission directly from the user's tap.
function renderControls() {
  els.steeringPick.hidden = !touch;
  const choices = hasTilt ? ['buttons', 'joystick', 'tilt'] : ['buttons', 'joystick'];
  const selected = choices.includes(save.control) ? save.control : 'buttons';
  els.controlNote.textContent = ['tilt', 'joystick'].includes(selected) ? t(`drive.${selected}Note`) : '';
  els.controlOptions.replaceChildren(...choices.map((control) => {
    const title = control === 'joystick' ? controlText(control) : t(`drive.control.${control}`);
    const card = radioCard('control', control, selected === control, `<strong>${title}</strong>`, () => {});
    card.querySelector('input').addEventListener('click', async () => {
      const request = ++controlRequest;
      if (control !== 'tilt') {
        setControl(control);
        return;
      }
      const allowed = await tilt.enable();
      if (request !== controlRequest) {
        if (!prefersTilt()) tilt.disable();
        return;
      }
      if (!allowed) {
        useButtons();
        els.controlNote.textContent = t('drive.tiltDenied');
        return;
      }
      setControl('tilt');
    });
    return card;
  }));
  syncControlHUD();
}

// With tilt steering, a tap on the road straightens up.
els.view.addEventListener('pointerdown', (event) => {
  if (tiltOn() && mode === 'driving' && !event.target.closest('button')) {
    tilt.recenter();
  }
});

/* ---------- Built tracks ---------- */

function renderMyTracks() {
  els.trackOptions.replaceChildren(...save.tracks.map((built) => {
    const card = radioCard(
      'scenario',
      built.id,
      save.track === built.id,
      `<span class="track-dot art-${built.scenario}" aria-hidden="true"></span><strong></strong>`,
      async () => {
        save.track = built.id;
        save.scenario = built.scenario;
        store();
        renderGarage();
        await loadScenario();
      },
    );
    card.classList.add('card-track');
    card.querySelector('strong').textContent = built.name;
    return card;
  }));
  els.editTrack.hidden = !builtTrack();
}

function keepTrack(built) {
  const index = save.tracks.findIndex((existing) => existing.id === built.id);
  if (index === -1) {
    save.tracks.push(built);
  } else {
    save.tracks[index] = built;
  }
  store();
}

const builder = createBuilder(els.builder, {
  isSaved: (id) => save.tracks.some((built) => built.id === id),
  onSave(built) {
    keepTrack(built);
  },
  async onDrive(built) {
    keepTrack(built);
    save.track = built.id;
    save.scenario = built.scenario;
    store();
    setMode('garage');
    renderGarage();
    await loadScenario();
  },
  async onDelete(id) {
    save.tracks = save.tracks.filter((built) => built.id !== id);
    Object.keys(save.best).filter((key) => key.startsWith(`track-${id}-`)).forEach((key) => {
      delete save.best[key];
    });
    const wasDriving = save.track === id;
    if (wasDriving) {
      save.track = null;
    }
    store();
    setMode('garage');
    renderGarage();
    if (wasDriving) {
      await loadScenario();
    }
  },
  onClose() {
    setMode('garage');
    renderGarage();
  },
});

els.buildTrack.addEventListener('click', () => {
  builder.open(null, save.scenario);
  setMode('builder');
});

els.editTrack.addEventListener('click', () => {
  builder.open(builtTrack());
  setMode('builder');
});

/* ---------- Sound, chrome, sizing ---------- */

function renderSound() {
  els.sound.setAttribute('aria-pressed', String(save.sound));
  let label = t('common.soundOff');
  if (save.sound) {
    label = t('common.soundOn');
  }
  els.sound.setAttribute('aria-label', label);
  els.sound.title = label;
  els.sound.querySelector('.sound-on').toggleAttribute('hidden', !save.sound);
  els.sound.querySelector('.sound-off').toggleAttribute('hidden', save.sound);
  sounds.setEnabled(save.sound);
  if (save.sound && mode === 'driving') {
    sounds.startEngine();
  }
}

function renderMusic() {
  els.music.setAttribute('aria-pressed', String(save.music));
  let label = t('drive.musicOff');
  if (save.music) {
    label = t('drive.musicOn');
  }
  els.music.setAttribute('aria-label', label);
  els.music.title = label;
  els.music.querySelector('.music-on').toggleAttribute('hidden', !save.music);
  els.music.querySelector('.music-off').toggleAttribute('hidden', save.music);
  music.setEnabled(save.music);
}

els.music.addEventListener('click', () => {
  save.music = !save.music;
  store();
  renderMusic();
  updateMusic();
});

els.sound.addEventListener('click', () => {
  save.sound = !save.sound;
  store();
  renderSound();
  sounds.unlock();
});

function resize() {
  const box = els.holder.getBoundingClientRect();
  if (box.width > 0 && box.height > 0) {
    view.resize(box.width, box.height);
    if (mode === 'garage') measureShowroom();
  }
}

new ResizeObserver(resize).observe(els.holder);
new ResizeObserver(() => {
  if (mode === 'garage') measureShowroom();
}).observe(els.garage);

els.favorite.innerHTML = STAR_SVG;
setupFavoriteButton(els.favorite, GAME_ID, t('game.drive.title'));
setupFullscreen($('.fullscreen-button'), { slot: $('.focus-slot'), onChange: () => { clearForLayoutChange(); resize(); } });
renderSound();
renderMusic();
renderGarage();
setMode('garage');
resize();
els.go.disabled = true;
export const ready = Promise.all([
  trackLoad('scene', loadScenario()),
  trackLoad('car', loadModelsForCar(save.car)),
]).then(() => {
  setCar();
  return view.link();
}).then(() => {
  els.go.disabled = false;
  return firstGameFrame(loop);
});
