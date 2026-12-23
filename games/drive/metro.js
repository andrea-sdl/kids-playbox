// The elevated line has its own track. Carriages take their heading from
// both bogies so their bodies follow the rails through a bend.
import * as THREE from '../../vendor/three/three.min.js';
import { ROAD_WIDTH } from './world.js';

const CAR_LENGTH = 13.1;
const SPACING = 13.65;

// A single batch for the metalwork and one for the luminous surfaces.
// The three carriages share these geometries and materials.
function carriage(Batch, box, place) {
  const metal = new Batch();
  const lights = new Batch();
  const wheel = new THREE.CylinderGeometry(0.35, 0.35, 0.16, 16);
  wheel.rotateZ(Math.PI / 2);
  const piece = (x, y, z, w, h, d, color) => metal.add(box, place(x, y, z, 0, w, h, d), color);
  const lamp = (x, y, z, w, h, d, color) => lights.add(box, place(x, y, z, 0, w, h, d), color);
  const length = CAR_LENGTH - 0.82;
  const silver = '#bdc6c7', trim = '#314954';
  piece(0, 0.79, 0, 2.67, 1.07, length, silver);
  piece(0, 1.80, 0, 2.70, 0.25, length, '#14766f');
  piece(0, 2.05, 0, 2.43, 1.18, length, '#36423e');
  piece(0, 3.17, 0, 2.69, 0.38, length, silver);
  const roof = new THREE.RoundedBoxGeometry(2.64, 0.43, CAR_LENGTH - 0.47, 2, 0.18);
  metal.add(roof, place(0, 3.50, 0), '#818d92');
  for (const z of [-3.9, 3.9]) {
    piece(0, 0.26, z, 2.09, 0.58, 2.54, '#303b42');
    for (const x of [-0.74, 0.74]) {
      for (const axle of [-0.73, 0.73]) metal.add(wheel, place(x, 0.35, z + axle), '#46535b');
    }
    piece(0, 3.65, z, 1.52, 0.30, 2.05, '#8e9694');
    for (let slat = -0.8; slat < 0.9; slat += 0.19) piece(0, 3.946, z + slat, 1.32, 0.029, 0.052, '#48565a');
  }
  for (const side of [-1, 1]) {
    const x = side * 1.33;
    for (const z of [-5.45, -1.02, 1.02, 5.45]) {
      const w = Math.abs(z) > 5 ? 1.15 : 1.79;
      piece(x, 2.04, z, 0.082, 1.17, w + 0.13, trim);
      lamp(x + side * 0.046, 2.11, z, 0.028, 0.99, w, '#c2b79d');
      piece(x + side * 0.062, 2.11, z, 0.026, 0.99, 0.049, trim);
      // A low seat back breaks the glow through the glass at night.
      piece(x + side * 0.065, 2.11, z - w * 0.23, 0.017, 0.20, w * 0.32, '#686d68');
    }
    for (const door of [-3.3, 3.3]) {
      piece(x + side * 0.012, 1.01, door, 0.115, 2.34, 2.48, '#3c5056');
      for (const half of [-1, 1]) {
        const panel = door + half * 0.594;
        piece(x + side * 0.075, 1.055, panel, 0.053, 2.25, 1.13, '#93a5a4');
        piece(x + side * 0.105, 2.08, panel, 0.024, 1.03, 0.85, trim);
        lamp(x + side * 0.122, 2.15, panel, 0.015, 0.89, 0.72, '#c1bba8');
      }
    }
    piece(x, 1.24, 0, 0.073, 0.05, length, '#7b8b8d');
  }
  for (const sign of [-1, 1]) {
    const tip = sign * (CAR_LENGTH / 2 - 0.28);
    const cap = new THREE.RoundedBoxGeometry(2.66, 2.79, 0.80, 3, 0.24);
    metal.add(cap, place(0, 2.16, tip), silver);
    cap.dispose();
    const faceZ = tip + sign * 0.41;
    metal.add(box, place(0, 2.13, faceZ, 0, 2.17, 1.10, 0.045, -sign * 0.045), '#283c49');
    lamp(0, 3.04, faceZ + sign * 0.042, 0.76, 0.125, 0.06, '#eab768');
    for (const x of [-0.99, 0.99]) lamp(x, 1.47, faceZ, 0.36, 0.12, 0.08, '#e2e4d3');
    piece(0, 0.95, faceZ, 2.22, 0.18, 0.13, trim);
    piece(0, 0.47, tip, 0.28, 0.25, 0.91, '#445056');
  }
  wheel.dispose();
  roof.dispose();
  const model = new THREE.Group();
  model.add(metal.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.37, metalness: 0.54 })));
  model.add(lights.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
  return model;
}

