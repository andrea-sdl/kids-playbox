// The bushes in a tea field are pruned into long, rounded harvesting tables.
// Trace each table along an elevation contour of the actual rendered bank.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

const plots = [
  { start: 185, end: 224, inside: 4.7, outside: 25.8, seed: 701 },
  { start: 386, end: 428, inside: 5.2, outside: 27.1, seed: 289 },
];
const contourInterval = 0.96;

function fieldEdges(plot, z) {
  const phase = (z - plot.start) / (plot.end - plot.start);
  const clip = Math.max(0, 1 - 4.4 * Math.min(phase, 1 - phase));
  return [plot.inside + clip * 2.1, plot.outside - clip * 4 - 0.9 * Math.sin(phase * 4)];
}

export function teaPlotContains(hill, halfWidth, x, z, margin = 0) {
  const offset = x - hill.center(z) - halfWidth;
  return plots.some((plot) => {
    if (z < plot.start - margin || z > plot.end + margin) return false;
    const [inner, outer] = fieldEdges(plot, THREE.MathUtils.clamp(z, plot.start, plot.end));
    return offset >= inner - margin && offset <= outer + margin;
  });
}

function laneZ(plot, out) {
  return plot.start + (plot.end - plot.start) * 0.46 + out * 0.12 + Math.sin(out * 0.19) * 0.55;
}

function buffers() {
  return { positions: [], colors: [], uvs: [], indices: [] };
}

function vertex(buffer, x, y, z, color, u, v) {
  buffer.positions.push(x, y, z);
  buffer.colors.push(color.r, color.g, color.b);
  buffer.uvs.push(u, v);
}

