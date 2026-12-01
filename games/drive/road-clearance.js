import { ROAD_WIDTH } from './world.js';

// A balanced spatial index of the same road samples used to place scenery
// and shape the terrain. Each split discards the half that cannot be nearer.
const CELL = 40;
const LAST_RING = 399;

function split(points, axis = 'x') {
  if (!points.length) return null;
  points.sort((a, b) => a.sample[axis] - b.sample[axis]);
  const middle = Math.floor(points.length / 2);
  const node = points[middle];
  const next = axis === 'x' ? 'z' : 'x';
  node.axis = axis;
  node.before = split(points.slice(0, middle), next);
  node.after = split(points.slice(middle + 1), next);
  return node;
}

// Exact ties used the first road sample found by the original grid search:
// nearest cell ring first, then column, row and position along the circuit.
function cellRing(point, cx, cz) {
  return Math.max(Math.abs(point.cx - cx), Math.abs(point.cz - cz));
}

function earlier(point, best, cx, cz) {
  const order = cellRing(point, cx, cz) - cellRing(best, cx, cz)
    || point.cx - best.cx || point.cz - best.cz || point.index - best.index;
  return order < 0;
}

export class Clearance {
  constructor(samples) {
    this.fallback = samples[0];
    const points = [];
    for (let i = 0; i < samples.length; i += 3) {
      const sample = samples[i];
      points.push({ sample, index: i, cx: Math.floor(sample.x / CELL), cz: Math.floor(sample.z / CELL) });
    }
    this.root = split(points);
  }

  nearest(x, z) {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    let best = null;
    let bestDistance = Infinity;
    function search(node) {
      if (!node) return;
      const dx = node.sample.x - x;
      const dz = node.sample.z - z;
      const distance = dx * dx + dz * dz;
      if (Number.isFinite(distance) && distance <= bestDistance && cellRing(node, cx, cz) <= LAST_RING) {
        if (distance < bestDistance || earlier(node, best, cx, cz)) {
          best = node;
          bestDistance = distance;
        }
      }
      const offset = node.axis === 'x' ? dx : dz;
      const first = offset > 0 ? node.before : node.after;
      const other = offset > 0 ? node.after : node.before;
      search(first);
      if (offset * offset <= bestDistance) search(other);
    }
    search(this.root);
    return { sample: best?.sample ?? this.fallback, distance: Math.sqrt(bestDistance) };
  }

  isClear(x, z, radius) {
    return this.nearest(x, z).distance > ROAD_WIDTH / 2 + 3 + radius;
  }
}
