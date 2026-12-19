// A handbrake move is optional. Regular steering has no lateral slip.
// Headroom and auto-throttle stay intact; a drift only changes turn-in
// and caps speed while it is actually sliding.
export const DRIFT_MIN_SPEED = 7.5;
export const MINI_BOOST_TIME = 0.9;

export function createDrift() {
  let slip = 0;
  let charge = 0;
  let direction = 0;
  return {
    reset() {
      slip = 0;
      charge = 0;
      direction = 0;
    },
    step(dt, { held, steer, speed, aligned = true, wall = false }) {
      if (wall || !aligned) charge = 0;
      // Do not repower the rear while countersteering through the same slide.
      const wanted = Math.sign(steer);
      const loading = held && Math.abs(steer) >= 0.3 && speed >= DRIFT_MIN_SPEED && !wall && aligned;
      const active = loading && (!direction || direction === wanted || Math.abs(slip) < 0.045);
      if (active) {
        direction = wanted;
        charge = Math.min(1, charge + dt / 0.43 * Math.abs(steer));
      }
      const boost = !held && charge >= 0.99 && aligned && !wall;
      if (!held) charge = 0;
      const target = active ? steer * (0.12 + 0.12 * Math.min(1, speed / 26)) : 0;
      // Same response at 30 and 60 Hz. Slip direction remains fixed as the
      // rear comes back into line, even with zero steering input.
      slip += (target - slip) * (1 - Math.exp(-dt * (active ? 9 : 6.5)));
      if (Math.abs(slip) < 0.001) {
        slip = 0;
        if (!active) direction = 0;
      }
      return { slip, charge, active, boost };
    },
  };
}
