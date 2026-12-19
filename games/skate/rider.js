// The rider and what they ride: a skateboard, a snowboard or a bicycle.
//
// The rider is one continuous body, not a set of loose parts. A skeleton
// of bones sits inside it, and every point of the skin and the clothes
// follows the bones near it, so knees, elbows, wrists and the waist bend as
// one smooth surface. The body is shaped ring by ring from tables of real
// proportions (about seven and a half heads tall): shoulders wider than
// hips, a chest, shoulder blades, thighs, calves and tapering forearms.
// Clothes are a second layer with thickness, hems and folds. The rider
// has a sculpted face with a tintable pigment map. Fingers close around
// the bars or the board.
//
// Each frame the pose is worked out the same way as before: two-bone IK
// keeps the feet on the board or pedals and sends the hands where the pose
// wants them. The joints it finds then place the bones.
//
// A board points along +z (the way of travel) and the rider stands
// sideways on it, facing +x, looking ahead over the front shoulder. On the
// bicycle the rider faces the way of travel, standing on the pedals with
// their hands on the bars.

import * as THREE from '../../vendor/three/three.min.js';
import { loadModel } from '../../assets/scenery/packed-model.js';
import { fitHairstyle, hairstyle } from './hair.js';
import { boardTexture, bumpTexture } from './textures.js';
import { normalMapFrom } from '../../gfx/surface.js';
import { helmetShell } from './helmet.js';
import { movingHem } from './rider-cloth.js';

const THIGH = 0.44;
const SHIN = 0.44;
const UPPER_ARM = 0.29;
const FOREARM = 0.28;
// How high the ankle joint is above the sole of the shoe.
const ANKLE = 0.085;
const MAX_CARVE_LEAN = 0.46;
// Height of the board's top, and how far apart the feet are.
const DECK = { skate: 0.1, snow: 0.045, bike: 0 };
const FEET = { skate: 0.25, snow: 0.29, bike: 0.13 };
// The bicycle, a hardtail mountain bike, seen from its left side:
// [forward, up] in meters. The fork runs straight down the steering axis
// from `headLow` (the fork's crown) to the front axle.
const WHEEL = 0.33;
const BIKE = {
  rear: [-0.5, WHEEL], front: [0.6, WHEEL], crank: [0, 0.3], seat: [-0.2, 0.8],
  head: [0.334, 0.901], headLow: [0.389, 0.783], bar: [0.385, 1], grip: 0.27, pedal: 0.17,
};

/* ---------- The body's measurements ---------- */

// The body is built standing straight with its arms down (the "rest"
// pose), then the bones move it. Heights here are in that pose.
const REST_HIPS = 1;
// Half the distance between the hip joints, and between the shoulders.
// One build for every rider: athletic, and neither a girl's nor a boy's.
const HIP = 0.095;
const SHOULDER = 0.185;
// Above the hips: where the spine bends, the chest, and the head's middle.
const WAIST_Y = 0.18;
const CHEST_Y = 0.48;
const HEAD_Y = 0.215;
const REST_HEAD = REST_HIPS + CHEST_Y + HEAD_Y;
// The head is a real person's size, a touch generous so the simple face
// still reads from a distance, and lifted to keep the chin off the collar.
const HEAD_SIZE = 1;
const HEAD_LIFT = 0.004;

// The trunk from the crotch to the neck: [height above the hips, half
// width, how far the front is from the spine, how far the back is].
const TORSO = [
  [-0.105, 0.075, 0.06, 0.07],
  [-0.06, 0.15, 0.092, 0.112],
  [0, 0.166, 0.1, 0.12],
  [0.06, 0.16, 0.102, 0.108],
  [0.12, 0.154, 0.098, 0.09],
  [0.19, 0.15, 0.095, 0.084],
  [0.27, 0.15, 0.106, 0.09],
  [0.35, 0.168, 0.122, 0.1],
  [0.42, 0.186, 0.12, 0.108],
  [0.475, 0.19, 0.098, 0.102],
  [0.505, 0.17, 0.082, 0.09],
  [0.53, 0.122, 0.07, 0.078],
  [0.545, 0.094, 0.064, 0.068],
  [0.57, 0.07, 0.06, 0.062],
];
// An arm from just above the shoulder to the wrist, and a leg from inside
// the hip to the ankle: [distance down, front, back, outer side, inner side].
const ARM = [
  [-0.05, 0.01, 0.01, 0.01, 0.01],
  [-0.042, 0.03, 0.03, 0.03, 0.03],
  [-0.02, 0.046, 0.048, 0.045, 0.045],
  [0.02, 0.066, 0.068, 0.068, 0.06],
  [0.07, 0.066, 0.068, 0.07, 0.059],
  [0.13, 0.062, 0.061, 0.06, 0.056],
  [0.2, 0.056, 0.056, 0.053, 0.052],
  [0.26, 0.05, 0.051, 0.05, 0.049],
  [0.29, 0.052, 0.057, 0.054, 0.053],
  [0.33, 0.055, 0.053, 0.057, 0.053],
  [0.39, 0.054, 0.049, 0.055, 0.05],
  [0.47, 0.042, 0.039, 0.043, 0.04],
  [0.54, 0.029, 0.028, 0.026, 0.025],
  [0.585, 0.029, 0.028, 0.021, 0.02],
];
const LEG = [
  [-0.07, 0.03, 0.03, 0.03, 0.03],
  [-0.04, 0.075, 0.08, 0.075, 0.07],
  [0, 0.09, 0.098, 0.09, 0.082],
  [0.06, 0.092, 0.094, 0.09, 0.082],
  [0.14, 0.088, 0.086, 0.084, 0.078],
  [0.24, 0.078, 0.075, 0.074, 0.07],
  [0.34, 0.066, 0.062, 0.062, 0.06],
  [0.41, 0.0626, 0.0583, 0.0605, 0.0594],
  [0.44, 0.0626, 0.0562, 0.0594, 0.0583],
  [0.48, 0.0562, 0.0583, 0.0572, 0.0562],
  [0.55, 0.055, 0.078, 0.068, 0.063],
  [0.62, 0.052, 0.073, 0.063, 0.058],
  [0.72, 0.0418, 0.0484, 0.0462, 0.044],
  [0.81, 0.034, 0.036, 0.035, 0.034],
  [0.87, 0.034, 0.038, 0.034, 0.034],
  [0.9, 0.03, 0.03, 0.03, 0.03],
];

// The bones. Each side has eight, after the three in the middle.
const HIPS = 0;
const CHEST = 1;
const HEAD = 2;
const UPPER = 0;
const FORE = 1;
const HAND = 2;
const KNUCKLES = 3;
const FINGERS = 4;
const THIGH_BONE = 5;
const SHIN_BONE = 6;
const FOOT = 7;
// One more bone hangs from the head: loose hair swings on it.
const SWAY = 19;
const BONES = 20;

function boneOf(side, part) {
  return 3 + (side > 0 ? 8 : 0) + part;
}

const UP = new THREE.Vector3(0, 1, 0);

/* ---------- Pictures ---------- */

// Detail a shape can't give comes from pictures in art/: the weave of
// cloth and the strands of hair (gray, so the chosen colors tint
// them). They load once, in the background. A rider built before they
// arrive starts with its drawn-in-code look and is dressed again when
// they do; if one never arrives, the rider simply stays as it was.
const PICTURES = ['rider-twill', 'rider-knit', 'rider-fleece', 'rider-shell', 'rider-hair', 'rider-face', 'rider-drape', 'rider-denim'];
const pictures = {};
const fitting = new Set();
let asked = false;

function askPictures() {
  if (asked || typeof Image === 'undefined') {
    return;
  }
  asked = true;
  PICTURES.forEach((name) => {
    if (name === 'rider-face' && headTemplate) return;
    const image = new Image();
    image.onload = () => {
      pictures[name] = image;
      fitting.forEach((dress) => dress());
    };
    image.src = new URL(`./art/${name}.webp`, import.meta.url).href;
  });
}

// The color skin really has under the sun: the shop's swatch is the lit
// color, so the surface itself is a little darker and richer.
function skinTone(color) {
  const tone = new THREE.Color(color);
  // Pale swatches need the most taking down; dark ones are nearly right.
  const pale = smooth(0.08, 0.6, tone.g);
  return tone.setRGB(tone.r * (0.92 - 0.18 * pale), tone.g * (0.82 - 0.32 * pale), tone.b * (0.74 - 0.38 * pale));
}

// A gray detail picture as a repeating surface, and the bumps in it.
function detailTextures(image, strength) {
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return { map, bumps: normalMapFrom(image, { strength }) };
}

function smooth(from, to, value) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// A row of a measurement table at any height in between its rows.
function measure(table, at) {
  if (at <= table[0][0]) {
    return table[0];
  }
  for (let i = 1; i < table.length; i += 1) {
    if (at <= table[i][0]) {
      const a = table[i - 1];
      const b = table[i];
      const t = smooth(0, 1, (at - a[0]) / (b[0] - a[0]));
      return a.map((value, k) => value + (b[k] - value) * t);
    }
  }
  return table[table.length - 1];
}

function mat(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...options });
}

function shadowed(mesh) {
  mesh.castShadow = true;
  return mesh;
}

// A ball squashed into any rounded shape.
function blob(sx, sy, sz, material, segments = 14) {
  const mesh = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.round(segments * 0.7)), material));
  mesh.scale.set(sx, sy, sz);
  return mesh;
}

const tmp = new THREE.Vector3();

function placeLimb(mesh, a, b) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  tmp.copy(b).sub(a).normalize();
  mesh.quaternion.setFromUnitVectors(UP, tmp);
}

// Where the middle joint (knee, elbow) goes so the bones reach the target,
// bending toward `pole`. Writes the joint and the reached end.
const ikDir = new THREE.Vector3();
const ikBend = new THREE.Vector3();

function twoBone(root, target, first, second, pole, joint, end) {
  ikDir.copy(target).sub(root);
  const distance = Math.min(first + second - 0.001, Math.max(Math.abs(first - second) + 0.01, ikDir.length()));
  ikDir.normalize();
  const angle = Math.acos(Math.min(1, Math.max(-1, (first * first + distance * distance - second * second) / (2 * first * distance))));
  ikBend.copy(pole).addScaledVector(ikDir, -pole.dot(ikDir)).normalize();
  joint.copy(root).addScaledVector(ikDir, first * Math.cos(angle)).addScaledVector(ikBend, first * Math.sin(angle));
  end.copy(root).addScaledVector(ikDir, distance);
}

// Joins the plain meshes right inside a group into one mesh per material,
// so a bike frame is a few things to draw instead of dozens.
function fuse(group) {
  const sets = new Map();
  [...group.children].forEach((child) => {
    if (!child.isMesh || Array.isArray(child.material)) {
      return;
    }
    child.updateMatrix();
    // Some shapes share their corner points and some don't; joined ones
    // must all be the same kind.
    const own = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    const piece = own.applyMatrix4(child.matrix);
    if (!sets.has(child.material)) {
      sets.set(child.material, []);
    }
    sets.get(child.material).push(piece);
    group.remove(child);
  });
  sets.forEach((pieces, material) => {
    group.add(shadowed(new THREE.Mesh(THREE.mergeGeometries(pieces), material)));
    pieces.forEach((piece) => piece.dispose());
  });
}

/* ---------- Sculpting ---------- */

// How many times the cloth weave repeats per meter.
const WEAVE = 8;
const AXIS_X = [1, 0, 0];
const AXIS_Z = [0, 0, 1];
const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();

function asWeights(weights, x, y, z) {
  if (typeof weights === 'number') {
    return [[weights, 1]];
  }
  if (typeof weights === 'function') {
    return weights(x, y, z);
  }
  return weights;
}

// Collects the points and triangles of everything made of one material,
// each point knowing its color and which bones it follows.
class Sculpt {
  constructor() {
    this.position = [];
    this.color = [];
    this.uv = [];
    // Where the cloth's weave falls: kept apart from `uv`, so a printed
    // top can carry its picture and still have a weave.
    this.weave = [];
    this.bones = [];
    this.weights = [];
    this.index = [];
    this.seams = [];
  }

  vertex(x, y, z, color, u, v, weights, weaveU = u, weaveV = v) {
    const i = this.position.length / 3;
    this.position.push(x, y, z);
    this.color.push(color.r, color.g, color.b);
    this.uv.push(u, v);
    this.weave.push(weaveU, weaveV);
    const list = asWeights(weights, x, y, z);
    for (let k = 0; k < 4; k += 1) {
      this.bones.push(list[k] ? list[k][0] : 0);
      this.weights.push(list[k] ? list[k][1] : 0);
    }
    return i;
  }

  // Turns the triangles added since `start` to face away from `center`,
  // judging by the triangle at `probe`.
  faceOut(start, probe, center) {
    const [a, b, c] = [0, 1, 2].map((k) => this.index[probe + k] * 3);
    const p = this.position;
    edgeA.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
    edgeB.set(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]);
    edgeA.cross(edgeB);
    const out = edgeA.x * (p[a] - center[0]) + edgeA.y * (p[a + 1] - center[1]) + edgeA.z * (p[a + 2] - center[2]);
    if (out < 0) {
      for (let k = start; k < this.index.length; k += 3) {
        [this.index[k + 1], this.index[k + 2]] = [this.index[k + 2], this.index[k + 1]];
      }
    }
  }

  // A tube through a list of rings. A ring has a middle (`at`), and how
  // far it reaches (`r`): one number, or [front, back, +side, -side] along
  // its two axes `u` and `v` (x and z unless given).
  // `map` places a picture on it instead of the cloth weave: a fixed spot
  // [u, v], or (share of the way around, ring) => [u, v].
  tube(rings, { around = 16, color, weights, capStart = false, capEnd = false, map = null } = {}) {
    const spot = (share, ring) => (typeof map === 'function' ? map(share, ring) : map);
    const first = this.position.length / 3;
    const start = this.index.length;
    const row = around + 1;
    let run = 0;
    rings.forEach((ring, i) => {
      if (i > 0) {
        run += Math.hypot(ring.at[0] - rings[i - 1].at[0], ring.at[1] - rings[i - 1].at[1], ring.at[2] - rings[i - 1].at[2]);
      }
      const r = typeof ring.r === 'number' ? [ring.r, ring.r, ring.r, ring.r] : ring.r;
      const u = ring.u || AXIS_X;
      const v = ring.v || AXIS_Z;
      const girth = (r[0] + r[1] + r[2] + r[3]) * 1.6;
      for (let j = 0; j <= around; j += 1) {
        const angle = (j / around) * Math.PI * 2;
        const cu = Math.cos(angle);
        const cv = Math.sin(angle);
        const fold = ring.wrinkle ? ring.wrinkle(ring.distance, angle) : 0;
        const pu = cu * ((cu >= 0 ? r[0] : r[1]) + fold);
        const pv = cv * ((cv >= 0 ? r[2] : r[3]) + fold);
        const woven = [(j / around) * girth * WEAVE, run * WEAVE];
        const [tu, tv] = map ? spot(j / around, ring) : woven;
        this.vertex(
          ring.at[0] + u[0] * pu + v[0] * pv, ring.at[1] + u[1] * pu + v[1] * pv, ring.at[2] + u[2] * pu + v[2] * pv,
          ring.color || color, tu, tv, ring.weights || weights, woven[0], woven[1],
        );
      }
      this.seams.push([first + i * row, first + i * row + around]);
      if (i > 0) {
        for (let j = 0; j < around; j += 1) {
          const a = first + (i - 1) * row + j;
          const c = a + row;
          this.index.push(a, c, a + 1, a + 1, c, c + 1);
        }
      }
    });
    const cap = (ring, base, flip) => {
      const [tu, tv] = map ? spot(0.5, ring) : [0, 0];
      const middle = this.vertex(ring.at[0], ring.at[1], ring.at[2], ring.color || color, tu, tv, ring.weights || weights);
      for (let j = 0; j < around; j += 1) {
        this.index.push(middle, base + j + (flip ? 1 : 0), base + j + (flip ? 0 : 1));
      }
    };
    if (capStart) {
      cap(rings[0], first, false);
    }
    if (capEnd) {
      cap(rings[rings.length - 1], first + (rings.length - 1) * row, true);
    }
    // Judge by a ring with some width to it.
    let wide = 1;
    for (let i = 1; i < rings.length - 1; i += 1) {
      const size = (ring) => (typeof ring.r === 'number' ? ring.r : ring.r[0] + ring.r[2]);
      if (size(rings[i]) > size(rings[wide])) {
        wide = i;
      }
    }
    const probe = start + (wide - 1) * around * 6 + 3;
    const [a, b] = [rings[wide - 1].at, rings[wide].at];
    this.faceOut(start, probe, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }

  // A tube along a curved line through `points`: a lock of hair, a strap,
  // a finger. `radius` is a number or (0 to 1 along it) => a number or
  // [across, tall]; `tall` is measured toward `up`.
  path(points, radius, { around = 8, steps = points.length * 3, up = [0, 1, 0], ...options } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const rings = [];
    const lift = new THREE.Vector3();
    const across = new THREE.Vector3();
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const at = curve.getPoint(t);
      const along = curve.getTangent(t);
      lift.fromArray(up);
      lift.addScaledVector(along, -lift.dot(along));
      if (lift.lengthSq() < 1e-6) {
        lift.set(1, 0, 0).addScaledVector(along, -along.x);
      }
      lift.normalize();
      across.crossVectors(lift, along);
      const size = typeof radius === 'function' ? radius(t) : radius;
      const [wide, tall] = typeof size === 'number' ? [size, size] : size;
      rings.push({ at: at.toArray(), u: across.toArray(), v: lift.toArray(), r: [wide, wide, tall, tall] });
    }
    this.tube(rings, { around, capStart: true, capEnd: true, ...options });
  }

  // A sheet of points, `rows` by `cols`, from make(row, col) => { at,
  // color }. `center` is a point inside the shape it wraps around.
  grid(rows, cols, make, { weights, center, wrap = true } = {}) {
    const first = this.position.length / 3;
    const start = this.index.length;
    for (let i = 0; i <= rows; i += 1) {
      for (let j = 0; j <= cols; j += 1) {
        const made = make(i, j);
        const [u, v] = made.uv || [(j / cols) * 12, (i / rows) * 6];
        this.vertex(made.at[0], made.at[1], made.at[2], made.color, u, v, weights);
      }
      if (wrap) {
        this.seams.push([first + i * (cols + 1), first + i * (cols + 1) + cols]);
      }
      if (i > 0) {
        for (let j = 0; j < cols; j += 1) {
          const a = first + (i - 1) * (cols + 1) + j;
          const c = a + cols + 1;
          this.index.push(a, c, a + 1, a + 1, c, c + 1);
        }
      }
    }
    const probe = start + (Math.floor(rows / 2) * cols + Math.floor(cols / 4)) * 6;
    this.faceOut(start, probe, center);
  }

  // Any ready-made shape, moved into place by `matrix`.
  solid(geometry, matrix, color, weights) {
    const first = this.position.length / 3;
    const place = geometry.attributes.position;
    for (let i = 0; i < place.count; i += 1) {
      tmp.fromBufferAttribute(place, i).applyMatrix4(matrix);
      this.vertex(tmp.x, tmp.y, tmp.z, color, 0, 0, weights);
    }
    if (geometry.index) {
      for (let i = 0; i < geometry.index.count; i += 1) {
        this.index.push(first + geometry.index.getX(i));
      }
    } else {
      for (let i = 0; i < place.count; i += 1) {
        this.index.push(first + i);
      }
    }
    geometry.dispose();
  }

  // A ball stretched to `size`, at `at`, turned by `turn` (x, y, z angles).
  ball(at, size, color, weights, { segments = 10, turn = [0, 0, 0] } = {}) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...size),
    );
    this.solid(new THREE.SphereGeometry(1, segments, Math.max(4, Math.round(segments * 0.7))), matrix, color, weights);
  }

  // A box with rounded edges. `soft` is how finely the edges are rounded;
  // 0 leaves them sharp, for small things nobody sees up close.
  block(at, size, color, weights, turn = [0, 0, 0], soft = 2) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(1, 1, 1),
    );
    const round = Math.min(size[0], size[1], size[2]) * 0.3;
    const shape = soft > 0 ? new THREE.RoundedBoxGeometry(size[0], size[1], size[2], soft, round) : new THREE.BoxGeometry(size[0], size[1], size[2]);
    this.solid(shape, matrix, color, weights);
  }

  get empty() {
    return this.index.length === 0;
  }

  // The finished mesh, ready to be bound to a skeleton.
  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(this.weave, 2));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bones, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weights, 4));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    // Where a tube's surface meets itself, share the light across the join.
    const normal = geometry.attributes.normal;
    this.seams.forEach(([a, b]) => {
      tmp.set(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
      normal.setXYZ(a, tmp.x, tmp.y, tmp.z);
      normal.setXYZ(b, tmp.x, tmp.y, tmp.z);
    });
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Its bones move it far from where it was built.
    mesh.frustumCulled = false;
    return mesh;
  }
}

