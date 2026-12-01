// A narrow-gauge local electric car. Origin is the railhead, front cab is +Z.
// The second car can be cloned; both share the same four material batches.
import * as THREE from '../../vendor/three/three.min.js';

const green = '#087346',
  evergreen = '#136243',
  cream = '#fff0bd';
const steel = '#9ba6a2',
  iron = '#394448',
  tire = '#373839';
const box = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const bulb = new THREE.SphereGeometry(0.5, 14, 9);
const up = new THREE.Vector3(0, 1, 0);

// All the little parts of the carriage are static in its local frame.
function assembly() {
  const finishes = {
    enamel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.26 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.43 }),
    glass: new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.09,
      metalness: 0.06,
      clearcoat: 1,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      envMapIntensity: 1.4,
    }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  const bins = new Map(Object.keys(finishes).map((name) => [name, []]));
  const color = new THREE.Color();
  const pose = new THREE.Object3D();
  function add(shape, name, tint) {
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
    part.deleteAttribute('uv');
    pose.updateMatrix();
    part.applyMatrix4(pose.matrix);
    color.set(tint);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bins.get(name).push(part);
  }
  function place(shape, type, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    pose.position.set(x, y, z);
    pose.rotation.set(rx, ry, rz);
    pose.scale.set(w, h, d);
    add(shape, type, tint);
  }
  function beam(from, to, radius, tint) {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to);
    const axis = b.clone().sub(a);
    pose.position.copy(a).lerp(b, 0.5);
    pose.scale.set(radius * 2, axis.length(), radius * 2);
    pose.quaternion.setFromUnitVectors(up, axis.normalize());
    add(tube, 'metal', tint);
  }
  function finish() {
    const result = new THREE.Group();
    for (const [name, parts] of bins) {
      const geometry = THREE.mergeGeometries(parts);
      parts.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(geometry, finishes[name]);
      mesh.castShadow = name === 'enamel' || name === 'metal';
      mesh.receiveShadow = name !== 'lamp';
      result.add(mesh);
    }
    return result;
  }
  return { place, beam, finish };
}

