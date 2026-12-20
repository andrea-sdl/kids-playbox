import './strings.js';
import { drawEvidence } from './evidence.js';
import { arcade, clamp, viewport } from '../../play/studio.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import { prepareOpeningArt, drawVillage, drawRoom, drawDetective, drawResident, followDetective } from './village.js';

const game = arcade('sock'),
  frame = viewport(game.canvas, 380, 235, 4);
const homes = ['dragon', 'owl', 'mermaid'];
const touch = matchMedia('(pointer: coarse)');
const doors = [206, 480, 756];
const villageSpots = doors.map((x, i) => ({ x, y: 278, markerY: 258, r: 62, key: 'door', i }));
const roomSpots = [
  { x: 105, y: 152, markerY: 124, r: 66, key: 'search', symbol: '?' },
  { x: 315, y: 153, markerY: 88, r: 60, key: 'talk', symbol: '…' },
  { x: 220, y: 294, markerY: 264, r: 38, key: 'exit', symbol: '↓' },
];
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
let crop;
let destination = null;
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
  destination = null;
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
  destination = null;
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
function spots() {
  return room < 0 ? villageSpots : roomSpots;
}
function inspect(spot) {
  destination = null;
  if (!spot) {
    game.say(game.text('near'));
    return;
  }
  if (spot.key === 'door') visit(spot.i);
  else if (spot.key === 'exit') {
    goVillage(room);
    game.say(game.text('village'), 1.8);
  } else if (spot.key === 'talk') talk();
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
game.canvas.addEventListener('click', event => {
  if (!game.active || !crop) return;
  const bounds = game.canvas.getBoundingClientRect();
  const x = crop.x + (event.clientX - bounds.left) * crop.width / bounds.width;
  const y = crop.y + (event.clientY - bounds.top) * crop.height / bounds.height;
  if (room >= 0 && (x < 0 || x > 440 || y < 0 || y > 320)) return;
  const hitRadius = Math.max(24, 22 * crop.width / bounds.width);
  const spot = spots().find(s => Math.abs(x - s.x) <= hitRadius && y >= s.markerY - hitRadius && y <= s.y + hitRadius);
  const targetX = spot?.x ?? x;
  const targetY = spot ? spot.y + 22 : y;
  if (room < 0) destination = { x: clamp(targetX, 35, 925), y: clamp(targetY, 283, 570), spot };
  else destination = { x: clamp(targetX, 14, 426), y: clamp(targetY, 169, 298), spot };
});

// A keyboard player can stand behind the desk or resident. Step around
// them before crossing the open floor toward a tapped destination.
function touchWaypoint() {
  if (room < 0 || hero.y >= 168.99) return destination;
  if (hero.y <= 124 && hero.x > 48 && hero.x < 154) {
    return { x: hero.x < 101 ? 48 : 154, y: hero.y };
  }
  if (hero.y <= 145 && Math.abs(hero.x - 315) < 15) {
    return { x: hero.x < 315 ? 300 : 330, y: hero.y };
  }
  return { x: hero.x, y: 169 };
}
function walk(dt) {
  let dx = Number(game.held('right')) - Number(game.held('left'));
  let dy = Number(game.held('down')) - Number(game.held('up'));
  let distance = 164 * dt;
  if (dx || dy) destination = null;
  if (destination) {
    const next = touchWaypoint();
    dx = next.x - hero.x;
    dy = next.y - hero.y;
    distance = Math.min(distance, Math.hypot(dx, dy));
  }
  walking = Boolean(dx || dy);
  if (walking) {
    if (dx) facing = dx < 0 ? 'left' : 'right';
    if (dy) facing = dy < 0 ? 'up' : 'down';
    const speed = distance / Math.hypot(dx, dy);
    move(dx * speed, dy * speed);
  }
  if (destination && Math.hypot(destination.x - hero.x, destination.y - hero.y) < 0.1) {
    const { spot } = destination;
    destination = null;
    if (spot) inspect(spot);
  }
}
function step(dt) {
  time += dt;
  walk(dt);
  near = spots().find(s => Math.hypot(s.x - hero.x, s.y - hero.y) <= s.r);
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
  if (game.tap('use')) inspect(near);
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
  const wideTouch = touch.matches && view.width / view.height >= 1.65;
  const camera = followDetective(view, hero, room >= 0, wideTouch);
  crop = camera.crop;
  // Paint a quiet matte behind narrow room art and clear it after resizing.
  if (room >= 0 && crop.x < 0) {
    ctx.fillStyle = '#312432';
    ctx.fillRect(0, 0, view.width, view.height);
  }
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-crop.x, -crop.y);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (room < 0) {
    drawVillage(ctx, time * 1000, crop);
    villageSpots.forEach(({ x, markerY, i }) => {
      const recommended = (!found && i === shelfRoom()) || (found && i === index);
      marker(ctx, x, markerY, difficulty === 0 && recommended ? '★' : '⌂', near?.i === i);
    });
  } else {
    ctx.beginPath();
    ctx.rect(0, 0, 440, 320);
    ctx.clip();
    drawRoom(ctx, homes[room], time * 1000, crop);
    if (room === shelfRoom() && !found) drawEvidence(ctx, index, 105, 145, 1.35);
    drawResident(ctx, 315, 145, homes[room], time * 1000);
    for (const spot of roomSpots) {
      const collected = spot.key === 'search' && found && room === shelfRoom();
      marker(ctx, spot.x, spot.markerY, collected ? '✓' : spot.symbol, near?.key === spot.key);
    }
  }
  drawDetective(ctx, hero.x, hero.y, facing, time * 1000, walking);
  ctx.restore();
}
game.run({
  prepare: prepareOpeningArt,
  begin(d) {
    difficulty = d;
    const prior = readJSON(saveKey(), null);
    index = [0, 1, 2].includes(prior?.index) ? prior.index : 0;
    found = prior?.found === true;
    witness = prior?.witness === true;
    startCase();
  },
  step,
  draw,
  cancel() { destination = null; },
});
