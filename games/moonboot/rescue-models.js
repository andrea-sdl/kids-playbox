import { standsStill } from '../../gfx/shading.js';
import { matchTiling, normalMapFrom } from '../../gfx/surface.js';

// The model origin follows each gameplay anchor. The pod's local forward axis is +X.
const TAU = Math.PI * 2;

function paintMaps(T, m, textures) {
  function surface(width, height, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'), width, height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    textures.push(texture);
    return texture;
  }
  let seed = 83891;
  const noise = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const coating = surface(256, 256, (c, w, h) => {
    c.fillStyle = '#eeeae4';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const n = Math.floor(65 + noise() * 100);
      c.fillStyle = `rgba(${n},${n},${n},${0.025 + noise() * 0.08})`;
      c.fillRect(noise() * w, noise() * h, 0.5 + noise() * 2, 1 + noise() * 5);
    }
    const edge = c.createLinearGradient(0, 0, 0, h);
    edge.addColorStop(0, '#665b509e');
    edge.addColorStop(0.035, '#8a7f7140');
    edge.addColorStop(0.13, '#b3a99600');
    edge.addColorStop(0.86, '#aaa19600');
    edge.addColorStop(0.98, '#8a7f7138');
    edge.addColorStop(1, '#6557497a');
    c.fillStyle = edge;
    c.fillRect(0, 0, w, h);
    for (const x of [13, 243]) {
      for (const y of [15, 241]) {
        c.fillStyle = '#a5a29b';
        c.beginPath();
        c.arc(x, y, 3.8, 0, TAU);
        c.fill();
        c.fillStyle = '#625d53';
        c.beginPath();
        c.arc(x, y - 0.8, 2.1, 0, TAU);
        c.fill();
        c.fillStyle = '#ddd8cb';
        c.fillRect(x - 1.6, y - 0.5, 3.2, 0.8);
      }
    }
  });
  const panels = m.ceramic.clone();
  panels.map = coating;
  // The burned tile edges and recessed tooling now respond to grazing
  // light as relief rather than remaining a fixed photographic shade.
  panels.normalMap = matchTiling(normalMapFrom(coating.image, { strength: 1.4 }), coating);
  textures.push(panels.normalMap);
  panels.roughnessMap = coating;
  panels.roughness = 0.62;
  m.panels = panels;
  const plate = surface(512, 160, (c) => {
    c.fillStyle = '#d66229';
    c.fillRect(6, 47, 105, 33);
    c.fillRect(42, 11, 33, 105);
    c.fillStyle = '#26373b';
    c.font = 'bold 54px Arial';
    c.fillText('SAR · 07', 134, 69);
    c.font = 'bold 20px Arial';
    c.fillText('LUNAR RESCUE SERVICE', 137, 99);
    for (let x = 138; x < 380; x += 9) {
      c.fillRect(x, 110, 3 + Math.round(noise() * 4), 10);
    }
    c.fillRect(8, 134, 465, 3);
  });
  m.livery = standsStill(new T.MeshStandardMaterial({
    map: plate,
    side: T.DoubleSide,
    transparent: true,
    alphaTest: 0.16,
    roughness: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  const hatch = surface(360, 128, (c) => {
    c.strokeStyle = '#c77732';
    c.lineWidth = 6;
    c.strokeRect(4, 4, 349, 115);
    c.fillStyle = '#d67d32';
    c.fillRect(13, 13, 326, 36);
    c.fillStyle = '#272c31';
    c.font = 'bold 31px Arial';
    c.fillText('LATCH  /  LIFT', 32, 40);
    c.fillStyle = '#e3e1ce';
    c.font = '20px Arial';
    c.fillText('◀  MANUAL RELEASE', 25, 83);
  });
  m.hatchMark = m.livery.clone();
  m.hatchMark.map = hatch;
  const glazing = surface(360, 200, (c, w, h) => {
    const tint = c.createLinearGradient(0, 0, w * 0.5, h);
    tint.addColorStop(0, '#7fabc4');
    tint.addColorStop(0.4, '#abd4df');
    tint.addColorStop(0.58, '#6d9aa6');
    tint.addColorStop(0.85, '#243c50');
    tint.addColorStop(1, '#1c344b');
    c.fillStyle = tint;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d9f9ff6b';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(20, 0);
    c.bezierCurveTo(38, 70, 42, 128, 59, 201);
    c.stroke();
    c.strokeStyle = '#f9ffff69';
    c.lineWidth = 1;
    c.strokeRect(6, 4, w - 12, h - 8);
  });
  m.glass.map = glazing;
  m.ice = m.cold.clone();
  m.ice.map = surface(256, 256, (c, w, h) => {
    const interior = c.createLinearGradient(0, 0, w, h);
    interior.addColorStop(0, '#f4fdff');
    interior.addColorStop(0.35, '#a7cdd5');
    interior.addColorStop(0.62, '#d7ebe9');
    interior.addColorStop(1, '#88b8c5');
    c.fillStyle = interior;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) {
      const r = 0.3 + Math.pow(noise(), 5) * 3.1;
      const x = noise() * w,
        y = noise() * h;
      c.beginPath();
      c.ellipse(x, y, r, r * 0.65, 0, 0, TAU);
      c.fillStyle = '#d9eeee92';
      c.fill();
      if (r > 1.3) {
        c.beginPath();
        c.arc(x, y, r * 0.85, 0.6, 3.8);
        c.strokeStyle = '#7fa0ae88';
        c.lineWidth = 0.8;
        c.stroke();
      }
    }
    function fracture(x, y, dx, dy, count, width, split) {
      c.beginPath();
      c.moveTo(x, y);
      let branch;
      for (let i = 0; i < count; i++) {
        x += dx + (noise() - 0.5) * 8;
        y += dy + (noise() - 0.5) * 9;
        c.lineTo(x, y);
        if (i === Math.floor(count * 0.56)) branch = [x, y];
      }
      c.lineWidth = width;
      c.strokeStyle = '#eefbffc4';
      c.stroke();
      if (split && branch)
        fracture(...branch, dx * 0.32, dy * 1.72, Math.floor(count * 0.48), width * 0.56, false);
    }
    fracture(-6, 103, 7, -2.1, 34, 1.4, true);
    fracture(145, 264, -1.3, -7, 26, 1.05, true);
    fracture(261, 142, -6.8, 1.3, 18, 0.9, true);
  });
  m.ice.bumpMap = m.ice.map;
  m.ice.bumpScale = 0.052;
}

function finishes(T) {
  const textures = [];
  const metal = (color, roughness, metalness = 0.55) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const lamp = (color, strength) =>
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: strength,
      roughness: 0.22,
      metalness: 0.16,
    });
  const m = {
    ceramic: metal(0xdad7c8, 0.39, 0.28),
    pearl: metal(0xf4ede1, 0.33, 0.3),
    copper: metal(0xc27449, 0.32),
    orange: metal(0xe37936, 0.37, 0.36),
    cold: metal(0x73999c, 0.29),
    blue: metal(0x246e99, 0.3),
    navy: metal(0x202c3a, 0.42),
    rubber: metal(0x20212b, 0.78, 0.05),
    steel: metal(0x73828b, 0.34, 0.68),
    silver: metal(0xc6d0cc, 0.27, 0.74),
    soot: metal(0x383c43, 0.72, 0.25),
    amber: metal(0xe4ab46, 0.4, 0.45),
    foil: metal(0xbf873e, 0.29, 0.72),
    cells: metal(0x243454, 0.25),
    shell: metal(0xe7ded0, 0.56, 0.09),
    teal: lamp(0x5be7d4, 1.65),
    red: lamp(0xff6a43, 1.15),
    white: lamp(0xffe6aa, 1.35),
    nozzle: lamp(0xe9a46e, 0.8),
    glass: metal(0x225873, 0.16, 0.48),
    visor: metal(0xb87530, 0.17, 0.66),
    reflection: metal(0x97d1d6, 0.18, 0.36),
  };
  // Fine diagonal creases and raised quilt stitches in aluminized insulation.
  const side = 96;
  const grain = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const along = (x + y) / 24;
      const across = (x - y) / 24;
      const ridge = Math.sin(TAU * along) * Math.sin(TAU * across);
      const crease = Math.abs(Math.sin(TAU * (along * 3 + 0.6 * Math.sin(TAU * across))));
      const seam = Math.min(Math.abs(Math.sin(Math.PI * along)), Math.abs(Math.sin(Math.PI * across)));
      let tone = 128 + 32 * ridge + 28 * crease;
      if (seam < 0.1) tone = 62;
      const i = (y * side + x) * 4;
      grain.set([tone, tone, tone, 255], i);
    }
  }
  const bump = new T.DataTexture(grain, side, side);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.minFilter = bump.magFilter = T.LinearFilter;
  bump.repeat.set(2, 1);
  bump.needsUpdate = true;
  textures.push(bump);
  m.foil.bumpMap = bump;
  m.foil.bumpScale = 0.029;
  if (typeof document !== 'undefined') {
    // Reflected hull and horizon stay legible in the windows even against a black sky.
    const sky = document.createElement('canvas');
    sky.width = 256;
    sky.height = 128;
    const c = sky.getContext('2d');
    const horizon = c.createLinearGradient(0, 0, 0, 128);
    for (const [at, color] of [
      [0, '#182533'],
      [0.44, '#557b95'],
      [0.5, '#d4e3df'],
      [0.53, '#536877'],
      [0.68, '#35434b'],
      [1, '#28313c'],
    ]) {
      horizon.addColorStop(at, color);
    }
    c.fillStyle = horizon;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#fff3e1';
    c.beginPath();
    c.arc(22, 39, 3.2, 0, TAU);
    c.fill();
    const env = new T.CanvasTexture(sky);
    env.mapping = T.EquirectangularReflectionMapping;
    env.colorSpace = T.SRGBColorSpace;
    textures.push(env);
    for (const finish of Object.values(m)) {
      finish.envMap = env;
      finish.envMapIntensity = 0.47;
    }
    m.glass.envMapIntensity = 1.35;
    m.visor.envMapIntensity = 1.28;
    paintMaps(T, m, textures);
  }
  return { m, textures };
}

