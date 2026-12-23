import { firstGameFrame, loadedStep, trackLoad } from '../../shared/game-loader.js';
import { registerServiceWorker, setupFavoriteButton, setupFullscreen, setupLanguage, STAR_SVG } from '../../shared/chrome.js';
import { getLanguage, t } from '../../shared/i18n.js';
import './strings.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import { recordPlay } from '../../shared/progress.js';
import * as THREE from '../../vendor/three/three.min.js';
import {
  BOARDS,
  BOARD_OPTIONS,
  CONTROLS,
  MODES,
  PRESETS,
  RIDER_OPTIONS,
  SCENARIOS,
  SCORE_GOALS,
  SESSION_SECONDS,
  WORDS,
  formatClock,
  normalizeSave,
  presetLook,
  starsFor,
} from './world.js';
import { GRAVITY, MAX_SPEED, START_SPEED, createRider, placeAtStart, startBail, stepRider } from './physics.js';
import { createTricks, praise } from './tricks.js';
import { loadHair } from './hair.js';
import { buildRider, loadRiderHead } from './rider.js';
import { createScene } from './scene.js';
import { createSounds } from './sound.js';
import { createMusic } from './music.js';
import { chaseFraming, pointerOwner, rideStepCount, stickJumpActive } from './ride-view.js';
import { createTilt, tiltAvailable } from '../../shared/tilt.js';
import { controlText, createThumbstick, createTiltIndicator, touchControlsAvailable } from '../../shared/thumbstick.js';

const GAME_ID = 'skate';
const STORE_KEY = 'game:skate';
const LETTER_POINTS = 250;
const WORD_BONUS = 1000;
const PICKUP_RADIUS = 1.9;
// A jump pressed a moment before it can happen still counts.
const JUMP_BUFFER = 0.15;
// A press held this long in the air is a grab, not a flip.
const HOLD_SECONDS = 0.2;

registerServiceWorker(GAME_ID);
setupLanguage();

const $ = (selector) => document.querySelector(selector);

const els = {
  holder: $('.canvas-holder'),
  loading: $('.loading'),
  view: $('.view'),
  shop: $('.shop'),
  scenarioOptions: $('.scenario-options'),
  boardOptions: $('.board-options'),
  deckOptions: $('.deck-options'),
  boardRows: $('.board-rows'),
  presetOptions: $('.preset-options'),
  riderRows: $('.rider-rows'),
  modeOptions: $('.mode-options'),
  modeBlurb: $('.mode-blurb'),
  bestLine: $('.best-line'),
  go: $('.shop .go-button'),
  hud: $('.hud'),
  score: $('.score-value'),
  scoreCard: $('.hud-score'),
  scoreBar: $('.score-bar'),
  stars: [...document.querySelectorAll('.hud-stars span')],
  time: $('.time-value'),
  timeCard: $('.hud-time'),
  ring: $('.ring-fill'),
  letters: $('.hud-letters'),
  speedBar: $('.speed-bar i'),
  speed: $('.speed-value'),
  combo: $('.combo'),
  comboCount: $('.combo-count'),
  comboTricks: $('.combo-tricks'),
  comboPoints: $('.combo-points'),
  toast: $('.toast'),
  countdown: $('.countdown'),
  controls: $('.controls'),
  left: $('.steer-left'),
  right: $('.steer-right'),
  steeringPick: $('.steering-pick'),
  controlOptions: $('.control-options'),
  controlNote: $('.control-note'),
  pause: $('.pause-button'),
  pausePanel: $('.pause-panel'),
  resume: $('.resume-button'),
  restart: $('.restart-button'),
  finishPanel: $('.finish-panel'),
  finishScore: $('.finish-score'),
  finishBest: $('.finish-best'),
  goals: $('.goals'),
  again: $('.again-button'),
  changeButtons: document.querySelectorAll('.change-button'),
  sound: $('.sound-button'),
  music: $('.music-button'),
  favorite: $('.favorite-button'),
};

let save = normalizeSave(readJSON(STORE_KEY, null));

function store() {
  writeJSON(STORE_KEY, save);
}

const sounds = createSounds();
const music = createMusic();
let heardTap = false;
const view = createScene(els.holder);
loadedStep('renderer');
const numbers = new Intl.NumberFormat(getLanguage());

/* ---------- State ---------- */

// 'shop' | 'countdown' | 'riding' | 'paused' | 'finished'
let mode = 'shop';
let hill = null;
let rider = null;
let model = null;
let tricks = createTricks(save.board);
const session = { score: 0, time: SESSION_SECONDS, letters: [], ending: false };
const input = { left: false, right: false, grab: false, jumpBuffer: 0, keys: new Set() };
// The one action: a tap. `flip` says it began in the air.
const tap = { down: false, held: 0, flip: false, key: null };
const look = { spin: 0, land: 0, bail: 0, shake: 0, camYaw: 0, orientation: new THREE.Quaternion() };
let toastTimer = null;
let countdownTimer = null;
let pausedFrom = null;

function word() {
  return WORDS[save.board];
}

/* ---------- Building ---------- */

function setRider() {
  if (model) {
    view.forget(model.group);
    view.scene.remove(model.group);
    model.dispose();
  }
  model = buildRider(save.look, save.board);
  view.scene.add(view.track(model.group));
  syncModel(0);
}

async function loadScenario() {
  els.go.disabled = true;
  els.loading.hidden = false;
  document.body.dataset.scenario = save.scenario;
  // Let the "Building…" note show before the work starts.
  await firstGameFrame();
  const [built] = await Promise.all([
    trackLoad('scene', view.setScenario(save.scenario, word())),
    trackLoad('head', loadRiderHead()),
    trackLoad('hair', loadHair()),
  ]);
  // Another hill was picked meanwhile: that load takes over.
  if (!built) {
    return;
  }
  hill = built;
  if (!rider) {
    rider = createRider(hill);
  }
  placeAtStart(rider, hill);
  look.camYaw = rider.heading;
  updateMusic();
  els.loading.hidden = true;
  els.go.disabled = false;
}

