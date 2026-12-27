import { paintPanorama } from '../../play/panorama.js';

// Panels are native 1536-pixel-tall paintings. The transparent sheets keep
// the courier and the stonework at their original illustrated resolution.
const art = new Map();
function picture(name, priority = 'auto') {
  if (!art.has(name)) {
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = priority;
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    art.set(name, image);
  }
  return art.get(name);
}

const chapters = [
  { opening: 'garden-ink', detail: 'rosewalk', wash: '#202e42', preview: 'garden' },
  { opening: 'gallery-ink', detail: 'viaduct', wash: '#242740', preview: 'gallery' },
  { opening: 'belfry-ink', detail: 'clockworks', wash: '#33273d', preview: 'belfry' },
];

const courier = picture('courier');
const ironwork = picture('arcade-details', 'high');
picture(chapters[0].preview);

export function prepareOpeningArt() {
  return Promise.allSettled([picture(chapters[0].preview), courier].map(image => image.decode()));
}

function ready(image) {
  return image.complete && image.naturalWidth > 0;
}

const TAU = Math.PI * 2;
const wrap = (value, limit) => ((value % limit) + limit) % limit;

function glow(c, x, y, radius, center) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, center);
  gradient.addColorStop(1, 'rgba(255,215,151,0)');
  c.fillStyle = gradient;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function inkPanel(c, image, x, width, height, slant) {
  if (!ready(image)) return;
  c.save();
  // Sloping ink gutters let a full portrait illustration read on a phone.
  // On a wide screen adjacent panels form a moving comic spread.
  c.beginPath();
  c.moveTo(x + slant, 0);
  c.lineTo(x + width + slant, 0);
  c.lineTo(x + width - slant, height);
  c.lineTo(x - slant, height);
  c.closePath();
  c.clip();
  const cover = Math.max((width + 2 * slant + 2) / image.naturalWidth, height / image.naturalHeight);
  const dw = image.naturalWidth * cover;
  const dh = image.naturalHeight * cover;
  c.drawImage(image, x + (width - dw) / 2, (height - dh) * 0.46, dw, dh);
  c.restore();
  c.beginPath();
  c.moveTo(x + slant, 0);
  c.lineTo(x - slant, height);
  c.strokeStyle = '#202031';
  c.lineWidth = 3.2;
  c.stroke();
  c.beginPath();
  c.moveTo(x + slant + 1.8, 0);
  c.lineTo(x - slant + 1.8, height);
  c.strokeStyle = 'rgba(222,217,193,.63)';
  c.lineWidth = 0.85;
  c.stroke();
}

function panels(c, width, height, cameraX, chapter) {
  const sequence = [chapter.opening, chapter.detail, 'city-ink'];
  const panelWidth = height * 0.69;
  const slant = Math.min(12, height * 0.022);
  const offset = cameraX * 0.43 + panelWidth * 0.07;
  const first = Math.floor((offset - slant) / panelWidth);
  const last = Math.floor((offset + width + slant) / panelWidth);
  const visible = [];
  for (let i = first; i <= last; i++) visible.push(picture(sequence[wrap(i, sequence.length)]));
  const nextEdge = (last + 1) * panelWidth - offset - slant;
  if (nextEdge < width + 60) picture(sequence[wrap(last + 1, sequence.length)], 'low');
  const complete = visible.every(ready);
  if (!complete) {
    c.fillStyle = chapter.wash;
    c.fillRect(0, 0, width, height);
    paintPanorama(c, picture(chapter.preview), width, height, cameraX);
  }
  for (let i = first; i <= last; i++) {
    inkPanel(c, visible[i - first], i * panelWidth - offset, panelWidth, height, slant);
  }
  const atmosphere = c.createLinearGradient(0, 0, 0, height);
  atmosphere.addColorStop(0, 'rgba(16,23,41,.07)');
  atmosphere.addColorStop(0.53, 'rgba(24,39,62,.3)');
  atmosphere.addColorStop(0.75, 'rgba(23,36,55,.46)');
  atmosphere.addColorStop(1, 'rgba(17,25,43,.37)');
  c.fillStyle = atmosphere;
  c.fillRect(0, 0, width, height);
  return complete;
}

const scenery = [
  { sx: 39, sy: 6, sw: 381, sh: 1007, height: 139 },
  { sx: 487, sy: 3, sw: 507, sh: 1014, height: 215 },
  { sx: 1058, sy: 8, sw: 463, sh: 975, height: 95 },
];