/* ---------- The board ---------- */

// A rounded-end board seen from above, pushed up into a thin slab, with
// the nose and tail bent up.
function boardGeometry(width, length, thickness, kick) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const geometry = new THREE.BufferGeometry();
  const rows = 48;
  const across = 8;
  const radius = width / 2;
  const half = length / 2;
  const faceSize = (rows + 1) * (across + 1);
  const deckIndex = (r, c) => r * (across + 1) + c;
  for (let r = 0; r <= rows; r += 1) {
    const z = length * (r / rows - 0.5);
    const tip = Math.max(0, Math.abs(z) - half + radius);
    const span = Math.sqrt(Math.max(0.000001, radius * radius - tip * tip));
    for (let c = 0; c <= across; c += 1) {
      const x = span * (2 * c / across - 1);
      positions.push(x, kick(Math.abs(z)) + 0.005 * (x / radius) ** 2 + thickness, z);
      uvs.push(0.5 + x / width, 0.5 - z / length);
    }
  }
  for (let i = 0; i < faceSize; i += 1) {
    positions.push(positions[i * 3], positions[i * 3 + 1] - thickness, positions[i * 3 + 2]);
    uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < across; c += 1) {
      const a = deckIndex(r, c), b = deckIndex(r + 1, c);
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const topIndices = indices.length;
  geometry.addGroup(0, topIndices, 0);
  for (let i = 0; i < topIndices; i += 3) indices.push(indices[i] + faceSize, indices[i + 2] + faceSize, indices[i + 1] + faceSize);
  geometry.addGroup(topIndices, topIndices, 1);
  const rim = [];
  for (let r = 0; r <= rows; r += 1) rim.push(deckIndex(r, 0));
  for (let c = 1; c <= across; c += 1) rim.push(deckIndex(rows, c));
  for (let r = rows - 1; r >= 0; r -= 1) rim.push(deckIndex(r, across));
  for (let c = across - 1; c >= 0; c -= 1) rim.push(deckIndex(0, c));
  const start = indices.length;
  for (let i = 1; i < rim.length; i += 1) {
    const a = rim[i - 1], b = rim[i];
    indices.push(a, a + faceSize, b, b, a + faceSize, b + faceSize);
  }
  geometry.addGroup(start, indices.length - start, 2);
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// A rounded urethane wheel with a recessed bearing seat on each face.
function skateWheel(pigment) {
  const section = [[0.008, -0.010], [0.010, -0.013], [0.023, -0.016],
    [0.029, -0.0145], [0.032, -0.009], [0.032, 0.009], [0.029, 0.0145],
    [0.023, 0.016], [0.010, 0.013], [0.008, 0.010], [0.008, -0.010]];
  const geometry = new THREE.LatheGeometry(section.map(([r,y]) => new THREE.Vector2(r,y)), 40);
  const position = geometry.attributes.position;
  const colors = [];
  const tint = new THREE.Color();
  const original = new THREE.Color(pigment), ink = new THREE.Color('#55565b');
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const angle = Math.atan2(x, z);
    const printed = Math.abs(y) > 0.015 && Math.sin(angle * 3) > 0.08 && Math.cos(angle + 1.1) > -0.91;
    tint.copy(original);
    if (printed) tint.lerp(ink, 0.65);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.rotateZ(Math.PI / 2);
  return geometry;
}

// Distances in metres, relative to the rider facing +x with the nose
// along +z. A heel flick leaves on the opposite side to a toe flick.
const SKATE_FLIPS = {
  kickflip: { flick: 0.19, scoop: 0, yaw: 0, roll: 1 },
  heelflip: { flick: -0.21, scoop: 0, yaw: 0, roll: -1 },
  shove: { flick: 0, scoop: 0.20, yaw: 0.5, roll: 0 },
  varial: { flick: 0.15, scoop: 0.17, yaw: 0.5, roll: 1 },
  treflip: { flick: 0.13, scoop: 0.25, yaw: 1, roll: 1 },
  impossible: { flick: 0, scoop: 0, yaw: 0, roll: 0 },
};

function buildSkateTrucks(group, pigment) {
  const metal = mat('#bcc2c4', { metalness: 0.78, roughness: 0.32 });
  const rubber = mat('#864736', { roughness: 0.77 });
  const urethane = mat('#ffffff', { vertexColors: true, roughness: 0.52 });
  const tread = skateWheel(pigment);
  const wheels = [], hangers = [];
  const point = (x,y,z) => new THREE.Vector3(x,y,z);
  for (const end of [-1, 1]) {
    const z = end * 0.21;
    group.add(slab(point(0,0.065,z), [0.066,0.010,0.076], metal));
    for (const x of [-0.027,0.027]) {
      for (const offset of [-0.021,0.021]) {
        group.add(tube(point(x,0.086,z+offset),point(x,0.089,z+offset),0.0045,metal,0.0045,8));
      }
    }
    const hanger = new THREE.Group();
    hanger.position.set(0,0.032,z);
    group.add(hanger);
    hangers.push({ end, hanger });
    hanger.add(tube(point(-0.096,0,0),point(0.096,0,0),0.005,metal,0.005,12));
    hanger.add(tube(point(-0.068,0,0),point(0.068,0,0),0.010,metal,0.010,16));
    hanger.add(tube(point(0,0,0),point(0,0.028,end*0.022),0.014,metal,0.008));
    hanger.add(tube(point(0,0.001,-end*0.014),point(0,0.031,-end*0.023),0.012,rubber,0.015,16));
    for (const side of [-1,1]) {
      const wheel = shadowed(new THREE.Mesh(tread, urethane));
      wheel.position.x = side * 0.088;
      wheels.push(wheel);
      const axle = side * 0.088, face = axle + side * 0.014;
      hanger.add(tube(point(axle,0,0),point(face,0,0),0.0105,metal,0.0105,24));
      hanger.add(tube(point(face,0,0),point(face+side*0.004,0,0),0.0065,metal,0.0065,6));
    }
    fuse(hanger);
    hanger.add(...wheels.slice(-2));
  }
  let spin = 0;
  let rollingSpeed = 0;
  return (dt, pose, roll, direction) => {
    const grounded = pose.state === 'ride';
    if (grounded) rollingSpeed = direction * (pose.speed || 0);
    else rollingSpeed *= Math.exp(-dt * 0.33);
    spin = (spin + rollingSpeed * dt / 0.032) % (2 * Math.PI);
    for (const wheel of wheels) wheel.rotation.x = spin;
    for (const { end, hanger } of hangers) {
      // The truck pivots toward the turn. Counter-roll keeps the axle
      // parallel to the riding surface as the deck loads the bushings.
      hanger.rotation.z = grounded ? -roll : 0;
      hanger.rotation.y = -end * roll * 0.76;
      hanger.position.y = grounded ? 0.032 * Math.cos(roll) : 0.032;
      hanger.position.x = grounded ? 0.032 * Math.sin(roll) : 0;
    }
  };
}

function buildBoard(type, look, owned) {
  const group = new THREE.Group();
  let updateTrucks;
  const texture = boardTexture(look.deck, look.graphic, look.graphicColor);
  owned.push(texture);
  const face = mat('#ffffff', { map: texture, roughness: 0.45 });
  const edge = mat(type === 'skate' ? '#ad794c' : '#55575b', { roughness: 0.55 });
  if (type === 'skate') {
    const grain = bumpTexture(37);
    grain.repeat.set(3, 10);
    owned.push(grain);
    const grip = mat('#242527', { roughness: 0.95, bumpMap: grain, bumpScale: 0.0012 });
    const deck = new THREE.Mesh(boardGeometry(0.21, 0.82, 0.012, (z) => Math.max(0, z - 0.26) ** 1.55 * 1.12), [grip, face, edge]);
    deck.position.y = 0.075;
    group.add(shadowed(deck));
    updateTrucks = buildSkateTrucks(group, look.wheels);
  } else {
    const deck = new THREE.Mesh(boardGeometry(0.28, 1.45, 0.018, (z) => Math.max(0, z - 0.58) ** 2 * 1.1), [face, face, edge]);
    deck.position.y = 0.006;
    group.add(shadowed(deck));
    const strap = mat(look.wheels, { roughness: 0.67, side: THREE.DoubleSide });
    const dark = mat('#26262e', { roughness: 0.7 });
    [-FEET.snow, FEET.snow].forEach((z) => {
      const at = (x, y, offset) => new THREE.Vector3(x, y, z + offset);
      group.add(slab(at(0, 0.034, 0), [0.245, 0.022, 0.142], dark));
      // The highback wraps around the heel and flares out below the calf.
      const shell = new THREE.CylinderGeometry(0.070, 0.088, 0.168, 24, 5, true, Math.PI * 1.10, Math.PI * 0.80);
      const vertices = shell.attributes.position;
      for (let i = 0; i < vertices.count; i += 1) {
        const t = vertices.getY(i) / 0.168 + 0.5;
        const edge = Math.abs(vertices.getZ(i)) / 0.088;
        vertices.setXYZ(i, vertices.getX(i) - 0.023 * t, vertices.getY(i) - 0.07 * t * edge ** 2, vertices.getZ(i));
      }
      shell.computeVertexNormals();
      const highback = shadowed(new THREE.Mesh(shell, strap));
      highback.position.copy(at(-0.059, 0.122, 0));
      group.add(highback);
      for (const [x, height] of [[-0.035, 0.134], [0.070, 0.094]]) {
        const band = hose([at(x, 0.05, -0.063), at(x, height - 0.012, -0.044), at(x, height, 0), at(x, height - 0.012, 0.044), at(x, 0.05, 0.063)], 0.012, dark);
        band.geometry.translate(-x, 0, 0);
        band.geometry.scale(1.9, 1, 1);
        band.geometry.translate(x, 0, 0);
        group.add(band, slab(at(x, height - 0.022, 0.052), [0.039, 0.018, 0.017], strap));
      }
    });
  }
  fuse(group);
  return { group, updateTrucks };
}

/* ---------- The bicycle ---------- */

// A straight tube between two points, `radius` thick at a and `radiusEnd`
// at b.
function tube(a, b, radius, material, radiusEnd = radius, sides = 8) {
  const length = a.distanceTo(b);
  const mesh = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(radiusEnd, radius, length, sides), material));
  placeLimb(mesh, a, b);
  return mesh;
}

// A flat ring standing on its edge, like a brake disc, a cog or a rim: a
// hole `inner` across, `outer` to its edge, `thick` from side to side.
function ring(at, inner, outer, thick, material, sides = 20) {
  const half = thick / 2;
  const outline = [[inner, -half], [outer, -half], [outer, half], [inner, half], [inner, -half]].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(outline, sides);
  geometry.rotateX(Math.PI / 2);
  const mesh = shadowed(new THREE.Mesh(geometry, material));
  mesh.position.copy(at);
  return mesh;
}

// A thin hose or cable hanging through some points.
function hose(points, radius, material) {
  const curve = new THREE.CatmullRomCurve3(points);
  return shadowed(new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 4, radius, 5), material));
}

function slab(at, size, material, turn = 0) {
  const mesh = shadowed(new THREE.Mesh(new THREE.RoundedBoxGeometry(size[0], size[1], size[2], 1, Math.min(...size) * 0.3), material));
  mesh.position.copy(at);
  mesh.rotation.z = turn;
  return mesh;
}

// How thick the tire is, and how far its tread blocks stick out.
const TIRE = 0.034;
const TREAD = 0.007;

// A wheel: a fat tire with rows of tread blocks, a deep rim, laced spokes,
// a hub and a brake disc on the left (-z) side.
function buildWheel(paints) {
  const { rubber, rim, metal } = paints;
  const wheel = new THREE.Group();
  const middle = new THREE.Vector3();
  wheel.add(shadowed(new THREE.Mesh(new THREE.TorusGeometry(WHEEL - TREAD - TIRE, TIRE, 8, 36), rubber)));
  // Tread: a block down the middle, then a pair on the shoulders, in turn.
  const block = new THREE.BoxGeometry(0.03, TREAD * 2.4, 0.017);
  const steps = 36;
  for (let k = 0; k < steps; k += 1) {
    const angle = (k / steps) * Math.PI * 2;
    const lanes = k % 2 ? [-0.023, 0.023] : [0];
    lanes.forEach((z) => {
      const out = WHEEL - TREAD * 1.2 - (z === 0 ? 0 : 0.011);
      const knob = new THREE.Mesh(block, rubber);
      knob.position.set(Math.cos(angle) * out, Math.sin(angle) * out, z);
      knob.rotation.set(0, 0, angle - Math.PI / 2);
      knob.rotateX(z === 0 ? 0 : Math.sign(z) * 0.5);
      wheel.add(knob);
    });
  }
  const rimEdge = WHEEL - TREAD - TIRE * 1.75;
  wheel.add(ring(middle, rimEdge - 0.032, rimEdge, 0.03, rim, 36));
  // The hub, its two flanges, and spokes laced from them to the rim.
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.12, 12), metal);
  axle.rotation.x = Math.PI / 2;
  wheel.add(axle);
  [-0.038, 0.038].forEach((z) => wheel.add(ring(new THREE.Vector3(0, 0, z), 0.012, 0.036, 0.005, metal, 16)));
  const spokes = 24;
  for (let k = 0; k < spokes; k += 1) {
    const side = k % 2 ? 1 : -1;
    const from = (k / spokes) * Math.PI * 2;
    const to = from + (k % 4 < 2 ? 0.55 : -0.55);
    const a = new THREE.Vector3(Math.cos(from) * 0.033, Math.sin(from) * 0.033, side * 0.038);
    const b = new THREE.Vector3(Math.cos(to) * (rimEdge - 0.03), Math.sin(to) * (rimEdge - 0.03), 0);
    const spoke = tube(a, b, 0.0022, metal, 0.0022, 4);
    spoke.castShadow = false;
    wheel.add(spoke);
  }
  // The brake disc, on its six-armed carrier.
  wheel.add(ring(new THREE.Vector3(0, 0, -0.05), 0.062, 0.088, 0.003, metal, 24));
  for (let k = 0; k < 6; k += 1) {
    const angle = (k / 6) * Math.PI * 2;
    const a = new THREE.Vector3(Math.cos(angle) * 0.02, Math.sin(angle) * 0.02, -0.05);
    const b = new THREE.Vector3(Math.cos(angle + 0.5) * 0.066, Math.sin(angle + 0.5) * 0.066, -0.05);
    wheel.add(tube(a, b, 0.005, metal, 0.004, 4));
  }
  fuse(wheel);
  return wheel;
}