function surface(buffer, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buffer.positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buffer.colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uvs, 2));
  geo.setIndex(buffer.indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Draw the mature leaves beneath the spring shoots. Overlapping the tile
// edges on all four sides keeps the foliage continuous around a curved row.
function leafTexture(sprigs) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#45663a';
  ctx.fillRect(0, 0, 512, 512);
  const rand = random(917), image = sprigs?.image;
  if (image) {
    // Layer full branches so leaves emerge from coherent shadow pockets.
    // Neighbouring copies of each shoot wrap over all four tile borders.
    const half = image.width / 2;
    for (let i = 0; i < 245; i += 1) {
      const px = rand() * 512, py = rand() * 512, yaw = rand() * Math.PI * 2;
      const w = 115 + 75 * rand(), h = w * (0.63 + 0.31 * rand());
      const cell = Math.floor(rand() * 4);
      for (const ox of [0, px < 200 ? 512 : -512]) {
        for (const oy of [0, py < 200 ? 512 : -512]) {
          ctx.setTransform(Math.cos(yaw), Math.sin(yaw), -Math.sin(yaw), Math.cos(yaw), px + ox, py + oy);
          ctx.drawImage(image, (cell % 2) * half, Math.floor(cell / 2) * half, half, half, -w / 2, -h / 2, w, h);
        }
      }
    }
  }
  ctx.resetTransform();
  // Broad areas of interior shade remain legible as the leaves mip down.
  for (let i = 0; i < 33; i += 1) {
    const x = rand() * 512, y = rand() * 512, r = 16 + 54 * rand();
    for (const ox of [0, x < 128 ? 512 : -512]) {
      for (const oy of [0, y < 128 ? 512 : -512]) {
        const d = ctx.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);
        d.addColorStop(0, i % 3 ? 'rgba(25,49,26,.36)' : 'rgba(158,174,88,.43)');
        d.addColorStop(1, 'rgba(70,89,50,0)');
        ctx.fillStyle = d;
        ctx.fillRect(x+ox-r,y+oy-r,2*r,2*r);
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function seedbed(plot, hill, halfWidth, terrain, earth) {
  const ground = buffers(),
    color = new THREE.Color();
  const cols = 40,
    rows = 2 * (plot.end - plot.start);
  for (let r = 0; r <= rows; r += 1) {
    const z = plot.start + r * 0.5;
    const [inside, outside] = fieldEdges(plot, z);
    for (let c = 0; c <= cols; c += 1) {
      const out = THREE.MathUtils.lerp(inside - 0.8, outside + 0.8, c / cols);
      const x = hill.center(z) + halfWidth + out;
      const y = terrain(x, z);
      const lane = 1 - THREE.MathUtils.smoothstep(Math.abs(z - laneZ(plot, out)), 0.63, 1.14);
      const level = y / contourInterval;
      const aisle = Math.min(1, 2.6 * Math.abs(level - Math.round(level)));
      color.setRGB(0.32 + 0.28 * aisle + 0.17 * lane, 0.205 + 0.21 * aisle + 0.18 * lane, 0.108 + 0.12 * aisle + 0.14 * lane);
      color.multiplyScalar(0.94 + 0.09 * Math.cos(0.68 * x + z * 0.8) + 0.035 * Math.sin(8 * y));
      vertex(ground, x, y + 0.018, z, color, x * 0.32, z * 0.32);
      if (c && r) {
        const d = r * (cols + 1) + c;
        ground.indices.push(d - cols - 2, d - 1, d, d - cols - 2, d, d - cols - 1);
      }
    }
  }
  return surface(
    ground,
    new THREE.MeshStandardMaterial({ map: earth, vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })
  );
}

// Sample the bank from the road upward. At a terrace or a small hollow,
// keep the first crossing of a contour so neighboring bushes never cross.
function contourRuns(plot, hill, halfWidth, terrain) {
  const levels = new Map(),
    complete = [];
  for (let z = plot.start; z <= plot.end; z += 0.63) {
    const [inner, outer] = fieldEdges(plot, z);
    const edgeX = hill.center(z) + halfWidth;
    const hit = new Set();
    let previousOut = inner,
      previousY = terrain(edgeX + inner, z);
    for (let out = inner + 0.56; out < outer + 0.56; out += 0.56) {
      const currentOut = Math.min(out, outer),
        y = terrain(edgeX + currentOut, z);
      for (let level = Math.floor(previousY / contourInterval) + 1; level <= Math.floor(y / contourInterval); level += 1) {
        if (hit.has(level)) continue;
        hit.add(level);
        const t = (level * contourInterval - previousY) / (y - previousY);
        const offset = THREE.MathUtils.lerp(previousOut, currentOut, t);
        if (Math.abs(z - laneZ(plot, offset)) < 1.0) continue;
        if (!levels.has(level)) levels.set(level, []);
        const line = levels.get(level);
        const x = edgeX + offset;
        const before = line.at(-1);
        // Where the ground flattens the crossing may move several bushes
        // sideways. End the bed instead of bridging the unplanted patch.
        if (before && (z - before.z > 0.7 || Math.abs(x - before.x) > 2.25)) {
          if (line.length >= 4) complete.push(line.splice(0));
          else line.length = 0;
        }
        line.push(new THREE.Vector3(x, terrain(x, z), z));
      }
      previousOut = currentOut;
      previousY = y;
    }
  }
  for (const line of levels.values()) if (line.length >= 4) complete.push(line);
  return complete;
}

// Each picked shoot has two folded, tapered leaves. Buds project beyond
// the hedge silhouette and catch the sun at different angles as it moves.
function leaf(buffer, root, azimuth, span, rise, pigment) {
  const dx = Math.cos(azimuth),
    dz = Math.sin(azimuth);
  const base = buffer.positions.length / 3;
  const w = span * 0.215,
    ridge = rise * 0.64 + w * 0.32;
  vertex(buffer, root.x, root.y, root.z, pigment, 0, 0);
  vertex(buffer, root.x + dx * span * 0.48 - dz * w, root.y + rise * 0.48, root.z + dz * span * 0.48 + dx * w, pigment, 0, 0.5);
  vertex(buffer, root.x + dx * span * 0.54, root.y + ridge, root.z + dz * span * 0.54, pigment, 0.5, 0.5);
  vertex(buffer, root.x + dx * span * 0.52 + dz * w, root.y + rise * 0.54, root.z + dz * span * 0.52 - dx * w, pigment, 1, 0.5);
  vertex(buffer, root.x + dx * span, root.y + rise, root.z + dz * span, pigment, 0.5, 1);
  buffer.indices.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 1, base + 4, base + 2, base + 2, base + 4, base + 3);
}

function sectionAt(point, normal, width, cap, angle, terrain) {
  // Pruners leave a broad harvesting face with individual bushes touching
  // below it. The lifted, uneven skirt exposes the old wood at the soil.
  const skirt = Math.sin(angle), crest = Math.max(0, Math.cos(angle));
  const seam = Math.pow(0.5 + 0.5 * Math.sin(point.z * 3.57 + point.x * 0.74), 6);
  const across = skirt * width * cap * (1 - 0.105 * seam);
  const x = point.x + normal.x * across, z = point.z + normal.z * across;
  const wave = 0.038 * Math.sin(z * 4.7 + 2.9 * angle) + 0.026 * Math.cos(x * 5.3 - angle);
  const top = 0.89 - (1 - cap) * 0.39 + 0.027 * Math.sin(z * 1.51) - 0.048 * seam;
  const lip = 0.34 + 0.07 * Math.cos(point.z * 3.12 + skirt * 2.4);
  return new THREE.Vector3(x, terrain(x, z) + THREE.MathUtils.lerp(lip, top, Math.pow(crest, 0.61)) + wave, z);
}

function twig(buffer, root, tip, wide, narrow, tone) {
  const axis = tip.clone().sub(root).normalize();
  const across = new THREE.Vector3(axis.y, -axis.x, 0).normalize(), side = axis.clone().cross(across);
  const start = buffer.positions.length / 3;
  for (const [row, p, radius] of [[0, root, wide], [1, tip, narrow]]) {
    for (let k = 0; k < 5; k += 1) {
      const azimuth = k * 2 * Math.PI / 5;
      const pos = p.clone().addScaledVector(across, radius * Math.cos(azimuth)).addScaledVector(side, radius * Math.sin(azimuth));
      vertex(buffer, pos.x, pos.y, pos.z, tone, 0, 0);
      if (row === 0) continue;
      const a = start + k, b = start + (k + 1) % 5;
      buffer.indices.push(a, b, a + 5, b, b + 5, a + 5);
    }
  }
}

function rootstock(wood, point, normal, width, terrain, rand) {
  const root = point.clone().addScaledVector(normal, width * (rand() - 0.5) * 0.42);
  root.y = terrain(root.x, root.z) - 0.018;
  const fork = root.clone().addScaledVector(normal, width * (rand() - 0.6) * 0.29);
  fork.y += 0.18 + 0.08 * rand();
  fork.z += rand() * 0.15 - 0.075;
  const bark = new THREE.Color('#a88e66').lerp(new THREE.Color('#715744'), rand() * 0.73);
  twig(wood, root, fork, 0.045 + rand() * 0.022, 0.037, bark);
  for (const side of [-1, 1]) {
    const elbow = fork.clone().addScaledVector(normal, side * width * 0.42);
    elbow.z += (rand() - 0.5) * 0.32;
    elbow.y = Math.max(fork.y + 0.12, terrain(elbow.x, elbow.z) + 0.27);
    const tip = elbow.clone().addScaledVector(normal, side * width * 0.29);
    tip.y = Math.max(elbow.y + 0.12, terrain(tip.x, tip.z) + 0.79);
    tip.z += (rand() - 0.5) * 0.28;
    twig(wood, fork, elbow, 0.029, 0.021, bark);
    twig(wood, elbow, tip, 0.022, 0.009, bark);
  }
}

// Fold a three-stemmed Camellia shoot around its midrib. Rolled branch tips
// layer along the crown edges, breaking the outline even at riding speed.
function spray(buffer, base, azimuth, reach, rise, width, roll, tile, color, terrain) {
  const dx = Math.cos(azimuth) * reach, dz = Math.sin(azimuth) * reach;
  const grade = terrain(base.x + dx, base.z + dz) - terrain(base.x, base.z);
  const axis = new THREE.Vector3(dx, rise + grade * 0.8, dz);
  const across = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth)).applyAxisAngle(axis.clone().normalize(), roll);
  const start = buffer.positions.length / 3;
  const u = (tile % 2) * 0.5, v = 0.5 - Math.floor(tile / 2) * 0.5;
  for (let r = 0; r <= 1; r += 1) {
    for (let c = -1; c <= 1; c += 1) {
      const p = base.clone().addScaledVector(axis, r).addScaledVector(across, c * width);
      p.y = Math.max(terrain(p.x, p.z) + 0.055, p.y - Math.abs(c) * width * 0.22);
      vertex(buffer, p.x, p.y, p.z, color, u + 0.002 + 0.248 * (c + 1), v + 0.002 + 0.496 * r);
    }
  }
  buffer.indices.push(start, start + 1, start + 3, start + 1, start + 4, start + 3,
    start + 1, start + 2, start + 4, start + 2, start + 5, start + 4);
}

