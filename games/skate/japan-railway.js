// A nearly level branch line curves around the lakeside bluff, crosses above
// the downhill street, and enters the wooded bank at the other end.
import * as THREE from '../../vendor/three/three.min.js';
import { japaneseRailcar } from './japan-train.js';
import { DROP, LAP } from './world.js';

const UP = new THREE.Vector3(0, 1, 0);
const CROSSING = 105;
const box = new THREE.BoxGeometry(1, 1, 1);
const steel = '#536b65', edge = '#8d9c8b';

export function lakeRailAlignment(hill) {
  const railhead = hill.base(CROSSING) + 7.25;
  const points = [[-15, 0], [-21, 29], [-23, 58], [-23, 78], [-20, 91],
    [-10, 100], [7, CROSSING], [33, 109], [65, 109], [98, 105]];
  const path = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, railhead + x * 0.011, z)));
  const length = path.getLength();
  const stations = [];
  for (let d = 0; d < length; d += 2.5) stations.push(path.getPointAt(d / length));
  return {
    path, length,
    clearOfTree(x, ground, z, height) {
      return stations.every((p) => Math.abs(z - p.z) > 4.5 || Math.abs(x - p.x) > 4.5
        || ground > p.y + 5.5 || ground + height < p.y - 1.65);
    },
  };
}

function embankment(pose, terrain, grass) {
  const positions = [], uvs = [], indices = [];
  const columns = 30, rows = 21;
  for (let row = 0; row <= rows; row += 1) {
    const depth = 0.12 + row;
    for (let column = 0; column <= columns; column += 1) {
      const x = (column / columns - 0.5) * 17;
      const side = Math.abs(x);
      const p = new THREE.Vector3(x, 0, depth).applyMatrix4(pose);
      const ground = terrain(p.x, p.z) - 0.08;
      // Start on the masonry crown. The shoulder broadens into the natural
      // slope behind the portal and feathers back below the terrain.
      const shoulder = 2.85 + 5.2 * THREE.MathUtils.smoothstep(depth, 0, 7);
      const slope = 1 - THREE.MathUtils.smoothstep(side, 2.4, shoulder);
      const cover = 5.93 + 0.37 * Math.sin(depth * 0.62) * Math.min(depth / 4, 1)
        + 0.55 * Math.cos(x * 0.47) - side * 0.10;
      const rise = Math.max(0, p.y + cover - ground) * slope;
      p.y = ground + rise * (1 - THREE.MathUtils.smoothstep(depth, 14, 21));
      positions.push(p.x, p.y, p.z);
      uvs.push(p.x / 7, (p.z + p.y * 0.28) / 7);
      if (row && column) {
        const i = row * (columns + 1) + column;
        indices.push(i - columns - 2, i - 1, i - columns - 1, i - columns - 1, i - 1, i);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const fill = new THREE.Mesh(geometry, grass);
  fill.receiveShadow = true;
  return fill;
}

function tunnelPortal(batch, lining, frame, direction, terrain, grass) {
  // The barrel continues into the bank. The outer face has radial stone
  // joints, with dark concrete visible inside the arch between the trains.
  const transform = frame.clone();
  if (direction < 0) transform.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  const color = '#ece6d8', radius = 2.1, spring = 3.14;
  const arc = new THREE.Shape();
  arc.moveTo(-2.93, -0.65);
  arc.lineTo(-2.93, 5.50);
  arc.lineTo(-2.55, 5.82);
  arc.lineTo(2.55, 5.82);
  arc.lineTo(2.93, 5.50);
  arc.lineTo(2.93, -0.65);
  arc.lineTo(radius, -0.65);
  arc.lineTo(radius, spring);
  arc.absarc(0, spring, radius, 0, Math.PI, false);
  arc.lineTo(-radius, -0.65);
  arc.closePath();
  const barrel = new THREE.ExtrudeGeometry(arc, { depth: 12, bevelEnabled: false, curveSegments: 22 });
  batch.add(barrel, transform, color, 0, 2.1);
  barrel.dispose();

  for (let i = 0; i < 17; i += 1) {
    const a = i * Math.PI / 17 + 0.006, b = (i + 1) * Math.PI / 17 - 0.006;
    const ring = new THREE.Shape();
    for (const [j, [angle, r]] of [[a, radius], [b, radius], [b, 2.49], [a, 2.49]].entries()) {
      if (j === 0) ring.moveTo(r * Math.cos(angle), spring + r * Math.sin(angle));
      else ring.lineTo(r * Math.cos(angle), spring + r * Math.sin(angle));
    }
    ring.closePath();
    const stone = new THREE.ExtrudeGeometry(ring, { depth: 0.18, bevelEnabled: false });
    batch.add(stone, transform.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.13)), i % 3 ? '#c8c0aa' : '#b4ad99', 0, 1.6);
    stone.dispose();
  }
  const shade = transform.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.4, 3.4));
  lining.add(box, shade.scale(new THREE.Vector3(5.1, 5.7, 0.1)), '#151816');
  return embankment(transform, terrain, grass);
}

