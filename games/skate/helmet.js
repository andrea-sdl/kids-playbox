// The vents cut through the curved shell. The bevel shares the shell's
// paint; the recessed wall and energy-absorbing foam have their own finish.
import * as THREE from '../../vendor/three/three.min.js';

const columns = 64;
const rows = 24;
const vents = [
  // Grid rectangles enclose the paired crown slots, side intakes and rear exhausts.
  [18, 3, 5, 6], [41, 3, 5, 6], [25, 4, 4, 7], [35, 4, 4, 7],
  [12, 11, 5, 6], [47, 11, 5, 6], [4, 12, 5, 6], [55, 12, 5, 6],
  [1, 5, 5, 5], [58, 5, 5, 5],
];

function perimeter(x, y, w, h) {
  const ring = [];
  for (let i = 0; i < w; i++) ring.push([x + i, y]);
  for (let i = 0; i < h; i++) ring.push([x + w, y + i]);
  for (let i = w; i > 0; i--) ring.push([x + i, y + h]);
  for (let i = h; i > 0; i--) ring.push([x, y + i]);
  return ring;
}

function bridge(mesh, outer, inner) {
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    mesh.index.push(outer[i], outer[j], inner[i], outer[j], inner[j], inner[i]);
  }
}

export function helmetShell(shell, liner, pointAt, color, weights) {
  const foam = new THREE.Color('#323439');
  const inside = new THREE.Color('#161b20');
  function vertex(mesh, x, y, inset, pigment) {
    const p = pointAt(x / columns * Math.PI * 2 - Math.PI, y / rows, inset);
    return mesh.vertex(...p, pigment, x / columns, y / rows, weights);
  }

  const surface = new Map();
  function grid(x, y) {
    // Weld the longitude seam and pole; leave cells inside the vents open.
    const column = y === 0 ? 0 : x % columns;
    const key = y * columns + column;
    if (!surface.has(key)) surface.set(key, vertex(shell, column, y, 0, color));
    return surface.get(key);
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      if (vents.some(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h)) continue;
      const a = grid(x, y), b = grid(x + 1, y);
      const c = grid(x, y + 1), d = grid(x + 1, y + 1);
      if (y > 0) shell.index.push(a, b, c);
      shell.index.push(b, d, c);
    }
  }

  for (const [left, top, w, h] of vents) {
    const boundary = perimeter(left, top, w, h);
    const outer = boundary.map(([x, y]) => grid(x, y));
    const cx = left + w / 2, cy = top + h / 2;
    // Project the patch onto a rounded slot. The narrow paint lip turns
    // inward before meeting a dark foam channel 1 cm behind the surface.
    function lip(mesh, size, inset, pigment) {
      return boundary.map(([x, y]) => {
        const a = Math.atan2((y - cy) / h, (x - cx) / w);
        const u = Math.cos(a), v = Math.sin(a);
        const px = cx + size * w * 0.39 * Math.sign(u) * Math.abs(u) ** 0.75;
        const py = cy + size * h * 0.46 * Math.sign(v) * Math.abs(v) ** 0.75;
        return vertex(mesh, px, py, inset, pigment);
      });
    }
    const bevel = lip(shell, 1, 0.0007, color);
    const mouth = lip(shell, 0.90, -0.0015, color);
    bridge(shell, outer, bevel);
    bridge(shell, bevel, mouth);
    bridge(liner, lip(liner, 0.90, -0.0015, foam), lip(liner, 0.77, -0.012, inside));
  }

  // The foam is visible in profile just below the shell, alongside the
  // rubber edge. Give the open underside a return towards the head.
  const ring = (y, inset, pigment) => Array.from({ length: columns }, (_, x) => vertex(liner, x, y, inset, pigment));
  const lower = ring(rows + 0.5, -0.007, foam);
  bridge(liner, ring(rows, -0.001, foam), lower);
  bridge(liner, lower, ring(rows + 0.4, -0.017, inside));
}
