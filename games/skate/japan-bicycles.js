// A mamachari parked on its side stand. The front wheel points along +x,
// the wheel axles run along z, and both tires rest at local y = 0.
import * as THREE from '../../vendor/three/three.min.js';

const axleY = 0.335;
const rear = -0.54;
const front = 0.56;
const lean = 0.075;
const chrome = '#c9d1cf';
const rubber = '#302e2e';
const leather = '#764831';
const up = new THREE.Vector3(0, 1, 0);

// Merge each finish into one draw before reusing the bike on other porches.
function bicycleGeometry() {
  const finishes = { frame: [], hardware: [], trim: [] };
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  function add(shape, name, tint) {
    const colors = new Float32Array(shape.attributes.position.count * 3);
    color.set(tint);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    finishes[name].push(shape);
  }
  function bar(a, b, radius, finish = 'hardware', tint = chrome, sides = 8) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const shape = new THREE.CylinderGeometry(radius, radius, delta.length(), sides, 1, true);
    pose.position.copy(start).lerp(end, 0.5);
    pose.quaternion.setFromUnitVectors(up, delta.normalize());
    pose.updateMatrix();
    add(shape.applyMatrix4(pose.matrix), finish, tint);
  }
  function pipe(points, radius, finish = 'hardware', tint = chrome, smoothness = 16) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve, smoothness, radius, 6), finish, tint);
  }
  function bulb(x, y, z, width, height, depth, finish, tint) {
    const shape = new THREE.SphereGeometry(1, 16, 10);
    add(shape.scale(width, height, depth).translate(x, y, z), finish, tint);
  }
  return { finishes, add, bar, pipe, bulb };
}