function bridgeNameplate(pose) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#234840';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#c9bf8e';
  ctx.lineWidth = 5;
  ctx.strokeRect(7, 7, 498, 130);
  ctx.fillStyle = '#faf0cb';
  ctx.textAlign = 'center';
  ctx.font = 'bold 68px serif';
  ctx.fillText('桜 湖 線', 256, 84);
  ctx.font = '22px sans-serif';
  ctx.fillText('SAKURA LAKE LINE', 256, 116);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.53, metalness: 0.18 });
  material.addEventListener('dispose', () => map.dispose());
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.74, 0.045), material);
  const mount = pose.clone().multiply(new THREE.Matrix4().makeTranslation(1.71, -0.91, 0));
  mount.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  plate.applyMatrix4(mount);
  plate.receiveShadow = true;
  return plate;
}

export function lakesideRailway(alignment, terrain, hill, halfWidth, structure, masonry, hardware, far, grass) {
  const { path, length } = alignment;
  function frameAt(d) {
    const t = THREE.MathUtils.clamp(d / length, 0, 1);
    const forward = path.getTangentAt(t);
    const right = UP.clone().cross(forward).normalize();
    return new THREE.Matrix4().makeBasis(right, forward.clone().cross(right), forward).setPosition(path.getPointAt(t));
  }
  function point(d, side, height) {
    return new THREE.Vector3(side, height, 0).applyMatrix4(frameAt(d));
  }
  function timber(batch, d, x, y, width, tall, long, tint) {
    const pose = frameAt(d).multiply(new THREE.Matrix4().makeTranslation(x, y, 0));
    batch.add(box, pose.scale(new THREE.Vector3(width, tall, long)), tint);
  }
  function beam(batch, a, b, width, tall, tint) {
    const forward = b.clone().sub(a);
    const span = forward.length();
    forward.divideScalar(span);
    const right = UP.clone().cross(forward).normalize();
    const transform = new THREE.Matrix4().makeBasis(right, forward.clone().cross(right), forward);
    transform.setPosition(a.clone().lerp(b, 0.5)).scale(new THREE.Vector3(width, tall, span + 0.008));
    batch.add(box, transform, tint);
  }

  // Put the tunnel mouths where the rail meets solid ground on each side.
  // This uses the same triangles that the rider and the street props see.
  const exposed = [];
  for (let d = 12; d < length - 12; d += 1) {
    const p = path.getPointAt(d / length);
    if (p.y > terrain(p.x, p.z) + 0.72) exposed.push(d);
  }
  const first = exposed[0], last = exposed.at(-1);
  far.add(tunnelPortal(masonry, structure, frameAt(first), -1, terrain, grass));
  far.add(tunnelPortal(masonry, structure, frameAt(last), 1, terrain, grass));

  for (let d = first; d < last; d += 2.4) {
    const next = Math.min(d + 2.4, last);
    for (const side of [-1, 1]) {
      const railX = side * 0.5335;
      for (const [x, y, w, h, color] of [
        [railX, -0.045, 0.069, 0.09, '#a7b3b0'], [railX, -0.12, 0.035, 0.10, '#775d4d'],
        [side * 1.56, -0.89, 0.12, 1.13, steel], [side * 1.56, -1.42, 0.28, 0.13, edge],
        [side * 1.56, -0.36, 0.29, 0.12, edge],
        [side * 1.74, 0.57, 0.055, 0.055, '#9aaf9e'], [side * 1.74, 0.19, 0.046, 0.046, edge],
      ]) beam(structure, point(d, x, y), point(next, x, y), w, h, color);
      timber(hardware, d, side * 1.74, 0.09, 0.054, 1.00, 0.065, steel);
      timber(hardware, d, side * 1.62, -0.89, 0.095, 0.97, 0.10, edge);
    }
    beam(structure, point(d, 0, -0.47), point(next, 0, -0.47), 3.55, 0.22, '#67756a');
    for (let s = d; s < next; s += 0.61) timber(hardware, s, 0, -0.235, 2.18, 0.16, 0.22, '#6d5647');
  }

  const crossDistance = 124;
  far.add(bridgeNameplate(frameAt(crossDistance)));
  // Span both pavements in one piece. Piers elsewhere follow ground level.
  for (let d = crossDistance - 72; d <= last; d += 14.4) {
    if (d < first + 2 || d > last - 2) continue;
    const p = point(d, 0, -1.52);
    if (Math.abs(p.x - hill.center(p.z)) < halfWidth + 3.5) continue;
    const height = p.y - terrain(p.x, p.z) + 0.8;
    if (height <= 0.4) continue;
    timber(structure, d, 0, -1.52 - height / 2, 2.15, height, 1.45, '#b6b3a5');
    timber(structure, d, 0, -1.70, 3.47, 0.48, 1.85, '#c2bfb0');
    for (const side of [-1, 1]) timber(hardware, d, side * 1.24, -1.46, 0.60, 0.095, 0.62, '#53564e');
  }

  const masts = [first];
  for (let d = first; d < last;) {
    let next = Math.min(d + 18, last);
    // On the tight lakeside bend a long wire chord would miss the raised
    // pantograph. Insert a support before the offset reaches its contact strip.
    while (point(d, 0, 0).lerp(point(next, 0, 0), 0.5).distanceTo(point((d + next) / 2, 0, 0)) > 0.24) {
      next = (d + next) / 2;
    }
    masts.push(next);
    d = next;
  }
  let previous;
  for (const [i, d] of masts.entries()) {
    timber(structure, d, 1.86, 2.41, 0.105, 5.50, 0.115, steel);
    timber(hardware, d, 0.77, 5.1, 2.28, 0.10, 0.085, edge);
    const wire = point(d, i % 2 ? -0.095 : 0.095, 4.75);
    if (previous) {
      beam(hardware, previous, wire, 0.027, 0.027, '#514f47');
      const above = previous.clone().addScaledVector(UP, 0.43);
      const next = wire.clone().addScaledVector(UP, 0.43);
      const sag = above.clone().lerp(next, 0.5).addScaledVector(UP, -0.19);
      beam(hardware, above, sag, 0.023, 0.023, '#66635a');
      beam(hardware, sag, next, 0.023, 0.023, '#66635a');
      const hanger = wire.clone().lerp(previous, 0.5);
      hardware.add(box, new THREE.Matrix4().makeScale(0.021, 0.24, 0.021).setPosition(hanger.addScaledVector(UP, 0.12)), '#625f56');
    }
    previous = wire;
  }

  const group = new THREE.Group();
  const firstCar = japaneseRailcar();
  const cars = [firstCar, firstCar.clone()];
  group.add(...cars);
  const position = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const run = length - 32;
  let elapsed = 0;
  function update(dt, riderZ) {
    elapsed += dt;
    const lap = Math.round((riderZ - CROSSING) / LAP);
    group.position.set(0, -lap * DROP, lap * LAP);
    group.visible = Math.abs(riderZ - lap * LAP - CROSSING) < 225;
    if (!group.visible) return;
    // The reversing points are inside the two tunnels. Coupled cars share
    // mileage; each body sits on the chord between its two bogie pivots.
    const phase = ((elapsed * 8.5 + 44) % (run * 2)) / run;
    const middle = 16 + run * (phase <= 1 ? phase : 2 - phase);
    cars.forEach((car, i) => {
      const center = middle + (i ? -6.8 : 6.8);
      path.getPointAt((center - 4.15) / length, a);
      path.getPointAt((center + 4.15) / length, b);
      car.position.copy(a).lerp(b, 0.5);
      position.subVectors(b, a).multiplyScalar(i ? -1 : 1);
      car.rotation.order = 'YXZ';
      car.rotation.y = Math.atan2(position.x, position.z);
      car.rotation.x = -Math.atan2(position.y, Math.hypot(position.x, position.z));
    });
  }
  update(0, 0);
  return { group, cars, update, restart() { elapsed = 0; } };
}
