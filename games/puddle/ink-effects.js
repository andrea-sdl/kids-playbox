const TAU = Math.PI * 2;
const note = new Path2D('M0 4V-10L10-7Q13-3 9 1Q9-3 3-4V5Q2 10-4 9Q-10 8-7 4Q-4 1 0 4Z');

export function inkNote(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  const shine = 0.5 + Math.sin(time * 3) * 0.18;
  ctx.rotate(Math.sin(time * 2) * 0.07);
  ctx.strokeStyle = '#392d40';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.65;
  ctx.shadowColor = '#eed16e';
  ctx.shadowBlur = 6;
  ctx.stroke(note);
  ctx.fillStyle = '#ffdc6b';
  ctx.fill(note);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff9ca';
  ctx.fillRect(1, -8, 1, 7);
  ctx.globalAlpha = shine;
  ctx.strokeStyle = '#fff4c4';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5 + time * 0.15;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
    ctx.lineTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5);
    ctx.stroke();
  }
  ctx.restore();
}

export function inkLantern(ctx, x, y, lit, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#282536';
  ctx.lineWidth = 3.3;
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(-2, -30);
  ctx.quadraticCurveTo(-3, -42, 5, -39);
  ctx.lineTo(5, -35);
  ctx.stroke();
  const glow = ctx.createRadialGradient(5, -30, 1, 5, -30, 17);
  glow.addColorStop(0, lit ? '#ffcd70b3' : '#aae1d983');
  glow.addColorStop(1, '#ffecb100');
  ctx.fillStyle = glow;
  ctx.fillRect(-13, -47, 36, 35);
  ctx.fillStyle = '#503e3d';
  ctx.fill(new Path2D('M0 -34L5 -38L11 -34L10 -23L6 -20L2 -23Z'));
  ctx.fillStyle = lit ? '#ffde84' : '#9ed0c3';
  ctx.fill(new Path2D('M2 -33L9 -33L8 -24L4 -24Z'));
  ctx.fillStyle = '#fff4c1';
  ctx.fillRect(4, -32, 1, 5 + Math.sin(time * 4));
  ctx.restore();
}

export function splash(ctx, x, y, age) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, 1 - age / 0.43);
  ctx.strokeStyle = '#223447';
  ctx.fillStyle = '#b8e4de';
  ctx.lineWidth = 0.85;
  for (let i = 0; i < 7; i++) {
    const dx = (i - 3) * 14 * age,
      dy = -age * (40 + 15 * (i % 3)) + 118 * age * age;
    ctx.beginPath();
    ctx.ellipse(dx, Math.min(0, dy), 1.2, 2.7, (i - 3) * 0.24, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
export function collectLetter(ctx, x, y, age, word) {
  ctx.save();
  ctx.translate(x + 8, y - 6 - age * 22);
  ctx.rotate(-0.16);
  ctx.globalAlpha = Math.min(1, (0.72 - age) * 5);
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#302232';
  ctx.fillStyle = '#fff3af';
  ctx.font = 'italic 900 12px system-ui';
  ctx.strokeText(word, 0, 0);
  ctx.fillText(word, 0, 0);
  ctx.restore();
}
