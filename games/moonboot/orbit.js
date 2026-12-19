export const anchor = { x: 116, y: 311 };
export const gravity = 235;
// A single short sweep per launch extends pickup reach without steering
// the capsule or invalidating the trajectory/landing preview.
const sweepTime = 0.41;
export function startSweep(previous, clock) {
  return previous ?? clock;
}
export function sweepStrength(start, clock) {
  const phase = start === null ? 1 : (clock - start) / sweepTime;
  return phase <= 0 || phase >= 1 ? 0 : Math.sin(Math.PI * phase);
}
export function pickupRadius(reach, strength) {
  return reach + 20 * strength;
}
export function canPickUp(pod, friend, radius) {
  const dx = pod.x - friend.x, dy = pod.y - friend.y;
  return dx * dx + dy * dy < radius * radius;
}
const courses = [
  { name: 'crater', angle: 39, power: 74, meet: 0.54 },
  { name: 'ridge', angle: 47, power: 82, meet: 0.64 },
  { name: 'valley', angle: 52, power: 86, meet: 0.47 },
];
export function pathAt(shot, time, wind) {
  return {
    x: anchor.x + shot.vx * time + (wind * time * time) / 2,
    y: anchor.y + shot.vy * time + (gravity * time * time) / 2,
  };
}
export function shotVector(angle, power) {
  const rad = (angle * Math.PI) / 180;
  const speed = power * 4.6;
  return { vx: speed * Math.cos(rad), vy: -speed * Math.sin(rad) };
}
// Pick a flight time from the distance to the touched point, then solve
// the two motion equations for the velocity that passes through it.
export function aimAt(point, wind) {
  const dx = Math.max(1, point.x - anchor.x);
  const dy = point.y - anchor.y;
  const time = Math.sqrt(2 * Math.hypot(dx, dy) / gravity);
  const vx = dx / time - wind * time / 2;
  const vy = dy / time - gravity * time / 2;
  return {
    angle: Math.max(12, Math.min(76, Math.atan2(-vy, vx) * 180 / Math.PI)),
    power: Math.max(20, Math.min(100, Math.hypot(vx, vy) / 4.6)),
  };
}
export function range(chapter, difficulty) {
  const course = courses[chapter];
  const angle = course.angle + 2 * difficulty;
  const power = course.power + difficulty;
  const shot = shotVector(angle, power);
  const wind = [0, 5, -9][chapter] * (1 + difficulty * 0.5);
  const landingY = 342;
  const flight = (-shot.vy + Math.sqrt(shot.vy ** 2 + 2 * gravity * (landingY - anchor.y))) / gravity;
  const gate = pathAt(shot, flight, wind);
  return {
    ...course,
    angle,
    power,
    wind,
    gate,
    friend: pathAt(shot, flight * course.meet, wind),
    padRadius: [51, 39, 29][difficulty],
    reach: [37, 29, 23][difficulty],
  };
}

// Solve for the descending surface crossing rather than clipping the preview at an arbitrary time.
export function previewShot(angle, power, site) {
  const shot = shotVector(angle, power);
  const crossingTime = (y) =>
    (-shot.vy + Math.sqrt(shot.vy * shot.vy + 2 * gravity * (y - anchor.y))) / gravity;
  let end = crossingTime(site.gate.y);
  if (Math.abs(pathAt(shot, end, site.wind).x - site.gate.x) > site.padRadius) end = crossingTime(349);
  return Array.from({ length: 73 }, (_, i) => pathAt(shot, (end * i) / 72, site.wind));
}
