// The surviving outer walls, slab edges and debris share the same bay
// dimensions. Real window holes expose the rooms through the broken shell.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

function facade(length, bayCount, story, levels, industrial, rng) {
  const shape = new THREE.Shape();
  const gap = length / bayCount;
  shape.moveTo(-length / 2, 0);
  shape.lineTo(length / 2, 0);
  for (let bay = bayCount - 1; bay >= 0; bay -= 1) {
    const right = -length / 2 + gap * (bay + 1);
    const top = levels[bay] * story;
    shape.lineTo(right, top + 0.19);
    shape.lineTo(right - gap * 0.19, top + 0.38 + rng() * 0.38);
    shape.lineTo(right - gap * 0.41, top + 0.22);
    shape.lineTo(right - gap * 0.56, top + 0.27);
    shape.lineTo(right - gap * 0.76, top + 0.05);
    shape.lineTo(right - gap, top + 0.12);
    for (let floor = 0; floor < levels[bay]; floor += 1) {
      const door = floor === 0 && bay === 1;
      const sill = floor * story + (door ? 0.05 : 0.80);
      const head = (floor + 1) * story - (industrial ? 0.48 : 0.64);
      const inset = gap * (industrial ? 0.13 : 0.22);
      const left = right - gap + inset, edge = right - inset;
      const opening = new THREE.Path();
      opening.moveTo(left, sill);
      opening.lineTo(left, head);
      opening.lineTo(edge - 0.22, head);
      opening.lineTo(edge, head - (floor === levels[bay] - 1 ? 0.27 : 0.03));
      opening.lineTo(edge, sill);
      opening.closePath();
      shape.holes.push(opening);
    }
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false, curveSegments: 1 });
}

// A corner drops away along a jagged fracture, with the remaining plate
// deep enough to reach the rear facade. The top gets the same outline.
function fracturedPlate(length, depth, brokenAt, damageSide, thickness) {
  const shape = new THREE.Shape();
  const edge = length / 2;
  const outline = [[-edge, -depth / 2], [edge, -depth / 2],
    [edge, -depth * 0.23], [edge - brokenAt * 0.40, -depth * 0.18],
    [edge - brokenAt * 0.36, -depth * 0.03], [edge - brokenAt * 0.60, depth * 0.07],
    [edge - brokenAt * 0.70, depth * 0.17], [edge - brokenAt * 0.68, depth * 0.26],
    [edge - brokenAt, depth / 2], [-edge, depth / 2]];
  const points = outline.map(([x, z]) => new THREE.Vector2(x * damageSide, -z));
  shape.setFromPoints(points);
  shape.closePath();
  const plate = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  plate.rotateX(-Math.PI / 2);
  return plate;
}

