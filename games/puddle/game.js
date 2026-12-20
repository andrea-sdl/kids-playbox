import './strings.js';
import { inkNote, inkLantern, splash, collectLetter } from './ink-effects.js';
import { words } from '../../play/words.js';
import { arcade, clamp, viewport } from '../../play/studio.js';
import { prepareOpeningArt, drawCastle, drawLedge, drawRunner, drawBat, drawBell } from './castle.js';
import { buildTower, crossing, followRunner, ledgeY, pace } from './platforms.js';

words('puddle', {
  noteSound: ['Ting!', 'Din!', '¡Tin!', 'Tim!', 'Kling!'],
  chime: ['Bell', 'Campana', 'Campana', 'Sino', 'Glocke'],
  chimeHint: [
    'Ring your chime near a bat to send it fluttering away.',
    'Suona vicino a un pipistrello per farlo volare via.',
    'Toca cerca de un murciélago para que se aleje.',
    'Toque perto de um morcego para ele se afastar.',
    'Lass den Ton erklingen, damit die Fledermaus weiterfliegt.',
  ],
});
const game = arcade('puddle');
const frame = viewport(game.canvas, 360, 315, 4);
const touch = matchMedia('(pointer: coarse)');
const names = ['garden', 'gallery', 'belfry'];
const tune = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46];
let landing;
let chapter, difficulty, tower, kid, time, checkpoint, coyote, buffer, pulse, shield;
let cameraX, facing, on, jumped, notes, finished, scared, sparks, lastWarning;

game.control('left', 'left', '←', game.text('left'), ['ArrowLeft', 'KeyA']);
game.control('left', 'right', '→', game.text('right'), ['ArrowRight', 'KeyD']);
game.control('right', 'chime', game.text('chime'), game.text('chime'), ['KeyX', 'KeyE']);
game.control('right', 'jump', game.text('jump'), game.text('jump'), ['Space', 'ArrowUp', 'KeyW']);