// Consecutive body sections share the rounded plan of the nose. The high
// roof is narrower than the gutters, and the skirt narrows below the sill.
function shell(model, levels, tint, type = 'enamel') {
  const positions = [],
    indices = [];
  const count = 36;
  for (const [y, w, length, radius] of levels) {
    for (let corner = 0; corner < 4; corner += 1) {
      const cx = corner === 0 || corner === 3 ? w - radius : radius - w;
      const cz = corner < 2 ? length - radius : radius - length;
      for (let j = 0; j < 9; j += 1) {
        const a = (corner * Math.PI) / 2 + (j * Math.PI) / 16;
        positions.push(cx + radius * Math.cos(a), y, cz + radius * Math.sin(a));
      }
    }
  }
  for (let row = 1; row < levels.length; row += 1) {
    for (let i = 0; i < count; i += 1) {
      const a = (row - 1) * count + i,
        b = (row - 1) * count + ((i + 1) % count);
      indices.push(a, a + count, b, b, a + count, b + count);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  model.place(geo, type, tint, 0, 0, 0, 1, 1, 1);
  geo.dispose();
}

function body(model) {
  shell(
    model,
    [
      [0.82, 1.1, 6.37, 0.28],
      [0.94, 1.2, 6.47, 0.31],
      [1.12, 1.225, 6.5, 0.34],
      [1.69, 1.225, 6.5, 0.34],
    ],
    green
  );
  shell(
    model,
    [
      [1.69, 1.226, 6.5, 0.34],
      [1.72, 1.226, 6.5, 0.34],
    ],
    '#dfba6d'
  );
  shell(
    model,
    [
      [1.72, 1.225, 6.5, 0.34],
      [1.95, 1.225, 6.5, 0.34],
    ],
    cream
  );
  shell(
    model,
    [
      [2.93, 1.225, 6.5, 0.34],
      [3.18, 1.22, 6.49, 0.34],
    ],
    cream
  );
  shell(
    model,
    [
      [3.18, 1.22, 6.49, 0.34],
      [3.25, 1.225, 6.49, 0.34],
    ],
    evergreen
  );
  shell(
    model,
    [
      [3.25, 1.23, 6.5, 0.36],
      [3.3, 1.22, 6.48, 0.37],
      [3.41, 1.14, 6.39, 0.41],
      [3.51, 0.92, 6.23, 0.44],
      [3.56, 0.63, 6.09, 0.41],
      [3.57, 0.4, 5.98, 0.3],
    ],
    '#707876',
    'metal'
  );
  model.place(box, 'metal', '#777e7a', 0, 3.555, 0, 0.86, 0.04, 12);
  model.place(box, 'metal', '#464440', 0, 0.995, 0, 2.38, 0.14, 12.58);
  model.place(box, 'enamel', '#c9bc95', 0, 3.12, 0, 2.35, 0.07, 12.56);
}

function sidePanel(model, side, z, width) {
  const x = side * 1.198;
  model.place(box, 'enamel', cream, side * 1.204, 2.44, z - width / 2 - 0.052, 0.052, 1.0, 0.104);
  model.place(box, 'glass', '#769d9c', x, 2.44, z, 0.015, 0.91, width - 0.07);
  // Rubber surrounds and the stainless runner of the sliding upper sash.
  for (const h of [1.961, 2.916]) model.place(box, 'metal', '#414946', x, h, z, 0.05, 0.039, width);
  model.place(box, 'metal', '#9caaa8', x + side * 0.018, 2.65, z, 0.034, 0.039, width);
  for (const sign of [-1, 1]) model.place(box, 'metal', '#485550', x, 2.44, z + sign * (width / 2 - 0.016), 0.05, 0.97, 0.035);
}

function doorway(model, side, z) {
  const x = side * 1.229;
  for (const sign of [-1, 1]) {
    const leaf = z + sign * 0.284;
    model.place(box, 'enamel', evergreen, x, 1.38, leaf, 0.033, 0.65, 0.548);
    model.place(box, 'enamel', cream, x, 1.81, leaf, 0.032, 0.21, 0.548);
    model.place(box, 'glass', '#8faaa0', x, 2.38, leaf, 0.02, 0.87, 0.414);
    model.place(box, 'enamel', cream, x, 2.89, leaf, 0.037, 0.15, 0.548);
    for (const jamb of [-1, 1]) model.place(box, 'enamel', cream, x, 2.39, leaf + jamb * 0.24, 0.041, 0.93, 0.073);
  }
  model.place(box, 'metal', '#4b5553', x, 2.02, z, 0.046, 1.91, 0.022);
  model.place(box, 'metal', steel, x, 1.012, z, 0.116, 0.053, 1.18);
  model.place(box, 'metal', '#777b70', x, 3.0, z, 0.069, 0.043, 1.19);
}

function sides(model) {
  for (const side of [-1, 1]) {
    // All the openings tile the shell between the semicircular cab corners.
    const windows = [
      [-5.73, 0.76],
      [-3.61, 1.24],
      [-2.25, 1.26],
      [-0.82, 1.34],
      [0.64, 1.34],
      [2.12, 1.38],
      [3.56, 1.3],
      [5.71, 0.8],
    ];
    for (const [z, w] of windows) sidePanel(model, side, z, w);
    for (const z of [-4.7, 4.69]) doorway(model, side, z);
    model.place(box, 'metal', '#a8aba2', side * 1.228, 3.242, 0, 0.062, 0.064, 12.34);
    model.place(box, 'enamel', '#175737', side * 1.205, 0.98, 0, 0.05, 0.054, 12.3);
    for (const z of [-2.26, 2.26]) {
      model.place(box, 'enamel', '#916a58', side * 0.91, 1.24, z, 0.49, 0.18, 3.74);
      model.place(box, 'enamel', '#a25948', side * 1.1, 1.47, z, 0.14, 0.49, 3.74);
    }
    // Individual white hanging straps are visible through the glazing.
    model.beam([side * 0.81, 2.98, -4.04], [side * 0.81, 2.98, 4.04], 0.019, steel);
    for (const z of [-3.6, -2.62, -1.64, -0.66, 0.35, 1.32, 2.3, 3.3]) {
      model.beam([side * 0.81, 2.98, z], [side * 0.81, 2.82, z], 0.011, '#dbcdb2');
      for (const offset of [-0.055, 0.055]) model.beam([side * 0.81, 2.82, z], [side * 0.81, 2.7, z + offset], 0.012, '#efead4');
      model.beam([side * 0.81, 2.7, z - 0.055], [side * 0.81, 2.7, z + 0.055], 0.012, '#efead4');
    }
  }
}

function bogie(model, z) {
  model.place(box, 'metal', iron, 0, 0.57, z, 1.6, 0.32, 2.27);
  for (const axle of [-0.67, 0.67]) {
    const at = z + axle;
    model.place(tube, 'metal', iron, 0, 0.34, at, 0.16, 1.46, 0.16, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) {
      model.place(tube, 'metal', tire, side * 0.5335, 0.34, at, 0.68, 0.13, 0.68, 0, 0, Math.PI / 2);
      model.place(tube, 'metal', '#87928c', side * 0.575, 0.34, at, 0.52, 0.07, 0.52, 0, 0, Math.PI / 2);
      model.place(bulb, 'metal', '#48534f', side * 0.73, 0.36, at, 0.16, 0.28, 0.29);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 0.8;
    model.beam([x, 0.36, z - 0.81], [x, 0.44, z + 0.81], 0.084, iron);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) model.place(tube, 'metal', '#717875', x, 0.45 + i * 0.042, z + s * 0.37, 0.23, 0.033, 0.23);
    }
  }
}

function roofGear(model) {
  const z = -3.32;
  // Porcelain insulators support the live diamond frame above the steel roof.
  for (const x of [-0.4, 0.4])
    for (const offset of [-0.38, 0.38]) {
      for (let i = 0; i < 4; i++) model.place(tube, 'enamel', '#d2c8a9', x, 3.59 + i * 0.05, z + offset, 0.16, 0.035, 0.16);
    }
  model.place(box, 'metal', iron, 0, 3.77, z, 0.96, 0.095, 1.1);
  for (const side of [-1, 1]) {
    const x = side * 0.32;
    for (const end of [-1, 1]) {
      model.beam([x, 3.83, z + end * 0.08], [x, 4.25, z + end * 0.78], 0.036, '#525e61');
      model.beam([x, 4.25, z + end * 0.78], [side * 0.24, 4.65, z + end * 0.09], 0.023, '#626b69');
      model.place(tube, 'metal', '#a9aca3', x, 4.25, z + end * 0.78, 0.1, 0.08, 0.1, 0, 0, Math.PI / 2);
    }
  }
  for (const offset of [-0.095, 0.095]) {
    model.beam([-0.66, 4.735, z + offset], [0.66, 4.735, z + offset], 0.015, '#464845');
    for (const s of [-1, 1]) {
      model.beam([s * 0.66, 4.735, z + offset], [s * 0.86, 4.65, z + offset], 0.015, '#646662');
      model.beam([s * 0.24, 4.65, z + offset], [s * 0.4, 4.735, z + offset], 0.02, iron);
    }
  }
  for (const at of [-0.88, 0.96, 2.8, 4.6]) {
    model.place(box, 'metal', '#6c7472', 0, 3.58, at, 0.62, 0.11, 0.8);
    model.place(bulb, 'metal', '#89908b', 0, 3.68, at, 0.74, 0.36, 0.95);
    for (const s of [-1, 1]) model.place(box, 'metal', '#434d49', s * 0.301, 3.66, at, 0.033, 0.072, 0.44);
  }
  model.beam([-0.64, 3.55, -4.1], [-0.64, 3.55, 3.7], 0.025, '#88867a');
}

function cab(model, sign) {
  const z = sign * 6.46;
  for (const [x, w] of [
    [-0.735, 0.67],
    [0, 0.66],
    [0.735, 0.67],
  ]) {
    model.place(box, 'glass', '#6c9194', x, 2.445, z, w, 0.918, 0.019);
    for (const side of [-1, 1]) model.place(box, 'enamel', cream, x + side * (w / 2 + 0.021), 2.445, z, 0.056, 0.991, 0.05);
    for (const y of [1.967, 2.915]) model.place(box, 'metal', '#3a4b4d', x, y, z, w, 0.035, 0.052);
    model.beam([x + sign * 0.16, 2.09, z + sign * 0.039], [x - sign * 0.13, 2.52, z + sign * 0.039], 0.011, '#363e3e');
  }
  for (const side of [-1, 1]) {
    // Cream quarterlights bridge the radius between the cab and the side.
    model.place(box, 'enamel', cream, side * 1.115, 2.445, sign * 6.37, 0.32, 1.0, 0.07, 0, side * sign * 0.77);
    model.place(box, 'enamel', cream, side * 1.213, 2.445, sign * 6.19, 0.04, 1.0, 0.2);
    const x = side * 0.94;
    model.place(tube, 'metal', steel, x, 1.615, z + sign * 0.052, 0.213, 0.113, 0.213, Math.PI / 2);
    model.place(tube, 'lamp', sign > 0 ? '#fff1be' : '#ba3231', x, 1.615, z + sign * 0.112, 0.152, 0.025, 0.152, Math.PI / 2);
    model.beam([side * 0.61, 0.88, z], [side * 0.61, 0.62, z - sign * 0.18], 0.053, iron);
  }
  model.place(tube, 'metal', '#a8a99d', 0, 3.288, sign * 6.43, 0.34, 0.22, 0.34, Math.PI / 2);
  model.place(tube, 'lamp', sign > 0 ? '#fff3cb' : '#827766', 0, 3.288, sign * 6.55, 0.254, 0.052, 0.254, Math.PI / 2);
  model.place(box, 'metal', '#394a4c', 0, 1.93, sign * 6.13, 2.13, 0.17, 0.55);
  model.place(box, 'metal', iron, 0, 0.625, sign * 6.44, 0.27, 0.25, 0.58);
  model.place(box, 'metal', '#68716d', 0, 0.675, sign * 6.7, 0.41, 0.26, 0.2);
  model.place(box, 'enamel', '#505959', 0, 1.035, sign * 6.44, 2.18, 0.12, 0.19);
}

function destinationBlinds(model) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ece6c9';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#5c695b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 106);
  ctx.fillStyle = '#234638';
  ctx.textAlign = 'center';
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText('桜 湖', 256, 70);
  ctx.font = '21px sans-serif';
  ctx.fillText('SAKURA LAKE', 256, 97);
  // Gold lettering and the route blind share the same printed sheet.
  ctx.fillStyle = '#f6de94';
  ctx.font = 'bold 61px serif';
  ctx.fillText('桜 湖 電 鉄', 256, 186);
  ctx.font = 'bold 48px serif';
  ctx.fillText('３０１', 256, 247);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.42, roughness: 0.65 });
  mat.addEventListener('dispose', () => texture.dispose());
  const decals = [];
  function panel(x, y, z, turn, w, h, top, bottom) {
    const face = new THREE.PlaneGeometry(w, h);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, 1 - (uv.getY(i) ? top : bottom) / canvas.height);
    }
    face.rotateY(turn);
    face.translate(x, y, z);
    decals.push(face);
  }
  for (const side of [-1, 1]) {
    const forward = side > 0 ? 0 : Math.PI;
    panel(side * 0.61, 3.065, side * 6.507, forward, 0.77, 0.168, 0.5, 111.5);
    panel(0, 1.49, side * 6.505, forward, 0.72, 0.15, 194, 255);
    panel(side * 1.231, 1.48, 0, side * Math.PI / 2, 1.09, 0.19, 113, 192);
    panel(side * 1.229, 1.48, side * 3.66, side * Math.PI / 2, 0.62, 0.14, 194, 255);
    panel(side * 1.231, 3.065, -side * 3.49, side * Math.PI / 2, 0.77, 0.168, 0.5, 111.5);
  }
  model.add(new THREE.Mesh(THREE.mergeGeometries(decals), mat));
  decals.forEach((face) => face.dispose());
}

export function japaneseRailcar() {
  const parts = assembly();
  body(parts);
  sides(parts);
  for (const end of [-1, 1]) {
    bogie(parts, end * 4.15);
    cab(parts, end);
  }
  for (const [z, w, d] of [
    [-1.6, 1.52, 1.3],
    [0, 1.62, 1.25],
    [1.68, 1.26, 0.98],
  ]) {
    parts.place(box, 'metal', '#485353', 0, 0.61, z, w, 0.5, d);
    for (let i = 0; i < 7; i++) parts.place(box, 'metal', '#66706a', w / 2, 0.61, z + (i - 3) * d * 0.12, 0.052, 0.39, 0.042);
  }
  roofGear(parts);
  const model = parts.finish();
  destinationBlinds(model);
  return model;
}
