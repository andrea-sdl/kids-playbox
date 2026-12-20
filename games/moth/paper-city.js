import { gasFlame, lightTime } from './night-lights.js';
import { lanternArt, lanternPose, lanternSparks } from './lantern.js';
import { cameraClearance, flightWorld } from './flight.js';

// A small painter's renderer for the flight view on devices without WebGL.
// World geometry stays fixed. Each frame only the camera and fireflies move.
const near = 0.16;
const streets = [-48, -24, 0, 24, 48];
const blocks = [-60, -36, -12, 12, 36, 60];
const walls = [
  ['#56667e', '#3d4d69', '#9b829d'],
  ['#79697f', '#504661', '#aa8494'],
  ['#557678', '#355866', '#7a96a2'],
  ['#7a767f', '#50566a', '#bea39e'],
];
const roofs = ['#414662', '#53506d', '#394d66', '#634f64'];

function random(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function geometry() {
  const houses = [];
  const lamps = [];
  const world = flightWorld();
  for (const x of blocks) {
    for (const z of blocks) {
      for (const dx of [-4.6, 4.6]) {
        for (const dz of [-4.6, 4.6]) {
          if (dx > 0 && dz < 0 && Math.abs(x) < 40 && (x + 2 * z + 108) % 72 === 0) continue;
          const id = houses.length;
          houses.push({
            x: x + dx,
            z: z + dz,
            w: 3.1 + random(id) * 0.6,
            d: 3.3 + random(id + 42) * 0.5,
            h: 5.1 + random(id + 291) * 6.8,
            peak: 1.9 + random(id + 9) * 2,
            color: walls[id % 4],
            roof: roofs[(id * 3) % 4],
            seed: id,
          });
        }
      }
      lamps.push([x - 9.2, z - 9.2], [x + 9.2, z + 9.2]);
    }
  }
  for (const [x, z, h] of [[-12, -62, 24.3], [59, -35, 22.3], [-61, 34, 19.3]])
    houses.push({ x, z, w: 2.1, d: 2.1, h, peak: 4.1, color: walls[1], roof: roofs[2], seed: houses.length });
  for (const { x, z, w, d, h, peak, seed } of houses) {
    // Paper rooftops have the ridge along Z; rotate their collision profile.
    world.add(x, z, d, w, h, { yaw: Math.PI / 2, rise: peak });
    if (seed % 3 === 1) world.add(x - 0.8, z + d * 0.42 + 0.23, 0.24, 0.23, h + peak + 1,
      { bottom: h + peak * 0.7 });
  }
  for (const [x, z] of lamps) world.add(x, z, 0.22, 0.22, 4.45);
  return { houses, lamps, world };
}

// Camera-space y points up. Clip polygons that cross the eye plane so
// façades and sidewalks pass smoothly out of view during close turns.
function cameraFor(state, width, height, world) {
  const sin = Math.sin(state.yaw);
  const cos = Math.cos(state.yaw);
  const high = Math.min(1, Math.max(0, (state.y - 7) / 17));
  const distance = 4.7 + high * 0.65, rise = 1.65 + high * 0.5;
  const t = cameraClearance(world, state, -sin * distance, rise, cos * distance);
  const x = state.x - sin * distance * t;
  const z = state.z + cos * distance * t;
  const y = state.y + rise * t;
  const focal = Math.min(height * 0.98, width * 1.18);
  const centerY = height * 0.46;
  const pitch = high * 0.25, cp = Math.cos(pitch), sp = Math.sin(pitch);
  function view(point) {
    const dx = point[0] - x;
    const dz = point[2] - z;
    const depth = dx * sin - dz * cos;
    const up = point[1] - y;
    return [dx * cos + dz * sin, up * cp + depth * sp, depth * cp - up * sp];
  }
  function project(v) {
    return [width * 0.5 + (focal * v[0]) / v[2], centerY - (focal * v[1]) / v[2]];
  }
  function screen(point) {
    const v = view(point);
    if (v[2] <= near) return null;
    return project(v);
  }
  return { x, y, z, view, project, screen, focal, horizon: centerY - focal * Math.tan(pitch) };
}

function clip(points) {
  const result = [];
  let previous = points[points.length - 1];
  for (const current of points) {
    if (current[2] > near !== previous[2] > near) {
      const t = (near - previous[2]) / (current[2] - previous[2]);
      result.push([
        previous[0] + (current[0] - previous[0]) * t,
        previous[1] + (current[1] - previous[1]) * t,
        near,
      ]);
    }
    if (current[2] > near) result.push(current);
    previous = current;
  }
  return result;
}

function polygon(ctx, camera, points, ink) {
  const visible = clip(points.map(camera.view));
  if (visible.length < 3) return;
  ctx.beginPath();
  visible.forEach((v, i) => {
    const [x, y] = camera.project(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
}

function floorRect(ctx, cam, x, z, w, d, y, fill) {
  polygon(
    ctx,
    cam,
    [
      [x - w, y, z - d],
      [x + w, y, z - d],
      [x + w, y, z + d],
      [x - w, y, z + d],
    ],
    fill,
  );
}

function sky(ctx, w, h, yaw, time, chapter, stars, moon) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  gradient.addColorStop(0, ['#192746', '#222544', '#102e40'][chapter % 3] || '#192746');
  gradient.addColorStop(0.65, '#60567a');
  gradient.addColorStop(1, '#c29592');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  const turn = yaw / (Math.PI * 2);
  for (const star of stars) {
    const x = ((((star[0] - turn) % 1) + 1) % 1) * w;
    ctx.globalAlpha = 0.58 + Math.sin(star[0] * 110 + time) * 0.17;
    ctx.fillStyle = '#ffedcd';
    ctx.fillRect(x, star[1] * h * 0.44, star[2], star[2]);
  }
  ctx.globalAlpha = 1;
  const bearing = Math.atan2(Math.sin(0.37 - yaw), Math.cos(0.37 - yaw));
  if (Math.abs(bearing) > 1.3) return;
  const x = w * 0.5 + Math.tan(bearing) * Math.min(h * 0.98, w * 1.18),
    y = h * 0.15;
  const r = Math.max(9, Math.min(w, h) * 0.049);
  glow(ctx, x, y, r * 2.7, 'rgba(255,230,174,.22)');
  if (moon.complete && moon.naturalWidth) {
    ctx.drawImage(moon, x - r, y - r, r * 2, r * 2);
    return;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffebc1';
  ctx.fill();
}

function glow(ctx, x, y, r, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(255,204,120,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function ground(ctx, cam, width, height) {
  ctx.fillStyle = '#30384c';
  const horizon = Math.max(0, cam.horizon);
  ctx.fillRect(0, horizon, width, height - horizon + 1);
  for (const x of blocks) {
    for (const z of blocks) {
      floorRect(ctx, cam, x, z, 9.85, 9.85, 0.02, '#53556b');
      floorRect(ctx, cam, x, z, 9.65, 9.65, 0.04, '#737184');
    }
  }
  for (const road of streets) {
    for (const cross of blocks) {
      const x = road + 1.65;
      polygon(
        ctx,
        cam,
        [
          [x - 0.46, 0.015, cross - 0.8],
          [x - 0.23, 0.015, cross - 1.8],
          [x + 0.28, 0.015, cross - 1.4],
          [x + 0.43, 0.015, cross + 0.8],
          [x + 0.11, 0.015, cross + 1.95],
          [x - 0.32, 0.015, cross + 1.45],
        ],
        '#59657d',
      );
      floorRect(ctx, cam, x + 0.09, cross + 0.5, 0.06, 0.65, 0.025, '#858699');
      floorRect(ctx, cam, cross, road - 1.6, 1.8, 0.22, 0.015, '#5c687e');
      floorRect(ctx, cam, cross - 0.3, road - 1.6, 0.72, 0.035, 0.025, '#888496');
    }
  }
}

// Mirroring a world point through y=0 also works in the canvas renderer.
// Clip that geometry to the actual canal and scattered pools before the
// street draws its houses in front of them.
function waterMask(cam) {
  const path = new Path2D();
  function patch(outline) {
    const points = clip(outline.map(([x, z]) => cam.view([x, 0.02, z])));
    if (points.length < 3) return;
    points.forEach((v, i) => {
      const [x, y] = cam.project(v);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    });
    path.closePath();
  }
  patch([
    [20, -59],
    [28, -59],
    [28, 59],
    [20, 59],
  ]);
  for (const x of streets)
    for (const z of blocks) {
      patch([
        [x - 1.6, z - 3.1],
        [x - 0.4, z - 4.1],
        [x + 0.6, z - 2.7],
        [x + 1.35, z + 1.7],
        [x + 0.88, z + 4.4],
        [x - 0.33, z + 3.1],
        [x - 1.6, z + 1.9],
      ]);
      patch([
        [z - 3, x + 1.2],
        [z - 1.4, x + 0.65],
        [z + 2.6, x + 0.89],
        [z + 3.1, x + 1.54],
        [z + 1, x + 2],
        [z - 2.5, x + 1.9],
      ]);
    }
  return path;
}

// Paint the inverted city once, then sample it in narrow bands inside the
// actual water footprints. Every reflected light uses its source's world point.
function paintedReflections(ctx, cam, state, width, height, city, moon, lantern, buffer, stars) {
  const scale = Math.min(1, 960 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  if (buffer.canvas.width !== w || buffer.canvas.height !== h) {
    buffer.canvas.width = w;
    buffer.canvas.height = h;
  }
  buffer.setTransform(w / width, 0, 0, h / height, 0, 0);
  buffer.clearRect(0, 0, width, height);
  buffer.save();
  buffer.translate(0, cam.horizon * 2);
  buffer.scale(1, -1);
  sky(buffer, width, height, state.yaw, state.time, state.level, stars, moon);
  buffer.restore();
  const mirror = { ...cam, view: ([x, y, z]) => cam.view([x, -y, z]) };
  const faces = [];
  for (const house of city.houses) {
    const depth = cam.view([house.x, 0, house.z])[2];
    if (depth > 0 && depth < 60) houseFaces(mirror, house, faces, width);
  }
  for (const [x, z] of city.lamps) {
    const v = mirror.view([x, 3.8, z]);
    if (v[2] <= near || v[2] > 70) continue;
    const [u, y] = cam.project(v);
    const size = cam.focal / v[2];
    faces.push({
      depth: v[2],
      paint(c) {
        const flame = gasFlame(lightTime(state.time), x, z);
        glow(c, u, y, Math.max(1, size * 0.82), 'rgba(255,184,95,' + 0.34 * flame + ')');
        c.fillStyle = '#ffdc95';
        c.fillRect(u - size * 0.11, y - size * 0.19, size * 0.22, size * 0.38);
      },
    });
  }
  const flower = lanternPose(state.target, state.time);
  const v = mirror.view([flower.x, flower.y, flower.z]);
  if (!state.finished && v[2] > near && lantern.naturalWidth) {
    const size = (cam.focal * flower.width) / v[2],
      [u, y] = cam.project(v);
    faces.push({
      depth: v[2],
      paint(c) {
        c.save();
        c.translate(u, y);
        c.scale(1, -1);
        c.rotate(-flower.tilt);
        c.drawImage(lantern, -size / 2, -size * 0.75, size, size * 1.5);
        c.restore();
      },
    });
  }
  faces.sort((a, b) => b.depth - a.depth);
  for (const face of faces) face.paint(buffer);

  floorRect(ctx, cam, 24, 0, 4, 59, 0.015, '#132b35');
  ctx.save();
  ctx.clip(waterMask(cam));
  const horizon = Math.max(0, cam.horizon);
  const band = Math.max(2, Math.round(height / 155));
  for (let y = Math.floor(horizon); y < height; y += band) {
    const fraction = (y - horizon) / (height - horizon);
    const shift =
      fraction *
      Math.min(3, width * 0.004) *
      (Math.sin(y * 0.13 + state.time * 1.6) + 0.43 * Math.sin(y * 0.31 - state.time * 1.2));
    ctx.globalAlpha = 0.66 - 0.34 * fraction;
    ctx.drawImage(buffer.canvas, 0, (y * h) / height, w, (band * h) / height, shift, y, width, band + 0.15);
  }
  ctx.restore();
  for (const z of streets) floorRect(ctx, cam, 24, z, 4.2, 2.15, 0.12, '#586073');
}

function facade(ctx, cam, house, a, b, ink, index, depth) {
  const at = (u, y) => [a[0] + (b[0] - a[0]) * u, y, a[1] + (b[1] - a[1]) * u];
  const rect = (u, v, du, dv, color) =>
    polygon(ctx, cam, [at(u, v), at(u + du, v), at(u + du, v + dv), at(u, v + dv)], color);
  rect(0, 0, 1, house.h, ink);
  rect(0, house.h - 0.3, 1, 0.26, house.color[2]);
  // Distant blocks still read as lit houses, without projecting their
  // window frames and door trim one polygon at a time.
  if (depth > 48) {
    for (let col = 0; col < 3; col++)
      if (random(house.seed * 32 + index * 13 + col * 3) > 0.52)
        rect(0.11 + col * 0.3, house.h * 0.54, 0.14, 1.1, '#af998d');
    return;
  }
  rect(0, 0, 1, 0.26, house.color[1]);
  rect(0.355, 0, 0.235, 2.4, '#334254');
  rect(0.375, 0.07, 0.19, 2.15, '#59606b');
  rect(0.4, 1.3, 0.14, 0.67, '#9b9088');
  if (depth < 35) rect(0.52, 0.96, 0.014, 0.1, '#e6c286');
  const rows = Math.max(1, Math.floor((house.h - 0.5) / 2.35));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 3; col++) {
      if (row === 0 && col === 1) continue;
      const u = 0.11 + col * 0.3,
        y = 1 + row * 2.35;
      const lit = random(house.seed * 32 + index * 13 + row * 3 + col);
      rect(u, y, 0.14, 1.22, lit > 0.52 ? '#ebbf92' : '#303e56');
      if (depth < 41) {
        rect(u - 0.025, y - 0.07, 0.19, 0.085, house.color[2]);
        rect(u - 0.018, y + 1.21, 0.175, 0.1, house.color[1]);
      }
      if (depth < 29 && lit > 0.52) {
        rect(u + 0.065, y, 0.013, 1.22, ink);
        rect(u, y + 0.64, 0.14, 0.08, ink);
      }
    }
  }
}

function houseFaces(cam, house, queue, width) {
  const center = cam.view([house.x, 0, house.z]);
  if (
    center[2] < -5 ||
    center[2] > 115 ||
    Math.abs(center[0]) * cam.focal > width * 0.54 * (center[2] + 8) + cam.focal * 7
  )
    return;
  const { x, z, w, d, h, peak, color, roof } = house;
  const corners = [
    [x - w, z - d],
    [x + w, z - d],
    [x + w, z + d],
    [x - w, z + d],
  ];
  const visible = [cam.z < z - d, cam.x > x + w, cam.z > z + d, cam.x < x - w];
  for (let i = 0; i < 4; i++) {
    if (!visible[i]) continue;
    const a = corners[i],
      b = corners[(i + 1) % 4];
    const faceDepth = cam.view([(a[0] + b[0]) / 2, h * 0.5, (a[1] + b[1]) / 2])[2];
    queue.push({
      depth: faceDepth,
      paint: (ctx) => facade(ctx, cam, house, a, b, color[i % 2], i, faceDepth),
    });
  }
  const ridge = [
    [x, h + peak, z - d],
    [x, h + peak, z + d],
  ];
  const eaves = corners.map(([xx, zz]) => [xx, h, zz]);
  const faces = [];
  if (visible[0]) faces.push([[eaves[0], eaves[1], ridge[0]], color[0]]);
  if (visible[2]) faces.push([[eaves[2], eaves[3], ridge[1]], color[0]]);
  if (cam.y + (cam.x - x) * peak / w > h + peak)
    faces.push([[eaves[1], eaves[2], ridge[1], ridge[0]], roof]);
  if (cam.y - (cam.x - x) * peak / w > h + peak)
    faces.push([[eaves[0], eaves[3], ridge[1], ridge[0]], '#71627b']);
  if (house.seed % 3 === 1) {
    const xx = x - 0.8,
      zz = z + d * 0.42,
      top = h + peak + 1;
    faces.push(
      [
        [
          [xx - 0.24, h + peak * 0.7, zz],
          [xx + 0.24, h + peak * 0.7, zz],
          [xx + 0.24, top, zz],
          [xx - 0.24, top, zz],
        ],
        color[1],
      ],
      [
        [
          [xx + 0.24, h + peak * 0.7, zz],
          [xx + 0.24, h + peak * 0.7, zz + 0.46],
          [xx + 0.24, top, zz + 0.46],
          [xx + 0.24, top, zz],
        ],
        roof,
      ],
      [
        [
          [xx - 0.24, top, zz],
          [xx + 0.24, top, zz],
          [xx + 0.24, top, zz + 0.46],
          [xx - 0.24, top, zz + 0.46],
        ],
        color[2],
      ],
    );
  }
  for (const [points, ink] of faces) {
    const depth = points.reduce((sum, p) => sum + cam.view(p)[2], 0) / points.length;
    queue.push({ depth, paint: (ctx) => polygon(ctx, cam, points, ink) });
  }
}

function lamp(ctx, cam, x, z, depth, time) {
  const bulb = cam.screen([x, 3.8, z]),
    base = cam.screen([x, 0, z]);
  if (!bulb || !base) return;
  const [u, v] = bulb,
    unit = cam.focal / depth;
  const flame = gasFlame(lightTime(time), x, z);
  glow(ctx, u, v, Math.max(1, unit * 0.85), 'rgba(255,209,139,' + 0.37 * flame + ')');
  ctx.lineWidth = Math.max(0.6, unit * 0.1);
  ctx.strokeStyle = '#233949';
  ctx.beginPath();
  ctx.moveTo(...base);
  ctx.lineTo(u, v);
  ctx.stroke();
  const r = Math.max(0.7, unit * 0.17);
  ctx.fillStyle = '#f9d5a5';
  ctx.fillRect(u - r, v - r, r * 2, r * 2);
  ctx.fillStyle = '#293848';
  ctx.fillRect(u - r * 1.4, v - r * 1.35, r * 2.8, r * 0.52);
}

function queueLantern(queue, cam, state, art) {
  const flower = lanternPose(state.target, state.time);
  const position = cam.view([flower.x, flower.y, flower.z]);
  if (!state.finished && position[2] > near) {
    const [x, y] = cam.project(position);
    const width = (cam.focal * flower.width) / position[2];
    queue.push({
      depth: position[2],
      paint(ctx) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-flower.tilt);
        if (art.complete && art.naturalWidth) {
          ctx.drawImage(art, -width / 2, -width * 0.75, width, width * 1.5);
        } else {
          glow(ctx, 0, 0, width * 0.54, 'rgba(177,239,254,.78)');
          glow(ctx, 0, 0, width * 0.18, '#ffe4a0');
        }
        ctx.restore();
      },
    });
  }
  lanternSparks(state, flower, (x, y, z, size, alpha, index) => {
    const v = cam.view([x, y, z]);
    if (v[2] <= near) return;
    const [u, w] = cam.project(v);
    const radius = Math.max(0.7, (cam.focal * size * 0.5) / v[2]);
    queue.push({
      depth: v[2],
      paint(ctx) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = index % 3 === 0 ? '#99e8ff' : '#ffe5ae';
        ctx.beginPath();
        ctx.ellipse(u, w, radius * 0.7, radius, 0, 0, 2 * Math.PI);
        ctx.fill();
        ctx.restore();
      },
    });
  });
}

function wing(ctx, side, flutter, warmth) {
  ctx.save();
  ctx.scale(side * flutter, 1);
  ctx.fillStyle = '#d5bba4';
  ctx.strokeStyle = '#5b4761';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(1, 3);
  ctx.bezierCurveTo(8, 4, 16, 7, 24, 16);
  ctx.bezierCurveTo(20, 21, 5, 20, 1, 7);
  ctx.fill();
  ctx.stroke();
  const silk = ctx.createLinearGradient(0, 0, 42, -20);
  silk.addColorStop(0, '#a8c9bc');
  silk.addColorStop(
    1,
    `rgb(${Math.round(187 + 65 * warmth)},${Math.round(217 + 7 * warmth)},${Math.round(211 - 47 * warmth)})`,
  );
  ctx.fillStyle = silk;
  ctx.beginPath();
  ctx.moveTo(1, 1);
  ctx.bezierCurveTo(8, -5, 27, -19, 42, -20);
  ctx.bezierCurveTo(42, -10, 28, 5, 20, 9);
  ctx.bezierCurveTo(13, 11, 7, 7, 1, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#937a83';
  ctx.beginPath();
  ctx.moveTo(34, -17);
  ctx.quadraticCurveTo(30, -3, 19, 6);
  ctx.quadraticCurveTo(32, -1, 38, -17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ac978e';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(17, -2, 32, -14);
  ctx.moveTo(14, 0.5);
  ctx.lineTo(26, -2);
  ctx.moveTo(20, -5);
  ctx.lineTo(31, -7);
  ctx.stroke();
  ctx.fillStyle = '#a78079';
  ctx.beginPath();
  ctx.ellipse(20, -5.7, 2.4, 1.7, -0.43, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function moth(ctx, cam, state, width, height, lamps) {
  const at = cam.screen([state.x, state.y, state.z]);
  if (!at) return;
  ctx.save();
  ctx.translate(...at);
  const size = Math.max(0.5, Math.min(1.05, Math.min(width, height) / 360));
  ctx.scale(size, size);
  ctx.rotate(state.bank * 0.52);
  const flutter = (0.68 + 0.27 * Math.sin(lightTime(state.time) * 12)) * (1 - (state.glide ?? 0)) + 0.91 * (state.glide ?? 0);
  let warmth = 0;
  for (const [x, z] of lamps)
    warmth = Math.max(warmth, 1 / (1 + 0.075 * ((state.x - x) ** 2 + (state.z - z) ** 2)));
  if (state.catchLight) warmth += 0.55 * Math.max(0, 1 - (state.time - state.catchLight.time) / 1.15);
  wing(ctx, -1, flutter, Math.min(1, warmth));
  wing(ctx, 1, flutter, Math.min(1, warmth));
  ctx.strokeStyle = '#d9c8b3';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.quadraticCurveTo(-3, -13, -8, -14);
  ctx.moveTo(2, -6);
  ctx.quadraticCurveTo(3, -13, 8, -14);
  ctx.stroke();
  ctx.fillStyle = '#645166';
  ctx.beginPath();
  ctx.ellipse(0, 4, 3.3, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ded1b1';
  ctx.beginPath();
  ctx.ellipse(0, -2, 4.1, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createPaperCity(canvas, budget) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const city = geometry();
  const reflection = document.createElement('canvas').getContext('2d');
  const lantern = new Image();
  lantern.src = lanternArt;
  const moon = new Image();
  moon.src = new URL('./art/lunar-disc.webp', import.meta.url).href;
  const stars = Array.from({ length: 95 }, (_, i) => [
    random(i + 1),
    random(i + 201),
    0.5 + random(i + 407) * 1.25,
  ]);
  function draw(state) {
    const width = Math.max(1, canvas.clientWidth),
      height = Math.max(1, canvas.clientHeight);
    budget?.update(width, height);
    const scale = Math.min(1.5, budget?.ratio ?? (globalThis.devicePixelRatio || 1));
    const pixelsWide = Math.round(width * scale),
      pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const cam = cameraFor(state, width, height, city.world);
    sky(ctx, width, height, state.yaw, state.time, state.level, stars, moon);
    ground(ctx, cam, width, height);
    paintedReflections(ctx, cam, state, width, height, city, moon, lantern, reflection, stars);
    const queue = [];
    for (const house of city.houses) houseFaces(cam, house, queue, width);
    for (const [x, z] of city.lamps) {
      const depth = cam.view([x, 0, z])[2];
      if (depth > near && depth < 83)
        queue.push({ depth, paint: (c) => lamp(c, cam, x, z, depth, state.time) });
    }
    queueLantern(queue, cam, state, lantern);
    queue.sort((a, b) => b.depth - a.depth);
    for (const item of queue) item.paint(ctx);
    moth(ctx, cam, state, width, height, city.lamps);
  }
  return { draw, world: city.world };
}