// The bike points along +x, with its chain on the right (+z). It comes in
// two parts that both turn around the steering axis: the front (bars,
// fork, front wheel) for steering and barspins, and the rest for tailwhips.
function buildBike(look) {
  const root = new THREE.Group();
  const both = { side: THREE.DoubleSide };
  const paint = new THREE.MeshPhysicalMaterial({ color: look.deck, roughness: 0.3, metalness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const metal = mat('#c3c8d0', { roughness: 0.32, metalness: 0.85, ...both });
  const rubber = mat('#19191d', { roughness: 0.94 });
  const rim = mat(look.wheels, { roughness: 0.38, metalness: 0.55, ...both });
  // Black anodized parts: bars, stem, cranks, fork lowers, saddle.
  const dark = mat('#202026', { roughness: 0.5, metalness: 0.35, ...both });
  const gold = mat('#c79a45', { roughness: 0.28, metalness: 0.85 });
  const paints = { rubber, rim, metal };
  const pivot = new THREE.Vector3(BIKE.head[0], BIKE.head[1], 0);
  // Points are given on the bike, then moved so the pivot is the origin.
  const at = (x, y, z = 0) => new THREE.Vector3(x, y, z).sub(pivot);
  const between = (a, b, share) => a.clone().lerp(b, share);
  const steerAxis = at(...BIKE.head).sub(at(...BIKE.headLow)).normalize();
  const frame = new THREE.Group();
  const steer = new THREE.Group();
  frame.position.copy(pivot);
  steer.position.copy(pivot);
  root.add(frame, steer);

  const [seatX, seatY] = BIKE.seat;
  const [crankX, crankY] = BIKE.crank;
  const [rearX, rearY] = BIKE.rear;
  const crank = at(crankX, crankY);
  const seatTop = at(seatX, seatY - 0.07);
  const headTop = at(...BIKE.head);
  const headLow = at(...BIKE.headLow);
  // Where the sloping top tube and the seat stays meet the seat tube.
  const join = between(crank, seatTop, 0.74);
  const topFront = between(headLow, headTop, 0.72).add(new THREE.Vector3(-0.012, 0, 0));
  const downFront = between(headLow, headTop, 0.2).add(new THREE.Vector3(-0.014, 0, 0));

  // The frame: a thick down tube, a sloping top tube with a brace up to
  // the seat tube, and thin stays back to the rear axle.
  frame.add(tube(headLow, headTop, 0.031, paint, 0.026, 14));
  frame.add(tube(crank, downFront, 0.031, paint, 0.027, 12));
  frame.add(tube(join, topFront, 0.019, paint, 0.022, 12));
  frame.add(tube(crank, seatTop, 0.02, paint, 0.018, 12));
  frame.add(tube(between(join, topFront, 0.2), between(join, seatTop, 0.8), 0.011, paint));
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 14), paint);
  shell.rotation.x = Math.PI / 2;
  shell.position.copy(crank);
  frame.add(shadowed(shell));
  [-1, 1].forEach((side) => {
    const axle = at(rearX, rearY, side * 0.066);
    frame.add(tube(axle, at(crankX + 0.01, crankY, side * 0.04), 0.011, paint, 0.014));
    frame.add(tube(axle, join.clone().setZ(side * 0.022), 0.009, paint, 0.011));
    frame.add(slab(axle, [0.045, 0.05, 0.008], dark));
  });
  // Dark bands of lettering along the tubes.
  frame.add(tube(between(crank, downFront, 0.28), between(crank, downFront, 0.74), 0.0312, dark, 0.0298, 12));
  frame.add(tube(between(join, topFront, 0.34), between(join, topFront, 0.7), 0.0206, dark, 0.0214, 12));

  // The seatpost and saddle.
  frame.add(tube(seatTop, at(seatX - 0.014, seatY + 0.035), 0.0125, dark));
  frame.add(tube(seatTop.clone().add(new THREE.Vector3(0.002, -0.012, 0)), seatTop.clone().add(new THREE.Vector3(-0.001, 0.008, 0)), 0.023, dark));
  const saddle = blob(0.105, 0.02, 0.064, dark, 12);
  saddle.position.copy(at(seatX - 0.055, seatY + 0.06));
  const nose = blob(0.1, 0.017, 0.026, dark, 10);
  nose.position.copy(at(seatX + 0.045, seatY + 0.056));
  frame.add(saddle, nose);

  // The drivetrain, on the right: cranks and flat pedals (the front foot's
  // is forward), a chainring, a stack of cogs, a derailleur and the chain.
  [-1, 1].forEach((side) => {
    const hub = at(crankX, crankY, side * 0.075);
    const pedal = at(crankX + side * BIKE.pedal, crankY, side * 0.08);
    frame.add(tube(hub, pedal, 0.014, dark, 0.01, 8));
    frame.add(tube(pedal, pedal.clone().setZ(side * 0.14), 0.006, metal, 0.006, 6));
    frame.add(slab(pedal.clone().setZ(side * 0.14), [0.1, 0.016, 0.095], dark));
  });
  frame.add(tube(at(crankX, crankY, -0.082), at(crankX, crankY, 0.082), 0.013, metal));
  const chainZ = 0.052;
  frame.add(ring(at(crankX, crankY, chainZ), 0.06, 0.088, 0.005, dark, 24));
  for (let k = 0; k < 4; k += 1) {
    const angle = (k / 4) * Math.PI * 2 + 0.4;
    frame.add(tube(at(crankX, crankY, chainZ), at(crankX + Math.cos(angle) * 0.066, crankY + Math.sin(angle) * 0.066, chainZ), 0.008, dark, 0.006, 5));
  }
  [0.078, 0.069, 0.06, 0.051, 0.042, 0.034].forEach((size, k) => {
    frame.add(ring(at(rearX, rearY, 0.03 + k * 0.0052), 0.02, size, 0.0032, metal, 16));
  });
  const upperPulley = at(rearX + 0.012, rearY - 0.085, chainZ - 0.004);
  const lowerPulley = at(rearX + 0.055, rearY - 0.175, chainZ - 0.004);
  frame.add(slab(at(rearX + 0.004, rearY - 0.045, chainZ + 0.012), [0.04, 0.05, 0.022], dark));
  frame.add(tube(upperPulley, lowerPulley, 0.009, dark, 0.009, 6));
  frame.add(ring(upperPulley, 0.004, 0.02, 0.008, dark, 12), ring(lowerPulley, 0.004, 0.02, 0.008, dark, 12));
  const link = mat('#8d8f96', { roughness: 0.45, metalness: 0.8 });
  const chain = (a, b) => {
    const run = tube(a, b, 0.0045, link, 0.0045, 4);
    run.castShadow = false;
    frame.add(run);
  };
  chain(at(crankX, crankY + 0.088, chainZ), at(rearX, rearY + 0.05, chainZ - 0.006));
  chain(at(crankX, crankY - 0.088, chainZ), lowerPulley.clone().add(new THREE.Vector3(0, -0.02, 0)));
  chain(lowerPulley.clone().add(new THREE.Vector3(0.02, 0, 0)), upperPulley.clone().add(new THREE.Vector3(0.02, 0, 0)));
  chain(upperPulley.clone().add(new THREE.Vector3(-0.02, 0, 0)), at(rearX - 0.03, rearY - 0.04, chainZ - 0.006));

  // The rear brake, and its hose along the frame.
  frame.add(slab(at(rearX + 0.06, rearY + 0.072, -0.052), [0.05, 0.036, 0.03], dark, 0.6));
  frame.add(hose([
    downFront.clone().add(new THREE.Vector3(0.01, -0.035, -0.03)),
    between(crank, downFront, 0.5).add(new THREE.Vector3(0.012, -0.03, -0.022)),
    at(crankX + 0.03, crankY + 0.03, -0.04),
    at(rearX + 0.26, rearY + 0.02, -0.05),
    at(rearX + 0.075, rearY + 0.085, -0.055),
  ], 0.0038, rubber));
  const rear = buildWheel(paints);
  rear.position.copy(at(rearX, rearY));
  frame.add(rear);

  // The front: spacers and a short stem up to a wide flat bar, with
  // lock-on grips and brake levers.
  const bar = at(...BIKE.bar);
  const stemFoot = headTop.clone().addScaledVector(steerAxis, 0.05);
  steer.add(tube(headTop, stemFoot, 0.019, dark, 0.019, 12));
  steer.add(tube(stemFoot.clone().addScaledVector(steerAxis, -0.012), bar, 0.02, dark, 0.018, 10));
  steer.add(slab(bar.clone().add(new THREE.Vector3(0.012, 0, 0)), [0.022, 0.044, 0.05], dark));
  const reach = BIKE.grip + 0.075;
  steer.add(tube(bar.clone().setZ(-reach), bar.clone().setZ(reach), 0.0125, dark));
  [-1, 1].forEach((side) => {
    const z = (out) => bar.clone().setZ(side * out);
    steer.add(tube(z(BIKE.grip - 0.07), z(BIKE.grip + 0.07), 0.0178, rubber, 0.0178, 12));
    [BIKE.grip - 0.075, BIKE.grip + 0.073].forEach((out) => steer.add(tube(z(out - 0.005), z(out + 0.005), 0.0195, metal, 0.0195, 12)));
    // The lever: a clamp inboard of the grip, and a blade under the fingers.
    const clamp = z(BIKE.grip - 0.1).add(new THREE.Vector3(0.018, -0.008, 0));
    steer.add(slab(clamp, [0.04, 0.026, 0.026], dark));
    steer.add(tube(clamp.clone().add(new THREE.Vector3(0.016, -0.006, 0)), z(BIKE.grip + 0.03).add(new THREE.Vector3(0.052, -0.02, 0)), 0.0058, metal, 0.0045, 6));
  });

  // The suspension fork: a crown, gold upper legs that slide into thick
  // lowers, an arch over the tire and the front brake.
  const axleFront = at(...BIKE.front);
  steer.add(tube(headLow.clone().setZ(-0.082), headLow.clone().setZ(0.082), 0.024, dark, 0.024, 12));
  steer.add(slab(headLow, [0.06, 0.04, 0.07], dark, Math.atan2(steerAxis.x, steerAxis.y) * -1));
  const legs = [-1, 1].map((side) => {
    const top = headLow.clone().setZ(side * 0.066);
    const foot = axleFront.clone().setZ(side * 0.066);
    steer.add(tube(top, between(top, foot, 0.34), 0.0165, gold, 0.0165, 12));
    steer.add(tube(between(top, foot, 0.26), foot, 0.025, dark, 0.021, 12));
    steer.add(tube(between(top, foot, 0.25), between(top, foot, 0.275), 0.0265, rubber, 0.0265, 12));
    steer.add(slab(foot.clone().addScaledVector(steerAxis, -0.012), [0.04, 0.05, 0.022], dark, Math.atan2(steerAxis.x, steerAxis.y) * -1));
    return { top, foot };
  });
  const forward = new THREE.Vector3(steerAxis.y, -steerAxis.x, 0);
  const archAt = (leg) => between(leg.top, leg.foot, 0.29).addScaledVector(forward, 0.02);
  steer.add(hose([
    archAt(legs[0]),
    between(legs[0].top, legs[0].foot, 0.22).setZ(-0.03).addScaledVector(forward, 0.05),
    between(legs[0].top, legs[0].foot, 0.22).setZ(0.03).addScaledVector(forward, 0.05),
    archAt(legs[1]),
  ], 0.012, dark));
  steer.add(slab(between(legs[0].top, legs[0].foot, 0.8).addScaledVector(forward, -0.038).setZ(-0.056), [0.036, 0.05, 0.03], dark, Math.atan2(steerAxis.x, steerAxis.y) * -1));
  // Hoses droop from the levers: one to the front brake, one to the frame.
  const lever = (side) => bar.clone().setZ(side * (BIKE.grip - 0.1)).add(new THREE.Vector3(0.04, -0.01, 0));
  steer.add(hose([
    lever(-1),
    bar.clone().add(new THREE.Vector3(0.13, -0.07, -0.12)),
    headLow.clone().add(new THREE.Vector3(0.09, -0.03, -0.085)),
    between(legs[0].top, legs[0].foot, 0.5).addScaledVector(forward, -0.03).setZ(-0.075),
    between(legs[0].top, legs[0].foot, 0.76).addScaledVector(forward, -0.04).setZ(-0.06),
  ], 0.0038, rubber));
  steer.add(hose([
    lever(1),
    bar.clone().add(new THREE.Vector3(0.14, -0.06, 0.1)),
    headTop.clone().add(new THREE.Vector3(0.075, -0.05, 0.03)),
    between(headLow, headTop, 0.3).add(new THREE.Vector3(0.036, 0, 0.012)),
  ], 0.0038, rubber));
  const front = buildWheel(paints);
  front.position.copy(axleFront);
  steer.add(front);

  fuse(frame);
  fuse(steer);
  return { root, frame, steer, steerAxis, pivot, wheels: [front, rear] };
}

/* ---------- The body ---------- */

function trunkWeights(y) {
  const t = smooth(0.08, 0.3, y);
  return [[HIPS, 1 - t], [CHEST, t]];
}

// The same for any point in the rest pose, for things stuck on the trunk.
function onTrunk(x, y) {
  return trunkWeights(y - REST_HIPS);
}

function armWeights(side, t) {
  if (t < 0.06) {
    const arm = smooth(-0.04, 0.06, t);
    return [[CHEST, 1 - arm], [boneOf(side, UPPER), arm]];
  }
  if (t > 0.5) {
    const v = smooth(0.53, 0.6, t);
    return [[boneOf(side, FORE), 1 - v], [boneOf(side, HAND), v]];
  }
  const u = smooth(0.235, 0.345, t);
  return [[boneOf(side, UPPER), 1 - u], [boneOf(side, FORE), u]];
}

function legWeights(side, t) {
  if (t > 0.7) {
    const v = smooth(0.8, 0.9, t);
    return [[boneOf(side, SHIN_BONE), 1 - v], [boneOf(side, FOOT), v]];
  }
  const u = smooth(0.385, 0.5, t);
  return [[boneOf(side, THIGH_BONE), 1 - u], [boneOf(side, SHIN_BONE), u]];
}

// A turned-in edge, so cloth has thickness where it ends.
function lip(ring, depth = 0.012) {
  const r = (typeof ring.r === 'number' ? [ring.r, ring.r, ring.r, ring.r] : ring.r).map((value) => Math.max(0.004, value - depth));
  return { ...ring, r };
}

// Cloth hangs in long folds from the shoulders, then bunches diagonally
// above the hem. The seam and the profile move together with the skeleton.
function torsoWrinkle(y, angle) {
  const hem = 1 - smooth(0.04, 0.34, y);
  return hem * (0.004 * Math.sin(angle * 5 + y * 8) + 0.0035 * Math.cos(y * 52 + Math.sin(angle * 2) * 2));
}

function legWrinkle(t, angle) {
  const knee = Math.exp(-((t - 0.43) ** 2) / 0.012);
  const cuff = smooth(0.61, 0.85, t);
  return 0.004 * Math.sin(angle * 4 + t * 5) + (0.005 * knee + 0.008 * cuff) * Math.sin(t * 73 + 3 * Math.cos(angle) + Math.sin(2 * angle));
}

// Part of the trunk, from one height to another (above the hips), `pad`
// thicker than the body and never thinner than `least` [side, front, back].
function trunk(sculpt, { from, to, pad = 0, least = [0, 0, 0], color, tint = () => color, shape = () => 1, lipStart = false, lipEnd = false, capStart = false, capEnd = false, map = null }) {
  const rings = [];
  const count = Math.max(2, Math.round((to - from) / 0.02));
  for (let i = 0; i <= count; i += 1) {
    const y = from + ((to - from) * i) / count;
    const [, side, front, back] = measure(TORSO, y);
    const more = shape(y);
    // Loose clothes hang straight from the chest down, not at the shoulders.
    const hang = 1 - smooth(0.3, 0.44, y);
    const wide = Math.max(side + pad, least[0] * hang) * more;
    rings.push({
      at: [0, REST_HIPS + y, 0],
      r: [Math.max(front + pad, least[1] * hang) * more, Math.max(back + pad, least[2] * hang) * more, wide, wide],
      weights: trunkWeights(y),
      color: tint(y),
      // How far up this part it is, for placing a print.
      share: i / count,
      distance: y,
      wrinkle: pad && least[0] ? torsoWrinkle : null,
    });
  }
  if (lipStart) {
    rings.unshift(lip(rings[0]));
  }
  if (lipEnd) {
    rings.push(lip(rings[rings.length - 1]));
  }
  sculpt.tube(rings, { around: 24, color, capStart, capEnd, map });
}

// Part of an arm or a leg, from `from` to `to` meters down it.
function limb(sculpt, table, origin, side, weights, { from, to, pad = 0, least = 0, color, tint = () => color, shape = () => 1, wrinkle = null, lipStart = false, lipEnd = false, capStart = false, capEnd = false, map = null }) {
  const rings = [];
  const count = Math.max(2, Math.round((to - from) / 0.02));
  for (let i = 0; i <= count; i += 1) {
    const t = from + ((to - from) * i) / count;
    const [, front, back, outer, inner] = measure(table, t);
    const more = shape(t);
    // The rounded top of a limb stays small, so it closes.
    const fit = (value) => Math.max(value + pad, t > 0.02 ? least : 0) * more;
    rings.push({
      at: [origin[0], origin[1] - t, origin[2] - (table === ARM ? side * 0.061 * (1 - smooth(-0.05, 0.075, t)) : 0)],
      r: [fit(front), fit(back), fit(side > 0 ? outer : inner), fit(side > 0 ? inner : outer)],
      weights: weights(side, t),
      share: i / count,
      wrinkle, distance: t,
      color: tint(t),
    });
  }
  if (lipStart) {
    rings.unshift(lip(rings[0]));
  }
  if (lipEnd) {
    rings.push(lip(rings[rings.length - 1]));
  }
  sculpt.tube(rings, { around: 16, color, capStart, capEnd, map });
}

// A loose skate trouser breaks over the instep and narrows around the shoe.
// The lower folds stack on the shin; only the hem follows the ankle.
function skateTrouser(sculpt, side, hipY, color) {
  const silhouette = [
    [-0.04, 0.106, 0.109, 0.104], [0.07, 0.121, 0.123, 0.111],
    [0.21, 0.112, 0.107, 0.103], [0.35, 0.096, 0.098, 0.098],
    [0.44, 0.095, 0.086, 0.091], [0.54, 0.082, 0.096, 0.088],
    [0.65, 0.075, 0.087, 0.084], [0.75, 0.068, 0.075, 0.078],
    [0.79, 0.071, 0.072, 0.075], [0.815, 0.061, 0.062, 0.063],
    [0.837, 0.071, 0.070, 0.072], [0.852, 0.064, 0.062, 0.065],
    [0.863, 0.060, 0.059, 0.060], [0.871, 0.061, 0.060, 0.061],
  ];
  const rings = [];
  function ring(t) {
    const [, front, back, wide] = measure(silhouette, t);
    const ankle = smooth(0.75, 0.87, t);
    const stitch = t >= 0.862;
    const foot = smooth(0.76, 0.888, t) * 0.88;
    let weights = legWeights(side, t);
    if (t > 0.75) weights = [[boneOf(side, SHIN_BONE), 1 - foot], [boneOf(side, FOOT), foot]];
    return {
      at: [ankle * 0.009, hipY - t, side * HIP],
      u: [1, ankle * 0.20, 0], v: [0, side * ankle * 0.047, 1],
      r: [front, back, wide, wide], distance: t, weights,
      color: stitch ? shade(color, 0.79) : color,
      wrinkle: (depth, angle) => {
        const angleFold = Math.sin(angle * 3 + side * 0.64 + depth * 4);
        const stack = smooth(0.68, 0.77, depth) * (1 - smooth(0.837, 0.865, depth));
        return angleFold * (0.0045 - ankle * 0.003) + stack * 0.008 * Math.cos(depth * 99 + side * 2.4 * Math.cos(angle));
      },
    };
  }
  for (let t = -0.04; t < 0.79; t += 0.021) rings.push(ring(t));
  for (const [t] of silhouette.slice(-6)) rings.push(ring(t));
  const inside = lip(rings.at(-1), 0.009);
  inside.at = [...inside.at];
  inside.at[1] += 0.004;
  inside.color = shade(color, 0.60);
  rings.push(inside);
  sculpt.tube(rings, { around: 22, color, map: (u, r) => [u, 1 - (r.distance + 0.04) / 0.911] });
}

// Soft folds in cloth around a height, fading out `reach` away from it.
function folds(at, reach, depth, rate = 110) {
  return (t) => 1 + depth * Math.sin(t * rate) * (1 - smooth(0, reach, Math.abs(t - at)));
}

function shade(color, amount) {
  return new THREE.Color(color).multiplyScalar(amount);
}

const WHITE = new THREE.Color('#f1f1ec');
const DARK = new THREE.Color('#22222a');
const PLAIN = new THREE.Color('#ffffff');
// Where on the print's picture the sleeves, hem and collar take their
// color from, and where the body's part of it starts.
const PRINT_FOOT = 0.06;

