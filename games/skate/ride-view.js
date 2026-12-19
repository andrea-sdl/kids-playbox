// Keeps the nearest approach readable when a phone is turned on its side.
// Grow vertical FOV gradually as the view narrows instead of cutting the
// rider out of frame. Speed changes distance a little more than angle.
export function chaseFraming(aspect, speed) {
  const narrow = Math.min(1, Math.max(0, (1 - aspect) / .55));
  const fast = Math.min(1, Math.max(0, speed / 20));
  return {
    distance: 3.05 + narrow * .82 + fast * .68,
    shoulder: .50 * (1 - narrow * .52),
    height: 1.48 + narrow * .33,
    reach: 8.5 + fast * 4 + narrow * 1.5,
    fov: 57 + fast * 5 + narrow * 8,
    lift: 1.50 - narrow * .40,
  };
}

// A steering pad and the jump surface each own their active touch. A
// second finger cannot steal a held action, and only its owner can end it.
export function pointerOwner() {
  let active = null;
  return {
    start(id) {
      if (active !== null) return false;
      active = id;
      return true;
    },
    end(id) {
      if (active !== id) return false;
      active = null;
      return true;
    },
    reset() {
      active = null;
    },
  };
}

// Keep collision steps short after a missed paint, without making every
// good 60 Hz frame run the physics twice. The caller caps dt at 50 ms.
export function rideStepCount(dt) {
  return Math.max(1, Math.ceil(dt / .028));
}