/* ---------- Riding ---------- */

function steerInput() {
  let steer = 0;
  if (input.left || input.keys.has('left')) {
    steer -= 1;
  }
  if (input.right || input.keys.has('right')) {
    steer += 1;
  }
  if (steer === 0 && tiltOn()) steer = tilt.steer();
  if (steer === 0 && stickOn()) steer = stick.x;
  return steer;
}

function pressJump() {
  input.jumpBuffer = JUMP_BUFFER;
}

// The whole game is played with one tap (anywhere on the picture, or the
// space bar). On the ground it jumps. In the air a quick tap does the next
// flip, and holding it down grabs for as long as it is held. So two quick
// taps are a jump and a flip.
function tapDown() {
  if (mode !== 'riding' || rider.mode === 'bail' || tap.down) {
    return false;
  }
  tap.down = true;
  tap.held = 0;
  tap.flip = rider.mode === 'air';
  if (!tap.flip) {
    pressJump();
  }
  return true;
}

function tapUp() {
  if (!tap.down) {
    return;
  }
  tap.down = false;
  if (input.grab) {
    input.grab = false;
    return;
  }
  if (tap.flip && mode === 'riding' && rider.mode === 'air' && tricks.pressFlip()) {
    sounds.trick();
  }
}

function ride(dt) {
  const wasAir = rider.mode === 'air';
  const steer = rider.mode === 'bail' ? 0 : steerInput();
  const events = stepRider(rider, { steer, jump: input.jumpBuffer > 0 && rider.mode !== 'bail' }, dt, hill);
  input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
  events.forEach((event) => handle(event, wasAir));
  if (tap.down && rider.mode === 'air') {
    tap.held += dt;
    input.grab = tap.held >= HOLD_SECONDS;
  }
  if (rider.mode === 'air') {
    if (tricks.setGrab(input.grab)) {
      sounds.trick();
    }
    if (tricks.styleGrab(steer, dt)) {
      sounds.trick();
    }
  }
  const banked = tricks.update(dt, rider.mode);
  if (banked > 0) {
    bankCombo(banked);
  }
  collectLetters();
}

function handle(event, wasAir) {
  if (event.type === 'ollie' || event.type === 'launch') {
    if (event.type === 'ollie') {
      input.jumpBuffer = 0;
      sounds.pop();
    }
    if (!(event.type === 'ollie' && wasAir)) {
      tricks.takeOff();
    }
  }
  if (event.type === 'land') {
    look.spin = Math.atan2(Math.sin(look.spin), Math.cos(look.spin));
    const result = tricks.land(event);
    if (result.bail) {
      startBail(rider);
      sounds.bail();
      look.shake = 0.4;
      toast(t('skate.bail'), 1400);
      return;
    }
    const strength = Math.min(1, event.fall / 12);
    look.land = Math.max(look.land, 0.3 + strength * 0.7);
    sounds.land(strength);
    view.effects.puff(rider.x, rider.y, rider.z, view.groundKind(), strength);
  }
  if (event.type === 'grind') {
    tricks.startGrind(event.side, event.spin);
    look.spin = 0;
    sounds.grind();
  }
  if (event.type === 'grindEnd') {
    tricks.endGrind();
    tricks.takeOff();
  }
  if (event.type === 'bump') {
    sounds.bump();
    look.shake = Math.max(look.shake, 0.2);
  }
  // Rode straight into something: a fall, and the combo is gone.
  if (event.type === 'crash') {
    tricks.lose();
    startBail(rider);
    sounds.bail();
    look.shake = 0.4;
    toast(t('skate.crash'), 1400);
  }
}

function bankCombo(points) {
  session.score += points;
  const level = praise(points);
  let text = `+${numbers.format(points)}`;
  if (level) {
    text = `${t(`skate.praise.${level}`)} ${text}`;
  }
  toast(text, 1500);
  sounds.combo(['nice', 'sweet', 'sick', 'insane'].indexOf(level) + 1);
  els.scoreCard.classList.remove('is-bump');
  void els.scoreCard.offsetWidth;
  els.scoreCard.classList.add('is-bump');
}

function collectLetters() {
  const letters = word();
  for (let i = 0; i < letters.length; i += 1) {
    if (session.letters[i]) {
      continue;
    }
    const at = view.letterPosition(i);
    if (!at) {
      continue;
    }
    if (Math.hypot(at.x - rider.x, at.y - (rider.y + 1), at.z - rider.z) > PICKUP_RADIUS) {
      continue;
    }
    session.letters[i] = true;
    view.collectLetter(i);
    session.score += LETTER_POINTS;
    sounds.letter(i);
    const found = session.letters.filter(Boolean).length;
    if (found === letters.length) {
      session.score += WORD_BONUS;
      sounds.allLetters();
      toast(t('skate.allLetters', { word: letters }), 2200);
    } else {
      toast(t('skate.letter', { letter: letters[i] }), 1100);
    }
    renderLetters();
  }
}

/* ---------- The rider on screen ---------- */

const up = new THREE.Vector3();
const ahead = new THREE.Vector3();
const side = new THREE.Vector3();
const basis = new THREE.Matrix4();
const targetQ = new THREE.Quaternion();

