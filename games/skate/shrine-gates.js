// Three entrances along Sakura Hill. Posts meet the sampled pavement while
// the lintels stay level across the sloping street.
import * as THREE from '../../vendor/three/three.min.js';
import { HALF_WIDTH } from './world.js';

const post = new THREE.CylinderGeometry(0.44, 0.5, 1, 24);
const ring = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const box = new THREE.BoxGeometry(1, 1, 1);
const tassel = new THREE.CylinderGeometry(0.052, 0.14, 0.43, 12);
const span = HALF_WIDTH + 1.8;
// Ahead of the box jumps, outside their landing arcs.
export const SHRINE_STATIONS = [156, 531];

// The bowed lintel is a single timber. A continuous bevel catches the sun
// along the rain cap and leaves the projecting cut ends visible from below.
function lintel(width, height, depth, upturn) {
  const shape = new THREE.Shape();
  const ends = 22;
  const rise = (i) => upturn * Math.pow((i / ends) * 2 - 1, 4);
  shape.moveTo(-width / 2, rise(0));
  for (let i = 1; i <= ends; i++) shape.lineTo((i / ends - 0.5) * width, rise(i));
  for (let i = ends; i >= 0; i--) shape.lineTo((i / ends - 0.5) * width, rise(i) + height);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.024,
    bevelThickness: 0.025, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}

function foldedPaper() {
  // The cut sheets alternate forward and back at the folds. Give both
  // faces their own normals, so reflected light follows the physical folds.
  const contour = [[0, 0], [0.19, 0], [0.12, -0.23], [0.28, -0.23],
    [0.18, -0.47], [0.34, -0.47], [0.17, -0.72], [0.02, -0.72],
    [0.11, -0.49], [-0.05, -0.49], [0.03, -0.25], [-0.12, -0.25]];
  const paper = new THREE.Shape(contour.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(paper, { depth: 0.008, bevelEnabled: false });
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, pos.getZ(i) + 0.16 * Math.abs(Math.sin(pos.getY(i) * 6.5)));
  }
  geo.computeVertexNormals();
  return geo;
}

function shrineRope(batch, middle, y, z, place) {
  const run = span - 0.26;
  const height = (t) => 7.24 - 0.78 * (1 - (2 * t - 1) ** 2);
  // Three wound strands form one rope. The taper tightens near the lashings.
  for (let k = 0; k < 3; k++) {
    const points = [];
    for (let i = 0; i <= 192; i++) {
      const t = i / 192, a = t * Math.PI * 48 + k * Math.PI * 2 / 3;
      const r = 0.039 + 0.037 * Math.sin(Math.PI * t);
      points.push(new THREE.Vector3((2 * t - 1) * run, height(t) + r * Math.cos(a), -0.34 + r * Math.sin(a)));
    }
    const strand = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 192, 0.065, 6, false);
    batch.add(strand, place(middle, y, z), ['#b49059', '#c4a26c', '#9d7c4c'][k]);
    strand.dispose();
  }
  const paper = foldedPaper();
  for (let i = 1; i <= 9; i++) {
    const t = i / 10, x = middle + (2 * t - 1) * run, at = y + height(t);
    if (i % 2) {
      batch.add(paper, place(x, at - 0.036, z - 0.39, 0.18 * Math.sin(i * 2)), '#fff7dd');
    } else {
      batch.add(tassel, place(x, at - 0.25, z - 0.34), '#b69253');
      batch.add(ring, place(x, at - 0.12, z - 0.34, 0, 0.14, 0.065, 0.14), '#8e734e');
    }
  }
  paper.dispose();
}

