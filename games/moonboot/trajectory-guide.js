import { Vector3 } from '../../vendor/three/three.min.js';
import { moonX, moonY } from './flight-camera.js';

// The route is projected from the real camera. Outlining it in screen space
// keeps the entire trajectory legible against bright rock and the black sky.
export function trajectoryGuide(stage) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('trajectory-guide');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="trajectory-ink"/><path class="trajectory-line"/><path class="trajectory-dashes"/><g class="impact-marker"><ellipse class="impact-shadow"/><ellipse class="impact-ring"/><path class="impact-cross"/></g></g>';
  stage.append(svg);
  const curves = svg.querySelectorAll('.trajectory-ink,.trajectory-line,.trajectory-dashes');
  const marker = svg.querySelector('.impact-marker'),
    spot = new Vector3();
  let lastArc, lastW, lastH;
  return (s, camera, viewChanged) => {
    svg.style.display = s.mode === 'aim' ? 'block' : 'none';
    if (s.mode !== 'aim') return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!viewChanged && lastArc === s.arc && w === lastW && h === lastH) return;
    lastArc = s.arc;
    lastW = w;
    lastH = h;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    const points = s.arc.map((p) => {
      spot.set(moonX(p.x), moonY(p.y), 0).project(camera);
      return [((spot.x + 1) * w) / 2, ((1 - spot.y) * h) / 2];
    });
    const path = points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join('');
    for (const curve of curves) curve.setAttribute('d', path);
    const [x, y] = points.at(-1),
      r = Math.max(9, Math.min(w, h) * 0.0145);
    marker.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    for (const ellipse of marker.querySelectorAll('ellipse')) {
      ellipse.setAttribute('rx', r);
      ellipse.setAttribute('ry', r * 0.48);
    }
    marker
      .querySelector('path')
      .setAttribute('d', 'M' + -r * 0.36 + ' 0H' + r * 0.36 + ' M0 ' + -r * 0.26 + 'V' + r * 0.26);
  };
}