// Bake hardware of the same finish into one draw call. Moving parts get their own batch.
function tooling(T, owned, m) {
  // Unpainted hardware shares one shader. Store the original linear color,
  // roughness and metalness on its vertices so distinct finishes can share a draw.
  const metal = m.steel.clone();
  owned.add(metal);
  metal.color.setHex(0xffffff);
  metal.vertexColors = true;
  metal.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 finish; varying vec2 surfaceFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n surfaceFinish = finish;');
    shader.fragmentShader = 'varying vec2 surfaceFinish;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceFinish.y;');
  };
  const shared = new Set([m.ceramic, m.pearl, m.copper, m.orange, m.cold, m.blue, m.navy,
    m.rubber, m.steel, m.silver, m.soot, m.amber, m.cells, m.shell, m.reflection]);
  const unit = new T.Vector3(1, 1, 1);
  const up = new T.Vector3(0, 1, 0);
  const vector = (coords) => new T.Vector3(...coords);
  function batch() {
    const parts = new Map();
    function stamp(geometry, material, center, rotation, scale = unit) {
      const matrix = new T.Matrix4().compose(vector(center), rotation, scale);
      geometry.applyMatrix4(matrix);
      // Retain each welded vertex and its UV/normal seams. Rounded boxes
      // already use triangles; give those sequential indices for merging.
      if (!geometry.index) {
        const count = geometry.attributes.position.count;
        const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i < count; i++) indices[i] = i;
        geometry.setIndex(new T.BufferAttribute(indices, 1));
      }
      if (shared.has(material)) {
        const vertices = geometry.attributes.position.count;
        const colors = new Float32Array(vertices * 3);
        const finish = new Float32Array(vertices * 2);
        for (let i = 0; i < vertices; i++) {
          material.color.toArray(colors, i * 3);
          finish[i * 2] = material.roughness;
          finish[i * 2 + 1] = material.metalness;
        }
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
        geometry.setAttribute('finish', new T.BufferAttribute(finish, 2));
        material = metal;
      }
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geometry);
    }
    function orient(angles) {
      return new T.Quaternion().setFromEuler(new T.Euler(...angles));
    }
    function box(center, size, material, angles = [0, 0, 0], bevel = 0) {
      let geometry = new T.BoxGeometry(...size);
      if (bevel > 0) {
        geometry.dispose();
        geometry = new T.RoundedBoxGeometry(...size, 2, bevel);
      }
      stamp(geometry, material, center, orient(angles));
    }
    function sphere(center, radii, material) {
      stamp(new T.SphereGeometry(1, 24, 16), material, center, orient([0, 0, 0]), vector(radii));
    }
    function strut(from, to, startRadius, endRadius, material, sides = 12) {
      const a = vector(from);
      const b = vector(to);
      const axis = b.clone().sub(a);
      stamp(
        new T.CylinderGeometry(endRadius, startRadius, axis.length(), sides),
        material,
        a.lerp(b, 0.5).toArray(),
        new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
      );
    }
    function hoop(center, radius, thickness, material, angles = [0, 0, 0]) {
      stamp(new T.TorusGeometry(radius, thickness, 8, 48), material, center, orient(angles));
    }
    function cable(points, radius, material) {
      const curve = new T.CatmullRomCurve3(points.map(vector));
      stamp(
        new T.TubeGeometry(curve, Math.max(12, points.length * 5), radius, 6, false),
        material,
        [0, 0, 0],
        orient([0, 0, 0]),
      );
    }
    function patch(material, point, rows, columns, texcoord) {
      const vertices = [],
        uv = [],
        indices = [];
      for (let r = 0; r <= rows; r++) {
        for (let col = 0; col <= columns; col++) {
          const u = col / columns,
            v = r / rows;
          vertices.push(...point(u, v));
          if (texcoord) uv.push(...texcoord(u, v));
          else uv.push(u, v);
          if (!r || !col) continue;
          const i = r * (columns + 1) + col;
          indices.push(i - columns - 2, i - 1, i, i - columns - 2, i, i - columns - 1);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      stamp(g, material, [0, 0, 0], orient([0, 0, 0]));
    }
    function bake() {
      const group = new T.Group();
      for (const [material, pieces] of parts) {
        const joined = T.mergeGeometries(pieces);
        const mesh = new T.Mesh(joined, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        owned.add(joined);
        for (const piece of pieces) piece.dispose();
      }
      return group;
    }
    return { box, sphere, strut, hoop, cable, patch, bake };
  }
  return batch;
}

const hullProfile = [
  [-1.04, 0.38, 0.35, -0.015],
  [-0.94, 0.53, 0.46, -0.005],
  [-0.65, 0.62, 0.535, 0.005],
  [-0.2, 0.65, 0.59, 0.012],
  [0.15, 0.64, 0.59, 0.025],
  [0.46, 0.6, 0.55, 0.013],
  [0.74, 0.51, 0.45, -0.03],
  [1.02, 0.36, 0.33, -0.065],
  [1.19, 0.23, 0.22, -0.084],
  [1.25, 0.13, 0.145, -0.092],
];

// Section widths change along the length so the nose and canopy taper together.
function skin(x, angle, lift = 0) {
  let i = 1;
  while (i < hullProfile.length - 1 && x > hullProfile[i][0]) i++;
  const [a, b] = [hullProfile[i - 1], hullProfile[i]];
  const t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  const lerp = (k) => a[k] + t * (b[k] - a[k]);
  return [x, lerp(3) + Math.sin(angle) * (lerp(2) + lift), Math.cos(angle) * (lerp(1) + lift)];
}

function hullPlate(b, mat, x0, x1, angle0, angle1, lift = 0) {
  // Increasing angle followed by increasing x produces outward normals.
  b.patch(mat, (u, v) => skin(x0 + (x1 - x0) * v, angle0 + (angle1 - angle0) * u, lift), 12, 14);
}

function cockpit(b, m) {
  const glassX = (v, angle) => {
    const crown = Math.sin(angle);
    const back = -0.07 + 0.24 * (1 - crown);
    return back + (0.95 + 0.1 * crown - back) * v;
  };
  const aperture = (u, v, lo, hi, lift) => {
    const a = lo + (hi - lo) * u;
    return skin(glassX(v, a), a, lift);
  };
  for (const [lo, hi] of [
    [0.12, 0.88],
    [0.94, 1.53],
    [1.61, 2.2],
    [2.26, Math.PI - 0.12],
  ]) {
    b.patch(m.rubber, (u, v) => aperture(u, v, lo - 0.026, hi + 0.026, 0.026), 12, 14);
    b.patch(m.glass, (u, v) => aperture(u, 0.025 + 0.94 * v, lo, hi, 0.045), 12, 14);
    // A slim laminated edge catches light along the brow of each angled pane.
    b.cable(
      Array.from({ length: 7 }, (_, i) => aperture(i / 6, 0.93, lo, hi, 0.05)),
      0.008,
      m.reflection,
    );
  }
  for (const a of [0.91, Math.PI / 2, Math.PI - 0.91]) {
    b.cable(
      Array.from({ length: 9 }, (_, i) => skin(glassX(i / 8, a), a, 0.047)),
      0.018,
      m.steel,
    );
  }
}

function engine(b, x, y, z, size, m) {
  const hub = x + size * 0.5;
  b.strut([hub, y, z], [x, y, z], size * 0.66, size, m.soot, 24);
  b.strut([x + 0.01, y, z], [x - 0.025, y, z], size, size * 0.98, m.silver, 24);
  b.strut([x - 0.027, y, z], [x - 0.031, y, z], size * 0.85, size * 0.85, m.rubber, 24);
  b.strut([x - 0.032, y, z], [x - 0.036, y, z], size * 0.56, size * 0.55, m.nozzle, 20);
  b.strut([x - 0.038, y, z], [x - 0.041, y, z], size * 0.28, size * 0.25, m.soot, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    b.strut(
      [x + 0.01, y + Math.sin(a) * size, z + Math.cos(a) * size],
      [hub, y + Math.sin(a) * size * 0.68, z + Math.cos(a) * size * 0.68],
      size * 0.035,
      size * 0.024,
      m.steel,
      5,
    );
  }
}

function exterior(b, m) {
  hullPlate(b, m.soot, -1.04, 1.25, 0, TAU);
  const sections = [
    [-1.035, -0.78],
    [-0.765, -0.34],
    [-0.325, 0.12],
    [0.135, 0.51],
    [0.525, 0.92],
    [0.935, 1.24],
  ];
  for (const [i, [start, end]] of sections.entries()) {
    for (let n = 0; n < 10; n++) {
      let coat = m.panels ?? m.ceramic;
      if (n > 4 && n < 9) coat = m.steel;
      if (i === 0) coat = m.foil;
      if (i === 2 && (n === 0 || n === 4)) coat = m.pearl;
      hullPlate(b, coat, start, end, (n * TAU) / 10 + 0.012, ((n + 1) * TAU) / 10 - 0.012, 0.014);
    }
  }
  cockpit(b, m);
  if (m.livery) {
    // Conform the markings to both sides of the hull so the launch camera can orbit it.
    for (const side of [-1, 1]) {
      const mid = side === 1 ? 0 : Math.PI;
      b.patch(
        m.livery,
        (u, v) => skin(-0.244 + 0.606 * v, mid + side * (-0.46 + 0.345 * u), 0.031),
        6,
        14,
        (u, v) => (side === 1 ? [v, u] : [1 - v, u]),
      );
      b.patch(
        m.hatchMark,
        (u, v) => skin(-0.76 + 0.18 * v, mid + side * (-0.46 + 0.21 * u), 0.035),
        5,
        7,
        (u, v) => (side === 1 ? [v, u] : [1 - v, u]),
      );
    }
  }
  b.strut([1.23, -0.092, 0], [1.275, -0.092, 0], 0.139, 0.112, m.steel, 16);
  b.strut([1.276, -0.092, 0], [1.285, -0.092, 0], 0.087, 0.085, m.rubber, 16);
  b.strut([1.287, -0.092, 0], [1.29, -0.092, 0], 0.043, 0.042, m.teal, 14);
  b.strut([-1.07, 0, 0], [-1.015, 0, 0], 0.315, 0.365, m.rubber, 32);
  for (const sign of [-1, 1]) {
    const z = sign * 0.51;
    b.box([-0.34, -0.39, z], [0.76, 0.115, 0.15], m.rubber, [sign * 0.32, 0, -0.045], 0.037);
    b.box([-0.35, -0.405, z + sign * 0.058], [0.65, 0.094, 0.1], m.steel, [sign * 0.32, 0, -0.045], 0.023);
    b.strut([-0.62, -0.3, z], [-0.55, -0.49, z + sign * 0.062], 0.029, 0.025, m.silver);
    b.strut([-0.02, -0.29, z], [-0.08, -0.47, z + sign * 0.062], 0.029, 0.025, m.silver);
    // Navigation lights, service vents and a recessed side docking port.
    b.box([0.58, -0.095, sign * 0.55], [0.23, 0.074, 0.042], m.navy, [0, sign * 0.36, 0], 0.015);
    b.box(
      [0.587, -0.093, sign * 0.572],
      [0.145, 0.037, 0.016],
      sign > 0 ? m.teal : m.red,
      [0, sign * 0.36, 0],
      0.008,
    );
    b.strut([-0.49, 0.025, sign * 0.6], [-0.49, 0.025, sign * 0.647], 0.166, 0.149, m.steel, 20);
    b.strut([-0.49, 0.025, sign * 0.648], [-0.49, 0.025, sign * 0.657], 0.103, 0.1, m.navy, 16);
    b.hoop([-0.49, 0.025, sign * 0.661], 0.087, 0.011, m.copper);
    for (let i = 0; i < 4; i++)
      b.box([-0.535 + i * 0.032, 0.025, sign * 0.668], [0.012, 0.084, 0.013], m.silver, [0, 0, -0.29]);
    for (let i = 0; i < 4; i++) {
      b.box(
        [-0.86 + i * 0.055, 0.12, sign * (0.57 + i * 0.012)],
        [0.024, 0.13, 0.025],
        m.navy,
        [0, 0, -0.24],
        0.006,
      );
    }
  }
  b.box([-0.31, 0.567, 0], [0.44, 0.076, 0.31], m.navy, [0, 0, 0.048], 0.028);
  b.box([-0.32, 0.615, 0], [0.38, 0.035, 0.267], m.cells, [0, 0, 0.048], 0.015);
  for (let i = 0; i < 6; i++)
    b.box([-0.47 + i * 0.059, 0.636 + i * 0.003, 0], [0.007, 0.009, 0.232], m.silver, [0, 0, 0.04]);
  b.strut([-0.72, 0.375, -0.17], [-0.85, 0.715, -0.2], 0.032, 0.02, m.steel);
  b.strut([-0.85, 0.715, -0.2], [-0.91, 0.837, -0.2], 0.013, 0.008, m.silver);
  b.sphere([-0.91, 0.837, -0.2], [0.021, 0.021, 0.021], m.red);
}

function stripe(b, m, color) {
  hullPlate(b, color, -0.36, -0.105, 1.05, 2.1, 0.033);
  for (const a of [0, Math.PI]) {
    hullPlate(b, color, -0.705, -0.607, a - 0.74, a + 0.77, 0.029);
    hullPlate(b, m.pearl, -0.603, -0.579, a - 0.68, a + 0.69, 0.03);
  }
  if (m.livery) return;
  for (const side of [-1, 1]) {
    const z = side * 0.636;
    b.box([-0.15, -0.015, z], [0.21, 0.062, 0.025], color, [0, 0, 0], 0.009);
    b.box([-0.15, -0.015, z + side * 0.007], [0.061, 0.193, 0.018], color, [0, 0, 0], 0.008);
    b.box([0.025, 0.01, z], [0.066, 0.013, 0.024], m.navy);
    b.box([0.025, -0.03, z], [0.066, 0.013, 0.024], m.navy);
  }
}

function payload(batch, m, chapter) {
  const b = batch();
  stripe(b, m, [m.copper, m.blue, m.amber][chapter]);
  if (chapter === 0) {
    engine(b, -1.27, 0, 0, 0.275, m);
    for (const z of [-0.26, 0.26]) engine(b, -1.15, -0.21, z, 0.107, m);
  } else if (chapter === 1) {
    for (const z of [-0.292, 0.292]) {
      b.strut([-0.68, 0, z], [-1.075, 0, z], 0.154, 0.213, m.blue, 24);
      engine(b, -1.25, 0, z, 0.21, m);
      b.box([-0.73, 0.195, z], [0.36, 0.083, 0.15], m.blue, [0, 0, -0.16], 0.029);
    }
  } else {
    engine(b, -1.245, 0.04, 0, 0.21, m);
    for (const sign of [-1, 1]) {
      const z = sign * 0.565;
      b.box([-0.68, -0.19, z], [0.61, 0.3, 0.22], m.foil, [0, 0, 0.035], 0.045);
      for (const x of [-0.88, -0.54])
        b.box([x, -0.18, z], [0.053, 0.318, 0.24], m.amber, [0, 0, 0.035], 0.016);
      b.box([-0.71, -0.18, z + sign * 0.123], [0.21, 0.085, 0.014], m.navy, [0, 0, 0.03], 0.008);
    }
  }
  return b.bake();
}

function launcherBase(batch, m) {
  const b = batch();
  for (const z of [-1.12, 1.12]) {
    b.box([-0.24, 0.22, z], [3.3, 0.29, 0.27], m.navy, [0, 0, 0], 0.06);
    for (const x of [-1.52, 1.12]) {
      b.strut([x, 0.02, z], [x, 0.13, z], 0.31, 0.24, m.steel, 10);
      b.strut([x, 0.1, z], [x, 0.3, z], 0.14, 0.11, m.rubber);
      b.box([x, 0.42, z], [0.33, 0.16, 0.29], m.amber, [0, 0, 0], 0.04);
      b.strut([x, 0.43, z], [x + 0.13, 0.93, z * 0.68], 0.065, 0.047, m.silver);
    }
    b.strut([-1.37, 0.46, z], [-0.41, 1.78, z * 0.53], 0.096, 0.076, m.steel);
    b.strut([0.98, 0.45, z], [-0.15, 1.63, z * 0.54], 0.095, 0.079, m.steel);
  }
  b.box([-0.2, 0.79, 0], [2.65, 0.42, 1.58], m.steel, [0, 0, 0], 0.075);
  b.box([-0.2, 1.03, 0], [2.55, 0.09, 1.5], m.navy, [0, 0, 0], 0.03);
  for (const x of [-1.15, -0.91, -0.67, -0.43]) {
    b.box([x, 1.089, 0.02], [0.13, 0.027, 1.25], m.orange, [0, 0.15, 0], 0.012);
  }
  for (const sign of [-1, 1]) {
    const z = sign * 0.59;
    // Bearing blocks and telescoping chrome rams anchor the articulated bow.
    b.strut([-0.27, 1.05, z], [-0.4, 1.97, z], 0.27, 0.2, m.navy);
    b.strut([-0.4, 1.94, z * 0.85], [-0.4, 1.94, z * 1.35], 0.25, 0.25, m.steel, 24);
    b.strut([-0.4, 1.94, z * 1.35], [-0.4, 1.94, z * 1.41], 0.15, 0.15, m.copper, 18);
    b.strut([0.9, 1.12, z], [0.06, 2.1, z * 1.25], 0.104, 0.104, m.orange);
    b.strut([0.06, 2.1, z * 1.25], [-0.19, 2.44, z * 1.38], 0.054, 0.05, m.silver);
    b.cable(
      [
        [0.78, 1.01, z],
        [0.58, 1.46, z * 1.25],
        [0.03, 1.32, z * 1.25],
        [-0.44, 1.72, z],
      ],
      0.035,
      m.rubber,
    );
    b.box([0.9, 0.825, sign * 0.814], [0.4, 0.15, 0.046], m.rubber, [0, 0, 0], 0.02);
    for (const dx of [-0.105, -0.035, 0.035, 0.105]) {
      b.box([0.9 + dx, 0.83, sign * 0.846], [0.032, 0.073, 0.018], m.teal);
    }
  }
  return b.bake();
}

function bow(batch, m, side) {
  const b = batch();
  // Local pivot sits on the main bearing. End rollers guide the two tension bands.
  const z = (n) => side * n;
  const foot = [0, 0, 0],
    middle = [0.22, 0.81, z(0.19)],
    top = [0.63, 1.99, z(0.41)];
  b.strut(foot, middle, 0.215, 0.164, m.steel, 8);
  b.strut(middle, top, 0.145, 0.096, m.orange, 8);
  b.strut([-0.12, 0.17, z(0.045)], [0.39, 1.67, z(0.42)], 0.056, 0.04, m.silver, 10);
  b.strut([0.02, 0.37, z(0.05)], [0.51, 1.61, z(0.28)], 0.04, 0.04, m.soot, 8);
  b.strut([0.58, 1.99, z(0.29)], [0.58, 1.99, z(0.49)], 0.147, 0.147, m.steel, 18);
  b.strut([0.58, 1.99, z(0.48)], [0.58, 1.99, z(0.52)], 0.073, 0.073, m.copper, 12);
  for (const t of [0.28, 0.38, 0.48]) {
    b.box(
      [0.22 + 0.41 * t, 0.81 + 1.18 * t, z(0.19 + 0.22 * t)],
      [0.19, 0.065, 0.22],
      m.navy,
      [0, 0, -0.32],
      0.013,
    );
  }
  return b.bake();
}

function cradle(batch, m) {
  const b = batch();
  b.box([-0.25, 0, 0], [1, 0.13, 1.16], m.steel, [0, 0, 0], 0.04);
  for (const z of [-0.49, 0.49]) {
    b.box([-0.21, 0.075, z], [0.97, 0.13, 0.15], m.rubber, [0, 0, -0.04], 0.048);
    b.strut([-0.59, 0, z], [-0.59, 0.23, z], 0.067, 0.056, m.copper);
  }
  return b.bake();
}

function habitat(batch, m) {
  const b = batch();
  // The illuminated ring and landing chevrons sit flush with the 0.8-high deck.
  b.strut([0, 0.3, 0], [0, 0.66, 0], 2.65, 2.91, m.navy, 16);
  b.strut([0, 0.64, 0], [0, 0.79, 0], 2.91, 2.82, m.steel, 16);
  b.strut([0, 0.784, 0], [0, 0.8, 0], 2.61, 2.6, m.soot, 32);
  b.hoop([0, 0.808, 0], 1.82, 0.029, m.teal, [Math.PI / 2, 0, 0]);
  b.hoop([0, 0.809, 0], 2.47, 0.014, m.amber, [Math.PI / 2, 0, 0]);
  b.box([-0.31, 0.811, 0], [0.12, 0.011, 0.79], m.pearl);
  b.box([0.31, 0.811, 0], [0.12, 0.011, 0.79], m.pearl);
  b.box([0, 0.811, 0], [0.62, 0.011, 0.1], m.pearl);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    const x = Math.cos(a),
      z = Math.sin(a);
    b.box([x * 2.15, 0.807, z * 2.15], [0.29, 0.016, 0.06], m.amber, [0, -a, 0]);
    if (i % 2 !== 0) continue;
    b.strut([2.57 * x, 0.015, 2.57 * z], [2.45 * x, 0.41, 2.45 * z], 0.22, 0.124, m.steel, 10);
    b.strut([x * 2.69, 0.75, z * 2.69], [x * 2.69, 0.935, z * 2.69], 0.094, 0.071, m.rubber);
    b.sphere([x * 2.69, 0.94, z * 2.69], [0.082, 0.054, 0.082], m.teal);
  }
  // An airlock and compact survival shelter stand beyond the rear deck edge.
  const cabinZ = -3.27;
  b.box([0.55, 0.85, cabinZ], [2.82, 1.27, 1.24], m.pearl, [0, 0, 0], 0.24);
  b.box([0.55, 0.33, cabinZ], [2.86, 0.24, 1.29], m.navy, [0, 0, 0], 0.08);
  for (const x of [-0.49, 0.44, 1.47]) {
    b.box([x, 0.9, cabinZ], [0.089, 1.23, 1.26], m.steel, [0, 0, 0], 0.035);
  }
  b.box([0.94, 1.08, -2.636], [0.79, 0.39, 0.066], m.navy, [0, 0, 0], 0.055);
  for (const x of [0.7, 0.95, 1.19])
    b.box([x, 1.08, -2.593], [0.175, 0.235, 0.022], m.glass, [0, 0, 0], 0.025);
  b.box([-0.16, 0.84, -2.6], [0.65, 0.91, 0.14], m.steel, [0, 0, 0], 0.077);
  b.box([-0.16, 0.85, -2.52], [0.49, 0.72, 0.043], m.navy, [0, 0, 0], 0.058);
  b.box([-0.16, 1.06, -2.492], [0.26, 0.17, 0.028], m.teal, [0, 0, 0], 0.046);
  b.box([-0.16, 1.36, -2.593], [0.49, 0.072, 0.077], m.white, [0, 0, 0], 0.024);
  b.strut([1.51, 1.31, cabinZ], [1.51, 2.29, cabinZ], 0.044, 0.023, m.silver);
  b.sphere([1.51, 2.3, cabinZ], [0.046, 0.046, 0.046], m.red);
  for (const x of [-1.1, 2.07]) {
    b.strut([x, 0.24, cabinZ], [x, 0.98, cabinZ], 0.23, 0.23, m.foil, 16);
    for (const y of [0.37, 0.83]) b.strut([x, y, cabinZ], [x, y + 0.05, cabinZ], 0.242, 0.242, m.steel, 16);
  }
  return b.bake();
}