// The print on a jersey or a T-shirt, wrapped once around the body: the
// chest is at the left and right edges of the picture and the back is in
// the middle. Bold slanted shards and a bolt in two tones made from the
// top's own color. A strip along the bottom is the color of the sleeves,
// hem and collar. `full` prints the chest too; otherwise only the back,
// with a small mark on the chest.
function printTexture(color, full, drape) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const css = (tone) => `#${tone.getHexString()}`;
  const base = new THREE.Color(color);
  const hsl = base.getHSL({});
  // A dark tone from across the color wheel (teal for an orange jersey),
  // and a brighter, warmer one. Grays and whites get a dark blue instead.
  // It is kept dark and strong so it never looks like bare skin.
  let deep = base.clone().multiplyScalar(0.72);
  if (full) {
    deep = new THREE.Color('#24405e');
    if (hsl.s >= 0.15) deep.setHSL((hsl.h + 0.42) % 1, 0.55, 0.2);
  }
  const bright = base.clone().offsetHSL(0.07, 0.05, hsl.l > 0.6 ? -0.2 : 0.16);
  const pale = base.clone().lerp(new THREE.Color('#fff6dc'), 0.78);
  ctx.fillStyle = css(base);
  ctx.fillRect(0, 0, size, size);
  const body = size * (1 - PRINT_FOOT);
  const shard = (middle, points, tone) => {
    ctx.fillStyle = css(tone);
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(middle + x * size, y * body));
    ctx.fill();
  };
  const panel = (middle) => {
    shard(middle, [[-0.25, 0.42], [-0.11, 0.1], [0.02, 0.1], [-0.17, 0.62]], bright);
    shard(middle, [[-0.2, 0.98], [-0.04, 0.98], [0.22, 0.26], [0.07, 0.26]], deep);
    shard(middle, [[0, 0.98], [0.11, 0.98], [0.25, 0.52], [0.2, 0.42]], bright);
    shard(middle, [[-0.25, 0.14], [-0.04, 0.06], [0.25, 0.1], [0.25, 0.19], [-0.02, 0.15], [-0.25, 0.24]], deep);
    shard(middle, [[0.03, 0.3], [0.13, 0.3], [0.04, 0.52], [0.11, 0.52], [-0.08, 0.88], [-0.02, 0.61], [-0.09, 0.61]], pale);
  };
  if (full) {
    panel(0);
    panel(size);
    panel(size / 2);
  } else {
    shard(size * 0.92, [[-0.04, 0.2], [0.03, 0.2], [0.01, 0.26], [0.04, 0.26], [-0.03, 0.36], [-0.01, 0.29], [-0.05, 0.29]], deep);
  }
  // The collar and the strip the sleeves and hem are cut from.
  ctx.fillStyle = css(deep);
  ctx.fillRect(0, 0, size, size * 0.022);
  ctx.fillRect(0, body, size, size - body);
  if (drape) {
    // Two continuous panels, with the fabric grain and folds under the ink.
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(drape, -size / 4, 0, size / 2, body);
    ctx.drawImage(drape, size / 4, 0, size / 2, body);
    ctx.drawImage(drape, size * 0.75, 0, size / 2, body);
    ctx.globalCompositeOperation = 'source-over';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// The body, shoulder seams and sleeve hems share one garment mesh.
function buildShirt(sculpt, geometry, pigment, longSleeves = false) {
  const { position, uv, _sleeve: sleeves, _cloth_uv: clothUv, _shell: shell } = geometry.attributes;
  const weave = clothUv || uv;
  const start = sculpt.position.length / 3;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const arm = sleeves.getX(i);
    const [[hips, hipWeight], [chest, chestWeight]] = trunkWeights(y);
    const side = Math.sign(z);
    let sleeveWeights = [[boneOf(side, UPPER), 1]];
    if (longSleeves) sleeveWeights = armWeights(side, CHEST_Y + 0.02 - y);
    const weights = [[hips, hipWeight * (1 - arm)], [chest, chestWeight * (1 - arm)]];
    for (const [bone, weight] of sleeveWeights) weights.push([bone, weight * arm]);
    const thread = shell && !shell.getX(i) ? WHITE : pigment;
    sculpt.vertex(x, REST_HIPS + y, z, thread, uv.getX(i), uv.getY(i), weights, weave.getX(i), weave.getY(i));
  }
  for (let i = 0; i < geometry.index.count; i += 1) {
    sculpt.index.push(start + geometry.index.getX(i));
  }
}

// Keep the seat as a continuous piece of cloth where the hip joints meet.
function buildJeans(sculpt, geometry, pigment) {
  const { position, uv } = geometry.attributes;
  const start = sculpt.position.length / 3;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const depth = REST_HIPS - 0.02 - y;
    const hip = 1 - smooth(-0.02, 0.19, depth);
    const [[upper, w1], [lower, w2]] = legWeights(z < 0 ? -1 : 1, depth);
    const weights = [[HIPS, hip], [upper, (1 - hip) * w1], [lower, (1 - hip) * w2]];
    sculpt.vertex(x, y, z, pigment, uv.getX(i), uv.getY(i), weights);
  }
  for (let i = 0; i < geometry.index.count; i += 1) sculpt.index.push(start + geometry.index.getX(i));
}

function buildBody(kit, look, board, longSleeve) {
  const { skin, cloth, print, gear } = kit;
  // A hoodie or a jacket is made of its own cloth.
  const upper = kit.top;
  const bike = board === 'bike';
  const skinColor = skinTone(look.skin);
  const top = new THREE.Color(look.topColor);
  const topTrim = shade(look.topColor, 0.72);
  const bottom = new THREE.Color(look.bottomColor);
  const bottomTrim = shade(look.bottomColor, 0.7);
  const shoulderY = REST_HIPS + CHEST_Y + 0.02;
  const hipY = REST_HIPS - 0.02;

  // Skin: the base of the neck and the neck itself, the arms and the legs.
  const jeans = look.bottom === 'pants' && headTemplate?.getObjectByName('Jeans');
  const fittedTee = headTemplate && look.top === 'tee';
  trunk(skin, { from: 0.42, to: 0.565, pad: fittedTee || longSleeve ? -0.025 : 0, color: skinColor, capEnd: true });
  skin.tube([
    { at: [0, REST_HIPS + 0.5, 0], r: [0.058, 0.062, 0.058, 0.058], weights: CHEST },
    { at: [0.004, REST_HIPS + 0.54, 0], r: [0.054, 0.056, 0.053, 0.053], weights: [[CHEST, 0.8], [HEAD, 0.2]] },
    { at: [0.008, REST_HIPS + 0.575, 0], r: [0.051, 0.053, 0.05, 0.05], weights: [[CHEST, 0.45], [HEAD, 0.55]] },
    { at: [0.01, REST_HIPS + 0.615, 0], r: [0.05, 0.052, 0.05, 0.05], weights: HEAD },
  ], { around: 16, color: skinColor });
  [-1, 1].forEach((side) => {
    // The shoulders are always under a sleeve.
    if (!longSleeve && (!headTemplate || board !== 'skate')) {
      limb(skin, ARM, [0, shoulderY, side * SHOULDER], side, armWeights, { from: look.top === 'tee' ? 0.07 : 0.42, to: 0.585, color: skinColor });
    }
    if (!jeans) limb(skin, LEG, [0, hipY, side * HIP], side, legWeights, { from: 0.1, to: 0.9, color: skinColor, capEnd: true });
  });

  // The top. A hoodie hangs loose and boxy, a jacket a little less, a
  // T-shirt follows the body.
  const fit = {
    tee: { pad: 0.016, hem: -0.035, least: [0.167, 0.117, 0.109], crease: 0.027, sleeve: 0.014 },
    hoodie: { pad: 0.02, hem: -0.025, least: [0.172, 0.118, 0.106], crease: 0.02, sleeve: 0.02 },
    jacket: { pad: 0.015, hem: -0.015, least: [0.164, 0.11, 0.098], crease: 0.016, sleeve: 0.015 },
  }[look.top];
  const tee = look.top === 'tee';
  const frontAt = (y) => Math.max(measure(TORSO, y)[2] + fit.pad, y < 0.4 ? fit.least[1] : 0);
  const neckline = tee ? 0.538 : 0.55;
  if (tee && headTemplate) {
    buildShirt(print, headTemplate.getObjectByName('Tee').geometry, PLAIN);
  } else if (longSleeve) {
    buildShirt(upper, longSleeve.geometry, top, true);
  } else {
    // A T-shirt carries a print, so it is drawn from its picture; the other
    // tops are plain upper.
    trunk(tee ? print : upper, {
      from: fit.hem, to: neckline, pad: fit.pad, least: fit.least, color: tee ? PLAIN : top, lipStart: true, lipEnd: true,
      shape: folds(0.17, 0.14, fit.crease, 90),
      tint: (y) => {
        if (tee) {
          return PLAIN;
        }
        return y < fit.hem + 0.04 ? topTrim : top;
      },
      map: tee ? (share, ring) => [share, PRINT_FOOT + (1 - PRINT_FOOT) * ring.share] : null,
    });
    [-1, 1].forEach((side) => {
      const origin = [0, shoulderY, side * SHOULDER];
      if (tee) {
        limb(print, ARM, origin, side, armWeights, {
          from: -0.05, to: 0.15, pad: fit.sleeve + 0.002, least: 0, color: PLAIN, lipEnd: true, capStart: true,
          shape: folds(0.12, 0.06, 0.02, 150),
          map: (share, ring) => [0.49 + share * 0.08, 0.58 + ring.share * 0.19],
        });
        return;
      }
      limb(upper, ARM, origin, side, armWeights, {
        from: -0.05, to: 0.56, pad: fit.sleeve, least: 0.04, color: top, lipEnd: true, capStart: true,
        shape: folds(0.29, 0.1, 0.035, 130),
        tint: (t) => (t > 0.515 ? topTrim : top),
      });
    });
  }
  if (look.top === 'hoodie') {
    // The hood lying on the back, a pouch pocket and two drawstrings.
    // A collapsed hood opens around the neck and falls to a point
    // between the shoulder blades. Its dark lining shows inside the lip.
    const collar = [
      [-0.062, 0.46, 0.068, 0.105, 0.11],
      [-0.047, 0.48, 0.10, 0.14, 0.087],
      [-0.036, 0.532, 0.105, 0.141, 0.043],
      [-0.035, 0.546, 0.095, 0.131, 0.043],
      [-0.030, 0.507, 0.079, 0.105, 0.038],
    ];
    cloth.grid(collar.length - 1, 40, (row, col) => {
      const [cx, height, rx, rz, sag] = collar[row];
      const a = col / 40 * Math.PI * 2;
      const back = (1 - Math.cos(a)) / 2;
      const fold = 0.004 * Math.sin(a * 7 + row) * back;
      return { at: [cx + (rx + fold) * Math.cos(a), REST_HIPS + height - sag * back ** 2, rz * Math.sin(a)],
        color: row < 3 ? top : topTrim };
    }, { weights: CHEST, center: [-0.04, REST_HIPS + 0.47, 0] });
    if (!longSleeve) {
      upper.block([frontAt(0.15) - 0.002, REST_HIPS + 0.15, 0], [0.016, 0.1, 0.2], topTrim, onTrunk);
    }
    [-1, 1].forEach((side) => {
      const cord = longSleeve
        ? [[0.073, 0.521], [0.094, 0.486], [0.117, 0.447], [0.145, 0.397]]
        : [[frontAt(0.52) - 0.004, 0.53], [frontAt(0.47) + 0.004, 0.47], [frontAt(0.4) + 0.004, 0.4]];
      const points = cord.map(([x, y]) => [x, REST_HIPS + y, side * 0.03]);
      cloth.path(points, 0.0024, { around: 6, color: WHITE, weights: CHEST });
    });
  }
  if (look.top === 'jacket' && !longSleeve) {
    // A stand-up collar, a zip down the front and two chest pockets.
    upper.tube([
      { at: [0.004, REST_HIPS + 0.535, 0], r: [0.075, 0.078, 0.078, 0.078] },
      { at: [0.008, REST_HIPS + 0.6, 0], r: [0.068, 0.07, 0.068, 0.068] },
      { at: [0.008, REST_HIPS + 0.6, 0], r: [0.058, 0.06, 0.058, 0.058] },
    ], { around: 18, color: topTrim, weights: CHEST });
    const zip = [];
    for (let y = fit.hem + 0.01; y <= 0.56; y += 0.05) {
      zip.push([frontAt(y) + 0.001, REST_HIPS + y, 0]);
    }
    upper.path(zip, [0.007, 0.004], { around: 6, up: [1, 0, 0], color: new THREE.Color('#d9dce2'), weights: onTrunk });
    [-1, 1].forEach((side) => {
      upper.block([frontAt(0.38) - 0.012, REST_HIPS + 0.38, side * 0.088], [0.014, 0.02, 0.075], topTrim, CHEST);
    });
  }

  // The sock follows the shin into the collar as the planted foot turns.
  // Shorts have their own striped, calf-height socks.
  if (board === 'skate' && look.bottom !== 'shorts') {
    for (const side of [-1, 1]) {
      limb(cloth, LEG, [0, hipY, side * HIP], side, legWeights, {
        from: 0.755, to: 0.889, pad: 0.0035, color: new THREE.Color('#cecac0'), lipStart: true,
      });
    }
  }
  if (jeans) {
    buildJeans(kit.denim, jeans.geometry, bottom);
    return;
  }

  // The bottoms: the seat, a waistband, then the legs.
  const cut = {
    // Baggy cargo shorts, down to the knee.
    shorts: { pad: 0.007, to: 0.425, least: 0.072, loose: 0.012 },
    pants: { pad: 0.01, to: 0.86, least: 0.046, loose: 0 },
    baggy: { pad: 0.026, to: 0.875, least: 0.074, loose: 0.03 },
  }[look.bottom];
  trunk(cloth, {
    from: -0.105, to: 0.135, pad: cut.pad, color: bottom, capStart: true, lipEnd: true,
    tint: (y) => (y > 0.1 ? bottomTrim : bottom),
  });
  [-1, 1].forEach((side) => {
    if (board === 'skate' && look.bottom === 'baggy') {
      skateTrouser(kit.denim, side, hipY, bottom);
    } else {
      limb(kit.denim, LEG, [0, hipY, side * HIP], side, legWeights, {
        wrinkle: legWrinkle,
        map: (share, ring) => [share, 1 - ring.share * cut.to / 0.875],
        from: -0.04, to: cut.to, pad: cut.pad, least: cut.least, color: bottom, lipEnd: true,
        shape: (t) => folds(0.44, 0.1, 0.03 + cut.loose, 120)(t) * (1 + cut.loose * 1.5 * Math.sin(t * 150) * smooth(0.68, 0.86, t)),
        tint: (t) => (t > cut.to - 0.03 ? bottomTrim : bottom),
      });
    }
    if (look.bottom === 'shorts') {
      // Cargo pockets on the thighs, each with a flap, and a seam down
      // the outside of the leg.
      const outer = measure(LEG, 0.25)[3] + cut.pad;
      const thigh = boneOf(side, THIGH_BONE);
      cloth.block([-0.004, hipY - 0.27, side * (HIP + outer - 0.008)], [0.1, 0.12, 0.02], bottom, thigh, [0, 0, 0], 1);
      cloth.block([-0.004, hipY - 0.215, side * (HIP + outer - 0.002)], [0.108, 0.036, 0.018], bottomTrim, thigh, [0, 0, 0], 1);
      cloth.block([-0.004, hipY - 0.228, side * (HIP + outer + 0.008)], [0.016, 0.012, 0.006], DARK, thigh, [0, 0, 0], 0);
      cloth.path([[0, hipY - 0.03, side * (HIP + outer - 0.004)], [0, hipY - 0.12, side * (HIP + outer + 0.002)], [0, hipY - 0.2, side * (HIP + outer + 0.004)]], [0.004, 0.003], { around: 4, color: bottomTrim, weights: thigh, up: [0, 0, 1] });
    }
    if (look.bottom === 'shorts' && board !== 'snow') {
      // Socks to the middle of the calf, with two stripes: dark on a
      // bike, white on a skateboard.
      const sock = bike ? DARK : WHITE;
      const stripe = new THREE.Color(look.topColor);
      limb(cloth, LEG, [0, hipY, side * HIP], side, legWeights, {
        from: 0.63, to: 0.875, pad: 0.005, color: sock, lipStart: true,
        tint: (t) => ((t > 0.665 && t < 0.69) || (t > 0.705 && t < 0.73) ? stripe : sock),
      });
    }
    if (look.bottom === 'shorts' && bike) {
      // Knee pads: a stretch sleeve with a hard cup over the kneecap.
      const pad = shade('#22222a', 1.25);
      limb(gear, LEG, [0, hipY, side * HIP], side, legWeights, { from: 0.37, to: 0.575, pad: 0.009, color: DARK, lipStart: true, lipEnd: true });
      const both = [[boneOf(side, THIGH_BONE), 0.5], [boneOf(side, SHIN_BONE), 0.5]];
      gear.ball([0.064, hipY - 0.455, side * HIP], [0.026, 0.066, 0.052], pad, both, { segments: 12 });
      gear.ball([0.07, hipY - 0.41, side * HIP], [0.016, 0.022, 0.04], DARK, [[boneOf(side, THIGH_BONE), 1]], { segments: 8 });
      gear.ball([0.066, hipY - 0.51, side * HIP], [0.016, 0.026, 0.04], DARK, [[boneOf(side, SHIN_BONE), 1]], { segments: 8 });
    }
  });
}

/* ---------- The head ---------- */

function bump(y, z, atY, atZ, tall, wide) {
  return Math.exp(-(((y - atY) / tall) ** 2) - ((z - atZ) / wide) ** 2);
}

// A point on the head, from how far down from the crown it is (`polar`)
// and how far around from the front (`around`), `lift` above the skin. The
// facial relief follows the landmarks on the portrait wrapped around it.
function headPoint(polar, around, lift = 0) {
  const ring = Math.sin(polar);
  const dx = ring * Math.cos(around);
  const dy = Math.cos(polar);
  const dz = ring * Math.sin(around);
  let x = dx * (dx >= 0 ? 0.098 : 0.104) - 0.006;
  const y = dy * 0.1175;
  let z = dz * 0.09;
  const low = smooth(0.005, 0.1175, -y);
  z *= 1 - 0.16 * low - 0.16 * low ** 3;
  if (x < 0) {
    x *= 1 - 0.36 * low;
  }
  const front = smooth(0.1, 0.5, dx);
  x += front * (
    0.025 * smooth(0.025, 0.1, -y)
    + 0.017 * bump(y, z, -0.006, 0, 0.032, 0.009)
    + 0.029 * bump(y, z, -0.032, 0, 0.014, 0.014)
    + 0.008 * bump(y, Math.abs(z), -0.035, 0.012, 0.008, 0.006)
    + 0.008 * bump(y, Math.abs(z), 0.028, 0.035, 0.012, 0.027)
    - 0.006 * bump(y, Math.abs(z), 0.009, 0.035, 0.011, 0.018)
    + 0.009 * bump(y, Math.abs(z), -0.025, 0.047, 0.025, 0.024)
    + 0.007 * bump(y, z, -0.067, 0, 0.01, 0.027)
    + 0.013 * bump(y, z, -0.091, 0, 0.018, 0.032)
  );
  return [x + dx * lift, y + dy * lift, z + dz * lift];
}

// The same point in the rest pose.
function onHead(point) {
  return [point[0], point[1] + REST_HEAD, point[2]];
}

// Around the head, with more columns over the face than the back.
function faceAround(share) {
  const s = share * 2 - 1;
  return Math.PI * Math.sign(s) * Math.abs(s) ** 1.35;
}

// How far down from the crown the hair grows, by how far around from the
// nose: the forehead, the temples, over the ears and down to the nape.
const HAIRLINE = [[0, 57], [40, 58], [68, 72], [90, 88], [112, 110], [150, 126], [180, 130]];

function hairline(around) {
  const degrees = Math.abs(around) * (180 / Math.PI);
  for (let i = 1; i < HAIRLINE.length; i += 1) {
    if (degrees <= HAIRLINE[i][0]) {
      const [a0, p0] = HAIRLINE[i - 1];
      const [a1, p1] = HAIRLINE[i];
      return (p0 + (p1 - p0) * smooth(a0, a1, degrees)) * (Math.PI / 180);
    }
  }
  return 130 * (Math.PI / 180);
}

// A cap of something lying on the head: hair, a hat, a helmet. `reach`
// says how far down it comes at each place around, `lift` how thick it is.
function scalp(sculpt, color, { reach, lift, from = 0, rows = 14, cols = 40 }) {
  sculpt.grid(rows, cols, (i, j) => {
    const around = faceAround(j / cols);
    const polar = from + (reach(around) - from) * (i / rows);
    return { at: onHead(headPoint(polar, around, lift(polar, around, i / rows))), color };
  }, { weights: HEAD, center: [0, REST_HEAD, 0] });
}

// All riders share the authored topology, skin pigment and iris texture.
let headTemplate;
let headRequest;
export function loadRiderHead() {
  if (!headRequest) {
    const url = new URL('./models/rider-head.glb', import.meta.url);
    headRequest = loadModel(url).then(({ scene }) => {
      headTemplate = scene;
    }).catch((error) => {
      console.warn('Skate could not load the rider head.', error);
      headRequest = null;
    });
  }
  return headRequest;
}