function wrap(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// Look along the flight path. A ramp or a downhill landing can meet the
// wheels much sooner or later than the pavement directly under the board.
function timeToLanding() {
  const step = 0.075;
  let clearance = Math.max(0, rider.y - hill.height(rider.x, rider.z));
  for (let i = 1; i <= 6; i += 1) {
    const t = i * step;
    const height = rider.y + rider.vy * t - 0.5 * GRAVITY * t * t;
    const surface = hill.height(rider.x + rider.vx * t, rider.z + rider.vz * t);
    const gap = height - surface;
    if (gap <= 0) {
      const fraction = clearance / Math.max(0.001, clearance - gap);
      return t - step + step * fraction;
    }
    clearance = gap;
  }
  return Infinity;
}

function syncModel(dt) {
  if (!model || !rider) {
    return;
  }
  // Pose the display model toward its showroom camera without changing
  // the rider's real heading, collision state or starting line.
  const heading = rider.heading + (mode === 'shop' ? view.showroomSide() * 1.15 - .40 : 0);
  let groundLoad = 0;
  let approachRise = 0;
  model.group.position.set(rider.x, rider.y, rider.z);
  // Stand on the slope on the ground; upright in the air and on rails.
  if (rider.mode === 'ground' || rider.mode === 'bail') {
    const { gx, gz, h } = hill.surface(rider.x, rider.z);
    if (mode === 'riding' && rider.mode === 'ground') {
      // Vertical acceleration through the trough ahead, in units of gravity.
      const dx = Math.sin(heading) * 2, dz = Math.cos(heading) * 2;
      const bend = hill.height(rider.x + dx, rider.z + dz) + hill.height(rider.x - dx, rider.z - dz) - 2 * h;
      groundLoad = THREE.MathUtils.clamp(bend * rider.speed * rider.speed / (4 * 9.81), -0.7, 1);
      const ahead = Math.min(4, rider.speed * 0.17);
      const ramp = hill.height(rider.x + dx * ahead, rider.z + dz * ahead);
      const plane = h + (gx * dx + gz * dz) * ahead;
      approachRise = THREE.MathUtils.smoothstep(ramp - plane, 0.18, 0.95);
    }
    up.set(-gx, 1, -gz).normalize();
  } else {
    up.set(0, 1, 0);
  }
  ahead.set(Math.sin(heading), 0, Math.cos(heading));
  ahead.addScaledVector(up, -ahead.dot(up)).normalize();
  side.crossVectors(up, ahead).normalize();
  basis.makeBasis(side, up, ahead);
  targetQ.setFromRotationMatrix(basis);
  if (dt === 0) {
    look.orientation.copy(targetQ);
  } else {
    look.orientation.slerp(targetQ, Math.min(1, dt * (rider.mode === 'air' ? 6 : 14)));
  }
  model.group.quaternion.copy(look.orientation);

  if (rider.mode === 'air') {
    look.spin = rider.air.spin;
  } else {
    look.spin += (0 - look.spin) * Math.min(1, dt * 14);
  }
  look.land = Math.max(0, look.land - dt * 3);
  let bail = 0;
  if (rider.mode === 'bail') {
    const done = 1 - rider.bail / 1.5;
    bail = done < 0.7 ? 1 : (1 - done) / 0.3;
  }
  let state = 'ride';
  if (rider.mode === 'air') {
    state = 'air';
  }
  if (rider.mode === 'grind') {
    state = 'grind';
  }
  if (rider.mode === 'bail') {
    state = 'bail';
  }
  const downhillGaze = wrap(hill.direction(rider.z + rider.speed * 0.55) - heading);
  model.update(dt, {
    state,
    steer: mode === 'riding' ? steerInput() : 0,
    spin: look.spin,
    flip: tricks.flip,
    grab: tricks.grab,
    tweak: tricks.tweak,
    side: rider.mode === 'grind' && rider.grind?.side,
    groundLoad, approachRise,
    downhillGaze: THREE.MathUtils.clamp(downhillGaze, -0.62, 0.62),
    landingIn: state === 'air' && save.board === 'skate' ? timeToLanding() : Infinity,
    waitingToLaunch: mode === 'countdown', inShowroom: mode === 'shop',
    land: look.land,
    bail,
    speed: mode === 'shop' ? 0 : rider.speed,
    time: clock,
  });
  view.follow(rider.x, rider.y, rider.z, rider.heading, model.length);
}

function spray(dt) {
  const kind = view.groundKind();
  if (rider.mode === 'ground' && rider.speed > 2) {
    const tail = model.boardWorld(-model.length * 0.4, 0.02);
    view.effects.trail(dt, { x: tail.x, y: tail.y, z: tail.z, speed: rider.speed, turn: Math.abs(steerInput()), kind });
  }
  if (rider.mode === 'grind' && save.board !== 'snow' && Math.random() < 0.7) {
    const point = model.boardWorld(0, 0);
    view.effects.sparks(point.x, point.y, point.z, Math.sin(rider.heading) * rider.speed, Math.cos(rider.heading) * rider.speed);
  }
}

/* ---------- Camera ---------- */

const cameraTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const aim = new THREE.Vector3();
let framingAspect = 0;
let framingSpeed = -1;
let framing;
let framingSteady;
let shopMetrics = null;
const lastCameraAnchor = new THREE.Vector3();

function portrait() {
  return Math.min(1, Math.max(0, (1 - view.camera.aspect) / 0.55));
}

function chaseCamera(dt, snap = false) {
  // Behind and above the rider, looking down the hill past them, so the
  // slope ahead and the sea below are both in view.
  const steady = tiltOn();
  let goal = steady ? 0 : rider.heading;
  if (!steady && rider.mode === 'air') {
    goal = Math.atan2(rider.vx, rider.vz);
  }
  // Follow only part of each turn, so the view stays down the hill.
  goal *= 0.55;
  const rate = rider.mode === 'air' ? 1.5 : 3;
  look.camYaw += wrap(goal - look.camYaw) * Math.min(1, dt * rate);
  if (snap || steady) {
    look.camYaw = goal;
  }
  const speed = steady ? 0 : Math.round(rider.speed * 4) / 4;
  if (framingAspect !== view.camera.aspect || framingSpeed !== speed || framingSteady !== steady) {
    framingAspect = view.camera.aspect;
    framingSpeed = speed;
    framingSteady = steady;
    framing = chaseFraming(framingAspect, speed, steady);
  }
  const { distance, shoulder, height, reach, fov, lift } = framing;
  const dx = Math.sin(look.camYaw), dz = Math.cos(look.camYaw);
  cameraTarget.set(rider.x - dx * distance + dz * shoulder, 0, rider.z - dz * distance - dx * shoulder);
  // Height is measured from the ground under the camera, so jumps rise
  // and fall in the picture.
  const under = hill.height(cameraTarget.x, cameraTarget.z);
  cameraTarget.y = Math.max(under + height, rider.y + 1.35);
  // Carry the rig with the moving board. Damping world position alone
  // adds several metres of follow distance at downhill speed.
  const groundY = hill.base(rider.z);
  const groundStep = groundY - lastCameraAnchor.y;
  if (!snap) {
    view.camera.position.x += (rider.x - lastCameraAnchor.x) * 0.62;
    view.camera.position.z += (rider.z - lastCameraAnchor.z) * 0.76;
    view.camera.position.y += groundStep * 0.68;
  }
  lastCameraAnchor.set(rider.x, groundY, rider.z);
  const follow = snap ? 1 : 1 - Math.exp(-dt * 10);
  view.camera.position.lerp(cameraTarget, follow);
  if (steady) view.camera.position.x = rider.x;
  if (look.shake > 0) {
    look.shake = Math.max(0, look.shake - dt);
    if (!steady && !reducedMotion.matches) {
      view.camera.position.x += (Math.random() - 0.5) * look.shake;
      view.camera.position.y += (Math.random() - 0.5) * look.shake;
    }
  }
  if (steady) {
    // Match the hill's average downhill pitch, not rider heading, the next
    // corner, ground bumps or momentum. The horizon stays at one height.
    lookTarget.set(rider.x, view.camera.position.y - reach * .32, view.camera.position.z + reach);
  } else {
    // Announce the next bend without snapping away from a trick.
    const forwardZ = rider.z + dz * reach;
    const forwardX = rider.x + dx * reach;
    aim.set(THREE.MathUtils.lerp(forwardX, hill.center(forwardZ), .18),
      Math.min(hill.height(forwardX, forwardZ) + 1.2, rider.y + 1.2) + lift, forwardZ);
    if (rider.mode === 'air') {
      const clearance = Math.max(0, rider.y - hill.height(rider.x, rider.z));
      aim.y += Math.min(3.2, clearance * .56);
    }
    // Advect y with the board so look-ahead smoothing doesn't aim at the
    // sky on fast declines. The target's x/z track the route immediately.
    if (snap) lookTarget.copy(aim);
    else lookTarget.set(aim.x, THREE.MathUtils.lerp(lookTarget.y + groundStep, aim.y, 1 - Math.exp(-dt * 9)), aim.z);
  }
  view.camera.lookAt(lookTarget);
  if (Math.abs(fov - view.camera.fov) > .005) {
    view.camera.fov = snap ? fov : THREE.MathUtils.lerp(view.camera.fov, fov, 1 - Math.exp(-dt * 3));
    view.camera.updateProjectionMatrix();
  }
}

// In the shop the camera circles the rider, who stands beside the panel
// on wide screens, or above it on phones.
function showroomCamera(time) {
  const tall = portrait();
  // Stage the rider with the open side of the course behind them. Keeping
  // the camera nearer eye level leaves the distant landscape in the shot.
  const orbit = reducedMotion.matches ? 0 : Math.sin(time * .24) * .28;
  const angle = rider.heading + view.showroomSide() * (1.25 + orbit);
  const radius = 3.45 + tall * 2.15 + (save.board === 'bike' ? .4 : 0);
  const x = rider.x + Math.sin(angle) * radius, z = rider.z + Math.cos(angle) * radius;
  view.camera.position.set(x, Math.max(hill.height(x, z) + .80, rider.y + 1.18 + tall * .15), z);
  lookTarget.set(rider.x, rider.y + .93, rider.z);
  view.camera.lookAt(lookTarget);
  const fov = 43 + tall * 15;
  if (fov !== view.camera.fov) {
    view.camera.fov = fov;
    view.camera.updateProjectionMatrix();
  }
  view.shopFill.position.copy(view.camera.position);
  view.shopFill.position.x += 0.85;
  view.shopFill.position.y += 0.65;
}

// These bounds depend on layout, not on the animation. Do not read them
// on every WebGL frame (the HUD and shop both update DOM).
function frameShop() {
  if (mode !== 'shop') return;
  const holder = els.holder.getBoundingClientRect();
  const panel = els.shop.getBoundingClientRect();
  if (!holder.width || !holder.height || !panel.height) return;
  let shiftX = 0;
  let shiftY = 0;
  if (panel.top > holder.top + 40) {
    shiftY = (holder.bottom - panel.top) / 2;
  } else {
    shiftX = -(panel.right - holder.left) / 2;
  }
  const key = [holder.width, holder.height, shiftX, shiftY].join(':');
  if (shopMetrics === key) return;
  shopMetrics = key;
  view.camera.setViewOffset(holder.width, holder.height, shiftX, shiftY, holder.width, holder.height);
}

/* ---------- HUD ---------- */

function toast(text, ms = 1600) {
  els.toast.textContent = text;
  els.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-on'), ms);
}

function renderLetters() {
  const letters = word();
  els.letters.replaceChildren(...[...letters].map((letter, i) => {
    const span = document.createElement('span');
    span.className = 'hud-letter';
    span.textContent = letter;
    span.classList.toggle('is-found', Boolean(session.letters[i]));
    return span;
  }));
  els.letters.setAttribute('aria-label', t('skate.lettersFound', { count: session.letters.filter(Boolean).length, total: letters.length }));
}

// What the HUD showed last, so the page only changes when a value does.
const shown = {};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function showOnce(key, value, apply) {
  if (shown[key] === value) return;
  shown[key] = value;
  apply(value);
}

function show(key, element, text) {
  showOnce(key, text, (value) => { element.textContent = value; });
}

function renderHud() {
  const found = session.letters.filter(Boolean).length;
  showOnce('score', session.score, (score) => {
    els.score.textContent = numbers.format(score);
    const next = SCORE_GOALS.find((goal) => score < goal);
    els.scoreBar.style.setProperty('--done', next ? (score / next).toFixed(3) : '1');
    SCORE_GOALS.forEach((goal, i) => els.stars[i].classList.toggle('is-on', score >= goal));
  });
  showOnce('allLetters', found >= word().length, (done) => els.stars.at(-1).classList.toggle('is-on', done));

  if (save.mode === 'session') {
    show('time', els.time, formatClock(session.time));
    showOnce('lowTime', session.time < 10, (low) => els.timeCard.classList.toggle('is-low', low));
    showOnce('ring', (100 - (session.time / SESSION_SECONDS) * 100).toFixed(1), (amount) => { els.ring.style.strokeDashoffset = amount; });
  } else {
    show('time', els.time, t('skate.freeTime'));
    showOnce('lowTime', false, () => els.timeCard.classList.remove('is-low'));
    showOnce('ring', '0', () => { els.ring.style.strokeDashoffset = '0'; });
  }

  showOnce('speedBar', Math.min(1, rider.speed / MAX_SPEED).toFixed(2), (amount) => { els.speedBar.style.transform = `scaleX(${amount})`; });
  show('speed', els.speed, String(Math.round(rider.speed * 3.6)));

  const combo = tricks.combo;
  showOnce('comboVisible', combo.length > 0, (visible) => els.combo.classList.toggle('is-on', visible));
  if (combo.length === 0) {
    return;
  }
  const names = combo.map((trick) => trick.name).join('|');
  if (shown.combo !== names) {
    shown.combo = names;
    // The last few tricks, each on its own tag; older ones fold into "…".
    const tags = combo.slice(-4).map((trick) => {
      const tag = document.createElement('span');
      tag.textContent = trick.name;
      return tag;
    });
    if (combo.length > 4) {
      const more = document.createElement('span');
      more.className = 'is-more';
      more.textContent = '…';
      tags.unshift(more);
    }
    els.comboTricks.replaceChildren(...tags);
    els.combo.classList.remove('is-bump');
    void els.combo.offsetWidth;
    els.combo.classList.add('is-bump');
  }
  const sum = Math.round(combo.reduce((total, trick) => total + trick.points, 0));
  show('comboCount', els.comboCount, `×${combo.length}`);
  show('comboPoints', els.comboPoints, numbers.format(sum * combo.length));
}

/* ---------- Game flow ---------- */

function setMode(next) {
  view.resetFrameTiming();
  view.shopFill.intensity = next === 'shop' ? 12 : 0;
  mode = next;
  if (next !== 'riding') resetControls();
  if (next !== 'shop') {
    if (view.camera.view?.enabled) view.camera.clearViewOffset();
    shopMetrics = null;
  }
  document.body.classList.toggle('is-shop', next === 'shop');
  showSteering();
  els.shop.hidden = next !== 'shop';
  if (next === 'shop') frameShop();
  els.hud.hidden = next === 'shop';
  els.pause.hidden = next !== 'riding' && next !== 'countdown';
  els.pausePanel.hidden = next !== 'paused';
  els.finishPanel.hidden = next !== 'finished' || !els.finishPanel.dataset.ready;
  if (next === 'riding') {
    sounds.start();
  } else {
    sounds.stop();
  }
}

function resetRun() {
  view.startRide();
  tricks = createTricks(save.board);
  placeAtStart(rider, hill);
  look.camYaw = rider.heading;
  look.spin = 0;
  Object.assign(session, { score: 0, time: SESSION_SECONDS, letters: [], ending: false });
  view.resetLetters(word());
  input.jumpBuffer = 0;
  input.grab = false;
  tap.down = false;
  delete els.finishPanel.dataset.ready;
  renderLetters();
  renderHud();
}

async function startRun() {
  sounds.unlock();
  // iPhones only allow the motion sensor after a tap, each visit.
  if (save.control === 'tilt' && !tilt.ready && tiltAvailable()) {
    const allowed = await tilt.enable();
    if (!allowed) {
      useButtons();
      toast(t('skate.tiltDenied'), 3500);
    }
  }
  resetRun();
  setMode('countdown');
  els.view.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  syncModel(0);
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
    els.countdown.textContent = t('skate.countGo');
    sounds.count(true);
    // The planted rear foot launches the skateboard from rest.
    if (save.board !== 'skate') rider.speed = START_SPEED;
    setMode('riding');
    // However the phone is held now counts as straight ahead.
    tilt.recenter();
    toast(t(tiltOn() ? 'skate.tipTilt' : stickOn() ? 'skate.tipJoystick' : 'skate.tip'), 3200);
    setTimeout(() => els.countdown.classList.remove('is-on'), 700);
  }, 800);
}