function flush(brush, shoots, point, next, normal, width, cap, terrain, rand, hasAtlas) {
  const green = new THREE.Color('#dce7b9'), bright = new THREE.Color('#fff5c9');
  const old = new THREE.Color('#66854c'), young = new THREE.Color('#b5c767');
  for (let j = 0; j < 8; j += 1) {
    const sign = j % 2 ? 1 : -1;
    const edge = j < 6;
    const angle = edge ? sign * (0.64 + rand() * 0.96) : (rand() - 0.5) * 1.2;
    const center = point.clone().lerp(next, (j + rand()) / 8);
    const base = sectionAt(center, normal, width, cap, angle, terrain);
    const bearing = edge ? Math.atan2(sign * normal.z, sign * normal.x) + (rand() - 0.5) * 1.57 : rand() * 6.28;
    if (hasAtlas) {
      base.y -= edge ? 0.077 : 0.040;
      const tone = green.clone().lerp(bright, rand());
      const reach = 0.23 + 0.13 * rand();
      const rise = j < 2 ? -0.095 + 0.09 * rand() : 0.13 + 0.095 * rand();
      spray(brush, base, bearing, reach, rise, 0.17 + rand() * 0.067, (rand() - 0.5) * 2.0, Math.floor(rand() * 4), tone, terrain);
    }
    if (!hasAtlas || j === 7) {
      const bud = sectionAt(center, normal, width, cap, angle, terrain);
      const color = old.clone().lerp(young, 0.27 + 0.67 * rand());
      leaf(shoots, bud, bearing, 0.088 + 0.055 * rand(), 0.055 + 0.052 * rand(), color);
      leaf(shoots, bud, bearing + 2.5, 0.075 + 0.043 * rand(), 0.042 + 0.044 * rand(), color);
    }
  }
}