function attachHead(body, bones, skeleton, skin) {
  const source = headTemplate.getObjectByName('Skin');
  const geometry = source.geometry.clone();
  const vertices = geometry.attributes.position;
  const indices = [], weights = [];
  for (let i = 0; i < vertices.count; i += 1) {
    // The base of the neck follows the collar. The jaw and skull turn
    // fully with the head, with a smooth transition along the throat.
    const headWeight = smooth(-0.15, -0.09, vertices.getY(i));
    indices.push(CHEST, HEAD, 0, 0);
    weights.push(1 - headWeight, headWeight, 0, 0);
  }
  geometry.translate(0, REST_HEAD, 0);
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const face = new THREE.SkinnedMesh(geometry, source.material.clone());
  face.material.color.copy(skinTone(skin)).multiplyScalar(1.60);
  face.castShadow = true;
  face.receiveShadow = true;
  face.frustumCulled = false;
  body.add(face);
  face.bind(skeleton);
  const eyes = headTemplate.getObjectByName('Eyes').clone();
  eyes.userData.sharedGeometry = true;
  eyes.userData.sharedMaterial = true;
  eyes.receiveShadow = true;
  bones[HEAD].add(eyes);
  return face;
}

function bareArm(sculpt, side, tone) {
  const geometry = headTemplate.getObjectByName('Arm').geometry;
  const { position, color } = geometry.attributes;
  const skin = new THREE.Color();
  const wrist = REST_HIPS + CHEST_Y + 0.02 - UPPER_ARM - FOREARM;
  const start = sculpt.position.length / 3;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const curl = smooth(0.075, 0.103, -y);
    const tip = smooth(0.117, 0.144, -y);
    let weights = armWeights(side, UPPER_ARM + FOREARM - y);
    if (y <= -0.03) {
      weights = [[boneOf(side, HAND), 1 - curl], [boneOf(side, KNUCKLES), curl - tip], [boneOf(side, FINGERS), tip]];
    }
    skin.fromBufferAttribute(color, i).multiply(tone).multiplyScalar(1.25);
    sculpt.vertex(position.getX(i), wrist + y, side * (SHOULDER - position.getZ(i)), skin, 0, 0, weights);
  }
  for (let i = 0; i < geometry.index.count; i += 3) {
    const a = start + geometry.index.getX(i), b = start + geometry.index.getX(i + 1), c = start + geometry.index.getX(i + 2);
    if (side < 0) sculpt.index.push(a, b, c);
    else sculpt.index.push(a, c, b);
  }
}