function finish() {
  // The last combo counts if it was landed.
  if (rider.mode !== 'bail') {
    const points = tricks.bank();
    if (points > 0) {
      session.score += points;
    }
  }
  setMode('finished');
  sounds.finish();
  const letters = session.letters.filter(Boolean).length;
  const total = word().length;
  const stars = starsFor(session.score, letters, total);
  const previous = save.best[save.scenario] || 0;
  const isBest = session.score > previous;
  if (isBest) {
    save.best[save.scenario] = session.score;
  }
  save.stars[save.scenario] = Math.max(save.stars[save.scenario] || 0, stars);
  store();
  recordPlay(GAME_ID, { key: 'progress.skate', vars: { count: session.score } });
  els.finishScore.textContent = t('skate.finishScore', { score: numbers.format(session.score) });
  els.finishBest.textContent = isBest && session.score > 0 ? t('skate.newBest') : t('skate.best', { score: numbers.format(previous) });
  const goals = [
    ...SCORE_GOALS.map((goal) => ({ done: session.score >= goal, text: t('skate.goal.score', { score: numbers.format(goal) }) })),
    { done: letters >= total, text: t('skate.goal.letters', { word: word() }) },
  ];
  els.goals.replaceChildren(...goals.map((goal) => {
    const item = document.createElement('li');
    item.classList.toggle('is-done', goal.done);
    item.innerHTML = '<span class="goal-star" aria-hidden="true">★</span><span></span>';
    item.lastChild.textContent = goal.text;
    return item;
  }));
  setTimeout(() => {
    if (mode !== 'finished') {
      return;
    }
    els.finishPanel.dataset.ready = 'yes';
    els.finishPanel.hidden = false;
    els.again.focus({ preventScroll: true });
  }, 900);
}

