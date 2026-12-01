import './strings.js';
import { arcade, clamp } from '../../play/studio.js';
import { anchor, aimAt, gravity, previewShot, range, shotVector } from './orbit.js';
import { missionView } from './mission-view.js';
import { missionChart } from './mission-chart.js';
const game = arcade('moonboot');
const chart = missionChart(game.stage);
let view,
  settle = 0,
  impactMessage = '';
let chapter,
  difficulty,
  site,
  angle,
  power,
  state,
  pod,
  shots,
  aboard,
  time,
  flightTime,
  previousTrail,
  trail,
  blocks;
let repeat = 0;
const fingers = new Map();
let gesture = null;
let aimStart = null;
const cameraSettings = { zoom: 1, yaw: 0, tilt: 0 };
const fineControls = game.stage.querySelector('#aim-controls');
const toggle = game.stage.querySelector('.aim-toggle');
toggle.textContent = game.text('controls');
toggle.onclick = () => {
  fineControls.hidden = !fineControls.hidden;
  toggle.setAttribute('aria-expanded', String(!fineControls.hidden));
};
for (const [key, icon, codes] of [
  ['left', '−', ['ArrowLeft', 'KeyA']],
  ['right', '+', ['ArrowRight', 'KeyD']],
  ['up', '↗', ['ArrowUp', 'KeyW']],
  ['down', '↘', ['ArrowDown', 'KeyS']],
]) {
  game.control('left', key, icon, game.text(key), codes);
}
const resetView = document.createElement('button');
resetView.type = 'button';
resetView.textContent = game.text('resetView');
resetView.onclick = resetCamera;
fineControls.append(resetView);
function resetCamera() {
  Object.assign(cameraSettings, { zoom: 1, yaw: 0, tilt: 0 });
}
const fire = game.control('middle', 'launch', game.text('release'), game.text('release'), ['Space', 'Enter']);
function setup() {
  resetCamera();
  site = range(chapter, difficulty);
  angle = site.angle - 5;
  power = site.power - 3;
  state = 'aim';
  time = 0;
  settle = 0;
  flightTime = 0;
  shots = 0;
  aboard = false;
  clearGesture();
  previousTrail = [];
  trail = [];
  blocks = [];
  // Small breakaway ice stacks remember earlier impacts on this range.
  for (let col = 0; col < 2 + chapter; col++) {
    for (let row = 0; row < (col % 2) + 2; row++)
      blocks.push({
        x: site.gate.x - 95 - col * 17,
        y: 342 - row * 17,
        spin: 0,
        a: 0,
        vx: 0,
        vy: 0,
        loose: false,
      });
  }
  if (!view) view = missionView(game.canvas);
  view.resetTiming();
  game.resume();
  game.say(game.text('tip'), 4);
  controls();
}
function controls() {
  toggle.hidden = state !== 'aim';
  fineControls.hidden = toggle.hidden || toggle.getAttribute('aria-expanded') === 'false';
  fire.textContent = game.text(state === 'flight' ? 'reset' : 'release');
  fire.setAttribute('aria-label', fire.textContent);
}
function launch() {
  if (state !== 'aim') return;
  pod = { ...anchor, ...shotVector(angle, power) };
  state = 'flight';
  flightTime = 0;
  trail = [];
  aboard = false;
  clearGesture();
  shots++;
  game.tone(173, 0.34, 'triangle');
  game.say(game.text('flight'), 1);
  controls();
}
function retry(message) {
  state = 'aim';
  settle = 0;
  clearGesture();
  previousTrail = trail.slice();
  trail = [];
  aboard = false;
  controls();
  game.say(message);
}
function finish() {
  state = 'landed';
  game.tone(660, 0.65);
  game.record(chapter + 1);
  const next = () => {
    chapter = (chapter + 1) % 3;
    setup();
  };
  game.panel(
    game.text('land'),
    game.text(chapter === 2 ? 'win' : 'return') + '\n' + game.text('shots', { n: shots }),
    [[game.text(chapter === 2 ? 'again' : 'next'), next]],
    next,
  );
}
function collideBlocks() {
  for (const block of blocks) {
    if (block.loose || Math.hypot(pod.x - block.x, pod.y - block.y) > 20) continue;
    for (const piece of blocks) {
      if (piece.loose || Math.abs(piece.x - block.x) > 21 || piece.y > block.y + 3) continue;
      piece.loose = true;
      piece.vx = pod.vx * 0.48;
      piece.vy = -65 - Math.abs(pod.vy) * 0.22;
      piece.spin = (piece.x % 6) - 2;
    }
    game.tone(970, 0.12, 'triangle', 0.04);
  }
}
function fly(dt) {
  const landing = aimTrail().at(-1);
  pod.x += pod.vx * dt + 0.5 * site.wind * dt * dt;
  pod.y += pod.vy * dt + 0.5 * gravity * dt * dt;
  pod.vx += site.wind * dt;
  pod.vy += gravity * dt;
  collideBlocks();
  if (!aboard && Math.hypot(pod.x - site.friend.x, pod.y - site.friend.y) < site.reach) {
    aboard = true;
    game.tone(554, 0.35);
    game.say(game.text('aboard'));
  }
  if (pod.vy > 0 && pod.y >= landing.y) {
    pod.x = landing.x;
    const onDeck = Math.abs(landing.y - site.gate.y) < 0.001;
    pod.y = landing.y - (onDeck ? 5 : 2);
    state = onDeck && aboard ? 'landed' : 'impact';
    impactMessage = game.text(onDeck ? 'alone' : 'miss');
    settle = 0;
  }
}
function moveIce(dt) {
  for (const piece of blocks) {
    if (!piece.loose) continue;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.a += piece.spin * dt;
    piece.vy += gravity * dt;
    if (piece.y >= 344 && piece.vy > 0) {
      piece.y = 344;
      piece.vy *= -0.25;
      piece.vx *= 0.75;
      piece.spin *= 0.7;
    }
  }
}
function readControls() {
  if (game.tap('launch')) {
    if (state === 'flight') retry(game.text('ready'));
    else launch();
  }
  if (state === 'aim' && !fingers.size && repeat <= 0) {
    const turn = Number(game.held('up') || game.tap('up')) - Number(game.held('down') || game.tap('down'));
    const thrust =
      Number(game.held('right') || game.tap('right')) - Number(game.held('left') || game.tap('left'));
    if (turn || thrust) {
      angle = clamp(angle + turn, 12, 76);
      power = clamp(power + thrust, 20, 100);
      repeat = 0.095;
    }
  }
}
function step(dt) {
  time += dt;
  repeat -= dt;
  moveIce(dt);
  readControls();
  if (state === 'landed' || state === 'impact') {
    settle += dt;
    if (settle > 0.85) {
      if (state === 'landed') finish();
      else retry(impactMessage);
    }
    return;
  }
  if (state === 'flight') {
    // Stretch the short ballistic arc so a child can watch the pickup and landing.
    const flightStep = dt * 0.66;
    flightTime += flightStep;
    trail.push({ x: pod.x, y: pod.y });
    for (let i = 0; i < 4 && state === 'flight'; i++) fly(flightStep / 4);
  }
  let readout = game.text('aimReadout', { angle: Math.round(angle), power: Math.round(power) });
  if (state === 'flight') readout = game.text(aboard ? 'aboard' : 'flight');
  game.hud(game.text(site.name), readout + ' · ' + game.text('shots', { n: shots }));
}
function clearGesture() {
  fingers.clear();
  gesture = null;
  aimStart = null;
}
function fingerPair() {
  const [a, b] = fingers.values();
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
function aimAtPointer(event) {
  const target = view.targetAt(event.clientX, event.clientY);
  if (target) ({ angle, power } = aimAt(target, site.wind));
}
game.canvas.addEventListener('pointerdown', event => {
  if (!game.active || state !== 'aim' || event.button !== 0 || fingers.size >= 2) return;
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  game.canvas.setPointerCapture(event.pointerId);
  if (fingers.size === 1) {
    // Keep the view steady while the arc follows the finger.
    aimStart = { angle, power, arc: aimTrail() };
    aimAtPointer(event);
  } else {
    // The first contact of a pinch belongs to the camera, too.
    if (aimStart) ({ angle, power } = aimStart);
    aimStart = null;
    gesture = { ...fingerPair(), ...cameraSettings };
  }
});
game.canvas.addEventListener('pointermove', event => {
  if (!fingers.has(event.pointerId)) return;
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (aimStart) aimAtPointer(event);
  if (fingers.size !== 2) return;
  const pair = fingerPair();
  cameraSettings.zoom = clamp(gesture.zoom * pair.span / gesture.span, 0.65, 2.8);
  cameraSettings.yaw = clamp(gesture.yaw - (pair.x - gesture.x) * 0.006, -0.75, 0.75);
  cameraSettings.tilt = clamp(gesture.tilt + (pair.y - gesture.y) * 0.004, -0.45, 0.65);
});
function endPointer(event) {
  if (!fingers.delete(event.pointerId)) return;
  if (aimStart) {
    if (event.type === 'pointerup') aimAtPointer(event);
    else ({ angle, power } = aimStart);
  }
  // Lifting the last finger after a pinch must never change the shot.
  if (!fingers.size) clearGesture();
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  game.canvas.addEventListener(type, endPointer);
}

let previewSite, previewAngle, previewPower, prediction;
function aimTrail() {
  if (previewSite !== site || previewAngle !== angle || previewPower !== power) {
    previewSite = site;
    previewAngle = angle;
    previewPower = power;
    prediction = previewShot(angle, power, site);
  }
  return prediction;
}
const noSamples = [];
function draw() {
  const arc = aimTrail();
  const samples = state === 'aim' ? arc : noSamples;
  const radians = (angle * Math.PI) / 180;
  const position = state === 'aim' ? anchor : pod;
  let pitch = radians * 0.5;
  if (state === 'flight') pitch = Math.atan2(-pod.vy, pod.vx) * 0.58;
  else if (state !== 'aim') pitch = 0;
  const frame = {
    site,
    chapter,
    mode: state,
    position,
    pitch,
    charge: 0,
    cameraSettings,
    time,
    flightTime,
    touchdown: settle,
    arc,
    framingArc: aimStart?.arc ?? arc,
    samples,
    trail,
    previousTrail,
    blocks,
    aboard,
  };
  view(frame);
  chart(frame);
}
game.run({
  begin(d) {
    chapter = 0;
    difficulty = d;
    setup();
  },
  step,
  draw,
  cancel() {
    view?.resetTiming();
    clearGesture();
  },
});
