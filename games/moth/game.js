import './strings.js';
import { arcade, clamp } from '../../play/studio.js';
import { flightMotion, lightsFor, starts, slide, soar } from './flight.js';
import { SHORE, STREETS } from './plan.js';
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
const heightButtons = [
  game.control('right', 'lower', '', game.text('lower'), ['KeyQ']),
  game.control('right', 'higher', '', game.text('higher'), ['Space', 'KeyE']),
];
heightButtons.forEach((button, i) => {
  const chevron = i === 0 ? 'M5 5l7 7 7-7M5 12l7 7 7-7' : 'M5 12l7-7 7 7M5 19l7-7 7 7';
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${chevron}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  button.title = button.getAttribute('aria-label');
});
game.control('right', 'back', '↓', game.text('back'), ['ArrowDown', 'KeyS']);
game.control('right', 'forward', '↑', game.text('fly'), ['ArrowUp', 'KeyW']);
const glideButton = game.control('middle', 'glide', game.text('glide'), game.text('glideHelp'), ['ShiftLeft', 'ShiftRight']);
glideButton.title = game.text('glideHelp');
const map = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
map.setAttribute('viewBox', '-76 -76 152 152');
map.setAttribute('aria-hidden', 'true');
map.classList.add('flight-map');
map.innerHTML =
  `<path d="M${-SHORE} ${-SHORE}h${SHORE * 2}v${SHORE * 2}h${-SHORE * 2}z" fill="#b3c2d1" fill-opacity=".12"/>` +
  '<g fill="none" stroke="#b3c2d1" stroke-opacity=".46" stroke-width="2.6">' +
  STREETS.map((n) => `<path d="M${n} ${-SHORE}v${SHORE * 2}M${-SHORE} ${n}h${SHORE * 2}"/>`).join('') +
  '</g><path class="light-course" fill="none" stroke="#ffe08a" stroke-dasharray="3 4" stroke-width="1.7"/><g class="chart-lights"></g><path class="light-height" fill="none" stroke="#182338" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path class="compass-moth" d="M0 -7l5.5 11-5.5-1.5-5.5 1.5z" fill="#fafce2" stroke="#182338" stroke-width="1.4"/>';
game.stage.append(map);
const chart = map.querySelector('.chart-lights'),
  pointer = map.querySelector('.compass-moth');
const course = map.querySelector('.light-course');
const lightHeight = map.querySelector('.light-height');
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
        (i === 0 ? 5.4 : 2.4) +
        '" fill="' +
        (i === 0 ? '#ffe08a' : '#d0bb89') +
        '"/>'
      );
    })
    .join('');
}
function place() {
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
    climb: 0,
    time: 0,
    target: lights[0],
    level: chapter,
    finished: false,
    catchLight: null,
  };
}
function setup() {
  place();
  markLights();
  game.resume();
  if (chapter === 0) game.say(game.text('explore'), 5);
  else game.say(game.text('guide'), 3);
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
  const lift = Number(game.held('higher')) - Number(game.held('lower')) || (stick?.lift || 0);
  const drift = difficulty * 0.24 * Math.sin(s.time * 0.75) * Math.min(1, Math.abs(speed) / 4) * (1 - 0.75 * s.glide);
  const stopped = slide(s, (Math.sin(s.yaw) * speed + drift) * dt, -Math.cos(s.yaw) * speed * dt);
  soar(s, { lift, wallAhead: stopped && forward > 0 }, dt);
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
// Over the bay the moth waits at the edge of the map.
const onMap = (n) => clamp(n, -70, 70);
function draw() {
  scene.draw(s);
  const { x, y, z } = s.target;
  const mothX = onMap(s.x), mothZ = onMap(s.z);
  course.setAttribute('d', `M${mothX} ${mothZ}L${x} ${z}`);
  // The next light shows a small arrow when it is far above or below.
  const up = Math.sign(Math.trunc((y - s.y) / 4));
  lightHeight.setAttribute('d', up ? `M${x - 2.4} ${z + up * 1.2}L${x} ${z - up * 1.2}L${x + 2.4} ${z + up * 1.2}` : '');
  pointer.setAttribute('transform', `translate(${mothX} ${mothZ}) rotate(${(s.yaw * 180) / Math.PI})`);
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
  // A thumb that steers wanders a little. Only a clear pull changes height.
  const pull = clamp((stick.y - e.clientY) / 80, -1, 1);
  stick.lift = Math.sign(pull) * Math.max(0, (Math.abs(pull) - 0.3) / 0.7);
});
function endStick(e) {
  if (stick?.id === e.pointerId) stick = null;
}
game.canvas.addEventListener('pointerup', endStick);
game.canvas.addEventListener('pointercancel', endStick);
game.canvas.addEventListener('lostpointercapture', endStick);
function open(d) {
  difficulty = d;
  chapter = 0;
}
game.run({
  *warm(d) {
    open(d);
    place();
    yield* scene.prepare(s);
  },
  begin(d) {
    open(d);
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