function foreground(c, width, height, cameraX, time, chapter) {
  if (!ready(ironwork)) return;
  const spacing = 254;
  const offset = cameraX * 0.72 - 72;
  const first = Math.floor(offset / spacing) - 1;
  for (let i = first; i * spacing < offset + width + 60; i++) {
    const kind = wrap(i + chapter, scenery.length);
    const item = scenery[kind];
    const x = i * spacing - offset;
    const h = item.height;
    const w = (h * item.sw) / item.sh;
    let y = height - h + 25;
    if (kind === 2) y = -29;
    c.save();
    c.translate(x, y);
    if (kind === 2) c.rotate(Math.sin(time * 1.2 + i) * 0.025);
    c.globalAlpha = 0.85;
    c.drawImage(ironwork, item.sx, item.sy, item.sw, item.sh, 0, 0, w, h);
    if (kind === 0) glow(c, w * 0.79, h * 0.3, 20 + 2 * Math.sin(time + i), 'rgba(255,200,113,.38)');
    c.restore();
  }
}

function weather(c, width, height, cameraX, time, chapter) {
  const density = Math.ceil(width / 7);
  for (let layer = 0; layer < 2; layer++) {
    c.beginPath();
    for (let i = layer; i < density; i += 2) {
      const x = wrap(i * 83.3 - time * (21 + layer * 29) - cameraX * (0.29 + layer * 0.32), width);
      const y = wrap(i * 137 + time * (100 + (i % 6) * 5 + layer * 54), height);
      c.moveTo(x, y);
      c.lineTo(x - 1.1 - layer, y + 3.5 + layer * 3);
    }
    c.strokeStyle = ['rgba(211,231,245,.24)', 'rgba(230,239,249,.36)'][layer];
    c.lineWidth = 0.38 + layer * 0.19;
    c.stroke();
  }
  c.fillStyle = ['#d3ffd7', '#ffe6ad', '#fff0ca'][chapter];
  for (let i = 0; i < Math.ceil(width / 48); i++) {
    const x = wrap(i * 127 + Math.sin(time * 0.66 + i) * 8 - cameraX * 0.65, width);
    const y = height * 0.69 + Math.cos(i * 2 + time * 0.76) * 26 + Math.sin(i * 9) * 36;
    c.globalAlpha = 0.26 + 0.24 * Math.sin(i + time * 1.2);
    c.fillRect(x, y, 1.2, 1.2);
  }
  c.globalAlpha = 1;
}

let backdrop, previousX, previousChapter, current = false;
export function drawCastle(c, width, height, cameraX, time, chapter) {
  c.save();
  c.imageSmoothingEnabled = true;
  // 'high' costs the graphics chip several times more on the enlarged panels
  // and looks the same. 'low' makes the shrunken cogs and chains jagged.
  c.imageSmoothingQuality = 'medium';
  // When the camera rests, the three ink panels and their colored wash
  // form one static painting. Rain, lamps and characters keep animating.
  const stationary = cameraX === previousX && chapter === previousChapter;
  const fits = backdrop?.width === c.canvas.width && backdrop.height === c.canvas.height;
  if (current && stationary && fits) {
    c.drawImage(backdrop, 0, 0, width, height);
  } else {
    current = false;
    const painted = panels(c, width, height, cameraX, chapters[chapter]);
    if (stationary && painted && c.canvas.width * c.canvas.height <= 3200000) {
      backdrop ??= document.createElement('canvas');
      if (!fits) {
        backdrop.width = c.canvas.width;
        backdrop.height = c.canvas.height;
      }
      backdrop.getContext('2d', { alpha: false }).drawImage(c.canvas, 0, 0);
      current = true;
    }
  }
  previousX = cameraX;
  previousChapter = chapter;
  foreground(c, width, height, cameraX, time, chapter);
  weather(c, width, height, cameraX, time, chapter);
  c.restore();
}

export function drawLedge(c, x, y, width, variant = 0) {
  const props = picture('stage-props', 'high');
  c.save();
  c.translate(x, y);
  // Preserve the carved end capitals. Stretch only the arcaded center.
  if (ready(props)) {
    const depth = 32 + (variant % 3) * 1.4;
    const cap = depth * 0.49;
    c.drawImage(props, 621, 669, 133, 280, 0, 0, cap, depth);
    c.drawImage(props, 754, 669, 642, 280, cap, 0, width - cap * 2, depth);
    c.drawImage(props, 1396, 669, 134, 280, width - cap, 0, cap, depth);
  } else {
    c.fillStyle = '#344452';
    c.fillRect(0, 0, width, 15);
  }
  // Rain polishes the coping. A turquoise inlay marks the last safe step.
  c.fillStyle = '#f6dfb1';
  c.fillRect(0.6, 0, width - 1.2, 1.5);
  c.fillStyle = '#284b59';
  c.fillRect(width - 13, 0, 12, 3.2);
  c.fillStyle = '#9bffe5';
  c.fillRect(width - 11, 0, 10, 2.8);
  c.restore();
}

// The x-anchor follows the goggles and the y-anchor the soles, so a change
// of cel cannot slide the courier across the landing.
const poses = [
  [131, 11, 213, 481, 0.74],
  [530, 25, 415, 449, 0.7],
  [1065, 30, 339, 452, 0.79],
  [41, 543, 452, 442, 0.69],
  [514, 507, 448, 335, 0.79],
  [1043, 516, 434, 475, 0.72],
];
const stride = [1, 2, 3, 2];
let lastFootY = 0;
let descending = false;