function hedge(hedges, wood, brush, shoots, line, terrain, rand, hasAtlas) {
  const count = 10, start = hedges.positions.length / 3;
  const prunedWidth = 0.64 + rand() * 0.10;
  const young = new THREE.Color('#efedb0'), old = new THREE.Color('#a4b99e');
  const tone = new THREE.Color(), green = 0.88 + rand() * 0.16;
  let distance = 0;
  for (const [i, point] of line.entries()) {
    const next = line[Math.min(i + 1, line.length - 1)], prev = line[Math.max(0, i - 1)];
    const normal = new THREE.Vector3(next.z - prev.z, 0, prev.x - next.x).normalize();
    const above = terrain(point.x + normal.x * 0.4, point.z + normal.z * 0.4);
    const below = terrain(point.x - normal.x * 0.4, point.z - normal.z * 0.4);
    const grade = Math.max(0.25, (above - below) / 0.8);
    const width = THREE.MathUtils.clamp(contourInterval / (2 * grade) - 0.15, 0.27, prunedWidth);
    const cap = Math.min(1, 0.65 + 0.26 * Math.min(i, line.length - 1 - i));
    if (i) distance += point.distanceTo(prev);
    for (let j = 0; j <= count; j += 1) {
      const angle = (j / count - 0.5) * 3.32;
      const p = sectionAt(point, normal, width, cap, angle, terrain);
      tone.copy(old).lerp(young, 0.20 + 0.63 * Math.max(0, Math.cos(angle)));
      tone.multiplyScalar(green * (0.91 + 0.14 * Math.sin(distance * 1.83 + angle * 1.1) + 0.05 * Math.sin(distance * 4.5 - angle)));
      vertex(hedges, p.x, p.y, p.z, tone, distance / 1.31, (j / count) * 1.63);
      if (i && j) {
        const d = start + i * (count + 1) + j;
        hedges.indices.push(d - count - 2, d - 1, d, d - count - 2, d, d - count - 1);
      }
    }
    if (i % 2 === 0 || i === line.length - 1) rootstock(wood, point, normal, width, terrain, rand);
    flush(brush, shoots, point, next, normal, width, cap, terrain, rand, hasAtlas);
  }
  for (const i of [0, line.length - 1]) {
    const point = line[i], center = hedges.positions.length / 3;
    vertex(hedges, point.x, point.y + 0.38, point.z, old, 0.5, 0.15);
    for (let col = 0; col < count; col += 1) {
      const a = start + i * (count + 1) + col;
      if (i === 0) hedges.indices.push(a, a + 1, center);
      else hedges.indices.push(a + 1, a, center);
    }
  }
}

