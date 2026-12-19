// Plan a small, deterministic set of roadside warnings using the road's
// sampled tangents. Ignore momentary kinks and the start gantry's sightline.
export function turnWarnings(samples, maxSigns = 13) {
  const count = samples.length;
  const stride = 4;
  const look = 15;
  if (count < 52) return [];
  const candidates = [];
  for (let index = 20; index < count - 16; index += stride) {
    const a = samples[index];
    const b = samples[(index + look) % count];
    // Heading convention matches the game: a positive angle turns left.
    const delta = Math.atan2(a.dz * b.dx - a.dx * b.dz, a.dx * b.dx + a.dz * b.dz);
    if (Math.abs(delta) >= 0.52) candidates.push({ index, direction: Math.sign(delta), strength: Math.abs(delta) });
  }
  candidates.sort((a, b) => b.strength - a.strength);
  const selected = [];
  for (const candidate of candidates) {
    if (selected.some(({ index }) => Math.min(Math.abs(index - candidate.index), count - Math.abs(index - candidate.index)) < 22)) continue;
    selected.push(candidate);
    if (selected.length >= maxSigns) break;
  }
  return selected.sort((a, b) => a.index - b.index);
}

// The player remains framed by their own heading, while the aim point
// drifts slightly toward the next bend. Never look through a hairpin or
// steer the player's car; disable this preview if facing backwards.
export function turnPreview(samples, index, heading, speedShare) {
  if (speedShare <= 0) return 0;
  const here = samples[index];
  const ahead = samples[(index + Math.round(5 + speedShare * 9)) % samples.length];
  const x = Math.sin(heading);
  const z = Math.cos(heading);
  if (x * here.dx + z * here.dz < 0.45) return 0;
  const change = Math.atan2(here.dz * ahead.dx - here.dx * ahead.dz, here.dx * ahead.dx + here.dz * ahead.dz);
  return Math.max(-1, Math.min(1, change * 1.25)) * Math.min(1, speedShare);
}
