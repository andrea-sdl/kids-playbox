import './strings.js';
import { drawEvidence } from './evidence.js';
import { arcade, clamp, viewport } from '../../play/studio.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import { prepareOpeningArt, drawVillage, drawRoom, drawDetective, drawResident } from './village.js';

const game = arcade('sock'),
  frame = viewport(game.canvas, 380, 235, 4);
const homes = ['dragon', 'owl', 'mermaid'];
const doors = [206, 480, 756];
const items = ['sock', 'glasses', 'comb'];
let index = 0,
  difficulty,
  room,
  hero,
  found,
  witness,
  near,
  time,
  walking,
  facing;
let cameraX = 0,
  cameraY = 0;
const heldDirections = [
  ['left', '←', 'left', ['ArrowLeft', 'KeyA']],
  ['left', '→', 'right', ['ArrowRight', 'KeyD']],
  ['right', '↑', 'up', ['ArrowUp', 'KeyW']],
  ['right', '↓', 'down', ['ArrowDown', 'KeyS']],
];
for (const [side, glyph, key, codes] of heldDirections) game.control(side, key, glyph, game.text(key), codes);
const action = game.control('middle', 'use', game.text('use'), game.text('use'), ['Space', 'Enter', 'KeyE']);
const shelfRoom = () => (index + 1) % 3;
const witnessRoom = () => (index + 2) % 3;
const saveKey = () => 'sock:casebook2:' + difficulty;
function save() {
  writeJSON(saveKey(), { index, found, witness });
}
function goVillage(at) {
  room = -1;
  hero = { x: doors[at], y: 324 };
  facing = 'up';
  walking = false;
}
let evidencePlate;
function cluePlate(priority) {
  if (!evidencePlate) {
    evidencePlate = new Image();
    evidencePlate.decoding = 'async';
    evidencePlate.fetchPriority = priority;
    evidencePlate.src = new URL('./art/evidence-' + items[index] + '.webp', import.meta.url).href;
  }
  return evidencePlate;
}

function startCase() {
  evidencePlate = null;
  room = -1;
  time = 0;
  goVillage(shelfRoom());
  near = null;
  game.resume();
  game.say(game.text('walk'), 4);
}
function visit(i) {
  room = i;
  if (room === shelfRoom()) cluePlate('low');
  hero = { x: 220, y: 252 };
  facing = 'up';
  near = null;
  walking = false;
  game.say(game.text(homes[i]), 1.8);
}
function illustrate(kind) {
  let illustration;
  if (kind === 'item') {
    illustration = cluePlate('high');
    illustration.className = 'dialog-art clue-plate';
  } else {
    illustration = document.createElement('canvas');
    illustration.width = 320;
    illustration.height = 256;
    illustration.className = 'dialog-art resident-plate';
    const ctx = illustration.getContext('2d');
    ctx.scale(4, 4);
    drawResident(ctx, 40, 62, kind, time * 1000);
  }
  illustration.setAttribute('aria-hidden', 'true');
  game.stage.querySelector('#dialog-title').before(illustration);
}
function notebook() {
  const lines = [game.text('case', { n: index + 1 })];
  if (found) lines.push(game.text(items[index] + 'Clue'));
  else lines.push(game.text('empty'));
  if (witness) lines.push(game.text('witness' + index));
  if (!difficulty && !found) lines.push(game.text('hint', { place: game.text(homes[shelfRoom()]) }));
  game.panel(game.text('casebook'), lines.join('\n\n'));
  if (found) illustrate('item');
}
// Keep the notebook above the movement row on narrow devices.
const book = document.createElement('button');
book.type = 'button';
book.className = 'book-key';
book.textContent = '✎';
book.setAttribute('aria-label', game.text('journal'));
book.onclick = notebook;
game.stage.append(book);
window.addEventListener('keydown', (e) => {
  if (game.active && e.code === 'KeyJ') {
    e.preventDefault();
    notebook();
  }
});