// The station's roof and platform follow the same centerline as the cars.
function station(route, middle, block) {
  const half = 22;
  const steel = '#557371', concrete = '#979995';
  const at = (out, up, distance, w, h, d, color, lit = false) => {
    const point = route.getPointAt(distance / route.getLength());
    const dir = route.getTangentAt(distance / route.getLength());
    const yaw = Math.atan2(dir.x, dir.z);
    block(point.x + Math.cos(yaw) * out, point.y + up, point.z - Math.sin(yaw) * out, yaw, w, h, d, color, lit);
  };
  for (let bay = -half + 2; bay < half; bay += 4) {
    const s = middle + bay;
    at(-3.17, 0.47, s, 3.40, 0.48, 4.06, concrete);
    at(-1.60, 0.95, s, 0.27, 0.048, 4.04, '#cbb27b');
    at(-4.75, 1.06, s, 0.065, 0.89, 0.073, steel);
    at(-4.75, 1.99, s, 0.072, 0.075, 4.05, steel);
    at(-3.12, 4.45, s, 3.98, 0.18, 4.05, steel);
    at(-1.25, 4.42, s, 0.15, 0.24, 4.06, '#abc2ba');
    at(-3.10, 4.36, s, 0.16, 0.048, 2.82, '#d4c9ac', true);
    if ((bay + half - 2) % 8 === 0) {
      at(-1.88, -0.07, s, 5.3, 0.42, 0.48, steel);
      at(-1.66, -1.03, s, 4.65, 0.29, 0.37, steel);
      for (const x of [-3.76, -2.97, -2.18, -1.39]) at(x, -0.83, s, 0.12, 0.81, 0.24, steel);
      at(-4.25, 0.94, s, 0.16, 3.51, 0.20, steel);
      at(-3.08, 4.17, s, 3.37, 0.23, 0.17, steel);
      at(-3.50, 1.40, s, 0.51, 0.11, 1.83, '#ae9a7e');
      at(-3.76, 1.57, s, 0.1, 0.37, 1.83, '#8f806b');
      for (const foot of [-0.65, 0.65]) at(-3.5, 0.92, s + foot, 0.27, 0.48, 0.13, steel);
    }
  }
  // An enclosed, glazed lift connects the pavement to the platform.
  const entry = middle - half + 2;
  for (const x of [-6.83, -4.58]) {
    for (const z of [-1.12, 1.12]) at(x, -8, entry + z, 0.18, 12.62, 0.18, steel);
    at(x, -8, entry, 0.08, 12.55, 2.25, '#527773');
  }
  for (let floor = -7.9; floor < 4.6; floor += 2.08) {
    at(-5.71, floor, entry, 2.38, 0.12, 2.44, steel);
    at(-5.71, floor, entry - 1.13, 2.22, 1.93, 0.08, '#40575b');
    at(-5.71, floor, entry + 1.13, 2.22, 1.93, 0.08, '#5e7776');
  }
  at(-5.71, 4.6, entry, 2.54, 0.23, 2.56, concrete);
}

function metroRoutes(samples, clearance) {
  // Break the line before it would cross another road on a player-built circuit.
  const lines = [];
  let points = [];
  for (let i = 0; i < samples.length / 2; i += 4) {
    const p = samples[i];
    // The railway serves one district, including on very long custom circuits.
    if (p.s > 1400) break;
    const away = ROAD_WIDTH / 2 + 5.8;
    const x = p.x - p.nx * away, z = p.z - p.nz * away;
    if (clearance.isClear(x, z, 1.6)) {
      points.push(new THREE.Vector3(x, p.y + 7.5, z));
    } else {
      if (points.length > 1) lines.push(points);
      points = [];
    }
  }
  if (points.length > 1) lines.push(points);
  return lines.map((path) => {
    const curve = new THREE.CatmullRomCurve3(path);
    curve.arcLengthDivisions = Math.max(100, path.length * 3);
    return curve;
  });
}

