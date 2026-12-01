export function missionChart(stage) {
  const canvas = document.createElement('canvas');
  canvas.className = 'mission-chart';
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  let lastArc, lastAim, lastX, lastY, lastWidth, lastHeight, top, rightEdge;
  return ({ site, mode, position, trail, arc, aboard }) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      ratio = Math.min(((devicePixelRatio || 1) * canvas.getBoundingClientRect().width) / Math.max(1, w), 4);
    const W = Math.round(w * ratio),
      H = Math.round(h * ratio);
    if (mode === 'aim' && lastAim && arc === lastArc && lastX === position.x && lastY === position.y &&
        lastWidth === W && lastHeight === H) return;
    if (arc !== lastArc) {
      rightEdge = Math.max(site.gate.x + site.padRadius, arc.at(-1).x) + 35;
      top = Math.min(0, site.friend.y);
      for (const point of arc) top = Math.min(top, point.y);
      top -= 5;
    }
    lastAim = mode === 'aim';
    lastX = position.x;
    lastY = position.y;
    lastWidth = W;
    lastHeight = H;
    lastArc = arc;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const x = (v) => 7 + (v / rightEdge) * (w - 14);
    const y = (v) => 3 + ((v - top) / (350 - top)) * (h - 11);
    ctx.strokeStyle = '#7fa3a8';
    ctx.beginPath();
    ctx.moveTo(6, h - 8);
    ctx.lineTo(w - 6, h - 8);
    ctx.stroke();
    ctx.strokeStyle = '#ffe0a2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    (mode === 'aim' ? arc : trail).forEach((p, i) => {
      if (i) ctx.lineTo(x(p.x), y(p.y));
      else ctx.moveTo(x(p.x), y(p.y));
    });
    ctx.stroke();
    ctx.fillStyle = '#a4f6db';
    ctx.fillRect(
      x(site.gate.x - site.padRadius),
      y(342) - 1,
      x(site.gate.x + site.padRadius) - x(site.gate.x - site.padRadius),
      3,
    );
    if (!aboard) {
      ctx.fillStyle = '#ffcb6d';
      ctx.beginPath();
      ctx.arc(x(site.friend.x), y(site.friend.y), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x(position.x), y(position.y), 2.7, 0, Math.PI * 2);
    ctx.fill();
  };
}