function spray(c, beat) {
  const phase = beat % 1;
  c.strokeStyle = 'rgba(218,245,249,' + (0.8 - phase * 0.55) + ')';
  c.lineWidth = 0.8;
  c.beginPath();
  const dx = 3 + phase * 7;
  const dy = 1 + Math.sin(phase * Math.PI) * 3;
  c.moveTo(-dx + 1.3, -dy + 0.8);
  c.lineTo(-dx - 0.5, -dy - 0.4);
  c.moveTo(-dx - 2, -dy + 1.6);
  c.lineTo(-dx - 4.3, -dy + 0.9);
  c.stroke();
}

export function drawRunner(c, x, y, facing, time, pose) {
  const beat = time * 9;
  let index = 0;
  let height = 37 + 0.15 * Math.sin(time * 3);
  if (pose === 'run') {
    index = stride[Math.floor(beat) % stride.length];
    height = 35 + Math.cos(beat * Math.PI) * 0.5;
  }
  if (pose === 'jump') {
    // When the boots leave the stone, the cape first lifts, then streams
    // out behind the courier. Gravity and collisions belong to game.js.
    if (y !== lastFootY) descending = y > lastFootY;
    index = descending ? 5 : 4;
    height = descending ? 36 : 29;
  }
  lastFootY = y;
  const [sx, sy, sw, sh, anchor] = poses[index];
  const w = (height * sw) / sh;
  c.save();
  c.translate(x, y);
  c.scale(facing < 0 ? -1 : 1, 1);
  if (pose !== 'jump') {
    c.fillStyle = 'rgba(15,21,32,.55)';
    c.beginPath();
    c.ellipse(0, -0.2, 7.3, 1.5, 0, 0, TAU);
    c.fill();
  }
  if (pose === 'run') spray(c, beat);
  if (ready(courier)) {
    const margin = 8;
    const paintedMargin = (height / sh) * margin;
    c.drawImage(
      courier,
      sx - margin,
      sy - margin,
      sw + margin * 2,
      sh + margin * 2,
      -w * anchor - paintedMargin,
      -height - paintedMargin,
      w + 2 * paintedMargin,
      height + 2 * paintedMargin,
    );
  } else {
    c.fillStyle = '#f3bb42';
    c.beginPath();
    c.moveTo(-2, -36);
    c.lineTo(5, -29);
    c.lineTo(2, -22);
    c.lineTo(7, -3);
    c.lineTo(-8, -3);
    c.lineTo(-4, -26);
    c.closePath();
    c.fill();
    c.fillRect(-6, -4, 3, 4);
    c.fillRect(2, -4, 4, 4);
  }
  c.restore();
}

export function drawBat(c, x, y, time) {
  const props = picture('stage-props', 'high');
  c.save();
  c.translate(x, y);
  const lift = Math.sin(time * 10);
  if (ready(props)) {
    if (lift > 0) c.drawImage(props, 6, 36, 783, 364, -18, -9, 36, 16.7);
    else c.drawImage(props, 919, 12, 520, 409, -12, -14, 24, 18.9);
  } else {
    c.fillStyle = '#c69ac5';
    c.beginPath();
    c.moveTo(-15, -7);
    c.lineTo(-5, -3);
    c.lineTo(0, 3);
    c.lineTo(5, -3);
    c.lineTo(15, -7);
    c.lineTo(8, 1);
    c.lineTo(0, 6);
    c.lineTo(-8, 1);
    c.fill();
  }
  c.restore();
}

export function drawBell(c, x, y, time) {
  const props = picture('stage-props', 'high');
  c.save();
  c.translate(x, y);
  glow(c, 0, 1, 24, 'rgba(255,218,122,.46)');
  c.rotate(Math.sin(time * 2.7) * 0.09);
  if (ready(props)) c.drawImage(props, 169, 458, 317, 543, -9.5, -18, 19, 32.5);
  else {
    c.fillStyle = '#f4c572';
    c.beginPath();
    c.moveTo(-11, 8);
    c.lineTo(-6, 2);
    c.lineTo(-4, -7);
    c.lineTo(4, -7);
    c.lineTo(6, 2);
    c.lineTo(11, 8);
    c.fill();
  }
  c.fillStyle = '#fff0b0';
  for (let i = 0; i < 3; i++) {
    const theta = time * 0.8 + (i * TAU) / 3;
    const sx = Math.cos(theta) * 17;
    const sy = Math.sin(theta) * 15;
    c.fillRect(sx - 1.5, sy, 3.5, 0.8);
    c.fillRect(sx, sy - 1.5, 0.8, 3.5);
  }
  c.restore();
}
