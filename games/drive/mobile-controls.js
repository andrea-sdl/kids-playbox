// The car already accelerates on its own. Forward stick adds no boost; pulling
// it back slows the car without overloading steering or the separate drift pad.
export const brakeAmount = (stickY) => Math.min(1, Math.max(0, (-stickY - 0.18) / 0.82));

export function steeringFromControls(left, right, analog) {
  // Keep the keyboard an immediate override, even when a sensor is enabled.
  return left || right ? Number(right) - Number(left) : analog;
}