function pause() {
  if (mode !== 'riding' && mode !== 'countdown') {
    return;
  }
  clearInterval(countdownTimer);
  els.countdown.classList.remove('is-on');
  pausedFrom = mode;
  setMode('paused');
  els.resume.focus({ preventScroll: true });
}

function resume() {
  // Paused during the countdown: count again.
  if (pausedFrom === 'countdown') {
    startRun();
    return;
  }
  setMode('riding');
}

function toShop() {
  clearInterval(countdownTimer);
  els.countdown.classList.remove('is-on');
  if (save.mode === 'free' && session.score > 0 && mode !== 'finished') {
    recordPlay(GAME_ID, { key: 'progress.skate', vars: { count: session.score } });
  }
  tricks = createTricks(save.board);
  placeAtStart(rider, hill);
  setMode('shop');
  renderShop();
}

/* ---------- The loop ---------- */

let last = performance.now();
let clock = 0;
let renderedLastFrame = false;

function loop(now) {
  const elapsed = now - last;
  const dt = Math.min(0.05, elapsed / 1000);
  last = now;
  const visible = document.visibilityState === 'visible';
  if (visible && renderedLastFrame && mode !== 'paused') view.adapt(elapsed);
  renderedLastFrame = visible && step(dt) === true;
  if (!renderedLastFrame) {
    view.resetFrameTiming();
  }
  requestAnimationFrame(loop);
}