// A smaller unpainted gate stands at the foot of the pagoda steps. Its
// opening faces the street and both pillars sit outside the stair treads.
function pagodaApproach(lot, batches, terrain, place) {
  const x = lot.x - lot.side * (lot.front + 0.65);
  const z = lot.z;
  const top = lot.floor + 3.40;
  for (const side of [-1, 1]) {
    const pz = z + side * 1.65;
    const floor = terrain(x, pz);
    batches.granite.add(ring, place(x, floor + 0.10, pz, 0, 0.59, 0.34, 0.59), '#d0ccbd', 0, 1.4);
    batches.timber.add(post, place(x, (top + floor) / 2, pz, 0, 0.36, top - floor, 0.36), '#e3b585', 0, 1.3);
  }
  batches.timber.add(ring, place(x, top, z, 0, 0.42, 4.77, 0.42, Math.PI / 2), '#d6a679', 0, 1.5);
  batches.timber.add(box, place(x, top - 0.68, z, 0, 0.20, 0.22, 4.19), '#b98b60', 0, 1.5);
}

export function shrineGates(hill, pagoda, terrain, batches, place, beam) {
  pagodaApproach(pagoda, batches, terrain, place);
  for (const [site, z] of SHRINE_STATIONS.entries()) {
    const middle = hill.center(z), y = hill.base(z) - 0.4;
    const structure = site === 0 ? batches.lacquer : batches.granite;
    const tint = site === 0 ? '#d84a2b' : '#e6e2d4';
    const curve = 0.52;
    const rise = (x) => curve * (x / (span + 2.0)) ** 4;
    for (const side of [-1, 1]) {
      const foot = middle + side * span, crown = foot - side * 0.52;
      const ground = terrain(foot, z);
      const root = new THREE.Vector3(foot, ground + 0.20, z);
      const top = new THREE.Vector3(crown, y + 9.02 + rise(crown - middle), z);
      batches.granite.add(ring, place(foot, ground + 0.14, z, 0, 1.35, 0.46, 1.35), '#d0ccbd', 0, 1.4);
      batches.granite.add(post, place(foot, ground + 0.41, z, 0, 1.17, 0.29, 1.17), '#e1dccc', 0, 1.4);
      structure.add(post, beam(root, top, 0.91), tint, 0, 2.35);
      if (site === 0) {
        const collarTop = root.clone().lerp(top, 0.13);
        batches.lacquer.add(ring, beam(root, collarTop, 0.95), '#292d30', 0, 2);
        batches.metal.add(ring, place(collarTop.x, collarTop.y, z, 0, 0.94, 0.065, 0.94), '#75694d');
      }
      structure.add(box, place(crown, top.y - 0.14, z, 0, 1.24, 0.31, 0.96), tint, 0, 1.8);
      const pin = foot - side * 0.42 + side * 0.59;
      structure.add(box, place(pin, y + 7.63, z, 0, 0.27, 0.20, 0.68, 0.11), tint, 0, 1.5);
    }
    const upper = lintel(2 * span + 3.5, 0.42, 0.86, curve);
    structure.add(upper, place(middle, y + 8.98, z), tint, 0, 2.3);
    upper.dispose();
    const cap = lintel(2 * span + 4.0, 0.23, 1.17, curve);
    const cover = site === 0 ? batches.metal : structure;
    cover.add(cap, place(middle, y + 9.42, z), site === 0 ? '#52675f' : '#c7c7bc', 0, 1.95);
    cap.dispose();
    structure.add(box, place(middle, y + 7.32, z, 0, 2 * span + 1.54, 0.46, 0.50), tint, 0, 2.2);
    structure.add(box, place(middle, y + 8.27, z, 0, 0.72, 1.48, 0.48), tint, 0, 1.65);
    if (site !== 0) continue;
    batches.metal.add(box, place(middle, y + 8.29, z - 0.28, 0, 0.81, 1.15, 0.095), '#ab8d48');
    batches.lacquer.add(box, place(middle, y + 8.29, z - 0.34, 0, 0.715, 1.05, 0.048), '#30353a');
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * Math.PI / 5;
      batches.metal.add(ring, place(middle + 0.131 * Math.sin(a), y + 8.29 + 0.131 * Math.cos(a),
        z - 0.376, 0, 0.19, 0.032, 0.19, Math.PI / 2), '#d9b866');
    }
    shrineRope(batches.small, middle, y, z, place);
  }
}