function explorer(batch, m) {
  const b = batch();
  b.box([0, 0.04, -0.24], [0.64, 0.8, 0.36], m.foil, [0, 0, 0], 0.085);
  b.box([0, 0.03, -0.43], [0.52, 0.62, 0.045], m.navy, [0, 0, 0], 0.024);
  b.strut([-0.23, 0.39, -0.27], [-0.26, 0.79, -0.29], 0.018, 0.009, m.silver);
  b.sphere([0, 0.03, 0], [0.335, 0.365, 0.235], m.shell);
  b.sphere([0, 0.48, 0.015], [0.291, 0.306, 0.26], m.pearl);
  b.sphere([0, 0.492, 0.133], [0.257, 0.215, 0.163], m.rubber);
  b.sphere([0, 0.496, 0.174], [0.234, 0.184, 0.146], m.visor);
  b.cable(
    [
      [-0.177, 0.558, 0.26],
      [-0.113, 0.601, 0.28],
      [-0.026, 0.627, 0.289],
    ],
    0.012,
    m.pearl,
  );
  b.strut([0, 0.229, 0], [0, 0.295, 0], 0.241, 0.224, m.steel, 26);
  // Shoulder webbing, leg bellows and heel plates read at rescue distance.
  for (const side of [-1, 1]) {
    b.cable(
      [
        [side * 0.23, 0.21, 0.122],
        [side * 0.195, 0.15, 0.197],
        [side * 0.2, -0.08, 0.187],
        [side * 0.155, -0.204, 0.171],
      ],
      0.021,
      m.navy,
    );
    b.box([side * 0.192, 0.121, 0.207], [0.059, 0.062, 0.025], m.silver, [0, 0, -side * 0.12], 0.007);
    b.strut([side * 0.158, -0.353, side * 0.039], [side * 0.163, -0.373, side * 0.046], 0.123, 0.12, m.pearl);
    b.strut(
      [side * 0.167, -0.394, side * 0.053],
      [side * 0.173, -0.411, side * 0.061],
      0.121,
      0.117,
      m.pearl,
    );
    b.strut(
      [side * 0.204, -0.598, side * 0.077],
      [side * 0.207, -0.614, side * 0.075],
      0.106,
      0.102,
      m.silver,
    );
  }
  b.box([0, 0.028, 0.224], [0.32, 0.236, 0.087], m.steel, [0, 0, 0], 0.042);
  b.box([0, 0.061, 0.274], [0.195, 0.078, 0.018], m.navy, [0, 0, 0], 0.012);
  for (const x of [-0.093, -0.035, 0.024]) b.box([x, -0.026, 0.274], [0.026, 0.026, 0.016], m.teal);
  for (const x of [-0.27, 0.27]) {
    b.sphere([x, 0.462, 0.035], [0.058, 0.113, 0.108], m.steel);
    b.box([x * 0.83, 0.676, 0.104], [0.077, 0.059, 0.074], m.white, [0, 0, 0], 0.011);
  }
  for (const side of [-1, 1]) {
    const z = side * 0.095;
    const hip = [side * 0.132, -0.203, 0],
      knee = [side * 0.188, -0.484, z],
      ankle = [side * 0.219, -0.7, z - 0.032];
    b.strut(hip, knee, 0.137, 0.106, m.shell);
    b.sphere(knee, [0.121, 0.108, 0.107], m.soot);
    b.strut(knee, ankle, 0.11, 0.095, m.shell);
    b.box([ankle[0], -0.738, ankle[2] + 0.051], [0.215, 0.147, 0.297], m.pearl, [0, side * 0.08, 0], 0.042);
    b.box([ankle[0], -0.805, ankle[2] + 0.068], [0.224, 0.056, 0.302], m.soot, [0, side * 0.08, 0], 0.022);
    const raised = side > 0;
    const shoulder = [side * 0.263, 0.125, 0.01];
    const elbow = [side * 0.426, raised ? 0.241 : -0.094, 0.039];
    const glove = [side * 0.486, raised ? 0.453 : -0.201, raised ? 0.047 : 0.18];
    b.sphere(shoulder, [0.139, 0.125, 0.123], m.orange);
    b.strut(shoulder, elbow, 0.103, 0.08, m.shell);
    b.sphere(elbow, [0.095, 0.093, 0.092], m.steel);
    b.strut(elbow, glove, 0.083, 0.061, m.shell);
    b.sphere(glove, [0.071, 0.089, 0.073], m.rubber);
  }
  b.cable(
    [
      [0.12, 0.022, 0.257],
      [0.33, -0.105, 0.223],
      [0.367, -0.12, -0.028],
      [0.263, 0.007, -0.234],
    ],
    0.027,
    m.navy,
  );
  // Two boot stirrups stand on a compact battery sled.
  b.box([0, -0.891, 0], [0.75, 0.115, 0.47], m.steel, [0, 0, 0], 0.031);
  b.box([0, -0.949, 0], [0.62, 0.055, 0.38], m.navy, [0, 0, 0], 0.015);
  b.box([0, -0.879, 0.245], [0.46, 0.032, 0.016], m.teal);
  return b.bake();
}