function attachSneakers(bones, color) {
  const source = headTemplate.getObjectByName('Shoe');
  const material = source.material.clone();
  const dye = new THREE.Color(color);
  // Use the blue fabric in the source as a dye mask. Laces, labels and
  // rubber retain their photographed colors, including the tread.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shoeDye = { value: dye };
    shader.fragmentShader = 'uniform vec3 shoeDye;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 texel = diffuseColor.rgb;
      float fabric = smoothstep(0.024, 0.16, (texel.b - texel.r) / max(0.045, texel.b));
      diffuseColor.rgb = mix(texel, (shoeDye + vec3(0.045)) * clamp(0.15 + 3.2 * texel.b, 0.0, 1.25), fabric);
    `);
  };
  for (const side of [-1, 1]) {
    const shoe = new THREE.Mesh(source.geometry, material);
    shoe.userData.sharedGeometry = true;
    shoe.castShadow = true;
    shoe.receiveShadow = true;
    shoe.position.y = -ANKLE;
    shoe.scale.z = -side;
    bones[boneOf(side, FOOT)].add(shoe);
  }
}

function buildHead(kit, look) {
  const { skin, face } = kit;
  const skinColor = skinTone(look.skin);
  face.grid(56, 80, (i, j) => {
    const polar = (i / 56) * Math.PI;
    const around = faceAround(j / 80);
    const at = headPoint(polar, around);
    const pigment = skinColor.clone();
    if (Math.abs(around) < 1.0) {
      const eye = bump(at[1], Math.abs(at[2]), 0.004, 0.034, 0.0042, 0.016);
      const iris = bump(at[1], Math.abs(at[2]), 0.004, 0.034, 0.0042, 0.0046);
      const brow = bump(at[1], Math.abs(at[2]), 0.021, 0.034, 0.0042, 0.020);
      const mouth = bump(at[1], at[2], -0.064, 0, 0.0035, 0.026);
      pigment.lerp(WHITE, eye).lerp(DARK, Math.min(1, iris + brow * 0.8)).multiplyScalar(1 - 0.58 * mouth);
    }
    return { at: onHead(at), color: pigment, uv: [0.5 + around / (2 * Math.PI), 1 - i / 56] };
  }, { weights: HEAD, center: [0, REST_HEAD, 0] });
  // Ears, each with its darker hollow.
  [-1, 1].forEach((side) => {
    skin.ball([-0.012, REST_HEAD - 0.008, side * 0.0885], [0.019, 0.032, 0.011], skinColor, HEAD, { segments: 12, turn: [side * 0.18, side * -0.28, 0.15] });
    skin.ball([-0.009, REST_HEAD - 0.008, side * 0.0965], [0.01, 0.02, 0.005], skinTone(look.skin).multiplyScalar(0.72), HEAD, { segments: 8, turn: [side * 0.25, side * -0.35, 0.15] });
  });
}

/* ---------- Hair, hats and glasses ---------- */

// A picture of fine lines, for the shine of combed hair.
function strandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  let seed = 7;
  for (let x = 0; x < 64; x += 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const tone = 70 + (seed / 2147483648) * 150;
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
    ctx.fillRect(x, 0, 1, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// A lock of hair: thick at the root, thin and flat at the tip.
function lock(hair, color, points, thick, tip = 0.25) {
  hair.path(points.map(onHead), (t) => [thick * (1 - t * (1 - tip)), thick * 0.6 * (1 - t * (1 - tip))], { around: 6, color, weights: HEAD, up: [1, 0, 0] });
}

function buildHair(kit, look) {
  const { hair } = kit;
  const color = new THREE.Color(look.hairColor);
  const dark = shade(look.hairColor, 0.78);
  const pick = (k) => (k % 2 ? dark : color);
  const hat = look.hat;
  const covered = hat !== 'none';
  const style = look.hair;
  const cropped = style === 'buzz' || style === 'mohawk';
  // The hair on the scalp: thick and wavy, or a short stubble.
  const body = { short: 0.016, long: 0.017, ponytail: 0.011, curly: 0.012, mohawk: 0.0035, buzz: 0.0045 }[style];
  scalp(hair, cropped ? dark : color, {
    reach: (around) => hairline(around) + (style === 'long' ? 0.12 * smooth(1.2, 2.2, Math.abs(around)) : 0),
    lift: (polar, around, share) => {
      const edge = 0.25 + 0.75 * smooth(1, 0.8, share);
      const wave = cropped ? 0 : 0.0028 * Math.sin(around * 23 + polar * 5) + 0.002 * Math.sin(around * 9 - polar * 11);
      return (covered ? Math.min(body, 0.008) : body) * edge + wave * edge;
    },
    rows: 16,
    cols: 48,
  });

  if (style === 'short' && !covered) {
    // Tousled: layers of locks that lift off the head and fall every
    // which way, mostly swept to one side, with a loose fringe that
    // stops short of the brows.
    let seed = 11;
    const chance = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let k = 0; k < 96; k += 1) {
      const around = ((k * 2.399) % (Math.PI * 2)) - Math.PI;
      const edge = hairline(around);
      const polar = 0.06 + ((k * 0.618) % 1) * (edge - 0.1);
      const front = Math.abs(around) < 1.1 && polar > edge - 0.34;
      // Which way the lock runs: around the head and a little down.
      const sweep = (0.3 + chance() * 0.35) * (chance() < 0.82 ? 1 : -1) / Math.max(0.45, Math.sin(polar));
      const down = front ? 0.1 + chance() * 0.08 : (chance() - 0.35) * 0.3;
      const lift = 0.016 + chance() * 0.01;
      const at = (step, raise) => {
        const point = headPoint(Math.min(polar + down * step, edge + (front ? 0.07 : 0.02)), around + sweep * step, raise);
        return [point[0], point[1], point[2]];
      };
      lock(hair, pick(k), [at(0, 0.008), at(0.5, lift), at(1, lift * 0.75)], 0.007 + chance() * 0.005, 0.13);
    }
  }
  if (style === 'long') {
    // A curtain of hair from the temples around the back, falling to the
    // shoulders, with a few loose locks over it.
    const fall = (around, share, lift) => {
      const edge = hairline(around);
      if (covered) lift *= 0.18 + 0.82 * smooth(0.26, 0.85, share);
      if (share < 0.3) {
        return headPoint(edge - 0.3 + (share / 0.3) * 0.36, around, lift);
      }
      const from = headPoint(edge + 0.06, around, lift);
      const down = (share - 0.3) / 0.7;
      const swell = 1 + 0.1 * Math.sin(down * Math.PI) - 0.08 * down;
      return [from[0] * swell - 0.012 * down, from[1] - down * (from[1] + 0.215 + 0.012 * Math.sin(around * 7)), from[2] * swell];
    };
    const sweep = (share) => {
      const angle = 1.15 + share * (Math.PI * 2 - 2.3);
      return angle > Math.PI ? angle - Math.PI * 2 : angle;
    };
    hair.grid(12, 44, (i, j) => {
      const around = sweep(j / 44);
      return { at: onHead(fall(around, i / 12, 0.019 + 0.003 * Math.sin(j * 2.3))), color: j % 5 === 0 ? dark : color };
    }, { weights: HEAD, center: [0, REST_HEAD - 0.05, 0], wrap: false });
    for (let k = 0; k < 16; k += 1) {
      const around = sweep((k + 0.5) / 16);
      lock(hair, pick(k), [0.05, 0.35, 0.65, 0.97].map((share) => fall(around, share, 0.026)), 0.013, 0.3);
    }
  }
  if (style === 'ponytail') {
    // Pulled back and plaited into a long braid down the middle of the
    // back. Its top follows the head; the rest lies on the back, so it
    // stays put when the rider bends over the bars.
    const braidAt = (t, phase) => {
      const y = REST_HEAD - 0.055 - t * 0.37;
      const back = measure(TORSO, Math.min(0.56, y - REST_HIPS))[3];
      const follow = smooth(0.02, 0.35, t);
      const wave = phase + t * Math.PI * 15;
      const width = 0.013 * (1 - t * 0.52);
      return [-0.107 + (0.107 - back - 0.038) * follow + Math.cos(wave) * width * 0.66, y, Math.sin(wave) * width];
    };
    const braidWeights = (x, y) => {
      const body = smooth(0.03, 0.14, REST_HEAD - y - 0.055);
      return [[HEAD, 1 - body], [CHEST, body]];
    };
    for (let strand = 0; strand < 3; strand += 1) {
      const points = Array.from({ length: 57 }, (_, i) => braidAt(i / 56, strand * Math.PI * 2 / 3));
      hair.path(points, (t) => 0.0105 * (1 - t * 0.48), { around: 6, steps: 72, up: [1, 0, 0], color: pick(strand), weights: braidWeights });
    }
    const [x, y] = braidAt(1, Math.PI / 2);
    hair.ball([x, y, 0], [0.011, 0.008, 0.014], DARK, CHEST);
    hair.path([[x, y, 0], [x - 0.003, y - 0.021, 0], [x + 0.007, y - 0.043, 0.006]],
      (t) => 0.013 * (1 - 0.94 * t), { around: 6, up: [1, 0, 0], color, weights: CHEST });
  }
  if (style === 'curly') {
    // A mass of tight curls, all over the scalp.
    for (let k = 0; k < 110; k += 1) {
      const around = ((k * 2.399) % (Math.PI * 2)) - Math.PI;
      const polar = 0.08 + ((k * 0.618) % 1) * (hairline(around) - 0.12);
      if (covered && polar < 1.2) {
        continue;
      }
      const radius = 0.012 + (k % 4) * 0.0019;
      const points = [];
      for (let i = 0; i <= 9; i += 1) {
        const turn = i / 9 * Math.PI * 2.4;
        const curl = headPoint(polar + Math.sin(turn) * 0.12, around + Math.cos(turn) * 0.17, 0.010 + Math.sin(i / 9 * Math.PI) * radius);
        points.push(onHead(curl));
      }
      hair.path(points, (t) => radius * (0.59 - t * 0.19), { around: 5, steps: 12, color: pick(k), weights: HEAD, up: [1, 0, 0] });
    }
  }
  if (style === 'mohawk' && hat !== 'helmet' && hat !== 'beanie') {
    // A crest of spikes from the forehead to the nape.
    for (let k = 0; k < 11; k += 1) {
      const polar = -0.85 + k * 0.27;
      const around = polar < 0 ? 0 : Math.PI;
      const root = headPoint(Math.abs(polar), around, 0);
      const tip = headPoint(Math.abs(polar), around, 0.085 - Math.abs(k - 5) * 0.006);
      hair.path([onHead(root), onHead([(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2, 0]), onHead(tip)], (t) => [0.02 * (1 - t * 0.9), 0.011 * (1 - t * 0.8)], { around: 6, color: pick(k), weights: HEAD, up: [0, 0, 1] });
    }
  }
}

function buildHat(kit, look) {
  const { gear, cloth } = kit;
  const color = new THREE.Color(look.hatColor);
  const trim = shade(look.hatColor, 0.7);
  const hat = look.hat;
  const degrees = Math.PI / 180;
  if (hat === 'cap' || hat === 'backCap') {
    // Six panels with a button on top, and a curved brim.
    const way = hat === 'cap' ? 1 : -1;
    scalp(cloth, color, {
      reach: () => 80 * degrees,
      lift: (polar, around) => 0.016 + 0.0016 * Math.cos(around * 6) - 0.004 * smooth(1.1, 1.4, polar),
      rows: 12,
    });
    for (let panel = 0; panel < 6; panel += 1) {
      const seam = [];
      for (let i = 1; i <= 10; i += 1) seam.push(onHead(headPoint(1.38 * i / 10, panel * Math.PI / 3, 0.018)));
      cloth.path(seam, 0.0012, { around: 4, color: trim, weights: HEAD });
    }
    cloth.ball(onHead([0, 0.135, 0]), [0.011, 0.006, 0.011], trim, HEAD, { segments: 8 });
    cloth.grid(5, 14, (i, j) => {
      const around = (j / 14 - 0.5) * 1.9;
      const root = headPoint(76 * degrees, around, 0.016);
      const out = (i / 5) * 0.082 * (1 - 0.35 * (around / 0.95) ** 2);
      return { at: onHead([way * (root[0] + out), root[1] - 0.004 - out * 0.22 - 0.012 * (around / 0.95) ** 2, root[2]]), color: i === 5 ? trim : color };
    }, { weights: HEAD, center: [0, REST_HEAD - 0.5, 0], wrap: false });
    // The band around the back, with its gap and strap.
    cloth.path([-1, -0.5, 0, 0.5, 1].map((s) => {
      const p = headPoint(80 * degrees, Math.PI + s * 0.5, 0.017);
      return onHead([way * p[0], p[1], p[2]]);
    }), [0.003, 0.008], { around: 6, color: trim, weights: HEAD });
  }
  if (hat === 'beanie') {
    // A knitted hat with a turned-up, ribbed cuff and a bobble.
    scalp(cloth, color, {
      reach: (around) => (88 + 8 * smooth(0.6, 1.6, Math.abs(around))) * degrees,
      lift: (polar, around) => 0.018 + 0.012 * smooth(0.5, 0, polar) + 0.0012 * Math.sin(around * 40),
      rows: 14,
    });
    scalp(cloth, trim, {
      from: 62 * degrees,
      reach: (around) => (89 + 8 * smooth(0.6, 1.6, Math.abs(around))) * degrees,
      lift: (polar, around, share) => 0.022 + 0.004 * Math.sin(share * Math.PI) + 0.0022 * Math.sin(around * 44),
      rows: 5,
    });
    cloth.ball(onHead([-0.005, 0.158, 0]), [0.03, 0.028, 0.03], WHITE, HEAD, { segments: 10 });
  }
  if (hat === 'helmet') {
    // A skate helmet: a hard shell with vents, a rim, a short visor and
    // straps that meet under the chin.
    const reach = (around) => (64 + 40 * smooth(0.5, 1.5, Math.abs(around)) + 8 * smooth(2, 3, Math.abs(around))) * degrees;
    const shellPoint = (around, share, inset) => onHead(headPoint(reach(around) * share, around,
      0.030 - 0.008 * smooth(0.8, 1, share) + inset));
    helmetShell(kit.helmet, gear, shellPoint, color, HEAD);
    const rim = [];
    for (let k = 0; k <= 40; k += 1) {
      const around = (k / 40) * Math.PI * 2 - Math.PI;
      rim.push(onHead(headPoint(reach(around), around, 0.021)));
    }
    gear.path(rim, 0.0058, { around: 6, steps: 80, color: DARK, weights: HEAD });
    // Low-profile strap rivets sit above the temples, through the shell.
    for (const side of [-1, 1]) {
      for (const around of [1.32, 2.24]) {
        const where = shellPoint(side * around, 0.91, 0.0005);
        gear.ball(where, [0.0043, 0.0043, 0.003], new THREE.Color('#84888a'), HEAD, { segments: 8 });
      }
    }
    kit.helmet.grid(3, 10, (i, j) => {
      const around = (j / 10 - 0.5) * 1.5;
      const root = headPoint(62 * degrees, around, 0.03);
      const out = (i / 3) * 0.036;
      return { at: onHead([root[0] + out, root[1] - 0.006 - out * 0.3, root[2]]), color: trim };
    }, { weights: HEAD, center: [0, REST_HEAD - 0.5, 0], wrap: false });
    [-1, 1].forEach((side) => {
      const from = headPoint(96 * degrees, side * 1.25, 0.012);
      const back = headPoint(104 * degrees, side * 1.95, 0.012);
      const chin = [0.045, -0.128, side * 0.012];
      gear.path([onHead(from), onHead([0.03, -0.07, side * 0.066]), onHead(chin)], [0.002, 0.007], { around: 4, color: DARK, weights: HEAD, up: [0, 0, 1] });
      gear.path([onHead(back), onHead([0.012, -0.06, side * 0.074]), onHead([0.03, -0.07, side * 0.066])], [0.002, 0.006], { around: 4, color: DARK, weights: HEAD, up: [0, 0, 1] });
    });
    gear.block(onHead([0.045, -0.128, 0]), [0.014, 0.008, 0.03], DARK, HEAD);
  }
}

function buildGlasses(kit, look) {
  const { gear, gloss } = kit;
  if (look.glasses === 'shades') {
    // Two dark lenses in a frame, with arms back to the ears.
    const frame = new THREE.Color('#15151a');
    [-1, 1].forEach((side) => {
      gloss.ball(onHead([0.091, 0.008, side * 0.032]), [0.0045, 0.018, 0.0255], new THREE.Color('#0c0c12'), HEAD, { segments: 14, turn: [0, side * -0.22, 0] });
      const ring = [];
      for (let k = 0; k <= 12; k += 1) {
        const angle = (k / 12) * Math.PI * 2;
        ring.push(onHead([0.0905 - Math.abs(Math.sin(angle)) * 0.0005 - (side * Math.sin(angle) > 0 ? 0.006 * Math.abs(Math.sin(angle)) : 0), 0.008 + Math.cos(angle) * 0.019, side * 0.032 + Math.sin(angle) * 0.0265]));
      }
      gear.path(ring, 0.0022, { around: 5, steps: 24, color: frame, weights: HEAD, capStart: false, capEnd: false });
      gear.path([onHead([0.083, 0.014, side * 0.06]), onHead([0.03, 0.016, side * 0.079]), onHead([-0.02, 0.012, side * 0.08])], [0.0018, 0.0035], { around: 4, color: frame, weights: HEAD });
    });
    gear.path([onHead([0.094, 0.014, -0.008]), onHead([0.098, 0.016, 0]), onHead([0.094, 0.014, 0.008])], 0.0022, { around: 5, color: frame, weights: HEAD });
  }
  if (look.glasses === 'goggles') {
    // One wide mirrored lens in a soft frame, on a strap around the head.
    const thick = look.hat === 'helmet' ? 0.034 : 0.022;
    const strap = [];
    for (let k = 0; k <= 32; k += 1) {
      const around = (k / 32) * Math.PI * 2 - Math.PI;
      const front = smooth(1.2, 0.5, Math.abs(around));
      strap.push(onHead(headPoint(Math.acos(0.012 / 0.1175) - 0.02, around, thick * (1 - front) + 0.012 * front)));
    }
    gear.path(strap, [0.0025, 0.016], { around: 6, steps: 64, color: DARK, weights: HEAD });
    gear.grid(6, 16, (i, j) => {
      const around = (j / 16 - 0.5) * 1.75;
      const p = headPoint(1.36 + (i / 6) * 0.42, around, 0.012 + 0.004 * Math.sin((i / 6) * Math.PI));
      return { at: onHead(p), color: DARK };
    }, { weights: HEAD, center: [0, REST_HEAD, 0], wrap: false });
    gloss.grid(5, 14, (i, j) => {
      const around = (j / 14 - 0.5) * 1.5;
      const p = headPoint(1.4 + (i / 5) * 0.33, around, 0.018 + 0.003 * Math.sin((i / 5) * Math.PI));
      return { at: onHead(p), color: new THREE.Color('#ff9a2a') };
    }, { weights: HEAD, center: [0, REST_HEAD, 0], wrap: false });
  }
}

/* ---------- Hands and shoes ---------- */

// A hand at the end of an arm hanging down: a palm, four fingers that
// bend at two joints, and a thumb. Gloves are the same, thicker.
function buildHand(sculpt, side, color, thick = 1) {
  const gloved = thick > 1;
  const hand = boneOf(side, HAND);
  const knuckles = boneOf(side, KNUCKLES);
  const tips = boneOf(side, FINGERS);
  const wrist = REST_HIPS + CHEST_Y + 0.02 - UPPER_ARM - FOREARM;
  const z = side * SHOULDER;
  const palm = [[0.012, 0.028, 0.02], [-0.02, 0.034, 0.0165], [-0.05, 0.041, 0.0145], [-0.084, 0.04, 0.0125], [-0.096, 0.035, 0.0095]];
  sculpt.tube(palm.map(([down, wide, deep]) => ({ at: [0, wrist + down, z], r: [wide * thick, wide * thick, deep * thick, deep * thick] })), { around: 12, color, weights: hand, capEnd: true });
  [[0.03, 0.07, 0.0088], [0.0105, 0.078, 0.009], [-0.0095, 0.072, 0.0085], [-0.029, 0.058, 0.0078]].forEach(([x, long, radius]) => {
    const rings = [0, 0.2, 0.4, 0.5, 0.6, 0.8, 0.94, 1].map((share) => {
      const bend = smooth(0.4, 0.6, share);
      let weights = [[knuckles, 1 - bend], [tips, bend]];
      if (share === 0) {
        weights = [[hand, 0.5], [knuckles, 0.5]];
      }
      const r = radius * thick * (1 - share * 0.2) * (share === 1 ? 0.55 : 1);
      return { at: [x, wrist - 0.09 - share * long, z], r, weights };
    });
    sculpt.tube(rings, { around: 8, color, capEnd: true });
  });
  sculpt.path([[0.03, wrist - 0.028, z - side * 0.004], [0.052, wrist - 0.058, z - side * 0.013], [0.058, wrist - 0.09, z - side * 0.02]], (t) => (0.0118 - t * 0.0036) * thick, { around: 8, color, weights: hand });
  if (gloved) {
    // The cuff, wide on a snow mitt and close on a riding glove.
    const cuff = thick > 1.2 ? 0.04 : 0.032;
    sculpt.tube([0.035, 0.03, -0.012].map((down, k) => ({ at: [0, wrist + down, z], r: [cuff - k * 0.002, cuff - k * 0.002, cuff - 0.006 - k * 0.002, cuff - 0.006 - k * 0.002] })), { around: 12, color, weights: hand });
  }
}

// How tall a shoe is over the sole, and how wide, from heel to toe:
// [forward of the ankle, height, half width].
const SHOE = [[-0.088, 0.03, 0.012], [-0.08, 0.074, 0.034], [-0.05, 0.083, 0.043], [-0.012, 0.081, 0.046], [0.03, 0.07, 0.048], [0.07, 0.053, 0.05], [0.11, 0.041, 0.05], [0.15, 0.034, 0.046], [0.18, 0.026, 0.034], [0.193, 0.012, 0.015]];

// A sneaker, or a snowboard boot: a shaped sole with a rubber toe, the
// upper, a padded collar, a tongue with laces, a heel tab and a stripe.
function buildShoe(kit, side, boot, look, trail = false) {
  const { gear } = kit;
  const foot = boneOf(side, FOOT);
  const upper = new THREE.Color(look.shoes);
  const trim = shade(look.shoes, 0.68);
  const z = side * HIP;
  const ground = REST_HIPS - 0.02 - THIGH - SHIN - ANKLE;
  const thick = boot ? 0.034 : 0.026;
  const top = ground + thick;
  const grow = boot ? 1.14 : 1;
  const along = [0, 1, 0];
  // A trail shoe has a dark sole with lugs under it; a sneaker a white one.
  const sole = trail ? DARK : WHITE;
  gear.tube(SHOE.map(([x, , wide]) => ({ at: [x * grow, top, z], u: along, r: [0.003, thick, (wide + 0.004) * grow, (wide + 0.004) * grow] })), { around: 14, color: sole, weights: foot, capStart: true, capEnd: true });
  if (trail) {
    [-0.07, -0.04, -0.01, 0.05, 0.08, 0.11, 0.14, 0.17].forEach((x, i) => {
      gear.block([x, ground + 0.002, z], [0.018, 0.01, i > 6 ? 0.06 : 0.088], DARK, foot, [0, 0, 0], 0);
    });
  }
  gear.tube(SHOE.map(([x, tall, wide], i) => ({
    at: [x * grow, top, z], u: along, r: [tall * grow, 0.004, wide * grow, wide * grow], color: i >= SHOE.length - 3 && !boot ? sole : upper,
  })), { around: 14, color: upper, weights: foot, capStart: true, capEnd: true });
  // The padded collar around the ankle, and a tab at the heel.
  const collar = [];
  for (let k = 0; k <= 12; k += 1) {
    const angle = (k / 12) * Math.PI * 2;
    collar.push([-0.028 * grow + Math.cos(angle) * 0.04 * grow, top + 0.083 * grow, z + Math.sin(angle) * 0.04 * grow]);
  }
  gear.path(collar, 0.012, { around: 6, steps: 24, color: trim, weights: foot, capStart: false, capEnd: false });
  gear.block([-0.083 * grow, top + 0.085 * grow, z], [0.008, 0.03, 0.024], trim, foot);
  // The tongue and the laces over it.
  gear.block([0.03 * grow, top + 0.078 * grow, z], [0.08, 0.016, 0.046], trim, foot, [0, 0, -0.42]);
  [0.03, 0.052, 0.074, 0.096, 0.118].forEach((x, i) => {
    const tall = measure(SHOE.map(([at, height]) => [at, height]), x)[1];
    gear.block([x * grow, top + (tall + 0.006) * grow + (i === 0 ? 0.006 : 0), z], [0.008, 0.006, 0.058], WHITE, foot, [0, i % 2 ? 0.25 : -0.25, 0]);
  });
  [-1, 1].forEach((flank) => {
    gear.block([0.02 * grow, top + 0.04 * grow, z + flank * 0.0475 * grow], [0.085, 0.012, 0.004], WHITE, foot, [0, 0, 0.5]);
  });
  if (boot) {
    // A boot comes up the shin, with two straps.
    gear.tube([0.06, 0.1, 0.15, 0.2, 0.215].map((up, k) => ({ at: [-0.026, top + up, z], r: k === 4 ? 0.05 : 0.06 + (k === 3 ? 0.002 : 0) })), { around: 14, color: upper, weights: [[boneOf(side, SHIN_BONE), 0.5], [foot, 0.5]] });
    [0.115, 0.17].forEach((up) => {
      gear.tube([up - 0.013, up, up + 0.013].map((y, k) => ({ at: [-0.026, top + y, z], r: k === 1 ? 0.068 : 0.062 })), { around: 14, color: trim, weights: [[boneOf(side, SHIN_BONE), 0.5], [foot, 0.5]] });
    });
  }
}

/* ---------- The whole rider ---------- */

const aimUp = new THREE.Vector3();
const aimSide = new THREE.Vector3();
const aimFront = new THREE.Vector3();
const aimBasis = new THREE.Matrix4();

// Points a bone from one joint at the next, with `normal` (the axis the
// limb bends around) fixing how it is rolled about its own length.
function aim(bone, from, to, normal) {
  aimUp.copy(from).sub(to).normalize();
  aimSide.copy(normal).addScaledVector(aimUp, -normal.dot(aimUp)).normalize();
  aimFront.crossVectors(aimUp, aimSide);
  aimBasis.makeBasis(aimFront, aimUp, aimSide);
  bone.position.copy(from);
  bone.quaternion.setFromRotationMatrix(aimBasis);
}

// The axis a limb bends around, from its three joints. Arms fold toward
// their front and legs toward their back, so one is the other's opposite.
// A straight limb has no such axis: keep the last one.
function bendAxis(normal, a, b, c, backward) {
  edgeA.copy(b).sub(a);
  edgeB.copy(c).sub(b);
  if (backward) {
    edgeB.cross(edgeA);
  } else {
    edgeB.crossVectors(edgeA, edgeB);
  }
  if (edgeB.lengthSq() > 1e-4) {
    normal.lerp(edgeB.normalize(), 0.5).normalize();
  }
}

// Lets hair that hangs below the ears swing: the further down a strand
// is, the more it follows the sway bone and the less the head itself.
function loosen(hair) {
  const top = REST_HEAD - 0.02;
  for (let i = 0; i < hair.position.length / 3; i += 1) {
    if (hair.bones[i * 4] !== HEAD || hair.weights[i * 4] !== 1) {
      continue;
    }
    const loose = Math.min(1, Math.max(0, (top - hair.position[i * 3 + 1]) / 0.2));
    hair.bones[i * 4 + 1] = SWAY;
    hair.weights[i * 4] = 1 - loose;
    hair.weights[i * 4 + 1] = loose;
  }
}

// A weight on a spring: it is pulled toward `target`, overshoots a little
// and settles. Small steps keep it steady however long a frame takes.
function spring(state, target, dt, stiff, damp, limit) {
  let left = Math.min(dt, 0.1);
  while (left > 0) {
    const step = Math.min(left, 1 / 120);
    state.speed += ((target - state.at) * stiff - state.speed * damp) * step;
    state.at += state.speed * step;
    left -= step;
  }
  if (Math.abs(state.at) > limit) {
    state.at = Math.sign(state.at) * limit;
    state.speed = 0;
  }
  return state.at;
}

// Builds a rider in their clothes on their board or bike. `update` poses
// them.
export function buildRider(look, board) {
  const owned = [];
  const bike = board === 'bike';
  const snow = board === 'snow';
  const group = new THREE.Group();
  // `spinner` spins and flips. On a bike everything inside is built facing
  // +x, then turned to face the way of travel and leaned into turns.
  const spinner = new THREE.Group();
  group.add(spinner);
  let body = spinner;
  const tilt = new THREE.Group();
  if (bike) {
    const turned = new THREE.Group();
    turned.rotation.y = -Math.PI / 2;
    turned.add(tilt);
    spinner.add(turned);
    body = tilt;
  }
  const boardHolder = new THREE.Group();
  const boardSpin = new THREE.Group();
  const deckY = DECK[board];
  const ride = bike ? buildBike(look) : null;
  let updateTrucks;
  let deckMesh;
  if (bike) {
    body.add(ride.root);
  } else {
    const deck = buildBoard(board, look, owned);
    // Spin the board around its middle.
    boardSpin.position.y = deckY / 2;
    deck.group.position.y = -deckY / 2;
    updateTrucks = deck.updateTrucks;
    deckMesh = deck.group;
    boardSpin.add(deckMesh);
    boardHolder.add(boardSpin);
    body.add(boardHolder);
  }

  // Cloth has a fine weave that catches the light; hair has strands.
  const grain = bumpTexture(19);
  const weave = normalMapFrom(grain.image, { strength: 1.6, size: { width: 128, height: 128 } });
  owned.push(grain, weave);
  const groom = hairstyle(look);
  let hairMaterial;
  if (groom) {
    hairMaterial = groom.material.clone();
    hairMaterial.vertexColors = true;
    hairMaterial.alphaToCoverage = true;
  } else {
    const lines = strandTexture();
    const strands = normalMapFrom(lines.image, { strength: 2.4 });
    owned.push(lines, strands);
    hairMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, normalMap: strands, side: THREE.DoubleSide });
  }
  // Skin has a soft sheen at its edges, like light through a cheek.
  const skinLook = () => new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.62, sheen: 0.1, sheenRoughness: 0.5, envMapIntensity: 0.35,
    sheenColor: skinTone(look.skin).lerp(new THREE.Color('#ff7a5a'), 0.5),
  });
  const materials = {
    helmet: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.38, clearcoatRoughness: 0.34, side: THREE.DoubleSide }),
    skin: skinLook(),
    face: skinLook(),
    denim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, normalMap: weave, side: THREE.DoubleSide }),
    top: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: look.top === 'jacket' ? 0.6 : 0.92, normalMap: weave, side: THREE.DoubleSide }),
    gear: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide }),
    hair: hairMaterial,
    // A printed jersey or T-shirt: its colors come from a picture.
    print: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }),
  };
  const jeans = look.bottom === 'pants' && headTemplate?.getObjectByName('Jeans');
  const garmentName = { jacket: 'Jacket', hoodie: 'Hoodie' }[look.top];
  const longSleeve = garmentName && headTemplate?.getObjectByName(garmentName);
  if (longSleeve) {
    materials.top.map = longSleeve.material.map;
    materials.top.normalMap = longSleeve.material.normalMap;
    materials.top.aoMap = longSleeve.material.aoMap;
    materials.top.roughness = longSleeve.material.roughness;
    materials.top.normalScale.setScalar(0.65);
    materials.top.color.setScalar(1.5);
  }
  if (jeans) {
    materials.denim.map = jeans.material.map;
    materials.denim.normalMap = jeans.material.normalMap;
    materials.denim.aoMap = jeans.material.aoMap;
    materials.denim.normalScale.setScalar(0.7);
    materials.denim.color.setScalar(1.62);
  }
  if (look.top === 'tee') {
    materials.print.map = printTexture(look.topColor, bike);
    owned.push(materials.print.map);
    if (headTemplate) {
      const shirt = headTemplate.getObjectByName('Tee').material;
      materials.print.normalMap = shirt.normalMap;
      materials.print.normalMap.channel = 1;
      materials.print.normalScale.setScalar(0.35);
      materials.print.aoMap = shirt.aoMap;
      materials.print.aoMap.channel = 1;
    }
  }
  const kit = { helmet: new Sculpt(), skin: new Sculpt(), face: new Sculpt(), denim: new Sculpt(), cloth: new Sculpt(), top: new Sculpt(), gear: new Sculpt(), gloss: new Sculpt(), hair: new Sculpt(), print: new Sculpt() };
  buildBody(kit, look, board, longSleeve);
  if (!headTemplate) buildHead(kit, look);
  if (groom) fitHairstyle(kit.hair, groom.geometry, look, REST_HEAD, HEAD, skinTone(look.skin));
  else buildHair(kit, look);
  if (look.hair !== 'buzz' && look.hair !== 'mohawk') loosen(kit.hair);
  buildHat(kit, look);
  buildGlasses(kit, look);
  [-1, 1].forEach((side) => {
    // Thick mitts in the snow, full-finger gloves on a bike, bare hands
    // on a skateboard.
    if (snow || bike) {
      buildHand(kit.gear, side, DARK, snow ? 1.32 : 1.12);
    } else if (headTemplate) {
      bareArm(kit.skin, side, skinTone(look.skin));
    } else {
      buildHand(kit.skin, side, skinTone(look.skin));
    }
    if (snow || bike || !headTemplate) buildShoe(kit, side, snow, look, bike);
  });

  // The bones, standing in the rest pose the body was built in.
  const bones = Array.from({ length: BONES }, () => new THREE.Bone());
  const shoulderY = REST_HIPS + CHEST_Y + 0.02;
  const hipY = REST_HIPS - 0.02;
  bones[HIPS].position.set(0, REST_HIPS, 0);
  bones[CHEST].position.set(0, REST_HIPS + CHEST_Y, 0);
  bones[HEAD].position.set(0, REST_HEAD, 0);
  [-1, 1].forEach((side) => {
    const bone = (part) => bones[boneOf(side, part)];
    bone(UPPER).position.set(0, shoulderY, side * SHOULDER);
    bone(FORE).position.set(0, shoulderY - UPPER_ARM, side * SHOULDER);
    bone(HAND).position.set(0, shoulderY - UPPER_ARM - FOREARM, side * SHOULDER);
    // The finger joints hang from the hand, so they move with it.
    bone(KNUCKLES).position.set(0, -0.09, 0);
    bone(FINGERS).position.set(0, -0.036, 0);
    bone(HAND).add(bone(KNUCKLES));
    bone(KNUCKLES).add(bone(FINGERS));
    bone(THIGH_BONE).position.set(0, hipY, side * HIP);
    bone(SHIN_BONE).position.set(0, hipY - THIGH, side * HIP);
    bone(FOOT).position.set(0, hipY - THIGH - SHIN, side * HIP);
  });
  bones[SWAY].position.set(0, -0.05, 0);
  bones[HEAD].add(bones[SWAY]);
  bones.forEach((bone) => {
    if (!bone.parent) {
      body.add(bone);
    }
  });
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  if (headTemplate && !snow && !bike) attachSneakers(bones, look.shoes);
  const face = headTemplate && attachHead(body, bones, skeleton, look.skin);
  const meshes = {};
  Object.entries(kit).forEach(([name, sculpt]) => {
    if (sculpt.empty) {
      materials[name].dispose();
      return;
    }
    const mesh = sculpt.mesh(materials[name]);
    body.add(mesh);
    mesh.bind(skeleton);
    meshes[name] = mesh;
  });
  const shirt = meshes[look.top === 'tee' ? 'print' : 'top'];
  const sleeve = look.top === 'tee' ? null : { center: SHOULDER, elbow: CHEST_Y + 0.02 - UPPER_ARM };
  const folds = shirt && movingHem(shirt, REST_HIPS, HIPS, CHEST, bike, sleeve);
  let clothPhase = 0;

  // Puts on whichever pictures have arrived and aren't on yet.
  const worn = new Set();
  function dress() {
    const fresh = (name) => pictures[name] && !worn.has(name) && worn.add(name);
    if (meshes.face && fresh('rider-face')) {
      const map = new THREE.Texture(pictures['rider-face']);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      map.needsUpdate = true;
      owned.push(map);
      materials.face.map = map;
      // Neutral skin in the pigment map is sRGB 207.
      materials.face.vertexColors = false;
      materials.face.color.copy(skinTone(look.skin)).multiplyScalar(1.60);
      materials.face.needsUpdate = true;
    }
    if (meshes.print && fresh('rider-drape')) {
      const print = printTexture(look.topColor, bike, pictures['rider-drape']);
      owned[owned.indexOf(materials.print.map)] = print;
      materials.print.map.dispose();
      materials.print.map = print;
    }
    // A printed top keeps its picture and only takes the knit's bumps,
    // laid by the weave's own coordinates.
    if (!headTemplate && meshes.print && fresh('rider-knit')) {
      const { map, bumps } = detailTextures(pictures['rider-knit'], 1.8);
      map.dispose();
      bumps.channel = 1;
      owned.push(bumps);
      materials.print.normalMap = bumps;
      materials.print.needsUpdate = true;
    }
    const upperCloth = look.top === 'jacket' ? 'rider-shell' : 'rider-fleece';
    [['rider-denim', 'denim', 1.25, 1.58], ['rider-twill', 'cloth', 2.2, 1.3], [upperCloth, 'top', 2.4, 1.3], ['rider-hair', 'hair', 2.6, 1.45]].forEach(([name, part, strength, lift]) => {
      const material = materials[part];
      if (part === 'hair' && groom) return;
      if ((part === 'top' && longSleeve) || (part === 'denim' && jeans) || !meshes[part] || !fresh(name)) {
        return;
      }
      const { map, bumps } = detailTextures(pictures[name], strength);
      owned.push(map, bumps);
      material.map = map;
      material.normalMap = bumps;
      // The picture is gray: brighten, so colors stay as chosen.
      material.color.setScalar(lift);
      material.needsUpdate = true;
    });
  }
  askPictures();
  dress();
  fitting.add(dress);

  // The pose is worked out on these, then copied to the bones.
  const hips = new THREE.Object3D();
  const waist = new THREE.Object3D();
  waist.position.y = WAIST_Y;
  const chest = new THREE.Object3D();
  chest.position.y = CHEST_Y - WAIST_Y;
  const head = new THREE.Object3D();
  head.position.y = HEAD_Y;
  // Sideways on a board, the head turns to look where it's going.
  head.rotation.y = bike ? 0 : -1.05;
  const chestMatrix = new THREE.Matrix4();
  const shoulderLine = new THREE.Vector3();
  const chestForward = new THREE.Vector3();
  const headMatrix = new THREE.Matrix4();
  const unused = new THREE.Vector3();
  const legs = [-1, 1].map((side) => ({ side, hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1), turn: new THREE.Euler() }));
  const arms = [-1, 1].map((side) => ({ side, shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1), curl: 0.25, grip: null }));

  // Smoothed pose values.
  const now = { hipY: bike ? 0.98 : 0.86, hipX: -0.2, lean: bike ? 0.75 : 0.15, roll: 0, twist: 0, lift: 0, spin: 0, bail: 0, side: 0, crouch: 0, table: 0, tweak: 0 };
  const hands = [new THREE.Vector3(0.1, 0.95, -0.5), new THREE.Vector3(0.1, 0.95, 0.5)];
  const handGoal = [new THREE.Vector3(), new THREE.Vector3()];
  const feetNow = [new THREE.Vector3(-BIKE.pedal, 0.39, -FEET.bike), new THREE.Vector3(BIKE.pedal, 0.39, FEET.bike)];
  const footGoal = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const flipQ = new THREE.Quaternion();
  const spinQ = new THREE.Quaternion();
  const fall = new THREE.Quaternion();
  const pivot = new THREE.Vector3(0, 0.9, 0);
  const rotatedPivot = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const barAxis = new THREE.Vector3();
  const along = new THREE.Vector3();
  const feetZ = FEET[board];

  function approach(key, target, rate, dt) {
    now[key] += (target - now[key]) * Math.min(1, dt * rate);
  }

  // What makes the rider move like a person and not a statue: springs for
  // the knees (`bob`) and the hair, slower and faster followers of the
  // steering for hips, chest and head, breathing, and small shifts of
  // weight when standing still.
  const life = {
    bob: { at: 0, speed: 0 }, hairBack: { at: 0, speed: 0 }, hairSide: { at: 0, speed: 0 },
    airTime: 0, quick: 0, slow: 0, wasAir: false, wasLand: 0, fast: 0, still: 1, breath: 0, shift: 0, glance: 0, air: 0,
  };

  function live(dt, pose) {
    const riding = pose.state === 'ride' || pose.state === 'grind';
    const speed = pose.speed || 0;
    const ease = (rate) => Math.min(1, dt * rate);
    life.fast += (Math.min(1, speed / 24) - life.fast) * ease(3);
    if (folds) {
      // Fleece is heavier than a T-shirt. Both fill in the slipstream and
      // ripple faster with airspeed. The phase stays continuous in a turn.
      const airflow = life.fast * (look.top === 'tee' ? 1 : 0.60);
      clothPhase += dt * (5.6 + speed * 0.31);
      folds[0] = airflow;
      folds[1] = airflow * Math.sin(clothPhase);
      folds[2] = airflow * Math.cos(clothPhase);
    }
    life.still += ((riding && speed < 0.6 ? 1 : 0) - life.still) * ease(2.5);
    life.air += ((pose.state === 'air' ? 1 : 0) - life.air) * ease(7);
    // The hips answer the steering first, the chest and head after.
    const steer = riding ? pose.steer : 0;
    life.quick += (steer - life.quick) * ease(9);
    life.slow += (steer - life.slow) * ease(3.2);
    // Knees: a push up at take-off, a deep give on landing, and a
    // tremble from the ground at speed.
    const inAir = pose.state === 'air';
    // The game leaves the ground on the tap itself, so the crouch comes
    // in the first moments of the air and the body then opens out.
    life.airTime = inAir ? life.airTime + dt : 0;
    if (inAir && !life.wasAir) {
      life.bob.speed -= 2;
    }
    if (pose.land > life.wasLand + 0.05) {
      life.bob.speed -= 1.9 * pose.land;
    }
    life.wasAir = inAir;
    life.wasLand = pose.land;
    const rumble = riding ? (Math.sin(pose.time * 23) * 0.5 + Math.sin(pose.time * 37.3) * 0.5) * life.fast * 0.006 : 0;
    spring(life.bob, rumble - (0.5 + 0.5 * Math.sin(pose.time * 0.85)) * 0.03 * life.still, dt, 120, 11, 0.2);
    // Standing still: breathe, shift the weight, glance around now and then.
    life.breath = Math.sin(pose.time * 1.7);
    life.shift = Math.sin(pose.time * 0.53) * life.still;
    const glance = Math.sin(pose.time * 0.31 + 1);
    life.glance = Math.sign(glance) * smooth(0.55, 0.9, Math.abs(glance)) * life.still;
    // Hair: blown back by the wind, thrown by turns and landings.
    const wind = life.fast;
    // In a turn the tips hang to the outside for as long as it lasts.
    spring(life.hairBack, (bike ? -0.5 : -0.38) * wind - life.bob.speed * 0.7, dt, 40, 6, 1);
    spring(life.hairSide, (bike ? 0 : 0.24 * wind) + life.quick * 0.42 + (life.quick - life.slow) * 0.5, dt, 40, 6, 0.8);
  }

  // Applies the spin and flip (and the tip-over of a fall) to the body,
  // turning it around a point near the hips.
  function turnBody() {
    if (now.bail > 0.001) {
      // Tip over sideways, then lie there.
      axis.set(0, 0, -1);
      fall.setFromAxisAngle(axis, now.bail * Math.PI * 0.5);
      flipQ.premultiply(fall);
    }
    spinner.quaternion.copy(spinQ).multiply(flipQ);
    rotatedPivot.copy(pivot).applyQuaternion(flipQ).applyQuaternion(spinQ);
    if (flipQ.w < 0.99999) {
      spinner.position.copy(pivot).applyQuaternion(spinQ).sub(rotatedPivot);
      // Lying on its side, the body rests a shoulder's width off the ground.
      spinner.position.y -= now.bail * 0.68;
    } else {
      spinner.position.set(0, 0, 0);
    }
  }

  // Works out where the chest and head are from the hips and the spine.
  function settleSpine() {
    hips.updateMatrix();
    waist.updateMatrix();
    chest.updateMatrix();
    head.updateMatrix();
    chestMatrix.multiplyMatrices(hips.matrix, waist.matrix).multiply(chest.matrix);
    headMatrix.multiplyMatrices(chestMatrix, head.matrix);
  }

  // Copies the finished pose onto the bones. `dt` smooths the fingers.
  const headUp = new THREE.Vector3();
  function driveBones(dt) {
    bones[HIPS].position.copy(hips.position);
    bones[HIPS].quaternion.copy(hips.quaternion);
    chestMatrix.decompose(bones[CHEST].position, bones[CHEST].quaternion, unused);
    headMatrix.decompose(bones[HEAD].position, bones[HEAD].quaternion, unused);
    bones[SWAY].rotation.set(life.hairSide.at, 0, life.hairBack.at);
    bones[HEAD].scale.setScalar(HEAD_SIZE);
    bones[HEAD].position.addScaledVector(headUp.set(0, 1, 0).applyQuaternion(bones[HEAD].quaternion), HEAD_LIFT);
    legs.forEach((leg) => {
      const bone = (part) => bones[boneOf(leg.side, part)];
      bendAxis(leg.normal, leg.hip, leg.knee, leg.ankle, true);
      aim(bone(THIGH_BONE), leg.hip, leg.knee, leg.normal);
      aim(bone(SHIN_BONE), leg.knee, leg.ankle, leg.normal);
      bone(FOOT).position.copy(leg.ankle);
      bone(FOOT).quaternion.setFromEuler(leg.turn);
    });
    if (folds) folds[3] = smooth(0.12, 0.84, now.lean - life.bob.at);
    arms.forEach((arm, i) => {
      if (sleeve && folds) {
        const reachSquared = arm.shoulder.distanceToSquared(arm.wrist);
        const cosine = (reachSquared - UPPER_ARM ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * FOREARM);
        folds[4 + i] = 1 - smooth(-0.25, 0.97, cosine);
      }
      const bone = (part) => bones[boneOf(arm.side, part)];
      bendAxis(arm.normal, arm.shoulder, arm.elbow, arm.wrist, false);
      aim(bone(UPPER), arm.shoulder, arm.elbow, arm.normal);
      aim(bone(FORE), arm.elbow, arm.wrist, arm.normal);
      bone(HAND).position.copy(arm.wrist);
      if (arm.grip) {
        // Wrapped around a bar: the knuckles line up with it, thumbs in,
        // and the palm rests on top.
        aimFront.copy(arm.grip).multiplyScalar(-arm.side);
        along.copy(arm.elbow).sub(arm.wrist);
        aimUp.copy(along).addScaledVector(aimFront, -along.dot(aimFront)).normalize();
        aimSide.crossVectors(aimFront, aimUp);
        aimBasis.makeBasis(aimFront, aimUp, aimSide);
        bone(HAND).quaternion.setFromRotationMatrix(aimBasis);
      } else {
        bone(HAND).quaternion.copy(bone(FORE).quaternion);
      }
      arm.curl += (arm.close - arm.curl) * Math.min(1, dt * 16);
      bone(KNUCKLES).rotation.x = arm.side * arm.curl * 1.25;
      bone(FINGERS).rotation.x = arm.side * arm.curl * 1.4;
    });
  }

  // The bicycle: standing on the pedals, hands on the bars, leaning into
  // turns; in the air the bars or the frame spin, the feet or hands come
  // off, or the whole bike flips.
  function poseBike(dt, pose) {
    const { state } = pose;
    const grab = state === 'air' ? pose.grab : null;
    const flip = state === 'air' ? pose.flip : null;
    const move = flip?.move || null;
    live(dt, pose);
    // Faster means lower over the bars; standing still, more upright.
    let hipX = -0.19 - life.fast * 0.03;
    let hipY = 0.975 - life.fast * 0.035 + life.still * 0.02;
    let lean = 0.78 + life.fast * 0.07 - life.still * 0.18;
    if (state === 'air') {
      hipX = -0.21;
      hipY = 0.99;
      lean = 0.72;
    }
    if (grab === 'nohander') {
      lean = 0.3;
    }
    if (grab === 'superman') {
      hipX = -0.42;
      lean = 1.25;
    }
    if (move === 'tailwhip') {
      hipY = 1.1;
    }
    hipY -= pose.land * 0.2 + (pose.groundLoad || 0) * 0.058;
    approach('hipX', hipX, 10, dt);
    approach('hipY', hipY, 12, dt);
    approach('lean', lean, 10, dt);
    approach('roll', state === 'ride' ? pose.steer * 0.24 : 0, 8, dt);
    approach('twist', state === 'ride' ? pose.steer * 0.3 : 0, 8, dt);
    approach('table', grab === 'tabletop' ? 1 : 0, 10, dt);
    approach('tweak', grab ? pose.tweak || 0 : 0, grab ? 15 : 22, dt);
    approach('bail', pose.bail, 10, dt);

    spinQ.setFromAxisAngle(UP, pose.spin);
    flipQ.identity();
    if (move === 'backflip' || move === 'frontflip') {
      axis.set(move === 'backflip' ? -1 : 1, 0, 0);
      flipQ.setFromAxisAngle(axis, Math.PI * 2 * flip.progress);
    }
    turnBody();

    tilt.rotation.x = now.roll;
    // Repeatable in either direction: bring the bike up and across the
    // body while the arms and feet follow their real transformed anchors.
    const tuck = Math.abs(now.tweak);
    ride.root.rotation.set(now.table * 1.12 + now.tweak * (1 - now.table * .60) * .63, now.tweak * .18, now.tweak * .11);
    ride.root.position.set(0, now.table * .22 + tuck * .12, now.tweak * .15);
    let bars = -now.twist + now.tweak * .21;
    if (move === 'barspin') {
      bars += Math.PI * 2 * flip.progress;
    }
    if (move === 'xup') {
      bars += Math.sin(Math.PI * flip.progress) * 2.5;
    }
    ride.steer.quaternion.setFromAxisAngle(ride.steerAxis, bars);
    ride.frame.quaternion.setFromAxisAngle(ride.steerAxis, move === 'tailwhip' ? Math.PI * 2 * flip.progress : 0);
    ride.wheels.forEach((wheel) => {
      wheel.rotation.z -= ((pose.speed || 0) * dt) / WHEEL;
    });

    // The back rounds over the bars, and the head lifts to look ahead.
    // In a turn the hips go first and the shoulders follow; the chest
    // leans a little the other way and the head stays level, looking
    // into the bend. In the air the eyes go down to the landing.
    const drift = life.quick - life.slow;
    // A dip of the knees also brings the chest down toward the bars.
    const fold = now.lean - life.bob.at * 1.8;
    hips.position.set(now.hipX, now.hipY + life.bob.at + life.breath * life.still * 0.012, life.shift * 0.03 - drift * 0.04);
    hips.rotation.set(drift * 0.16 - now.tweak * .21, -now.tweak * .13, -fold * 0.72);
    waist.rotation.set(-now.roll * 0.3 - drift * 0.22, -now.twist * 0.45 - life.quick * 0.1, -fold * 0.28 + life.breath * 0.03 * (0.3 + life.still));
    // The head is lifted against the bent back, so the eyes look down the
    // trail and not at the front wheel.
    head.rotation.set(-now.roll * 0.7, -now.twist * 0.7 - life.quick * 0.12 + life.glance * 0.5, fold * 0.82 + 0.22 - life.air * 0.2 + life.bob.at * 1.2);
    settleSpine();

    // Legs: feet on the pedals, unless a trick takes them off.
    legs.forEach((leg, i) => {
      const { side } = leg;
      leg.hip.set(0, -0.02, side * HIP).applyMatrix4(hips.matrix);
      footGoal.set(side * BIKE.pedal - 0.04, BIKE.crank[1] + 0.012 + ANKLE, side * FEET.bike);
      footGoal.applyEuler(ride.root.rotation).add(ride.root.position);
      if (grab === 'superman') {
        footGoal.set(-1.3, 1.02, side * 0.12);
      }
      if (grab === 'nofooter') {
        footGoal.set(0.08, 0.5, side * 0.62);
      }
      if (grab === 'cancan' && side > 0) {
        footGoal.set(0.12, 0.78, -0.42);
      }
      if (move === 'tailwhip') {
        footGoal.set(side * 0.06, 0.72, side * 0.17);
      }
      if (state === 'bail') {
        footGoal.set(0.3 + side * 0.2, 0.3, side * 0.3);
      }
      feetNow[i].lerp(footGoal, Math.min(1, dt * 16));
      // Knees out, clear of the frame; the inside knee opens into a turn.
      pole.set(1, 0.4, side * 0.4 + life.quick * 0.3);
      twoBone(leg.hip, feetNow[i], THIGH, SHIN, pole, leg.knee, leg.ankle);
      leg.turn.set(0, 0, grab === 'superman' ? -1.2 : 0);
    });

    // Arms: hands on the grips, unless a trick lets go.
    arms.forEach((arm, i) => {
      const { side } = arm;
      const goal = handGoal[i];
      arm.shoulder.set(0, 0.02, side * SHOULDER).applyMatrix4(chestMatrix);
      goal.set(BIKE.bar[0], BIKE.bar[1], side * BIKE.grip).sub(ride.pivot);
      goal.applyQuaternion(ride.steer.quaternion).add(ride.pivot);
      goal.applyEuler(ride.root.rotation).add(ride.root.position);
      // The wrist sits behind and above the bar, so the fist is around it.
      along.copy(arm.shoulder).sub(goal).normalize();
      goal.addScaledVector(along, 0.062);
      goal.y += 0.03;
      let holding = true;
      if (grab === 'nohander') {
        goal.set(-0.05, 1.6, side * 0.66);
        holding = false;
      }
      if (move === 'barspin') {
        goal.set(0.28, 1.25, side * 0.36);
        holding = false;
      }
      if (state === 'bail') {
        goal.set(0.4, 0.9, side * 0.45);
        holding = false;
      }
      hands[i].lerp(goal, Math.min(1, dt * 18));
      // Elbows out and bent at speed, ready to soak up the trail.
      pole.set(-0.45, -0.8 + life.fast * 0.2, side * (0.75 + life.fast * 0.3) - life.quick * 0.25);
      twoBone(arm.shoulder, hands[i], UPPER_ARM, FOREARM, pole, arm.elbow, arm.wrist);
      arm.close = holding ? 0.95 : 0.2;
      arm.grip = null;
      if (holding) {
        barAxis.set(0, 0, 1).applyQuaternion(ride.steer.quaternion).applyEuler(ride.root.rotation);
        arm.grip = barAxis.clone();
      }
    });
    driveBones(dt);
  }

  // pose: { state: ride | air | grind | bail, steer, spin, flip, grab,
  // side, land (0–1 squash), bail (0–1), speed, time }
  // The rear foot starts beside the deck. On release the heel comes
  // through behind the rider and the foot turns back across the tail.
  let pushPhase = 1;
  let planted = false;
  const plantedAnkle = new THREE.Vector3();
  const rearAnkle = new THREE.Vector3();
  const localAnkle = new THREE.Vector3();
  const previousPlant = new THREE.Vector3();
  const carve = { at: 0, speed: 0 };
  const stance = { reach: 0, gaze: 0 };
  let previousHeading;

  // Lean toward the centre of the actual turn, including bends the board
  // follows on its own. Both feet stay on the deck as the knees take the load.
  function carveAngle(dt, pose) {
    if (board !== 'skate') return 0;
    along.set(0, 0, 1).applyQuaternion(group.quaternion);
    const heading = Math.atan2(along.x, along.z);
    let target = 0;
    if (dt === 0) {
      carve.at = 0;
      carve.speed = 0;
    } else if (previousHeading !== undefined && pose.state === 'ride') {
      const change = previousHeading - heading;
      const yawRate = Math.atan2(Math.sin(change), Math.cos(change)) / dt;
      target = THREE.MathUtils.clamp(Math.atan(yawRate * (pose.speed || 0) / 9.81), -MAX_CARVE_LEAN, MAX_CARVE_LEAN);
    }
    previousHeading = heading;
    return spring(carve, target, dt, 80, 16, MAX_CARVE_LEAN);
  }

  function kickOff(dt, pose) {
    if (board !== 'skate' || pose.state !== 'ride' || pose.inShowroom) {
      pushPhase = 1;
      planted = false;
      return 0;
    }
    if (pose.waitingToLaunch) {
      pushPhase = 0.3;
    } else if (pushPhase < 1) {
      pushPhase = Math.min(1, pushPhase + dt * 1.65);
    } else if (pose.speed > 0.25 && pose.speed < 4.5) {
      pushPhase = 0;
    }
    if (pushPhase === 1) return 0;
    if (pushPhase < 0.3) {
      // Swing the foot forward outside the rear rail of the board.
      const reach = smooth(0, 0.3, pushPhase);
      rearAnkle.set(-0.045 + 0.245 * reach, ANKLE + deckY * (1 - reach) + 0.065 * Math.sin(Math.PI * reach),
        -feetZ + (feetZ + 0.12) * reach);
      return reach;
    }
    if (!planted && pushPhase < 0.6) {
      plantedAnkle.set(0.20, ANKLE, 0.12);
      body.localToWorld(plantedAnkle);
      planted = true;
    }
    if (planted) {
      // The pavement holds the sole still as the board moves underneath.
      localAnkle.copy(plantedAnkle);
      body.worldToLocal(localAnkle);
      rearAnkle.copy(localAnkle);
      if (localAnkle.z > -0.43 && pushPhase < 0.6) return 1;
      rearAnkle.z = Math.max(-0.43, rearAnkle.z);
      previousPlant.copy(rearAnkle);
      pushPhase = 0.6;
      planted = false;
    }
    const recover = smooth(0.6, 1, pushPhase);
    rearAnkle.set(-0.045, deckY + ANKLE, -feetZ).lerp(previousPlant, 1 - recover);
    rearAnkle.y += 0.19 * Math.sin(Math.PI * recover);
    return 1 - recover;
  }

  let caughtDirection = 1;
  let lastHalfTurn = null;
  let halfTurnProgress = 0;
  function update(dt, pose) {
    if (face) {
      const cycle = pose.time % 7.9;
      const blink = (start) => smooth(start, start + 0.062, cycle) * (1 - smooth(start + 0.075, start + 0.19, cycle));
      const closed = blink(2.65) + blink(6.92);
      face.morphTargetInfluences[0] = closed;
      face.morphTargetInfluences[1] = (1 - closed) * smooth(12, 30, pose.speed || 0) * 0.31;
      face.morphTargetInfluences[2] = 0.09 + Math.max(0, Math.sin(pose.time * 0.73)) * 0.065 + (pose.land || 0) * 0.19;
    }
    if (bike) {
      poseBike(dt, pose);
      return;
    }
    const { state } = pose;
    live(dt, pose);
    const bank = carveAngle(dt, pose);
    // When the trucks first bite, the free arm opens to catch the turn.
    // Once the board holds an edge, the rider settles into the bank.
    let counterweight = 0;
    let gaze = 0;
    if (board === 'skate' && state === 'ride' && !pose.inShowroom) {
      counterweight = THREE.MathUtils.clamp(bank / MAX_CARVE_LEAN * 0.72 + carve.speed * 0.26, -1, 1);
      gaze = (pose.downhillGaze || 0) * life.fast - life.quick * 0.20;
    }
    stance.reach += (counterweight - stance.reach) * (1 - Math.exp(-dt * 9));
    stance.gaze += (gaze - stance.gaze) * (1 - Math.exp(-dt * 7));
    // Knees bend more the faster it goes; standing still, nearly straight.
    const turning = Math.max(Math.abs(life.quick), Math.abs(bank) / MAX_CARVE_LEAN);
    const tuck = state === 'ride' ? smooth(13, 29, pose.speed || 0) * (1 - 0.68 * turning) : 0;
    const load = pose.groundLoad || 0;
    const push = kickOff(dt, pose);
    const preload = pose.approachRise || 0;
    let hipY = 0.78 - tuck * 0.105 - load * 0.085 - Math.abs(pose.steer) * 0.04 - life.fast * 0.04;
    let lean = 0.32 + tuck * 0.35 + life.fast * 0.07 - life.still * 0.04;
    let lift = 0;
    const grab = state === 'air' ? pose.grab : null;
    const freeFlight = board === 'skate' && state === 'air' && !grab && !pose.flip;
    const touchdown = freeFlight ? 1 - smooth(0.08, 0.40, pose.landingIn ?? Infinity) : 0;
    const kneeLift = freeFlight ? smooth(0.07, 0.31, life.airTime) * (1 - touchdown) : 0;
    const impact = board === 'skate' ? pose.land : 0;
    if (state === 'air') {
      hipY = 0.74 - kneeLift * 0.096 + touchdown * 0.043;
      lean = 0.22 + kneeLift * 0.19 + touchdown * 0.12;
      lift = kneeLift * 0.115;
    }
    if (state === 'grind') {
      hipY = 0.78;
      lean = 0.2;
    }
    if (grab) {
      hipY = 0.6 - Math.abs(now.tweak) * .043;
      lean = 0.62;
      lift = 0.3;
    }
    hipY -= pose.land * 0.22 + push * 0.057 + preload * 0.09;
    lean += push * 0.20 + preload * 0.18 + impact * 0.16;
    const flip = state === 'air' ? pose.flip : null;
    const trick = board === 'skate' && flip ? SKATE_FLIPS[flip.move] : null;
    const phase = trick ? flip.progress : 0;
    // The flick happens at release. The board turns under raised feet,
    // slows into the catch, then stays still for the end of the trick.
    const release = smooth(0, 0.27, phase) * (1 - smooth(0.30, 0.72, phase));
    const frontLift = smooth(0, 0.29, phase) * (1 - smooth(0.53, 0.84, phase));
    const backLift = smooth(0.05, 0.38, phase) * (1 - smooth(0.59, 0.91, phase));
    const pop = board === 'skate' && state === 'air' && !grab
      ? smooth(0, 0.08, life.airTime) * (1 - smooth(0.09, 0.30, life.airTime))
      : 0;
    hipY += frontLift * 0.045;
    approach('hipY', hipY, 12, dt);
    approach('lean', lean - pose.steer * 0.12 * (state === 'ride' ? 1 : 0), 10, dt);
    approach('roll', state === 'ride' ? pose.steer * 0.12 : 0, 8, dt);
    approach('twist', pose.steer * 0.25, 6, dt);
    approach('lift', lift, 14, dt);
    approach('tweak', grab ? pose.tweak || 0 : 0, grab ? 15 : 22, dt);
    approach('side', pose.side ? 1 : 0, 12, dt);
    approach('bail', pose.bail, 10, dt);

    // Spins, and the whole-body flips of a snowboard.
    spinQ.setFromAxisAngle(UP, pose.spin + now.side * (Math.PI / 2));
    flipQ.identity();
    if (flip && snow) {
      const turn = Math.PI * 2 * flip.progress;
      const axes = {
        backflip: [0, 0, 1],
        frontflip: [0, 0, -1],
        wildcat: [-1, 0, 0],
        rodeo: [0.6, 0.55, 0.6],
        misty: [-0.6, 0.55, 0.6],
      };
      axis.fromArray(axes[flip.move]).normalize();
      flipQ.setFromAxisAngle(axis, turn);
    }
    turnBody();

    // The board: lifted for grabs, flipped under the feet for skate tricks,
    // tipped with the turn.
    boardHolder.position.set(0, now.lift, 0);
    boardSpin.rotation.set(0, 0, 0);
    boardHolder.rotation.set(now.tweak * .28, now.tweak * .19, now.roll + now.tweak * .51);
    const move = flip?.move;
    if (lastHalfTurn && lastHalfTurn !== move) {
      // A shove-it or varial lands with the tail forwards.
      if (halfTurnProgress > 0.5 && state !== 'bail') caughtDirection *= -1;
      lastHalfTurn = null;
    }
    if (trick?.yaw === 0.5) {
      lastHalfTurn = move;
      halfTurnProgress = phase;
    }
    if (pose.waitingToLaunch || pose.inShowroom) caughtDirection = 1;
    deckMesh.rotation.y = caughtDirection < 0 ? Math.PI : 0;
    updateTrucks?.(dt, pose, now.roll * caughtDirection, caughtDirection);
    boardHolder.rotation.x -= pop * (trick ? 0.20 : 0.52);
    boardHolder.position.y += pop * 0.105;
    if (trick) {
      const turn = 2 * Math.PI * smooth(0.05, 0.81, phase);
      boardSpin.rotation.set(0, turn * trick.yaw, turn * trick.roll, 'YXZ');
      boardHolder.position.y += frontLift * 0.085;
      if (move === 'impossible') {
        // The deck wraps around the rear shoe instead of pitching
        // through its centre. Rotate the centre around that contact.
        const pivotZ = -0.16;
        boardSpin.rotation.x = -turn;
        boardHolder.position.y += pivotZ * Math.sin(-turn);
        boardHolder.position.z = pivotZ * (1 - Math.cos(turn));
      }
    }
    if (grab === 'method') {
      boardHolder.rotation.x += 0.5;
      boardHolder.position.x = -0.15;
    }
    if (grab === 'nose') {
      boardHolder.rotation.x -= 0.35;
    }
    if (grab === 'tail') {
      boardHolder.rotation.x += 0.35;
    }

    boardHolder.position.x += now.tweak * .17;
    boardHolder.position.y += Math.abs(now.tweak) * .105;

    // The body: most of the lean is at the hips, the rest in the back, and
    // the head stays level.
    // The hips answer a turn first; the shoulders wind up after them, and
    // the head looks where the board is going. In the air the eyes drop
    // to the landing.
    const drift = life.quick - life.slow;
    // The shoulders are wound toward the way of travel, over the front
    // foot, so the head needs to turn less.
    const counterTwist = (trick?.scoop || 0) * release;
    const open = (0.4 + tuck * 0.43 + push * 0.56 + counterTwist) * (1 - now.side);
    const hipOffset = -Math.sin(bank) * 0.45;
    hips.position.set(-0.03 - drift * 0.02 + hipOffset, now.hipY + now.lift * 0.4 + life.bob.at + life.breath * life.still * 0.012, 0.03 + life.shift * 0.055 + tuck * 0.065 + push * 0.07);
    hips.rotation.set(life.shift * 0.04, now.twist * 0.5 + drift * 0.18 - open * 0.3, -now.lean * 0.75 + bank * 0.76 - now.tweak * .31);
    waist.rotation.set(-stance.reach * 0.085, now.twist * 0.5 - drift * 0.3 - open * 0.7 + stance.reach * 0.19, -now.lean * 0.25 + life.breath * 0.03 * (0.3 + life.still));
    head.rotation.set(-touchdown * 0.17, -1.05 + open - life.slow * 0.22 - bank * 0.26 + stance.gaze + life.glance * 0.45, now.lean * 0.7 - bank * 0.43 - life.air * 0.14 - frontLift * 0.18 + life.bob.at * 0.8);
    settleSpine();

    // Legs: feet on the board.
    legs.forEach((leg) => {
      leg.hip.set(0, -0.02, leg.side * HIP).applyMatrix4(hips.matrix);
      const front = leg.side > 0;
      footGoal.set(-0.045, deckY + ANKLE + (snow ? 0.02 : 0), leg.side * feetZ);
      if (front) footGoal.z += pop * 0.085;
      footGoal.applyEuler(boardHolder.rotation).add(boardHolder.position);
      if (trick && front) {
        footGoal.x += trick.flick * release;
        footGoal.z += (0.065 + Math.abs(trick.flick) * 0.38) * release;
        footGoal.y += frontLift * 0.23;
        if (move === 'impossible') {
          footGoal.z -= boardHolder.position.z;
          footGoal.x += frontLift * 0.11;
          footGoal.y += frontLift * 0.16;
        }
      } else if (trick && move === 'impossible') {
        // Follow the inside face of the deck while the tail circles
        // the back foot. Unwrap the ankle before both trucks level.
        const turn = boardSpin.rotation.x;
        footGoal.z += 0.09 * backLift - boardHolder.position.z;
        footGoal.y += 0.14 * backLift + 0.16 * Math.sin(turn);
        footGoal.x -= 0.085 * backLift;
      } else if (trick) {
        footGoal.x -= trick.scoop * release;
        footGoal.z -= (0.025 + trick.scoop * 0.26) * release;
        footGoal.y += 0.20 * backLift;
      }
      if (push && !front) footGoal.copy(rearAnkle);
      pole.set(1, 0.1, leg.side * 0.35);
      twoBone(leg.hip, footGoal, THIGH, SHIN, pole, leg.knee, leg.ankle);
      leg.turn.copy(boardHolder.rotation);
      if (!snow) leg.turn.y -= leg.side > 0 ? 0.37 : 0.08;
      leg.turn.y -= push * (front ? 0.65 : 1.28);
      if (trick && front) {
        leg.turn.z -= trick.flick * release * 2.4;
        leg.turn.y -= release * 0.24;
      } else if (trick) {
        leg.turn.y += trick.scoop * release * 1.7;
      }
    });

    // Arms: out for balance, up in the air, or grabbing the board.
    const skating = board === 'skate' && state === 'ride';
    if (skating) {
      shoulderLine.setFromMatrixColumn(chestMatrix, 2);
      shoulderLine.y = 0;
      shoulderLine.normalize();
      chestForward.crossVectors(UP, shoulderLine);
    }
    arms.forEach((arm, i) => {
      const { side } = arm;
      const goal = handGoal[i];
      arm.close = 0.29 + life.fast * 0.09;
      arm.grip = null;
      arm.shoulder.set(0, 0.02, side * SHOULDER).applyMatrix4(chestMatrix);
      if (state === 'air') {
        // Arms tuck in the crouch and open as the body stretches out.
        goal.set(0.18, 1.27 + life.bob.at * 2.6, side * (0.56 + life.bob.at * 1.2));
        goal.x -= side * (pop * 0.08 + counterTwist * 0.85);
        goal.y += side * (frontLift * 0.075 + pop * 0.045);
        goal.y += side * kneeLift * 0.13 - touchdown * (side > 0 ? 0.19 : 0.08);
        goal.z += side * (touchdown * 0.14 - kneeLift * 0.06);
      } else if (state === 'grind') {
        goal.set(0.05, 1.18, side * 0.72);
      } else if (state === 'bail') {
        goal.set(0.4, 0.9, side * 0.45);
        arm.close = 0.05;
      } else if (skating) {
        // Measure the reach from the moving shoulder. The trailing wrist
        // hangs beside the thigh even when the shoulders turn into a tuck.
        const leading = side > 0;
        const raised = Math.max(0, side * stance.reach);
        const low = Math.max(0, -side * stance.reach);
        const forward = leading ? 0.23 + tuck * 0.06 : 0.10 - tuck * 0.25;
        const spread = (leading ? 0.15 : 0.12 + tuck * 0.12) + raised * 0.26 + low * 0.085;
        const drop = leading ? 0.36 + life.still * 0.07 : 0.46 - tuck * 0.10;
        goal.copy(arm.shoulder)
          .addScaledVector(chestForward, forward - side * (push * 0.14 + stance.reach * 0.10))
          .addScaledVector(shoulderLine, side * (spread + push * 0.09 + impact * 0.14));
        goal.y += -drop + raised * 0.27 - low * 0.05 + impact * 0.13;
        arm.close -= raised * 0.18 + impact * 0.16;
      } else {
        // A snowboarder holds both arms further out across the edge.
        const swing = Math.sin(pose.time * 2.2) * (0.035 + life.fast * 0.03);
        const loose = Math.sin(pose.time * 1.7 + side * 1.3) * 0.03 * life.still;
        goal.set(0.27 - side * 0.04, 1.03 + swing * side - side * life.quick * 0.11 - life.still * 0.07 + loose + life.bob.at * 0.6, side * (side > 0 ? 0.4 : 0.31) - life.still * side * 0.04 + pose.steer * 0.1 + drift * 0.08);
        if (state === 'ride') {
          goal.y -= tuck * (side > 0 ? 0.20 : 0.12) + preload * 0.10;
          goal.z -= tuck * (side > 0 ? 0.10 : 0.20);
          goal.x -= tuck * (side > 0 ? 0.015 : 0.37);
        }
      }
      if (grab) {
        const boardY = deckY + .07;
        const front = side > 0;
        const grabs = {
          indy: front ? null : [0.16, boardY, 0.02],
          melon: front ? [-0.16, boardY, 0.08] : null,
          method: front ? [-0.3, boardY + 0.15, 0.05] : null,
          nose: front ? [0, boardY + 0.05, 0.4] : null,
          tail: front ? null : [0, boardY + 0.05, -0.4],
        };
        const reach = grabs[grab];
        if (reach) {
          goal.fromArray(reach).applyEuler(boardHolder.rotation).add(boardHolder.position);
          arm.close = .85;
        } else {
          goal.set(.10 - now.tweak * .21, 1.35 + Math.abs(now.tweak) * .14, side * (.70 + Math.abs(now.tweak) * .11));
        }
      }
      hands[i].lerp(goal, Math.min(1, dt * 14));
      if (skating) {
        // The elbow trails the wrist instead of folding against the ribs.
        pole.copy(chestForward).multiplyScalar(-0.75).addScaledVector(shoulderLine, side * 0.54);
        pole.y = -0.36;
      } else {
        pole.set(-0.35, -1, side * 0.6);
      }
      twoBone(arm.shoulder, hands[i], UPPER_ARM, FOREARM, pole, arm.elbow, arm.wrist);
    });
    driveBones(dt);
  }

  // A point on the board (meters along it) in world space, for sparks and spray.
  const boardPoint = new THREE.Vector3();
  function boardWorld(z, y = 0) {
    if (bike) {
      boardPoint.set(z, y, 0);
      ride.root.updateWorldMatrix(true, false);
      return boardPoint.applyMatrix4(ride.root.matrixWorld);
    }
    boardPoint.set(0, y, z);
    boardSpin.updateWorldMatrix(true, false);
    return boardPoint.applyMatrix4(boardSpin.matrixWorld);
  }

  update(0, { state: 'ride', steer: 0, spin: 0, flip: null, grab: null, side: false, land: 0, bail: 0, time: 0 });
  // Start with the pose already settled, not easing in from the rest pose.
  arms.forEach((arm, i) => {
    hands[i].copy(handGoal[i]);
    arm.curl = arm.close;
  });
  update(0, { state: 'ride', steer: 0, spin: 0, flip: null, grab: null, side: false, land: 0, bail: 0, time: 0 });

  return {
    group,
    update,
    boardWorld,
    length: { skate: 0.82, snow: 1.45, bike: 1.2 }[board],
    dispose() {
      fitting.delete(dress);
      group.traverse((object) => {
        if (!object.userData.sharedGeometry) object.geometry?.dispose();
        if (!object.userData.sharedMaterial) [object.material].flat().forEach((material) => material?.dispose());
      });
      skeleton.dispose();
      owned.forEach((texture) => texture.dispose());
    },
  };
}