function step(dt) {
  clock += dt;
  if (!hill || !rider || !model) {
    return;
  }
  if (mode === 'riding') {
    if (tiltOn()) {
      showSteering();
      tiltIndicator.set(tilt.steer());
    }
    const substeps = rideStepCount(dt);
    for (let i = 0; i < substeps; i += 1) ride(dt / substeps);
    if (save.mode === 'session') {
      session.time = Math.max(0, session.time - dt);
      // Time's up once the rider is down from any trick in progress.
      if (session.time === 0 && (rider.mode === 'ground' || rider.mode === 'bail')) {
        finish();
      }
    }
    syncModel(dt);
    spray(dt);
    chaseCamera(dt);
    sounds.ride(Math.min(1, rider.speed / 20), view.groundKind(), rider.mode, save.scenario);
    renderHud();
  } else if (mode === 'countdown' || mode === 'finished') {
    if (mode === 'finished') {
      rider.speed *= Math.exp(-dt * 2);
    }
    syncModel(dt);
    chaseCamera(dt);
  } else if (mode === 'shop') {
    syncModel(dt);
    showroomCamera(clock);
  }
  if (mode !== 'paused') {
    view.animate(dt, clock, view.camera.position);
    view.render();
    return true;
  }
}

/* ---------- Controls ---------- */

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'tap', ArrowUp: 'tap', KeyW: 'tap',
};

document.addEventListener('keydown', (event) => {
  if (event.target.closest('input, select, textarea')) {
    return;
  }
  if ((event.code === 'Escape' || event.code === 'KeyP') && (mode === 'riding' || mode === 'countdown')) {
    pause();
    return;
  }
  const action = KEYS[event.code];
  if (!action || mode === 'shop' || mode === 'paused' || mode === 'finished') {
    return;
  }
  event.preventDefault();
  if (event.repeat) {
    return;
  }
  if (action === 'tap') {
    if (!tap.down && mode === 'riding' && rider.mode !== 'bail') {
      tap.key = event.code;
      tapDown();
    }
  } else {
    input.keys.add(action);
  }
});

document.addEventListener('keyup', (event) => {
  const action = KEYS[event.code];
  if (action === 'tap' && tap.key === event.code) {
    tap.key = null;
    tapUp();
  }
  if (action) {
    input.keys.delete(action);
  }
});

// Steer with one thumb and use a second touch for jumps and grabs.
const leftTouch = pointerOwner();
const rightTouch = pointerOwner();
const actionTouch = pointerOwner();