function iceBlock(T, owned, m) {
  // A cut, chipped ice core with chamfer planes and a few fine mineral inclusions.
  const geometry = new T.RoundedBoxGeometry(0.92, 0.9, 0.88, 2, 0.094);
  const position = geometry.attributes.position;
  const colors = [];
  const base = new T.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const ripple = Math.sin(x * 11 + y * 8 + z * 13) * 0.5 + 0.5;
    const frost = Math.max(0, y + 0.14) * 0.45 + ripple * 0.13;
    base.setRGB(0.1 + frost, 0.39 + frost * 0.83, 0.49 + frost);
    colors.push(base.r, base.g, base.b);
    position.setXYZ(
      i,
      x + 0.033 * Math.sin(y * 5 + z * 9),
      y + 0.027 * Math.sin(x * 8 + z * 3),
      z + 0.025 * Math.cos(x * 7 - y * 11),
    );
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const coat = (m.ice ?? m.cold).clone();
  coat.color.setHex(0xffffff);
  coat.vertexColors = true;
  coat.roughness = 0.21;
  coat.metalness = 0.22;
  coat.emissive.setHex(0x103138);
  coat.emissiveIntensity = 0.33;
  owned.add(geometry);
  return { geometry, coat };
}

// Yields between its larger pieces and returns the models.
export function* createRescueModels(T) {
  const owned = new Set();
  const { m, textures } = finishes(T);
  yield;
  const batch = tooling(T, owned, m);
  const shell = batch();
  exterior(shell, m);
  const pod = shell.bake();
  const variants = [0, 1, 2].map((n) => payload(batch, m, n));
  pod.add(...variants);
  function setPayload(chapter) {
    const active = (((Math.trunc(chapter) || 0) % variants.length) + variants.length) % variants.length;
    variants.forEach((v, i) => {
      v.visible = i === active;
    });
  }
  setPayload(0);
  yield;
  const launcher = launcherBase(batch, m);
  const arms = [-1, 1].map((side) => {
    const arm = bow(batch, m, side);
    arm.position.set(-0.4, 1.94, side * 0.59);
    launcher.add(arm);
    return arm;
  });
  const carriage = cradle(batch, m);
  launcher.add(carriage);
  const slingGeometry = new T.CylinderGeometry(0.037, 0.037, 1, 9);
  owned.add(slingGeometry);
  const bands = [new T.Mesh(slingGeometry, m.amber), new T.Mesh(slingGeometry, m.amber)];
  launcher.add(...bands);
  const deck = habitat(batch, m);
  const survivor = explorer(batch, m);
  const ice = iceBlock(T, owned, m);
  const up = new T.Vector3(0, 1, 0),
    head = new T.Vector3(),
    tail = new T.Vector3(),
    axis = new T.Vector3();
  function update(time, state, charge = 0) {
    const pull = state === 'aim' ? Math.min(1, Math.max(0, charge)) : 0;
    carriage.position.set(-pull * 0.43, 3.32, 0);
    for (let i = 0; i < arms.length; i++) {
      const side = i * 2 - 1;
      const arm = arms[i];
      arm.rotation.z = pull * 0.095;
      head
        .set(0.58, 1.99, side * 0.44)
        .applyQuaternion(arm.quaternion)
        .add(arm.position);
      tail.set(-0.91 - pull * 0.43, 3.62, side * 0.46);
      const band = bands[i];
      axis.subVectors(head, tail);
      band.position.copy(head).lerp(tail, 0.5);
      band.scale.y = axis.length();
      band.quaternion.setFromUnitVectors(up, axis.normalize());
    }
    m.nozzle.emissiveIntensity = state === 'flight' ? 2.4 + 0.22 * Math.sin(time * 18) : 0.42;
    m.red.emissiveIntensity = 0.85 + 0.22 * Math.cos(time * 3.1);
  }
  update(0, 'aim', 0);
  return {
    pod,
    launcher,
    habitat: deck,
    explorer: survivor,
    setPayload,
    update,
    makeIce() {
      const block = new T.Mesh(ice.geometry, ice.coat);
      block.castShadow = block.receiveShadow = true;
      return block;
    },
    dispose() {
      for (const g of owned) g.dispose();
      for (const finish of Object.values(m)) finish.dispose();
      ice.coat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
