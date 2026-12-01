// The wheel contact plane and sprung body pose affect only rendering. The
// car's driving position and collision response stay in the driving model.
import * as THREE from '../../vendor/three/three.min.js';
import { nearestSample, ROAD_WIDTH, sideOffset } from './world.js';

export function tireRoadHeight(samples, index, x, z) {
  const count = samples.length;
  const near = nearestSample(samples, x, z, index, 3);
  const a = samples[near];
  const along = (x - a.x) * a.dx + (z - a.z) * a.dz;
  const next = along < 0 ? -1 : 1;
  const b = samples[(near + next + count) % count];
  // Measure from both cross-sections. On a curve their inner edges
  // are closer together than their outer edges.
  const back = (x - b.x) * b.dx + (z - b.z) * b.dz;
  const section = Math.abs(along) + Math.abs(back);
  const t = section > 0 ? Math.abs(along) / section : 0;
  const side = Math.abs(THREE.MathUtils.lerp(sideOffset(a, x, z), sideOffset(b, x, z), t));
  const curb = THREE.MathUtils.smoothstep(side, ROAD_WIDTH / 2 - 0.06, ROAD_WIDTH / 2 + 0.06);
  return THREE.MathUtils.lerp(a.y, b.y, t) + 0.05 + 0.04 * curb;
}

function spring(state, target, frequency, damping, dt) {
  for (let remaining = dt; remaining > 0; remaining -= 1 / 120) {
    const step = Math.min(remaining, 1 / 120);
    const acceleration = frequency ** 2 * (target - state.position) - 2 * damping * frequency * state.velocity;
    state.velocity += acceleration * step;
    state.position += state.velocity * step;
  }
  return state.position;
}

// The root follows the average road plane. Each hub gets the remaining
// height at its own patch, including when only one tire reaches a curb.
function contactPlane(group, wheels, roadHeight, heading) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  let front = 0, rear = 0, left = 0, right = 0;
  for (const wheel of wheels) {
    const { x, z } = wheel.holder.position;
    wheel.surface = roadHeight(group.position.x + cos * x + sin * z, group.position.z - sin * x + cos * z);
    if (wheel.front) front += wheel.surface;
    else rear += wheel.surface;
    if (x > 0) left += wheel.surface;
    else right += wheel.surface;
  }
  const span = wheels[0].holder.position.x + wheels[2].holder.position.x;
  group.position.y = (front + rear) / 4;
  group.rotation.order = 'YXZ';
  group.rotation.x = -Math.atan2(front - rear, 4 * wheels[0].holder.position.z);
  group.rotation.z = Math.atan2(left - right, 2 * span);
}

// An axle rolling around a corner covers a different distance at each
// side. The two front wheel angles meet the same turn center.
export function chassisMotion(group, body, wheels, spec) {
  const pitch = { position: 0, velocity: 0 };
  const roll = { position: 0, velocity: 0 };
  const heave = { position: 0, velocity: 0 };
  let lastHeading = 0, lastSpeed = 0, lastHeight = 0, lastClimb = 0;
  const lift = new THREE.Vector3();
  return function pose(dt, speed, steer, roadHeight) {
    const heading = group.rotation.y;
    contactPlane(group, wheels, roadHeight, heading);
    if (!dt) {
      lastSpeed = speed;
      lastHeading = heading;
      lastHeight = group.position.y;
      lastClimb = 0;
      for (const state of [pitch, roll, heave]) state.velocity = state.position = 0;
    }
    const turn = heading - lastHeading;
    const yawRate = dt ? Math.atan2(Math.sin(turn), Math.cos(turn)) / dt : 0;
    const speedChange = speed - lastSpeed;
    const acceleration = dt ? speedChange / dt : 0;
    // A barrier can remove speed within one frame. Preserve that impulse
    // in the springs so the nose compresses and recovers over several frames.
    if (speedChange < -1.3) {
      pitch.velocity += Math.min(0.65, -speedChange * 0.047);
      heave.velocity -= Math.min(0.26, -speedChange * 0.024);
    }
    const climb = dt ? (group.position.y - lastHeight) / dt : 0;
    const vertical = dt ? (climb - lastClimb) / dt : 0;
    lastHeading = heading;
    lastSpeed = speed;
    lastHeight = group.position.y;
    lastClimb = climb;

    const lateralG = THREE.MathUtils.clamp(yawRate * speed / 9.81, -1.45, 1.45);
    const driveG = THREE.MathUtils.clamp(acceleration / 9.81, -2.0, 1.7);
    const rate = spec.buggy ? 8.6 : 12.5;
    const chassisRoll = spring(roll, lateralG * (spec.buggy ? 0.084 : 0.043), rate, 0.69, dt);
    const chassisPitch = spring(pitch, -driveG * (spec.buggy ? 0.053 : 0.028), rate, 0.68, dt);
    const bump = THREE.MathUtils.clamp(-vertical / (rate * rate), -0.07, 0.06);
    const rise = spring(heave, bump, rate + 1.5, 0.65, dt);
    // Rotate around the roll center above the pavement.
    const pivot = spec.wheel * 0.79;
    body.rotation.set(chassisPitch, 0, chassisRoll, 'YXZ');
    lift.set(0, -pivot, 0).applyQuaternion(body.quaternion);
    body.position.set(lift.x, spec.ride + rise + pivot + lift.y, lift.z);
    const sinPitch = Math.sin(group.rotation.x), cosPitch = Math.cos(group.rotation.x);
    const sinRoll = Math.sin(group.rotation.z), cosRoll = Math.cos(group.rotation.z);
    for (const wheel of wheels) {
      const holder = wheel.holder, { x, z } = holder.position;
      const alongSpeed = Math.max(0, speed - yawRate * x);
      const turnSpeed = wheel.front ? yawRate * 2 * spec.wheelBase : 0;
      if (wheel.front) {
        let angle = -steer * 0.47;
        if (speed > 0.5) angle = Math.atan2(turnSpeed, alongSpeed);
        holder.rotation.y = THREE.MathUtils.clamp(angle, -0.56, 0.56);
      }
      wheel.wheel.rotation.x += Math.hypot(alongSpeed, turnSpeed) * dt / spec.wheel;
      const residual = (wheel.surface - group.position.y + sinPitch * z - cosPitch * sinRoll * x) / (cosPitch * cosRoll);
      holder.position.y = spec.wheel + residual;
      wheel.patch.position.y = residual + 0.019;
      wheel.patch.rotation.z = holder.rotation.y;
    }
    return acceleration;
  };
}