function respawn() {
  const tile = tower[checkpoint];
  kid = { x: tile.x + 30, y: ledgeY(tile, time), vy: 0, vx: 0 };
  on = checkpoint;
  coyote = 0.13;
  buffer = 0;
  shield = 1.5;
  jumped = 0;
}
function setup() {
  tower = buildTower(chapter, difficulty);
  notes = new Set();
  scared = new Map();
  sparks = [];
  landing = null;
  time = 0;
  checkpoint = 0;
  cameraX = 0;
  facing = 1;
  pulse = 0;
  finished = false;
  lastWarning = -6;
  respawn();
  game.resume();
  game.say(game.text(difficulty ? 'chimeHint' : 'help'), 4);
}
function batAt(i) {
  const tile = tower[i];
  return {
    x: tile.x + tile.width * 0.6 + Math.sin(time * 1.5 + i) * 25,
    y: ledgeY(tile, time) - 25 + Math.sin(time * 2.7 + i) * 12,
  };
}
function chime() {
  if (pulse > 0) return;
  pulse = 0.55;
  game.tone(698, 0.45, 'sine');
  tower.forEach((tile, i) => {
    if (!tile.bat) return;
    const bat = batAt(i);
    if (Math.hypot(kid.x - bat.x, kid.y - 16 - bat.y) < 97) scared.set(i, time + 4);
  });
}
function jump() {
  if (buffer <= 0 || (coyote <= 0 && !(difficulty === 0 && jumped === 1))) return;
  kid.vy = -295;
  on = -1;
  coyote = 0;
  buffer = 0;
  jumped++;
  game.tone(304, 0.13, 'triangle', 0.04);
}
function physics(dt) {
  const direction = Number(game.held('right')) - Number(game.held('left'));
  if (direction) facing = direction;
  kid.vx += clamp(direction * pace - kid.vx, -1000 * dt, 1000 * dt);
  if (on >= 0) kid.y = ledgeY(tower[on], time);
  const oldY = kid.y;
  jump();
  kid.x = clamp(kid.x + kid.vx * dt, 8, tower.at(-1).x + tower.at(-1).width - 8);
  kid.vy += 740 * dt;
  kid.y += kid.vy * dt;
  const previousLedge = on;
  on = crossing(kid, oldY, tower, time);
  if (on >= 0) {
    kid.y = ledgeY(tower[on], time);
    if (previousLedge < 0 && kid.vy > 75) landing = { x: kid.x, y: kid.y, t: time };
    kid.vy = 0;
    coyote = 0.13;
    jumped = 0;
    if (tower[on].checkpoint && on > checkpoint) {
      checkpoint = on;
      game.say(game.text('checkpoint'));
      game.tone(523, 0.5);
    }
  } else coyote -= dt;
}
function complete() {
  finished = true;
  game.record(chapter + 1);
  game.tone(784, 0.8);
  game.panel(
    game.text('bell'),
    game.text(chapter === 2 ? 'win' : 'wake'),
    [
      [
        game.text(chapter === 2 ? 'again' : 'next'),
        () => {
          chapter = (chapter + 1) % 3;
          setup();
        },
      ],
    ],
    () => {
      chapter = (chapter + 1) % 3;
      setup();
    },
  );
}
function encounters() {
  const total = tower.length - 2;
  tower.forEach((tile, i) => {
    const y = ledgeY(tile, time);
    if (
      tile.note &&
      !notes.has(i) &&
      Math.hypot(kid.x - tile.x - tile.width * 0.47, kid.y - 18 - (y - 31)) < 30
    ) {
      notes.add(i);
      sparks.push({ x: kid.x, y: kid.y - 23, t: time });
      game.tone(tune[(notes.size - 1) % tune.length], 0.42, 'triangle');
    }
    if (!tile.bat || shield > 0 || (scared.get(i) || 0) > time) return;
    const bat = batAt(i);
    const distance = Math.hypot(kid.x - bat.x, kid.y - 17 - bat.y);
    if (pulse > 0 && distance < 97) scared.set(i, time + 4);
    else if (distance < 17) {
      shield = 1.5;
      kid.vx *= 0.35;
      scared.set(i, time + 1.5);
      game.tone(220, 0.17, 'triangle');
      game.say(game.text('chimeHint'));
    }
  });
  const last = tower.at(-1);
  if (kid.y > 392) {
    respawn();
    game.say(game.text('retry'));
  }
  if (Math.abs(kid.x - (last.x + last.width * 0.66)) < 23 && on === tower.length - 1) {
    if (notes.size === total) complete();
    else if (time - lastWarning > 4) {
      game.say(game.text('need', { n: total - notes.size }));
      lastWarning = time;
    }
  }
  game.hud(game.text(names[chapter]), game.text('notes', { n: notes.size, total }));
}
function step(dt) {
  if (finished) return;
  time += dt;
  pulse = Math.max(0, pulse - dt);
  shield -= dt;
  if (game.tap('jump')) buffer = 0.15;
  if (game.tap('chime')) chime();
  for (let i = 0; i < 3; i++) physics(dt / 3);
  buffer -= dt;
  encounters();
}
function draw(frameSeconds) {
  const { ctx, width, height } = frame(frameSeconds);
  const end = tower.at(-1).x + tower.at(-1).width;
  const wideTouch = touch.matches && width / height >= 1.65;
  cameraX = followRunner(kid.x, end, width, wideTouch);
  drawCastle(ctx, width, height, cameraX, time, chapter);
  ctx.save();
  ctx.translate(0, (height - 360) * 0.53);
  tower.forEach((tile, i) => {
    const x = tile.x - cameraX,
      y = ledgeY(tile, time);
    if (x > width + 65 || x + tile.width < -65) return;
    drawLedge(ctx, x, y, tile.width, i);
    if (tile.note && !notes.has(i))
      inkNote(ctx, x + tile.width * 0.47, y - 31 + Math.sin(time * 3 + i) * 3, time + i);
    if (tile.checkpoint) inkLantern(ctx, x + 12, y, i <= checkpoint, time);
    if (tile.bat) {
      const bat = batAt(i);
      let lift = 0;
      if ((scared.get(i) || 0) > time) lift = 65;
      drawBat(ctx, bat.x - cameraX, bat.y - lift, time);
    }
  });
  const last = tower.at(-1);
  const bellX = last.x + last.width * 0.66 - cameraX;
  if (bellX >= -25 && bellX <= width + 25) drawBell(ctx, bellX, last.y - 25, time);
  const x = kid.x - cameraX;
  drawRunner(ctx, x, kid.y, facing, time, on < 0 ? 'jump' : Math.abs(kid.vx) > 8 ? 'run' : 'idle');
  if (pulse > 0) {
    ctx.strokeStyle = 'rgba(255,221,145,' + pulse + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, kid.y - 18, 8 + (1 - pulse / 0.55) * 82, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (landing && time - landing.t < 0.43) splash(ctx, landing.x - cameraX, landing.y, time - landing.t);
  sparks = sparks.filter((s) => time - s.t < 0.72);
  for (const s of sparks) {
    const age = time - s.t;
    collectLetter(ctx, s.x - cameraX, s.y, age, game.text('noteSound'));
    ctx.fillStyle = '#fff0c1';
    for (let i = 0; i < 6; i++)
      ctx.fillRect(s.x - cameraX + Math.cos(i) * age * 54, s.y + Math.sin(i) * age * 42 - age * 25, 2.5, 2.5);
  }
  ctx.restore();
}
game.run({
  prepare: prepareOpeningArt,
  begin(d) {
    difficulty = d;
    chapter = 0;
    setup();
  },
  step,
  draw,
});
