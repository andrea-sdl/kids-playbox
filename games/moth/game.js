import './strings.js';
import { arcade, clamp } from '../../play/studio.js';
import { flightMotion, lightsFor, starts, slide } from './flight.js';
import { flightView } from './night.js';
import { catchDuration, lanternPose } from './lantern.js';
import { createThumbstick, createTiltIndicator, controlText, touchControlsAvailable } from '../../shared/thumbstick.js';
import { createTilt, tiltAvailable } from '../../shared/tilt.js';
import { readJSON, writeJSON } from '../../shared/store.js';

const game = arcade('moth'),
  names = ['quay', 'market', 'tower'];
let scene, chapter, difficulty, s, lights, count, speed, stick, padTime;
const steeringButtons = [
  game.control('left', 'left', '←', game.text('left'), ['ArrowLeft', 'KeyA']),
  game.control('left', 'right', '→', game.text('right'), ['ArrowRight', 'KeyD']),
];
const tilt = createTilt();
const thumbstick = createThumbstick(controlText('stick'));
const tiltIndicator = createTiltIndicator(controlText('indicator'));
game.stage.querySelector('.pad.left').append(thumbstick.element, tiltIndicator.element);
let control = 'buttons';
let visibleControl;

function syncSteering() {
  const hasTilt = control === 'tilt' && tilt.ready;
  const current = hasTilt ? 'tilt' : control === 'joystick' ? 'joystick' : 'buttons';
  if (visibleControl !== current) {
    visibleControl = current;
    steeringButtons.forEach(button => { button.hidden = current !== 'buttons'; });
    thumbstick.element.hidden = current !== 'joystick';
    tiltIndicator.element.hidden = current !== 'tilt';
  }
  tiltIndicator.set(hasTilt ? tilt.steer() : 0);
}

if (touchControlsAvailable()) {
  const choices = ['buttons', 'joystick', ...(tiltAvailable() ? ['tilt'] : [])];
  const saved = readJSON('moth:control', 'buttons');
  // Permission is requested by an explicit control change or the Play tap.
  control = choices.includes(saved) ? saved : 'buttons';
  const select = document.createElement('select');
  const label = document.createElement('label');
  label.className = 'flight-control-picker';
  label.append(controlText('controls'), select);
  for (const id of choices) select.add(new Option(controlText(id), id));
  select.value = control;
  const play = game.stage.querySelector('.round-preview button');
  play.before(label);
  let request = 0;
  async function activate(next) {
    const order = ++request;
    control = next;
    thumbstick.reset();
    if (next === 'tilt') {
      const allowed = await tilt.enable();
      if (order !== request) return;
      if (!allowed) {
        control = 'buttons';
        game.say(controlText('denied'), 3);
      }
    } else {
      tilt.disable();
    }
    writeJSON('moth:control', control);
    select.value = control;
    syncSteering();
  }
  select.addEventListener('change', () => activate(select.value));
  // Capture before the round loader so iOS sees a genuine user gesture.
  play.addEventListener('click', () => {
    if (control === 'tilt' && !tilt.ready) activate('tilt');
  }, { capture: true });
}
syncSteering();
game.control('right', 'back', '↓', game.text('back'), ['ArrowDown', 'KeyS']);
game.control('right', 'forward', '↑', game.text('fly'), ['ArrowUp', 'KeyW', 'Space']);
const glideButton = game.control('middle', 'glide', game.text('glide'), game.text('glideHelp'), ['ShiftLeft', 'ShiftRight']);
glideButton.title = game.text('glideHelp');
const map = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
map.setAttribute('viewBox', '-55 -55 110 110');
map.setAttribute('aria-hidden', 'true');
map.classList.add('flight-map');
map.innerHTML =
  '<g fill="none" stroke="#b3c2d1" stroke-opacity=".46" stroke-width="2">' +
  [-48, -24, 0, 24, 48].map((n) => '<path d="M' + n + ' -51v102M-51 ' + n + 'h102"/>').join('') +
  '</g><path class="light-course" fill="none" stroke="#ffe08a" stroke-dasharray="2 3" stroke-width="1.25"/><g class="chart-lights"></g><path class="compass-moth" d="M0 -5l4 8-4-1-4 1z" fill="#fafce2" stroke="#182338" stroke-width="1"/>';
game.stage.append(map);
const chart = map.querySelector('.chart-lights'),
  pointer = map.querySelector('.compass-moth');
