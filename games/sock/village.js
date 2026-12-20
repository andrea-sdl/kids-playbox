// The comic plates use the same world coordinates as the doors and clues.
// A small contact sheet can paint all four locations while their ink masters load.
const pictures = new Map();
const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const previews = { village: [0, 0], dragon: [240, 0], owl: [0, 160], mermaid: [240, 160] };

function requestPicture(name, priority = 'auto') {
  if (pictures.has(name)) return pictures.get(name);
  const image = new Image();
  image.decoding = 'async';
  image.fetchPriority = priority;
  image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
  pictures.set(name, image);
  return image;
}

if (typeof Image === 'function') {
  requestPicture('scout', 'high');
  requestPicture('cast', 'high');
}

export function prepareOpeningArt() {
  return Promise.allSettled([requestPicture('scout', 'high'), requestPicture('cast', 'high')].map(image => image.decode()));
}

function ready(image) {
  return image.complete && image.naturalWidth > 0;
}

function backdrop(ctx, name, width, height, view) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  const picture = requestPicture(name, 'high');
  if (ready(picture)) {
    if (view) {
      // On a phone only part of the village or room is on screen.
      const sx = picture.naturalWidth / width, sy = picture.naturalHeight / height;
      const x = Math.max(0, view.x), y = Math.max(0, view.y);
      const w = Math.min(width, view.x + view.width) - x, h = Math.min(height, view.y + view.height) - y;
      if (w > 0 && h > 0) ctx.drawImage(picture, x * sx, y * sy, w * sx, h * sy, x, y, w, h);
    } else ctx.drawImage(picture, 0, 0, width, height);
    return;
  }
  const sheet = requestPicture('scout');
  if (ready(sheet)) {
    const [x, y] = previews[name];
    ctx.drawImage(sheet, x, y, 240, 160, 0, 0, width, height);
    return;
  }
  ctx.fillStyle = '#d8b783';
  ctx.fillRect(0, 0, width, height);
}