function viaduct(route, groundY, poles, box, place, block) {
  const length = route.getLength(), spans = Math.ceil(length / 6);
  let from = route.getPointAt(0);
  for (let i = 1; i <= spans; i += 1) {
    const to = route.getPointAt(i / spans);
    const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y;
    const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    const center = from.clone().lerp(to, 0.5);
    const beam = (out, base, w, h, color) => poles.add(box, place(
      center.x + Math.cos(yaw) * out, center.y + base, center.z - Math.sin(yaw) * out, yaw,
      w, h, from.distanceTo(to) + 0.07, pitch), color, { shade: true });
    beam(0, -0.71, 3.16, 0.50, '#839093');
    for (const side of [-1, 1]) {
      beam(side * 0.94, -1.47, 0.32, 0.76, '#526b70');
      beam(side * 0.94, -1.49, 0.61, 0.14, '#6d8082');
      beam(side * 0.74, -0.15, 0.085, 0.15, '#b8c2c3');
    }
    if (i % 4 === 1 || i === spans) {
      const base = groundY(to.x, to.z) - 0.25;
      block(to.x, base, to.z, yaw, 1.12, to.y - base - 1.85, 1.34, '#7d8786');
      block(to.x, to.y - 2.02, to.z, yaw, 3.24, 0.56, 1.58, '#82918e');
      block(to.x, base, to.z, yaw, 1.56, 0.62, 1.78, '#6c7676');
    }
    from = to;
  }
}

function trainService(group, service, lower, upper, Batch, box, place) {
  const model = carriage(Batch, box, place);
  const cars = [model, model.clone(), model.clone()];
  cars.forEach((car) => group.add(car));
  let speed, direction, dwell, center;
  const distance = service.getLength();
  const front = new THREE.Vector3(), back = new THREE.Vector3(), tangent = new THREE.Vector3();
  function update(dt) {
    const destination = direction > 0 ? upper : lower;
    const remaining = Math.abs(center - destination);
    if (dwell > 0) {
      dwell -= dt;
      if (dwell <= 0) direction *= -1;
    } else if (remaining < 0.025) {
      speed = 0;
      dwell = 4;
    } else {
      speed = Math.min(14, speed + 1.7 * dt, Math.sqrt(3.4 * remaining));
      center += direction * Math.min(remaining, speed * dt);
    }
    for (let i = 0; i < cars.length; i += 1) {
      const s = center + (i - 1) * SPACING;
      service.getPointAt((s + 3.9) / distance, front);
      service.getPointAt((s - 3.9) / distance, back);
      cars[i].position.copy(front).lerp(back, 0.5);
      tangent.subVectors(front, back);
      cars[i].rotation.order = 'YXZ';
      cars[i].rotation.y = Math.atan2(tangent.x, tangent.z);
      cars[i].rotation.x = -Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z));
    }
  }
  function reset() {
    // At the start lights, the express is completing its station stop.
    center = lower;
    speed = 0;
    direction = -1;
    dwell = 3.2;
    update(0);
  }
  reset();
  return { cars, update, reset };
}

export function buildMetro({ group, samples, clearance, groundY, poles, bulbs, Batch, box, place }) {
  const routes = metroRoutes(samples, clearance);
  if (!routes.length) return null;
  function block(x, y, z, yaw, w, h, d, color, lit) {
    const batch = lit ? bulbs : poles;
    batch.add(box, place(x, y, z, yaw, w, h, d), color, { shade: !lit });
  }
  for (const route of routes) viaduct(route, groundY, poles, box, place, block);
  const service = routes.reduce((a, b) => a.getLength() > b.getLength() ? a : b);
  const distance = service.getLength();
  if (distance < 70) return null;
  const lower = Math.min(64, distance * 0.35), upper = distance - 25;
  const stops = [lower];
  if (upper - lower > 57) stops.push(upper);
  const terminals = stops.map((stop) => {
    station(service, stop, block);
    return service.getPointAt(stop / distance);
  });
  return { terminals, ...trainService(group, service, lower, upper, Batch, box, place) };
}