function mudguard(parts, x, from, to) {
  const positions = [], indices = [];
  for (let i = 0; i <= 42; i += 1) {
    const t = from + (to - from) * i / 42;
    for (let j = 0; j <= 4; j += 1) {
      const curve = j * Math.PI / 4;
      const r = 0.345 + 0.015 * Math.sin(curve);
      positions.push(x + r * Math.cos(t), axleY + r * Math.sin(t), 0.029 * Math.cos(curve));
      if (!i || !j) continue;
      const end = i * 5 + j;
      indices.push(end - 6, end, end - 5, end - 6, end - 1, end);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  parts.add(geometry, 'hardware', '#bac7c3');
}

function wheel(parts, x, detailed) {
  const ring = (radius, thick, finish, tint, offset = 0) => {
    const shape = new THREE.TorusGeometry(radius, thick, 8, detailed ? 48 : 24);
    parts.add(shape.translate(x, axleY, offset), finish, tint);
  };
  ring(axleY - 0.021, 0.021, 'trim', rubber);
  ring(0.299, 0.011, 'hardware', chrome);
  if (detailed) {
    for (const z of [-0.015, 0.015]) ring(0.312, 0.0048, 'trim', '#c4ae8c', z);
  }
  parts.bar([x, axleY, -0.055], [x, axleY, 0.055], 0.026);
  const spokeCount = detailed ? 32 : 12;
  for (let i = 0; i < spokeCount; i += 1) {
    const side = i % 2 ? -1 : 1;
    const angle = i * 2 * Math.PI / spokeCount;
    const cross = angle + (i % 4 < 2 ? 0.46 : -0.46);
    parts.bar([x + 0.026 * Math.cos(angle), axleY + 0.026 * Math.sin(angle), 0.040 * side],
      [x + 0.293 * Math.cos(cross), axleY + 0.293 * Math.sin(cross), 0], 0.0018, 'hardware', chrome, 4);
  }
}

function frame(parts) {
  const enamel = '#ffffff';
  parts.pipe([[-0.03, 0.294, 0], [0.12, 0.338, 0], [0.23, 0.46, 0], [0.351, 0.724, 0]], 0.026, 'frame', enamel);
  parts.pipe([[-0.11, 0.52, 0], [-0.026, 0.431, 0], [0.115, 0.433, 0], [0.32, 0.758, 0]], 0.015, 'frame', enamel);
  parts.bar([-0.045, 0.292, 0], [-0.195, 0.756, 0], 0.023, 'frame', enamel);
  parts.bar([0.327, 0.702, 0], [0.29, 0.824, 0], 0.025, 'frame', enamel);
  for (const side of [-1, 1]) {
    const z = side * 0.047;
    parts.bar([rear, axleY, z], [-0.045, 0.292, side * 0.025], 0.012, 'frame', enamel);
    parts.bar([rear, axleY, z], [-0.17, 0.684, side * 0.025], 0.009, 'frame', enamel);
    parts.pipe([[0.343, 0.702, side * 0.025], [0.424, 0.48, z], [0.484, 0.368, z], [front, axleY, z]], 0.013, 'frame', enamel);
    parts.bar([rear, axleY, z], [-0.86, 0.49, z], 0.004);
    parts.bar([front, axleY, z], [0.248, 0.484, z], 0.004);
    parts.bar([rear, axleY, z], [-0.69, 0.727, side * 0.063], 0.007);
    parts.bar([rear, axleY, z], [-0.39, 0.727, side * 0.063], 0.007);
  }
  mudguard(parts, rear, -0.10, 3.40);
  mudguard(parts, front, 0.57, 2.95);
  parts.bar([-0.19, 0.746, 0], [-0.225, 0.853, 0], 0.014);
  parts.bulb(-0.219, 0.859, 0, 0.121, 0.036, 0.089, 'trim', leather);
  parts.bulb(-0.127, 0.854, 0, 0.076, 0.024, 0.040, 'trim', leather);
}

function basket(parts, detailed) {
  // A tapered basket of welded wire, with folded corners and a rolled rim.
  const ends = (h) => [0.475 - h * 0.018, 0.76 + h * 0.054, 0.125 + h * 0.054, 0.723 + h * 0.274];
  const wire = '#85908e';
  for (const t of detailed ? [0, 0.24, 0.51, 0.77, 1] : [0, 1]) {
    const [back, nose, w, y] = ends(t);
    const outline = [[back + 0.026, y, -w], [nose - 0.034, y, -w], [nose, y, -w + 0.03], [nose, y, w - 0.03],
      [nose - 0.034, y, w], [back + 0.026, y, w], [back, y, w - 0.025], [back, y, -w + 0.025], [back + 0.026, y, -w]];
    for (let i = 1; i < outline.length; i += 1) parts.bar(outline[i - 1], outline[i], t === 1 ? 0.0065 : 0.003, 'hardware', wire, 6);
  }
  const rails = detailed ? 8 : 2;
  for (const side of [-1, 1]) {
    const [rear0, nose0, w0, y0] = ends(0), [rear1, nose1, w1, y1] = ends(1);
    parts.bar([front, axleY, side * 0.049], [0.67, y0, side * w0], 0.005);
    for (let i = 0; i < rails; i += 1) {
      const s = (i + 0.5) / rails;
      parts.bar([rear0 + (nose0 - rear0) * s, y0, side * w0], [rear1 + (nose1 - rear1) * s, y1, side * w1], 0.0025, 'hardware', wire, 4);
      const x0 = side === 1 ? nose0 : rear0;
      const x1 = side === 1 ? nose1 : rear1;
      parts.bar([x0, y0, (2 * s - 1) * w0], [x1, y1, (2 * s - 1) * w1], 0.0025, 'hardware', wire, 4);
    }
  }
}

function controls(parts, detailed) {
  parts.bar([0.29, 0.82, 0], [0.257, 0.99, 0], 0.014);
  for (const sign of [-1, 1]) {
    parts.pipe([[0.257, 0.981, 0], [0.23, 1.008, sign * 0.14], [0.16, 1.045, sign * 0.219], [0.066, 1.047, sign * 0.248]], 0.011);
    parts.bar([0.127, 1.049, sign * 0.23], [0.051, 1.044, sign * 0.252], 0.017, 'trim', leather);
    if (detailed) {
      parts.pipe([[0.167, 1.042, sign * 0.208], [0.131, 1.019, sign * 0.233], [0.072, 1.022, sign * 0.26]], 0.0034);
      parts.pipe([[0.17, 1.035, sign * 0.209], [0.369, 0.969, sign * 0.105], [0.407, 0.799, sign * 0.052], [0.344, 0.696, sign * 0.028]], 0.003, 'trim', rubber);
    }
  }
  parts.bulb(0.414, 0.761, 0, 0.047, 0.04, 0.038, 'hardware', chrome);
  parts.bulb(0.451, 0.761, 0, 0.013, 0.032, 0.031, 'trim', '#fff2c8');
  parts.bulb(-0.88, 0.424, 0, 0.018, 0.022, 0.026, 'trim', '#ca3530');
}

function drivetrain(parts) {
  const guard = new THREE.Shape();
  guard.moveTo(-0.55, 0.368);
  guard.quadraticCurveTo(-0.66, 0.32, -0.56, 0.291);
  guard.lineTo(-0.053, 0.218);
  guard.quadraticCurveTo(0.089, 0.207, 0.069, 0.320);
  guard.quadraticCurveTo(0.06, 0.399, -0.027, 0.390);
  guard.closePath();
  const shell = new THREE.ExtrudeGeometry(guard, { depth: 0.020, bevelEnabled: false, curveSegments: 8 });
  parts.add(shell.translate(0, 0, 0.047), 'hardware', '#bbc4c1');
  for (const side of [-1, 1]) {
    parts.bar([-0.035, 0.295, side * 0.078], [-0.035 + side * 0.075, 0.295 + side * 0.093, side * 0.078], 0.009);
    parts.bulb(-0.035 + side * 0.075, 0.295 + side * 0.093, side * 0.11, 0.046, 0.012, 0.04, 'trim', rubber);
    parts.bar([-0.79, 0.731, side * 0.067], [-0.335, 0.731, side * 0.067], 0.007);
  }
  for (const x of [-0.78, -0.65, -0.53, -0.415, -0.345]) parts.bar([x, 0.731, -0.067], [x, 0.731, 0.067], 0.005);
  const reach = 0.235;
  parts.bar([-0.185, 0.285, 0.041], [-0.338, reach * Math.tan(lean) + 0.006, reach], 0.007, 'hardware', '#687375');
  parts.bulb(-0.338, reach * Math.tan(lean) + 0.006, reach, 0.021, 0.006, 0.012, 'trim', rubber);
}

function makeBicycle(detailed, materials) {
  const parts = bicycleGeometry();
  for (const x of [rear, front]) wheel(parts, x, detailed);
  frame(parts);
  basket(parts, detailed);
  controls(parts, detailed);
  drivetrain(parts);
  const group = new THREE.Group();
  for (const [name, shapes] of Object.entries(parts.finishes)) {
    const flat = shapes.map((shape) => {
      shape.deleteAttribute('uv');
      if (!shape.index) return shape;
      const converted = shape.toNonIndexed();
      shape.dispose();
      return converted;
    });
    const geometry = THREE.mergeGeometries(flat);
    flat.forEach((shape) => shape.dispose());
    const mesh = new THREE.Mesh(geometry, materials[name]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function parkedBicycles(sites) {
  const group = new THREE.Group();
  const lots = sites.filter((lot) => !lot.house && !lot.tenant && lot.side === 1 && lot.variant % 2 === 1);
  if (!lots.length) return group;
  const materials = {
    frame: new THREE.MeshPhysicalMaterial({color: '#498e86', roughness: 0.31, metalness: 0.3, clearcoat: 0.6}),
    hardware: new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.33, metalness: 0.66, side: THREE.DoubleSide}),
    trim: new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.79}),
  };
  const close = makeBicycle(true, materials);
  const distant = makeBicycle(false, materials);
  for (const lot of lots) {
    // At odd shop fronts the door is uphill and the vending machine is
    // downhill. The rear wheel parks just outside the machine; the wider
    // basket and bars point back toward the clear middle of the veranda.
    const lod = new THREE.LOD();
    lod.addLevel(close.clone(), 0);
    lod.addLevel(distant.clone(), 47, 0.1);
    lod.addLevel(new THREE.Group(), 135, 0.1);
    lod.position.set(lot.x - 3.48, lot.floor + 0.15, lot.z + 2.07);
    lod.rotation.order='YXZ';
    lod.rotation.y = Math.PI / 2;
    lod.rotation.x = lean;
    group.add(lod);
  }
  return group;
}
