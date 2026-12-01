import { MathUtils, Vector3 } from '../../vendor/three/three.min.js';

const ease = (n) => n * n * (3 - 2 * n);
const mix = (a, b, t) => a + (b - a) * t;
export const moonX = (v) => v * 0.1;
export const moonY = (v) => (350 - v) * 0.1;

// The camera always moves relative to the pod, including the frame it leaves the fork.
// A release starts over the far shoulder, swings behind the capsule, then opens on the deck.
export function followCapsule(camera, subject, state, aspect) {
  const { mode, flightTime, time, touchdown, charge } = state;
  const airborne = mode === 'flight' || mode === 'landed' || mode === 'impact';
  const follow = airborne ? ease(MathUtils.clamp(flightTime / 0.58, 0, 1)) : 0;
  const landing = ease(MathUtils.clamp(touchdown / 0.9, 0, 1));
  const portrait = aspect < 0.85;
  const viewAngle = mix(-0.36, -1.03, follow) + landing * 0.39;
  const radius = mix(portrait ? 8.6 : 7.7, portrait ? 7.7 : 6.3, follow) + landing * 1.6;
  const lift = mix(portrait ? 1.65 : 1.24, 1.1, follow) + landing * 1.1;
  camera.position.set(
    subject.x + Math.sin(viewAngle) * radius,
    subject.y + lift,
    subject.z + Math.cos(viewAngle) * radius,
  );
  const ahead = mix(portrait ? 0.65 : 2.35, portrait ? 0.4 : 1.15, follow);
  camera.lookAt(subject.x + ahead, subject.y + (1 - follow) * 0.22 + Math.sin(time * 0.7) * 0.035, subject.z);
  const fov = mix(portrait ? 56 : 52, portrait ? 61 : 55, follow) - charge * 1.4;
  if (Math.abs(camera.fov - fov) > 0.015 || camera.aspect !== aspect) {
    camera.fov = fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

// Frame the whole predicted flight from just behind the launcher. Looking downrange
// keeps the capsule prominent even on a narrow phone. Check the actual projected
// points, since the landing spot can move far beyond the base at full power.
export function frameTrajectory(camera, site, arc, aspect) {
  camera.aspect = aspect;
  camera.fov = aspect < 0.85 ? 57 : 52;
  camera.updateProjectionMatrix();
  const points = [...arc, site.friend, site.gate, { x: 116, y: 350 }].map(
    (p) => new Vector3(moonX(p.x), moonY(p.y), 0),
  );
  const probe = new Vector3();
  const portrait = aspect < 0.85;
  let distance = 1;
  for (let pass = 0; pass < 24; pass++, distance *= 1.24) {
    const eye = camera.position.set(
      11.6 - (portrait ? 14 : 6) * distance,
      5.6 + distance * 2.7,
      (portrait ? 7 : 13) * distance,
    );
    let left = Infinity,
      right = -Infinity,
      low = Infinity,
      high = -Infinity;
    for (const p of points) {
      const dx = p.x - eye.x,
        dz = eye.z - p.z,
        dy = p.y - eye.y;
      const yaw = Math.atan2(dx, dz),
        pitch = Math.atan2(dy, Math.hypot(dx, dz));
      left = Math.min(left, yaw);
      right = Math.max(right, yaw);
      low = Math.min(low, pitch);
      high = Math.max(high, pitch);
    }
    const yaw = (left + right) * 0.5,
      pitch = (low + high) * 0.5;
    camera.lookAt(
      eye.x + Math.sin(yaw) * Math.cos(pitch),
      eye.y + Math.sin(pitch),
      eye.z - Math.cos(yaw) * Math.cos(pitch),
    );
    camera.updateMatrixWorld();
    if (
      points.every((p) => {
        probe.copy(p).project(camera);
        return Math.abs(probe.x) < 0.84 && probe.y > -0.6 && probe.y < 0.62 && probe.z > 0 && probe.z < 1;
      })
    )
      break;
  }
}

// Orbit around the point under the center of the fitted view on the flight plane.
export function adjustOverview(camera, fitted, { yaw, tilt, zoom }) {
  camera.copy(fitted);
  if (yaw === 0 && tilt === 0 && zoom === 1) return;
  const pivot = fitted.getWorldDirection(new Vector3());
  pivot.multiplyScalar(-fitted.position.z / pivot.z).add(fitted.position);
  const offset = new Vector3().subVectors(fitted.position, pivot);
  const distance = offset.length();
  const radius = distance / zoom;
  const bearing = MathUtils.clamp(Math.atan2(offset.x, offset.z) + yaw, -1.5, 1.5);
  const elevation = MathUtils.clamp(Math.asin(offset.y / distance) + tilt, -0.5, 1.25);
  camera.position.set(
    radius * Math.cos(elevation) * Math.sin(bearing),
    radius * Math.sin(elevation),
    radius * Math.cos(elevation) * Math.cos(bearing),
  ).add(pivot);
  camera.position.y = Math.max(1, camera.position.y);
  camera.lookAt(pivot);
  camera.updateMatrixWorld();
}