function light(ctx, x, y, radius, color, strength) {
  ctx.save();
  ctx.globalAlpha *= strength;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(255,215,146,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

function mote(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function butterfly(ctx, x, y, time, size, colors) {
  ctx.save();
  ctx.translate(x + 13 * Math.sin(time * 0.71), y + 6 * Math.sin(time * 1.53));
  ctx.rotate(-0.25 + 0.24 * Math.sin(time));
  ctx.scale(size, size);
  const wing = 0.28 + 0.72 * Math.abs(Math.sin(time * 10));
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(wing * side, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0.8);
    ctx.bezierCurveTo(-0.3, -2.6, 3.2, -7, 5, -5.3);
    ctx.bezierCurveTo(6, -3.4, 3.8, -1.5, 2.4, -0.4);
    ctx.bezierCurveTo(5, -0.8, 4.3, 3.6, 2, 3.1);
    ctx.closePath();
    ctx.fillStyle = colors[0];
    ctx.fill();
    ctx.strokeStyle = '#523546';
    ctx.lineWidth = 0.58;
    ctx.stroke();
    ctx.strokeStyle = colors[1];
    ctx.beginPath();
    ctx.moveTo(0.7, -0.1);
    ctx.quadraticCurveTo(3.3, -2, 4.4, -4.7);
    ctx.stroke();
    mote(ctx, 3, -2.2, 0.55, '#fff3ba');
    ctx.restore();
  }
  ctx.fillStyle = '#523546';
  ctx.fillRect(-0.4, -1.4, 0.8, 4.2);
  ctx.restore();
}

function villageAir(ctx, t, view) {
  const visible = (x, y, margin) => !view || (x + margin >= view.x && x - margin <= view.x + view.width
    && y + margin >= view.y && y - margin <= view.y + view.height);
  const warmth = 0.18 + 0.065 * Math.sin(t * 1.8);
  for (const [x, y] of [
    [255, 170],
    [440, 174],
    [519, 174],
    [706, 176],
  ]) {
    if (visible(x, y, 14)) light(ctx, x, y, 14, '#ffe6ad', warmth);
  }
  if (visible(145, 333, 22)) butterfly(ctx, 145, 333, t, 0.85, ['#efae5e', '#9c6945']);
  if (visible(622, 323, 22)) butterfly(ctx, 622, 323, t + 3, 0.7, ['#a4b8db', '#675783']);
  if (visible(872, 372, 22)) butterfly(ctx, 872, 372, t + 8, 0.75, ['#efae5e', '#9c6945']);
  // Loose petals move across the square in the same breeze as the butterflies.
  for (let i = 0; i < 9; i++) {
    const phase = ((t * 6 + i * 113) % 1060) - 30;
    const wave = t * 0.8 + i * 2;
    const y = 247 + i * 24 + Math.sin(wave) * 9;
    if (!visible(phase, y, 4)) continue;
    ctx.save();
    ctx.translate(phase, y);
    ctx.rotate(wave);
    ctx.scale(0.45 + Math.abs(Math.cos(wave)) * 0.55, 1);
    ctx.fillStyle = i % 2 ? '#eea6a0' : '#f2d89e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.6, 1.05, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function firelight(ctx, t) {
  const pulse = 0.38 + 0.1 * Math.sin(t * 5) + 0.065 * Math.sin(t * 9.7);
  light(ctx, 60, 75, 43, '#ffb657', pulse);
  for (let i = 0; i < 7; i++) {
    const age = (t * 0.32 + i / 7) % 1;
    const x = 56 + Math.sin(i * 2.2 + age * 5) * 6 + age * 6;
    ctx.globalAlpha = (1 - age) * 0.85;
    mote(ctx, x, 72 - age * 31, 0.75, '#fff0af');
  }
  ctx.globalAlpha = 1;
}

function moonlight(ctx, t) {
  light(ctx, 144, 28, 29, '#d1e2ff', 0.28 + 0.045 * Math.sin(t));
  butterfly(ctx, 116, 77, t * 0.75, 0.55, ['#e7d8ac', '#ab967d']);
}

function seaLight(ctx, t) {
  light(ctx, 229, 30, 34, '#cefbef', 0.23 + 0.08 * Math.sin(t * 0.7));
  ctx.lineWidth = 0.75;
  for (let i = 0; i < 5; i++) {
    const phase = t * 0.63 + i * 1.4;
    ctx.strokeStyle = 'rgba(221,255,234,' + (0.08 + 0.055 * Math.sin(phase)) + ')';
    ctx.beginPath();
    ctx.moveTo(146 + i * 32, 127 + Math.sin(phase) * 7);
    ctx.bezierCurveTo(159 + i * 32, 120, 166 + i * 32, 146, 181 + i * 32, 134 + Math.cos(phase) * 4);
    ctx.stroke();
  }
}

const roomLight = { dragon: firelight, owl: moonlight, mermaid: seaLight };

export function drawVillage(ctx, timeMs = performance.now(), view) {
  ctx.save();
  backdrop(ctx, 'village', 960, 640, view);
  if (!motion?.matches) villageAir(ctx, timeMs / 1000, view);
  ctx.restore();
}

export function drawRoom(ctx, houseId, timeMs = performance.now(), view) {
  ctx.save();
  backdrop(ctx, houseId, 440, 320, view);
  if (!motion?.matches) roomLight[houseId](ctx, timeMs / 1000);
  ctx.restore();
}

// Each rectangle includes the fine ink fringe. Anchor is the foot position
// measured across the cutout, so scarves and waving wings can extend freely.
const cast = {
  down: [73, 2, 305, 507, 0.625],
  up: [629, 6, 327, 501, 0.38],
  right: [1115, 3, 253, 504, 0.67],
  dragon: [7, 521, 493, 490, 0.49],
  owl: [542, 523, 397, 487, 0.5],
  mermaid: [1030, 517, 493, 491, 0.45],
};
const strides = {
  down: [
    [76, 4, 329, 494, 0.59],
    [76, 512, 337, 501, 0.57],
  ],
  up: [
    [617, 8, 328, 494, 0.44],
    [615, 515, 332, 497, 0.44],
  ],
  right: [
    [1061, 6, 412, 494, 0.48],
    [1071, 512, 332, 501, 0.59],
  ],
};
const gestures = {
  dragon: [
    [43, 13, 410, 454, 0.48],
    [10, 519, 448, 454, 0.49],
  ],
  owl: [
    [547, 4, 349, 466, 0.5],
    [484, 516, 502, 462, 0.35],
  ],
  mermaid: [
    [1016, 13, 493, 459, 0.44],
    [1007, 515, 519, 457, 0.45],
  ],
};

function figure(ctx, image, frame, height) {
  const [sx, sy, sw, sh, anchor] = frame;
  const width = (sw / sh) * height;
  ctx.drawImage(image, sx, sy, sw, sh, -width * anchor, -height, width, height);
}

function groundShadow(ctx, width) {
  ctx.save();
  ctx.scale(1, 0.27);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, width);
  shadow.addColorStop(0, 'rgba(63,38,44,.53)');
  shadow.addColorStop(0.58, 'rgba(63,38,44,.28)');
  shadow.addColorStop(1, 'rgba(63,38,44,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-width, -width, width * 2, width * 2);
  ctx.restore();
}

export function drawDetective(ctx, x, y, facing, time, walking) {
  const faces = requestPicture('cast');
  if (!ready(faces)) return;
  let direction = facing;
  if (direction === 'left') direction = 'right';
  const walk = walking && !motion?.matches ? requestPicture('walk') : null;
  const moving = walk && ready(walk);
  const phase = (time / 138) % 4;
  let sheet = faces;
  let frame = cast[direction];
  let lift = 0;
  if (moving) {
    lift = Math.abs(Math.sin((phase * Math.PI) / 2)) * 0.9;
    if (phase < 1 || (phase >= 2 && phase < 3)) {
      sheet = walk;
      frame = strides[direction][Math.floor(phase / 2)];
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  groundShadow(ctx, 12);
  if (facing === 'left') ctx.scale(-1, 1);
  ctx.translate(0, -lift);
  const breath = motion?.matches ? 0 : 0.18 * Math.sin(time / 650);
  figure(ctx, sheet, frame, 51 + breath);
  ctx.restore();
}

export function drawResident(ctx, x, y, houseId, time) {
  const faces = requestPicture('cast');
  if (!ready(faces)) {
    // Dialog portraits paint once, while a gameplay canvas repaints every frame.
    if (ctx.canvas.classList?.contains('dialog-art')) {
      faces.addEventListener('load', () => drawResident(ctx, x, y, houseId, time), { once: true });
    }
    return;
  }
  const length = { dragon: 8, owl: 10, mermaid: 9 }[houseId];
  const phase = (time / 1000 + 1) % length;
  const actions = !motion?.matches && phase > length - 3 ? requestPicture('gestures', 'low') : null;
  let frame = cast[houseId];
  let sheet = faces;
  if (actions && ready(actions) && phase > length - 2) {
    sheet = actions;
    frame = gestures[houseId][Number(phase > length - 1)];
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  groundShadow(ctx, 19);
  const breath = motion?.matches ? 0 : 0.36 * Math.sin(time / 640);
  figure(ctx, sheet, frame, 55 + breath);
  ctx.restore();
}


// Keep the clue, resident and exit in the same vertical view on wide
// touchscreens. Center the room between the controls when it is narrower
// than the camera instead of cropping away the top or bottom of the art.
export function followDetective(view, hero, indoors, wideTouch) {
  const worldWidth = indoors ? 440 : 960, worldHeight = indoors ? 320 : 640;
  const cover = Math.max(view.width / worldWidth, view.height / worldHeight, indoors ? 0 : 1);
  const zoom = indoors && wideTouch ? Math.min(cover, view.height / 256) : cover;
  const width = view.width / zoom, height = view.height / zoom;
  const pan = (offset, world, extent) => Math.round(extent >= world
    ? (world - extent) / 2 : Math.max(0, Math.min(offset, world - extent)));
  return { zoom, crop: {
    x: pan(hero.x - width / 2, worldWidth, width),
    y: pan(indoors && wideTouch ? (worldHeight - height) / 2 : hero.y - height * 0.64, worldHeight, height),
    width, height,
  } };
}