function holdPad(button, owner, direction) {
  function release(event) {
    if (!owner.end(event.pointerId)) return;
    button.classList.remove('is-held');
    input[direction] = false;
  }
  button.addEventListener('pointerdown', (event) => {
    if (mode !== 'riding' || event.button !== 0 || !owner.start(event.pointerId)) return;
    event.preventDefault();
    sounds.unlock();
    button.setPointerCapture(event.pointerId);
    button.classList.add('is-held');
    input[direction] = true;
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
}

function resetControls() {
  leftTouch.reset();
  rightTouch.reset();
  actionTouch.reset();
  stickPointer = null;
  stick.reset();
  stickUp = stickOwnsTap = false;
  tiltIndicator.set(0);
  input.keys.clear();
  input.left = input.right = input.grab = tap.down = false;
  tap.key = null;
  input.jumpBuffer = 0;
  els.left.classList.remove('is-held');
  els.right.classList.remove('is-held');
}

holdPad(els.left, leftTouch, 'left');
holdPad(els.right, rightTouch, 'right');

// A tap anywhere on the picture, away from the buttons. Ignore rogue
// extra touches instead of exchanging their pointer ID with a held grab.
els.view.addEventListener('pointerdown', (event) => {
  if (mode !== 'riding' || tap.down || event.button !== 0 || event.target.closest('button, a, .panel, .shop, .skate-stick')) return;
  if (!actionTouch.start(event.pointerId)) return;
  event.preventDefault();
  tapDown();
});

window.addEventListener('pointerup', (event) => {
  if (actionTouch.end(event.pointerId)) tapUp();
});
window.addEventListener('pointercancel', (event) => {
  if (!actionTouch.end(event.pointerId)) return;
  tap.down = input.grab = false;
  input.jumpBuffer = 0;
});
els.view.addEventListener('contextmenu', (event) => event.preventDefault());

els.pause.addEventListener('click', pause);
els.resume.addEventListener('click', resume);
els.restart.addEventListener('click', startRun);
els.again.addEventListener('click', startRun);
els.changeButtons.forEach((button) => button.addEventListener('click', toShop));
els.go.addEventListener('click', startRun);

document.addEventListener('visibilitychange', () => {
  renderedLastFrame = false;
  view.resetFrameTiming();
  if (document.visibilityState === 'hidden') {
    pause();
  }
  updateMusic();
});

window.addEventListener('blur', resetControls);
window.addEventListener('pagehide', resetControls);
window.addEventListener('resize', resetControls);
window.matchMedia('(orientation: landscape)').addEventListener('change', resetControls);

/* ---------- Steering ---------- */

const tilt = createTilt();
const stick = createThumbstick(controlText('stick'));
const tiltIndicator = createTiltIndicator(controlText('indicator'));
stick.element.classList.add('skate-stick');
tiltIndicator.element.classList.add('skate-tilt');
els.controls.append(stick.element, tiltIndicator.element);
let stickPointer = null;
let stickUp = false;
let stickOwnsTap = false;
let steeringUI;
let controlRequest = 0;

function stickOn() {
  return save.control === 'joystick' && touchControlsAvailable();
}

function tiltOn() {
  return save.control === 'tilt' && tilt.ready;
}

function readStickAction() {
  if (!stickOn() || mode !== 'riding') return;
  const up = stickJumpActive(stickUp, stick.y);
  if (up === stickUp) return;
  stickUp = up;
  if (up) stickOwnsTap = tapDown();
  else if (stickOwnsTap) {
    stickOwnsTap = false;
    tapUp();
  }
}

function cancelStickAction() {
  stickUp = false;
  if (!stickOwnsTap) return;
  stickOwnsTap = false;
  tap.down = input.grab = false;
  input.jumpBuffer = 0;
}

// The shared stick handles capture. Read its final axes after its listeners
// so a very short swipe is not dropped between two render frames.
stick.element.addEventListener('pointerdown', (event) => {
  if (!stick.element.hasPointerCapture(event.pointerId)) return;
  stickPointer = event.pointerId;
  readStickAction();
});
['pointermove', 'pointerup'].forEach((type) => {
  stick.element.addEventListener(type, (event) => {
    if (event.pointerId !== stickPointer) return;
    if (type === 'pointerup') stickPointer = null;
    readStickAction();
  });
});
['pointercancel', 'lostpointercapture'].forEach((type) => {
  stick.element.addEventListener(type, (event) => {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null;
    cancelStickAction();
  });
});

function showSteering() {
  const active = tiltOn() ? 'tilt' : stickOn() ? 'joystick' : 'buttons';
  const available = mode === 'riding';
  const key = available ? active : 'none';
  if (steeringUI === key) return;
  steeringUI = key;
  if (!available || active !== 'tilt') tiltIndicator.set(0);
  stick.element.hidden = !available || active !== 'joystick';
  tiltIndicator.element.hidden = !available || active !== 'tilt';
  els.left.hidden = els.right.hidden = !available || active !== 'buttons';
}

function selectControl(control) {
  resetControls();
  save.control = control;
  if (control !== 'tilt') tilt.disable();
  store();
  renderControls();
  showSteering();
}

function useButtons() {
  selectControl('buttons');
}

// Ask for tilt on a tap, when the browser permits requesting motion.
function renderControls() {
  const coarsePointer = touchControlsAvailable();
  els.steeringPick.hidden = !coarsePointer;
  els.controlNote.textContent = save.control === 'tilt' ? t('skate.tiltNote')
    : save.control === 'joystick' ? t('skate.tipJoystick') : '';
  const choices = CONTROLS.filter((control) => control !== 'tilt' || tiltAvailable());
  const selected = choices.includes(save.control) ? save.control : 'buttons';
  els.controlOptions.replaceChildren(...choices.map((control) => {
    const card = radioCard('control', control, selected === control, `<strong>${controlText(control)}</strong>`, () => {});
    card.querySelector('input').addEventListener('click', async () => {
      const request = ++controlRequest;
      if (control !== 'tilt') {
        selectControl(control);
        return;
      }
      const allowed = await tilt.enable();
      if (request !== controlRequest) {
        if (save.control !== 'tilt') tilt.disable();
        return;
      }
      if (!allowed) {
        useButtons();
        els.controlNote.textContent = t('skate.tiltDenied');
        return;
      }
      selectControl('tilt');
    });
    return card;
  }));
}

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

/* ---------- The shop ---------- */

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

// A picture of each ride for its card.
const BOARD_ART = {
  bike: `
    <svg viewBox="0 0 64 24" aria-hidden="true">
      <circle class="sil-ring" cx="14" cy="16" r="6.5"/><circle class="sil-ring" cx="50" cy="16" r="6.5"/>
      <path class="sil-frame" d="M14 16 L26 6 H42 L50 16 M26 6 L33 16 H14 M33 16 L42 6 M40 3 H46 M23 4 H29"/>
    </svg>`,
  skate: `
    <svg viewBox="0 0 64 24" aria-hidden="true">
      <path class="sil-board" d="M6 9 Q2 9 3 5 L8 11 H56 L61 5 Q62 9 58 9 L56 12 H8 Z"/>
      <circle class="sil-wheel" cx="15" cy="17" r="4"/><circle class="sil-wheel" cx="49" cy="17" r="4"/>
    </svg>`,
  snow: `
    <svg viewBox="0 0 64 24" aria-hidden="true">
      <path class="sil-board" d="M2 10 Q3 16 9 15 H55 Q61 16 62 10 Q60 13 55 12 H9 Q4 13 2 10 Z"/>
      <rect class="sil-wheel" x="17" y="7" width="8" height="5" rx="1.5"/><rect class="sil-wheel" x="39" y="7" width="8" height="5" rx="1.5"/>
    </svg>`,
};

function stars(count) {
  return `${'★'.repeat(count)}${'☆'.repeat(3 - count)}`;
}

function renderShop() {
  els.scenarioOptions.replaceChildren(...SCENARIOS.map((scenario) => radioCard(
    'scenario',
    scenario,
    save.scenario === scenario,
    `<span class="card-art art-${scenario}" aria-hidden="true"></span><strong>${t(`skate.scenario.${scenario}`)}</strong><small>${t(`skate.scenarioBlurb.${scenario}`)}</small><span class="card-stars" aria-hidden="true">${stars(save.stars[scenario] || 0)}</span>`,
    async (value) => {
      save.scenario = value;
      store();
      showCourseBest();
      await loadScenario();
      syncModel(0);
    },
  )));
  els.boardOptions.replaceChildren(...BOARDS.map((board) => radioCard(
    'board',
    board,
    save.board === board,
    `${BOARD_ART[board]}<strong>${t(`skate.boardType.${board}`)}</strong>`,
    (value) => {
      save.board = value;
      store();
      tricks = createTricks(save.board);
      view.resetLetters(word());
      setRider();
      renderShop();
    },
  )));
  els.deckOptions.replaceChildren(...BOARD_OPTIONS.deck.map((color, i) => {
    const swatch = radioCard('deck', color, save.look.deck === color, `<span class="swatch" style="--paint: ${color}"></span>`, (value) => {
      save.look.deck = value;
      changedLook();
    });
    swatch.classList.add('card-paint');
    swatch.setAttribute('aria-label', t('skate.colorChoice', { number: i + 1 }));
    swatch.title = t('skate.colorChoice', { number: i + 1 });
    return swatch;
  }));
  renderCustom();
  renderControls();
  els.modeOptions.replaceChildren(...MODES.map((value) => radioCard(
    'mode',
    value,
    save.mode === value,
    `<strong>${t(`skate.mode.${value}`)}</strong>`,
    (picked) => {
      save.mode = picked;
      store();
      renderShop();
    },
  )));
  els.modeBlurb.textContent = t(`skate.modeBlurb.${save.mode}`);
  showCourseBest();
}

function showCourseBest() {
  const best = save.best[save.scenario];
  els.bestLine.textContent = best ? t('skate.best', { score: numbers.format(best) }) : t('skate.noBest');
}

function changedLook() {
  store();
  setRider();
  renderCustom();
  renderShop();
}

// A row of choices for one part of the look: words, or color dots.
function customRow(key) {
  const row = document.createElement('div');
  row.className = 'custom-row';
  const title = document.createElement('p');
  let label = t(`skate.custom.${key}`);
  if (key === 'wheels' && save.board === 'snow') {
    label = t('skate.custom.bindings');
  }
  if (key === 'wheels' && save.board === 'bike') {
    label = t('skate.custom.rims');
  }
  title.textContent = label;
  const options = document.createElement('div');
  options.className = 'custom-options';
  options.setAttribute('role', 'radiogroup');
  options.setAttribute('aria-label', label);
  const values = { ...RIDER_OPTIONS, ...BOARD_OPTIONS }[key];
  options.append(...values.map((value, i) => {
    const color = value.startsWith('#');
    let inner = `<strong>${t(`skate.${key}.${value}`)}</strong>`;
    if (color) {
      inner = `<span class="swatch" style="--paint: ${value}"></span>`;
    }
    const card = radioCard(`custom-${key}`, value, save.look[key] === value, inner, () => {
      save.look[key] = value;
      changedLook();
    });
    card.classList.add('card-custom');
    if (color) {
      card.classList.add('card-paint');
      card.setAttribute('aria-label', t('skate.colorChoice', { number: i + 1 }));
      card.title = t('skate.colorChoice', { number: i + 1 });
    }
    return card;
  }));
  row.append(title, options);
  return row;
}

function presetRow() {
  const options = document.createElement('div');
  options.className = 'custom-options';
  options.append(...PRESETS.map((preset) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card card-custom card-preset';
    button.innerHTML = `<span class="preset-dot" style="--paint: ${preset.look.topColor}; --accent: ${preset.look.deck}" aria-hidden="true"></span><strong></strong>`;
    button.querySelector('strong').textContent = t(`skate.preset.${preset.id}`);
    button.addEventListener('click', () => {
      save.look = presetLook(preset);
      save.board = preset.board;
      tricks = createTricks(save.board);
      view.resetLetters(word());
      changedLook();
    });
    return button;
  }));
  return options;
}

function renderCustom() {
  const riderKeys = Object.keys(RIDER_OPTIONS).filter((key) => key !== 'hatColor' || save.look.hat !== 'none');
  // A bike has no deck to paint a picture on.
  const boardKeys = ['graphic', 'graphicColor', 'wheels']
    .filter((key) => save.board !== 'bike' || key === 'wheels')
    .filter((key) => key !== 'graphicColor' || save.look.graphic !== 'none');
  els.presetOptions.replaceChildren(presetRow());
  els.riderRows.replaceChildren(...riderKeys.map(customRow));
  els.boardRows.replaceChildren(...boardKeys.map(customRow));
}

/* ---------- Sound, chrome, sizing ---------- */

function renderSound() {
  els.sound.setAttribute('aria-pressed', String(save.sound));
  const label = save.sound ? t('common.soundOn') : t('common.soundOff');
  els.sound.setAttribute('aria-label', label);
  els.sound.title = label;
  els.sound.querySelector('.sound-on').toggleAttribute('hidden', !save.sound);
  els.sound.querySelector('.sound-off').toggleAttribute('hidden', save.sound);
  sounds.setEnabled(save.sound);
  if (save.sound && mode === 'riding') {
    sounds.start();
  }
}

function renderMusic() {
  els.music.setAttribute('aria-pressed', String(save.music));
  const label = save.music ? t('skate.musicOn') : t('skate.musicOff');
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
    const changed = view.resize(box.width, box.height);
    frameShop();
    if (changed && mode === 'paused' && hill) view.render();
  }
}

const sizeObserver = new ResizeObserver(resize);
sizeObserver.observe(els.holder);
sizeObserver.observe(els.shop);

els.favorite.innerHTML = STAR_SVG;
setupFavoriteButton(els.favorite, GAME_ID, t('game.skate.title'));
setupFullscreen($('.fullscreen-button'), { slot: $('.focus-slot'), onChange: resize });
renderSound();
renderMusic();
renderShop();
setMode('shop');
resize();
export const ready = loadScenario().then(() => {
  setRider();
  return firstGameFrame(loop);
});