export function ruinBuilder({ masonry, walls, plain }, box, place, facadeUv) {
  const rng = random(625);
  return function ruin(x, y, z, yaw, snowy) {
    const industrial = rng() < 0.35;
    const stories = industrial ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 5);
    const story = industrial ? 4.65 : 3.28;
    const width = 12 + rng() * 10, depth = 11 + rng() * 10;
    const damageSide = rng() < 0.5 ? -1 : 1;
    const concrete = snowy ? '#bcbfc0' : '#cbbba8';
    const clay = ['#d1b3a5', '#b7b2a7', '#cfb99f', '#b8a69e'][Math.floor(rng() * 4)];
    const frost = '#d6dfe3';
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    function pose(lx, ly, lz, localYaw = 0, w = 1, h = 1, d = 1, tilt = 0, roll = 0) {
      return place(x + lx * cos + lz * sin, y + ly - 0.36, z - lx * sin + lz * cos,
        yaw + localYaw, w, h, d, tilt, roll);
    }
    function slab(lx, ly, lz, w, h, d, tint, tilt = 0, roll = 0) {
      walls.add(box, pose(lx, ly, lz, 0, w, h, d, tilt, roll), tint, { uv: facadeUv(w, h, d, 4.5, 0) });
    }
    function detail(lx, ly, lz, w, h, d, tint, localYaw = 0) {
      plain.add(box, pose(lx, ly, lz, localYaw, w, h, d), tint, { shade: true });
    }
    // A diagonal collapse takes the exposed corner first. The floor
    // plates retreat with it, leaving the lift shaft and one tall return.
    for (let floor = 0; floor <= stories; floor += 1) {
      const t = floor / stories;
      const loss = width * Math.max(0, t - 0.20) * 0.89;
      const w = width - loss, up = floor * story;
      const bx = -damageSide * loss / 2;
      if (floor === 0) {
        slab(bx, up, 0, w, 0.25, depth, concrete);
        continue;
      }
      const fracture = w * (0.17 + 0.50 * t);
      const plate = fracturedPlate(w, depth, fracture, damageSide, 0.25);
      walls.add(plate, pose(bx, up, 0), concrete, { uv: (i, u, v) => [u / 4.5, v / 4.5] });
      if (snowy && floor === stories) {
        plain.add(plate, pose(bx, up + 0.24, 0, 0, 0.99, 0.38, 0.99), frost, { shade: true });
      }
      for (const [offset, bz] of [[0.10, -0.37], [0.85, 0.26]]) {
        const pier = bx + damageSide * (w * 0.47 - fracture * offset);
        slab(pier, up - story + 0.25, depth * bz, 0.55, story - 0.25, 0.59, concrete);
      }
      plate.dispose();
    }
    const shaftX = -damageSide * width * 0.29;
    slab(shaftX, 0, -depth * 0.21, width * 0.28, story * stories + 0.75, depth * 0.36, concrete);
    if (snowy) detail(shaftX, story * stories + 0.75, -depth * 0.21, width * 0.29, 0.15, depth * 0.37, frost);
    // Axis along each street elevation. Rotate 90 degrees for the return walls.
    for (const [cx, cz, angle, length] of [
      [0, depth / 2, 0, width], [0, -depth / 2, Math.PI, width],
      [width / 2, 0, Math.PI / 2, depth], [-width / 2, 0, -Math.PI / 2, depth],
    ]) {
      const bays = Math.max(2, Math.round(length / (industrial ? 4.7 : 3.7)));
      const gap = length / bays, alongX = Math.cos(angle), alongZ = -Math.sin(angle);
      const levels = [];
      for (let bay = 0; bay < bays; bay += 1) {
        const offset = (bay + 0.5) * gap - length / 2;
        const bx = cx + alongX * offset, bz = cz + alongZ * offset;
        const damage = Math.max(0, damageSide * bx / width + 0.34 + 0.31 * bz / depth);
        const intact = Math.max(1, stories - Math.round(damage * (stories - 1) + rng() * 0.9));
        levels.push(intact);
        const top = intact * story;
        if (snowy && rng() < 0.70) {
          detail(bx, top + 0.27, bz, gap * (0.50 + rng() * 0.31), 0.12, 0.50, frost, angle);
        }
        // Corroded mullions survive in some industrial sashes. Lintels and
        // patches of snow catch the light even from across the street.
        const nx = Math.sin(angle), nz = Math.cos(angle);
        for (let floor = 0; floor < intact; floor += 1) {
          const wallX = bx + nx * 0.43, wallZ = bz + nz * 0.43;
          const sill = floor * story + 0.79;
          if (snowy && (floor || bay !== 1) && rng() < 0.43) {
            detail(wallX, sill, wallZ, gap * 0.61, 0.10, 0.29, frost, angle);
          }
          if (industrial && rng() < 0.55) {
            detail(bx, sill + 0.05, bz, 0.07, story - 1.36, 0.08, '#484f4e', angle);
            detail(bx, sill + story * 0.36, bz, gap * 0.74, 0.06, 0.08, '#525955', angle);
          }
        }
      }
      const shell = facade(length, bays, story, levels, industrial, rng);
      masonry.add(shell, pose(cx, 0, cz, angle), clay, { uv: (i, u, v) => [u / 4.2, v / 4.2] });
      shell.dispose();
    }
    if (industrial && rng() < 0.65) {
      const chimney = stories * story + 3 + rng() * 4;
      const cx = width * 0.26, cz = -depth * 0.31;
      masonry.add(box, pose(cx, 0, cz, 0, 1.48, chimney, 1.48), clay, { uv: facadeUv(1.48, chimney, 1.48, 4.2, 0) });
      detail(cx, chimney - 0.30, cz, 1.67, 0.22, 1.67, '#77695e');
      detail(cx, chimney, cz, 1.16, 0.035, 1.16, '#333c40');
    }
    // Fallen concrete and broken beams remain within the building plot.
    for (let i = 0; i < 10; i += 1) {
      const bx = damageSide * width * (0.21 + 0.35 * rng()), bz = (rng() - 0.5) * depth * 1.08;
      const loose = 0.50 + rng() * 2.2;
      const up = i < 3 ? story + 0.29 : 0.12;
      slab(bx, up, bz, loose, 0.29 + rng() * 0.35, loose * 0.58, concrete, rng() * 0.46, rng() * 0.54);
      if (snowy && i % 2 === 0) detail(bx, up + 0.46, bz, loose * 0.66, 0.14, loose * 0.47, frost);
    }
  };
}
