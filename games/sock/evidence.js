// The shelf shows the outline and the distinguishing mark. Opening the evidence
// plate reveals the three stitches, single feather, or salt caught in the comb.
const objects = [
  [
    ['M-3 -8 L5 -8 L4 -1 Q7 4 2 6 L-5 8 Q-9 7 -8 3 L-3 0Z', '#bd4e4b'],
    ['M-3 -7 L5 -7 M-3 -4 L4 -4 M-6 2 L-2 5', '#e9bb57', 'line'],
    ['M1 -3 L4 -3 L4 -1 L1 0Z M1 0 L4 -1 L5 2 L2 2Z M1 3 L4 2 L3 5 L0 5Z', '#f4ddac'],
  ],
  [
    ['M-9 2 Q-6 -4 -2 -1 Q0 4 -4 5 Q-8 7 -9 2Z M1 1 Q5 -4 9 0 Q11 5 5 6 Q1 6 1 1Z', '#8eb7b5'],
    ['M-2 1 Q-1 -1 1 1 M-8 1 L-10 -1 M8 0 L11 -3', '#d6a64f', 'line'],
    ['M7 -1 Q5 -6 11 -9 Q13 -4 7 -1Z', '#a67f53'],
  ],
  [
    ['M-8 -3 Q-8 -6 -5 -5 Q-5 -9 -2 -7 Q0 -11 2 -7 Q5 -10 6 -6 Q10 -6 9 -3 L8 0 L-8 0Z', '#f4cbaa'],
    ['M-7 0 L-7 7 M-4 0 L-4 7 M-1 0 L-1 7 M2 0 L2 7 M5 0 L5 7 M8 0 L8 7', '#d6aa70', 'line'],
    ['M3 -2 Q-5 4 2 6 Q6 9 4 10', '#5b9b80', 'line'],
  ],
].map((parts) => parts.map(([d, color, style]) => [new Path2D(d), color, style]));
export function drawEvidence(ctx, id, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [path, color, style] of objects[id]) {
    if (style === 'line') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.stroke(path);
    } else {
      ctx.fillStyle = color;
      ctx.fill(path);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#352634';
      ctx.stroke(path);
    }
  }
  ctx.restore();
}