function access(plot, hill, halfWidth, terrain) {
  // Half-buried timber checks retain the path soil. Each slat follows its
  // crossfall all the way to both ends, including on the steeper lower banks.
  const trail = buffers(), tone = new THREE.Color();
  const profile = [[-0.09, -0.07], [0.07, -0.07], [0.072, 0.028], [0.050, 0.059], [-0.052, 0.064], [-0.087, 0.038]];
  for (let i = 0; i < 21; i += 1) {
    const out = 2.8 + i * 0.51, z = laneZ(plot, out);
    const x = hill.center(z) + halfWidth + out;
    const bearing = 0.15 + Math.cos(out * 0.19) * 0.07;
    const length = 1.17 + 0.07 * Math.cos(i * 2.6);
    const start = trail.positions.length / 3;
    tone.set('#998369').multiplyScalar(0.90 + 0.07 * Math.cos(i * 3.2));
    for (let row = 0; row <= 3; row += 1) {
      const along = (row / 3 - 0.5) * length;
      for (const [j, [across, up]] of profile.entries()) {
        const px = x - Math.sin(bearing) * along + Math.cos(bearing) * across;
        const pz = z + Math.cos(bearing) * along + Math.sin(bearing) * across;
        vertex(trail, px, terrain(px, pz) + up, pz, tone, along, across);
        if (!row) continue;
        const a = start + (row - 1) * 6 + j, b = start + (row - 1) * 6 + (j + 1) % 6;
        trail.indices.push(a, b, a + 6, b, b + 6, a + 6);
      }
    }
    for (let j = 1; j < 5; j += 1) {
      trail.indices.push(start, start + j + 1, start + j, start + 18, start + 18 + j, start + 19 + j);
    }
  }
  return surface(trail, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 }));
}

export function teaGardens(hill, halfWidth, terrain, earth, sprigs) {
  const group = new THREE.Group();
  const map = leafTexture(sprigs);
  const green = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.035, vertexColors: true, roughness: 0.79, envMapIntensity: 0.36 });
  if (map) green.addEventListener('dispose', () => map.dispose());
  const leaves = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.68, envMapIntensity: 0.45 });
  const flushMaterial = sprigs && new THREE.MeshStandardMaterial({
    map: sprigs, vertexColors: true, alphaTest: 0.26, side: THREE.DoubleSide, roughness: 0.79, envMapIntensity: 0.34,
  });
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 });
  for (const plot of plots) {
    const hedges = buffers(), shoots = buffers(), wood = buffers(), brush = buffers(), rand = random(plot.seed);
    for (const line of contourRuns(plot, hill, halfWidth, terrain)) hedge(hedges, wood, brush, shoots, line, terrain, rand, Boolean(sprigs));
    const field = surface(hedges, green);
    field.castShadow = true;
    group.add(seedbed(plot, hill, halfWidth, terrain, earth), access(plot, hill, halfWidth, terrain), field);
    const detail = new THREE.LOD(), bed = new THREE.Group();
    const z = (plot.start + plot.end) * 0.5, x = hill.center(z) + halfWidth + plot.inside + 9.5;
    detail.position.set(x, terrain(x, z), z);
    bed.add(surface(wood, bark), surface(shoots, leaves));
    if (sprigs) bed.add(surface(brush, flushMaterial));
    bed.position.copy(detail.position).negate();
    detail.addLevel(bed, 0);
    detail.addLevel(new THREE.Group(), 93, 0.13);
    group.add(detail);
  }
  return group;
}