function solve() {
  const final = index === 2;
  game.tone(784, 0.6);
  game.record(index + 1);
  writeJSON(saveKey(), { index: final ? 0 : index + 1, found: false, witness: false });
  const next = () => {
    index = (index + 1) % 3;
    found = false;
    witness = false;
    startCase();
  };
  game.panel(
    game.text('solved'),
    game.text(final ? 'finish' : 'thanks'),
    [[game.text(final ? 'again' : 'next'), next]],
    next,
  );
}
function proof() {
  const choose = (number) => {
    if (number === index) {
      solve();
      return;
    }
    game.panel(game.text('try'), game.text(items[index] + 'Clue'), [
      [game.text('proof'), proof],
      [game.text('later'), game.resume],
    ]);
  };
  const order = [(index + 2) % 3, index, (index + 1) % 3];
  game.panel(
    game.text('proof'),
    game.text(homes[index] + 'Story'),
    order.map((n) => [game.text('mark' + n), () => choose(n)]),
  );
  illustrate('item');
}
function talk() {
  const id = homes[room];
  let speech = game.text(id + 'Story');
  if (room === witnessRoom()) {
    witness = true;
    save();
    speech += '\n\n' + game.text('witness' + index);
  }
  const options = [];
  if (found)
    options.push([
      game.text('offer'),
      () => {
        if (room !== index) {
          game.panel(game.text(id + 'Name'), game.text('wrongOwner'));
          return;
        }
        if (difficulty === 2 && !witness) {
          game.panel(
            game.text('witness'),
            game.text('ask') + ' ' + game.text('hint', { place: game.text(homes[witnessRoom()]) }),
          );
          return;
        }
        proof();
      },
    ]);
  options.push([game.text('later'), game.resume]);
  game.panel(game.text(id + 'Name'), speech, options);
  illustrate(id);
}
function search() {
  if (room !== shelfRoom()) {
    game.panel(game.text('search'), game.text('wrongHouse'));
    return;
  }
  found = true;
  save();
  game.tone(659, 0.36);
  game.panel(game.text(items[index]), game.text('found') + ' · ' + game.text(items[index] + 'Clue'));
  illustrate('item');
}
function nearest() {
  const spots =
    room < 0
      ? doors.map((x, i) => ({ x, y: 278, r: 62, key: 'door', i }))
      : [
          { x: 105, y: 152, r: 66, key: 'search' },
          { x: 315, y: 153, r: 60, key: 'talk' },
          { x: 220, y: 294, r: 38, key: 'exit' },
        ];
  return spots.find((s) => Math.hypot(s.x - hero.x, s.y - hero.y) <= s.r);
}
function inspect() {
  if (!near) {
    game.say(game.text('near'));
    return;
  }
  if (near.key === 'door') visit(near.i);
  else if (near.key === 'exit') {
    goVillage(room);
    game.say(game.text('village'), 1.8);
  } else if (near.key === 'talk') talk();
  else search();
}
function move(dx, dy) {
  if (room < 0) {
    hero.x = clamp(hero.x + dx, 35, 925);
    hero.y = clamp(hero.y + dy, 283, 570);
    return;
  }
  function free(x, y) {
    return !(x > 48 && x < 154 && y > 124 && y < 161) && Math.hypot(x - 315, y - 145) > 15;
  }
  const x = clamp(hero.x + dx, 14, 426);
  if (free(x, hero.y)) hero.x = x;
  const y = clamp(hero.y + dy, 92, 298);
  if (free(hero.x, y)) hero.y = y;
}
function step(dt) {
  time += dt;
  const dx = Number(game.held('right')) - Number(game.held('left'));
  const dy = Number(game.held('down')) - Number(game.held('up'));
  walking = Boolean(dx || dy);
  if (walking) {
    if (dx) facing = dx < 0 ? 'left' : 'right';
    if (dy) facing = dy < 0 ? 'up' : 'down';
    const speed = (164 * dt) / Math.hypot(dx, dy);
    move(dx * speed, dy * speed);
  }
  near = nearest();
  const key = near?.key || 'use';
  const label = game.text(key);
  if (action.textContent !== label) {
    action.textContent = label;
    action.setAttribute('aria-label', label);
  }
  game.hud(
    game.text(room < 0 ? 'village' : homes[room]),
    game.text('case', { n: index + 1 }) + ' · ' + game.text(items[index]),
  );
  if (game.tap('use')) inspect();
}
function marker(ctx, x, y, symbol, bright) {
  const bob = Math.round(Math.sin(time * 3) * 2);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = bright ? '#ffe191' : '#fff4cf';
  ctx.strokeStyle = '#4e393b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -12, 18, 17, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, 5);
  ctx.lineTo(1, 9);
  ctx.lineTo(4, 5);
  ctx.fill();
  ctx.fillStyle = '#473b41';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(symbol, 0, 1);
  ctx.restore();
}
function draw(frameSeconds) {
  const view = frame(frameSeconds),
    { ctx } = view;
  let zoom = Math.max(view.width / 960, view.height / 640, 1);
  if (room >= 0) zoom = Math.max(view.width / 440, view.height / 320);
  const w = view.width / zoom,
    h = view.height / zoom;
  cameraX = clamp(hero.x - w * 0.5, 0, Math.max(0, (room < 0 ? 960 : 440) - w));
  cameraY = clamp(hero.y - h * 0.64, 0, Math.max(0, (room < 0 ? 640 : 320) - h));
  ctx.save();
  ctx.scale(zoom, zoom);
  const crop = { x: Math.round(cameraX), y: Math.round(cameraY), width: w, height: h };
  ctx.translate(-crop.x, -crop.y);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (room < 0) {
    drawVillage(ctx, time * 1000, crop);
    doors.forEach((x, i) => {
      const recommended = (!found && i === shelfRoom()) || (found && i === index);
      marker(ctx, x, 258, difficulty === 0 && recommended ? '★' : '⌂', near?.i === i);
    });
  } else {
    drawRoom(ctx, homes[room], time * 1000, crop);
    if (room === shelfRoom() && !found) drawEvidence(ctx, index, 105, 145, 1.35);
    drawResident(ctx, 315, 145, homes[room], time * 1000);
    marker(ctx, 105, 124, found && room === shelfRoom() ? '✓' : '?', near?.key === 'search');
    marker(ctx, 315, 88, '…', near?.key === 'talk');
    marker(ctx, 220, 286, '↓', near?.key === 'exit');
  }
  drawDetective(ctx, hero.x, hero.y, facing, time * 1000, walking);
  ctx.restore();
}
game.run({
  prepare: prepareOpeningArt,
  begin(d, fresh) {
    difficulty = d;
    const prior = fresh ? null : readJSON(saveKey(), null);
    index = [0, 1, 2].includes(prior?.index) ? prior.index : 0;
    found = prior?.found === true;
    witness = prior?.witness === true;
    startCase();
  },
  step,
  draw,
});