const course = map.querySelector('.light-course');
function markLights() {
  chart.innerHTML = lights
    .slice(count)
    .map((l, i) => {
      if (difficulty === 2 && i > 0) return '';
      return (
        '<circle cx="' +
        l.x +
        '" cy="' +
        l.z +
        '" r="' +
        (i === 0 ? 3.5 : 1.75) +
        '" fill="' +
        (i === 0 ? '#ffe08a' : '#d0bb89') +
        '"/>'
      );
    })
    .join('');
}
function setup() {
  if (!scene) scene = flightView(game.canvas);
  scene.resetTiming();
  lights = lightsFor(chapter, difficulty);
  count = 0;
  speed = 0;
  stick = null;
  thumbstick.reset();
  tilt.recenter();
  padTime = 0;
  s = {
    x: starts[chapter][0],
    z: starts[chapter][1],
    y: 4.2,
    yaw: 0,
    bank: 0,
    glide: 0,
    time: 0,
    target: lights[0],
    level: chapter,
    finished: false,
    catchLight: null,
  };
  markLights();
  game.resume();
  game.say(game.text('guide'), 3);
}
function finishStreet() {
  game.record(count);
  const next = () => {
    chapter = (chapter + 1) % 3;
    setup();
  };
  game.panel(
    game.text('dawn'),
    game.text(chapter === 2 ? 'win' : 'arrive'),
    [[game.text(chapter === 2 ? 'again' : 'next'), next]],
    next,
  );
}
function collect() {
  const note = [440, 523, 587, 659, 784, 880, 988, 1047, 1175][count];
  game.tone(note, 0.78, 'sine', 0.075);
  game.tone(note * 2.01, 1.15, 'sine', 0.024);
  s.catchLight = { ...lanternPose(s.target, s.time), time: s.time };
  count++;
  markLights();
  s.finished = count === lights.length;
  if (s.finished) return;
  s.target = lights[count];
  game.say(game.text('found'), 1.2);
}
function step(dt) {
  s.time += dt;
  if (s.finished) {
    if (s.time - s.catchLight.time >= catchDuration) finishStreet();
    return;
  }
  padTime -= dt;
  const keys = Number(game.held('right')) - Number(game.held('left'));
  const usingTilt = control === 'tilt' && tilt.ready;
  const turn = keys || (usingTilt ? tilt.steer() : control === 'joystick' ? thumbstick.x : (stick?.turn || 0));
  const buttons = Number(game.held('forward')) - Number(game.held('back'));
  const forward = buttons || (control === 'joystick' ? thumbstick.y : stick ? 1 : 0);
  syncSteering();
  const motion = flightMotion(
    { speed, bank: s.bank, glide: s.glide },
    { forward, turn: clamp(turn, -1, 1), gliding: game.held('glide'), difficulty },
    dt,
  );
  speed = motion.speed;
  s.bank = motion.bank;
  s.glide = motion.glide;
  s.yaw += motion.yawDelta;
  const drift = difficulty * 0.24 * Math.sin(s.time * 0.75) * Math.min(1, Math.abs(speed) / 4) * (1 - 0.75 * s.glide);
  slide(s, (Math.sin(s.yaw) * speed + drift) * dt, -Math.cos(s.yaw) * speed * dt);
  const altitude = clamp(s.target.y + (stick?.lift || 0) * 2.1, 2.1, 7.6);
  s.y += (altitude - s.y) * Math.min(1, dt * 1.35);
  if (
    Math.hypot(s.x - s.target.x, s.z - s.target.z, (s.y - s.target.y) * 0.65) < [3.1, 2.5, 1.85][difficulty]
  )
    collect();
  game.hud(game.text(names[chapter]), game.text('lights', { n: count, total: lights.length }));
  if (padTime <= 0) {
    // An airy fifth and a distant bell leave room for the collectible melody.
    const root = [110, 98, 123.47][chapter];
    game.tone(root, 2.4, 'sine', 0.032);
    game.tone(root * 1.5, 2.7, 'sine', 0.018);
    padTime = 5.5;
  }
}
function draw() {
  scene.draw(s);
  course.setAttribute('d', 'M' + s.x + ' ' + s.z + 'L' + s.target.x + ' ' + s.target.z);

  pointer.setAttribute(
    'transform',
    'translate(' + s.x + ' ' + s.z + ') rotate(' + (s.yaw * 180) / Math.PI + ')',
  );
}
game.canvas.addEventListener('pointerdown', (e) => {
  if (!game.active || stick || control === 'joystick') return;
  if (control === 'tilt') { tilt.recenter(); return; }
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY, turn: 0, lift: 0 };
  game.canvas.setPointerCapture(e.pointerId);
});
game.canvas.addEventListener('pointermove', (e) => {
  if (stick?.id !== e.pointerId) return;
  stick.turn = clamp((e.clientX - stick.x) / 65, -1, 1);
  stick.lift = clamp((stick.y - e.clientY) / 75, -1, 1);
});
function endStick(e) {
  if (stick?.id === e.pointerId) stick = null;
}
game.canvas.addEventListener('pointerup', endStick);
game.canvas.addEventListener('pointercancel', endStick);
game.canvas.addEventListener('lostpointercapture', endStick);
game.run({
  begin(d) {
    difficulty = d;
    chapter = 0;
    setup();
  },
  step,
  draw,
  cancel() {
    scene?.resetTiming();
    stick = null;
    thumbstick.reset();
  },
});
