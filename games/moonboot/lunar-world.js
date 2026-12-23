import { standsStill } from '../../gfx/shading.js';
import { flatNormals, normalMapFrom } from '../../gfx/surface.js';

// The landing lane is exactly level. Beyond its edge the same continuous
// height field shapes the crater bowls, ejecta, and mountain ranges.
const palettes = [
  { soil: '#ebe8e3', basalt: '#d9d5d6', sky: '#c4d2ec', sun: '#ffe5c7', planet: [172, 119, 84] },
  { soil: '#d3e2e8', basalt: '#d5e0e5', sky: '#8da5d2', sun: '#ffe1bc', planet: [97, 158, 168] },
  { soil: '#e7cfcc', basalt: '#dfcdd0', sky: '#a29bbd', sun: '#ffcc95', planet: [172, 146, 181] },
];

function hash(x, y, seed) {
  let n = Math.imul(x | 0, 1597334677) ^ Math.imul(y | 0, 3812015801) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

function noise(x, z, seed) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const a = x - ix,
    b = z - iz;
  const u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  const lo = hash(ix, iz, seed) * (1 - u) + hash(ix + 1, iz, seed) * u;
  const hi = hash(ix, iz + 1, seed) * (1 - u) + hash(ix + 1, iz + 1, seed) * u;
  return lo * (1 - v) + hi * v;
}

function craters(seed, endX) {
  const fields = [];
  for (let i = 0; i < 42; i++) {
    const x = -62 + hash(i, 1, seed) * (endX + 135);
    const z = -9 - hash(i, 2, seed) * 68;
    const r = 2.1 + hash(i, 3, seed) * 6.7;
    fields.push({ x, z, r });
  }
  fields.push({ x: 20, z: -18, r: 8.6 }, { x: endX * 0.74, z: -17, r: 8.2 });
  return fields;
}

function heightAt(x, z, seed, fields) {
  const off = Math.min(1, Math.max(0, (Math.abs(z) - 3) / 4, (x - 120) / 16));
  if (off === 0) return 0;
  let y =
    (noise(x * 0.089, z * 0.091, seed) - 0.48) * 0.84 + (noise(x * 0.019, z * 0.023, seed + 2) - 0.5) * 2.1;
  for (const pit of fields) {
    if (Math.abs(x - pit.x) > pit.r * 1.35) continue;
    const radius = Math.hypot(x - pit.x, z - pit.z) / pit.r;
    const bowl = Math.max(0, 1 - radius * radius);
    const lip = Math.max(0, 1 - Math.abs(radius - 0.96) * 4.5);
    y += pit.r * (0.139 * lip - 0.31 * bowl);
  }
  for (const [center, halfWidth, rise] of [
    [-53, 28, 12],
    [-91, 35, 23],
    [-141, 42, 37],
  ]) {
    const ridge = center + 8 * noise(x * 0.037, center, seed);
    const flank = Math.max(0, 1 - Math.abs(z - ridge) / halfWidth);
    if (flank === 0) continue;
    const crest = 0.18 + noise(x * 0.032, center * 0.029, seed + 7) * 0.94;
    const seam = 1 - Math.abs(noise(x * 0.067, z * 0.094, seed + 15) * 2 - 1);
    y += Math.pow(flank, 1.3) * rise * (crest + seam * 0.37);
  }
  const eastCrest = 157 + 10 * noise(z * 0.035, 28, seed);
  const easternRange = Math.max(0, 1 - Math.abs(x - eastCrest) / 29);
  y += easternRange * easternRange * (14 + noise(z * 0.055, x * 0.037, seed) * 29);
  const ridgeDetail = Math.min(1, Math.max(0, (-z - 11) / 24));
  y += (noise(x * 0.34, z * 0.24, seed + 134) - 0.48) * 0.62;
  y += ridgeDetail * (noise(x * 0.16, z * 0.13, seed + 31) - 0.48) * (1.6 + Math.max(0, y) * 0.44);
  // Keep the rise across the basin low enough to see the distant crater wall.
  const distance = Math.max(0, -z - 20, x - 114);
  const far = Math.min(1, distance / 47);
  return y * off * (1 - far * 0.69);
}

function texture(THREE, file, color = true, onLoad = undefined) {
  const map = new THREE.TextureLoader().load(new URL('./art/' + file, import.meta.url).href, onLoad);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function terrainResolution(mobile = false) {
  return mobile ? { spacing: 1.65, rows: 82, rockDetail: 1 } : { spacing: 1.3, rows: 109, rockDetail: 2 };
}

function soilMesh(THREE, endX, seed, palette, map, detail, sample, resolution) {
  const { spacing, rows: zs } = resolution;
  const span = Math.ceil((endX + 250) / 1.3) * 1.3;
  const xs = Math.ceil(span / spacing);
  const pos = [],
    uv = [],
    rgb = [],
    idx = [];
  // Wide overview shots see the ground behind the launcher. Keep those
  // extra rows coarse and concentrate the detail around the crater rims.
  const rows = [184, 104, 64, 44, 34, 29];
  for (let j = 0; j <= zs; j++) {
    const fraction = j / zs;
    rows.push(24 - fraction * 58 - Math.pow(fraction, 2.4) * 131);
  }
  for (const [j, z] of rows.entries()) {
    for (let i = 0; i <= xs; i++) {
      const x = -93 + i * span / xs;
      const h = sample(x, z);
      pos.push(x, h, z);
      uv.push(x / 6.3, z / 6.3);
      const n = noise(x * 0.07, z * 0.085, seed);
      const strata = noise(x * 0.24 + h * 0.38, z * 0.21, seed + 11);
      // Broad dark ejecta and pale chip clusters break up the repeating
      // fine-grain material across entire crater walls, not just near the pod.
      const ejecta = noise(x * 0.103 + h * 0.19, z * 0.11, seed + 72) ** 2;
      const lapilli = Math.max(0, noise(x * 0.56, z * 0.47, seed + 8) - 0.53);
      const albedo = 0.51 + n * 0.36 + strata * 0.23 - ejecta * 0.17 + lapilli * 0.24;
      // Warm impact dust against cooler exposed regolith. Pigment is baked
      // into vertex colors so it does not add a per-fragment noise pass.
      rgb.push(albedo * (0.94 + strata * 0.11), albedo * (0.94 + n * 0.06),
        albedo * (1.01 - strata * 0.16));
      if (i < xs && j < rows.length - 1) {
        const a = i + j * (xs + 1),
          b = a + 1,
          c = a + xs + 1,
          d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap: detail,
    normalScale: new THREE.Vector2(0.79, 0.79),
    roughness: 0.98,
    metalness: 0.015,
    color: palette.soil,
    vertexColors: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function boulderField(THREE, root, endX, seed, palette, map, sample, resolution) {
  const pose = new THREE.Object3D();
  const material = new THREE.MeshStandardMaterial({
    color: palette.basalt,
    map,
    normalMap: flatNormals(),
    roughness: 0.92,
    flatShading: false,
  });
  // Each rock shape is shared by a batch. All instances in one batch take
  // a single draw call, including the talus along the near crater walls.
  const rockPositions = [];
  for (let type = 0; type < 5; type++) {
    const geo = new THREE.IcosahedronGeometry(1, resolution.rockDetail);
    const attr = geo.attributes.position;
    for (let v = 0; v < attr.count; v++) {
      const x = attr.getX(v),
        y = attr.getY(v),
        z = attr.getZ(v);
      const wobble = 0.76 + 0.4 * noise(x * 5.4 + type, z * 5.3 + y * 3, seed + type);
      attr.setXYZ(v, x * wobble + y * 0.12, (y + 0.19 * x) * wobble, z * wobble);
    }
    geo.computeVertexNormals();
    const normals = geo.attributes.normal;
    const radial = new THREE.Vector3();
    const normal = new THREE.Vector3();
    for (let i = 0; i < normals.count; i++) {
      radial.fromBufferAttribute(attr, i).normalize();
      normal.fromBufferAttribute(normals, i).lerp(radial, 0.42).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    const count = 88,
      batch = new THREE.InstancedMesh(geo, material, count);
    for (let i = 0; i < count; i++) {
      const id = i * 5 + type;
      const x = -35 + hash(id, 61, seed) * (endX + 78);
      let z = -3.9 - hash(id, 64, seed) * 56;
      if (i % 9 === 0) z = 3.85 + hash(id, 64, seed) * 6;
      const size = 0.09 + Math.pow(hash(id, 69, seed), 4.6) * (Math.abs(z) < 12 ? 0.85 : 2.25);
      const y = sample(x, z);
      pose.position.set(x, y + size * 0.16, z);
      pose.rotation.set(hash(id, 72, seed), hash(id, 73, seed) * 6, hash(id, 74, seed) * 0.5);
      pose.scale.set(
        size * (0.88 + hash(id, 76, seed) * 0.9),
        size * (0.6 + hash(id, 77, seed) * 0.65),
        size,
      );
      pose.updateMatrix();
      batch.setMatrixAt(i, pose.matrix);
      const k = 0.74 + 0.25 * hash(id, 80, seed);
      batch.setColorAt(i, new THREE.Color(k, k * 0.97, k * 0.95));
      if (size > 0.68 && Math.abs(z) < 6) rockPositions.push([x, y, z, size]);
    }
    batch.castShadow = batch.receiveShadow = true;
    root.add(batch);
  }
  // Contact patches keep the rock bases grounded even on shadowless mobile renderers.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  fade.addColorStop(0, 'rgba(5,9,16,.68)');
  fade.addColorStop(0.4, 'rgba(5,9,16,.38)');
  fade.addColorStop(1, 'rgba(5,9,16,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const shadowMap = new THREE.CanvasTexture(canvas);
  const shadowMat = standsStill(new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }));
  const patches = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMat, rockPositions.length);
  for (const [i, [x, y, z, s]] of rockPositions.entries()) {
    pose.position.set(x + s * 0.43, y + 0.035, z + s * 0.24);
    pose.rotation.set(-Math.PI / 2, 0, -0.17);
    pose.scale.set(s * 4.1, s * 2.35, 1);
    pose.updateMatrix();
    patches.setMatrixAt(i, pose.matrix);
  }
  root.add(patches);
  return shadowMap;
}

function planetMap(THREE, base, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    data = ctx.createImageData(512, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 512; x++) {
      const t = (x / 512) * Math.PI * 2;
      const warp = 2 * Math.sin(t * 3 + y * 0.048) + Math.sin(t * 6 - y * 0.092) * 1.3;
      const band = y + warp;
      const f =
        0.85 + 0.13 * Math.sin(band * 0.16) + 0.07 * Math.sin(band * 0.53) + 0.025 * Math.cos(band * 1.82);
      const storm = Math.exp(-((x - 328) ** 2 / 420 + (y - 143 + warp) ** 2 / 17));
      const i = (x + y * 512) * 4;
      data.data[i] = base[0] * f + storm * 29;
      data.data[i + 1] = base[1] * f - storm * 12;
      data.data[i + 2] = base[2] * f + 9 * Math.sin(band * 0.065) + hash(x, y, seed) * 2;
      data.data[i + 3] = 255;
    }
  ctx.putImageData(data, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function distantHighlands(THREE, root, textures, chapter) {
  const map = texture(THREE, 'lunar-highlands.webp');
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(5, 1);
  textures.push(map);
  const backdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(263, 263, 112, 112, 1, true),
    new THREE.MeshBasicMaterial({
      map,
      side: THREE.BackSide,
      alphaTest: 0.18,
      fog: false,
      color: new THREE.Color(['#fff0d9', '#dce9ff', '#ffdbd2'][chapter]).multiplyScalar(1.35),
    }),
  );
  backdrop.position.set(44, 40, 0);
  backdrop.rotation.y = 0.72 + chapter * 1.25;
  root.add(backdrop);
}
function heavens(THREE, root, chapter, palette, seed, textures) {
  const skyTexture = texture(THREE, 'lunar-starfield.webp');
  textures.push(skyTexture);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { stars: { value: skyTexture } },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    vertexShader: `varying vec3 dir;
      void main(){dir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 dir;uniform sampler2D stars;
      void main(){vec3 d=normalize(dir);vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(d.y)/3.14159265+.5);
      vec3 color=texture2D(stars,vec2(uv.x*2.7,uv.y*4.05)).rgb;
      float band = exp(-12.0 * abs(dot(d,normalize(vec3(.29,.83,-.47)))));
      gl_FragColor=vec4(color*(.36+.2*band)+vec3(.002,.003,.009)+band*vec3(.006,.011,.024),1.);
      #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3, 40, 22), skyMat);
  sky.frustumCulled = false;
  // Its vertices lie at the far clip plane; opaque terrain masks hidden stars.
  sky.renderOrder = 2;
  root.add(sky);
  const globeMap = planetMap(THREE, palette.planet, seed);
  textures.push(globeMap);
  const radius = [8.5, 10, 9][chapter];
  const planet = new THREE.Group();
  planet.position.set(44 + chapter * 6, 39 + chapter * 2, -95);
  planet.rotation.z = [0.24, -0.26, 0.15][chapter];
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 32),
    new THREE.MeshStandardMaterial({
      map: globeMap,
      roughness: 1,
      emissive: '#191726',
      emissiveIntensity: 0.23,
    }),
  );
  planet.add(globe);
  const rings = new THREE.Group();
  rings.rotation.x = -1.24;
  for (const [inner, outer, alpha] of [
    [1.21, 1.34, 0.4],
    [1.35, 1.58, 0.65],
    [1.6, 1.73, 0.46],
    [1.76, 1.81, 0.27],
  ]) {
    rings.add(
      new THREE.Mesh(
        new THREE.RingGeometry(radius * inner, radius * outer, 96),
        standsStill(new THREE.MeshBasicMaterial({
          color: '#d7c3ad',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: alpha,
          depthWrite: false,
        })),
      ),
    );
  }
  planet.add(rings);
  root.add(planet);
  return globe;
}

function craterEscarps(T, root, palette, stone, sample, seed) {
  // Broken rims expose alternating beds. Each segment has two staggered
  // rows of shoulders and an undercut seam. The lowest layer sinks into
  // the existing height field, including where the bowl slopes away.
  const positions = [],
    colors = [],
    uvs = [];
  function triangle(a, b, c, shade) {
    const ab = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const ac = new T.Vector3().fromArray(c).sub(new T.Vector3().fromArray(a));
    const normal = ab.cross(ac);
    const dx = Math.abs(normal.x),
      dy = Math.abs(normal.y),
      dz = Math.abs(normal.z);
    const faceUp = dy >= dx && dy >= dz;
    for (const point of [a, b, c]) {
      positions.push(...point);
      const u = faceUp || dz > dx ? point[0] : point[2];
      const v = faceUp ? point[2] : point[1];
      uvs.push(u / 3.3, v / 3.3);
      colors.push(shade * 0.94, shade * 0.97, shade);
    }
  }
  for (const [j, [cx, cz, radius, width, rise, start, arc]] of [
    [11, -26, 11, 2.7, 3.8, 0.34, 1.9],
    [46, -39, 18, 6.8, 7.2, -0.4, 1.55],
    [78, -22, 13, 3.4, 4.4, 1.3, 1.9],
    [-19, -43, 19, 4.5, 6.1, -0.4, 1.9],
    [100, -61, 27, 6.4, 10.6, 0.6, 1.9],
    [21, -76, 27, 6.8, 13.4, 0.2, 1.98],
  ].entries()) {
    const cuts = 30;
    const rings = [];
    for (let n = 0; n <= cuts; n++) {
      const t = n / cuts,
        ang = start + arc * t;
      const fracture = hash(n, j, seed),
        run = radius * (0.91 + 0.14 * noise(n * 0.43, j, seed));
      const taper = Math.min(1, Math.sin(t * Math.PI) * 4);
      const summit = rise * (0.42 + 0.5 * noise(n * 0.21, j, seed) + fracture * 0.2) * taper;
      const cxn = Math.cos(ang),
        czn = Math.sin(ang);
      const section = [];
      for (const [offset, lift] of [
        [-width, -0.23],
        [-0.38 * width, 0.25],
        [-0.26 * width, 0.53],
        [-0.29 * width, 0.59],
        [-0.08 * width, 0.82],
        [0, 1.0],
        [0.57 * width, 0.78],
        [width, -0.16],
      ]) {
        const x = cx + cxn * (run + offset),
          z = cz + czn * (run + offset);
        const base = sample(x, z);
        section.push([x, base + summit * lift - 0.15, z]);
      }
      rings.push(section);
    }
    for (let n = 1; n < rings.length; n++)
      for (let layer = 1; layer < rings[n].length; layer++) {
        const lo = rings[n - 1],
          hi = rings[n];
        const strata = [0, 0.69, 0.79, 0.51, 0.73, 0.68, 0.9, 0.7];
        const shade = strata[layer] * (0.8 + 0.2 * hash(n, layer, seed));
        triangle(lo[layer - 1], hi[layer - 1], lo[layer], shade);
        triangle(lo[layer], hi[layer - 1], hi[layer], shade);
      }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      map: stone,
      color: palette.basalt,
      roughness: 0.9,
      side: T.DoubleSide,
      vertexColors: true,
      normalMap: flatNormals(),
    }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
}

function researchStation(T, root, chapter, sample) {
  // Batch the repeated laboratory fittings. Four materials cover the
  // entire outpost, from the structural lattice to the lit pressure doors.
  const metal = new T.MeshStandardMaterial({ color: '#d8dcdd', roughness: 0.65, metalness: 0.31 });
  const dark = new T.MeshStandardMaterial({ color: '#444d5b', roughness: 0.68, metalness: 0.36 });
  const glass = new T.MeshStandardMaterial({ color: '#336992', roughness: 0.34, metalness: 0.41 });
  const light = new T.MeshBasicMaterial({ color: chapter === 1 ? '#9ce8ff' : '#ffe6ad' });
  const lists = new Map([
    [metal, []],
    [dark, []],
    [glass, []],
    [light, []],
  ]);
  const dummy = new T.Object3D();
  const stationX = [25, 32, 28][chapter],
    stationZ = [-17, -21, -17][chapter];
  function put(g, m, x, y, z, rx = 0, rz = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, 0, rz);
    dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix);
    lists.get(m).push(g);
  }
  function box(x, y, z, w, h, d, m, rx = 0, rz = 0) {
    put(new T.BoxGeometry(w, h, d), m, x, y, z, rx, rz);
  }
  function tube(x, y, z, top, bottom, h, m) {
    put(new T.CylinderGeometry(top, bottom, h, 12), m, x, y, z);
  }
  function dome(x, z, r) {
    const y = sample(x, z);
    tube(x, y + 0.35, z, r * 1.04, r * 1.1, 0.9, dark);
    put(new T.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), metal, x, y + 0.7, z);
    box(x, y + 1, z + r * 0.91, r * 1.0, 1.3, 0.5, dark);
    box(x, y + 1.09, z + r * 0.91 + 0.26, r * 0.8, 0.52, 0.06, light);
    for (let i = 0; i < 5; i++) {
      const angle = (Math.PI * i) / 5;
      const arch = new T.TorusGeometry(r + 0.055, 0.057, 5, 50, Math.PI);
      arch.rotateY(angle);
      put(arch, dark, x, y + 0.72, z);
    }
  }
  function array(x, z) {
    const y = sample(x, z);
    tube(x, y + 1, z, 0.17, 0.27, 2.2, metal);
    box(x, y + 2.55, z, 3.25, 0.17, 2.1, dark, 0.31);
    for (let n = 0; n < 5; n++) {
      for (let m = 0; m < 2; m++) {
        const v = (m - 0.5) * 0.98;
        box(
          x + (n - 2) * 0.62,
          y + 2.68 - v * Math.sin(0.31),
          z + v * Math.cos(0.31),
          0.57,
          0.045,
          0.88,
          glass,
          0.31,
        );
      }
    }
  }
  function dish(x, z, size) {
    const y = sample(x, z);
    tube(x, y + 0.22, z, 1.1, 1.55, 0.65, dark);
    tube(x, y + 1.32, z, 0.32, 0.58, 2.4, metal);
    const profile = [
      new T.Vector2(0.03, 0),
      new T.Vector2(size * 0.44, 0.1 * size),
      new T.Vector2(size * 0.73, 0.25 * size),
      new T.Vector2(size, 0.52 * size),
    ];
    const reflector = new T.LatheGeometry(profile, 32);
    reflector.rotateX(0.53);
    const dishMat = metal;
    dishMat.side = T.DoubleSide;
    put(reflector, dishMat, x, y + 2.55, z);
    box(x, y + 3.45, z + 0.51, 0.1, 2.1, 0.1, dark, 0.53);
    put(new T.SphereGeometry(0.22, 8, 6), light, x, y + 4.33, z + 1.04);
  }
  dome(stationX, stationZ, chapter === 1 ? 2.45 : 1.75);
  if (chapter === 0) {
    dish(stationX + 4.4, stationZ + 1.0, 1.9);
    dish(stationX + 8.1, stationZ - 0.4, 1.1);
  } else if (chapter === 1) {
    dome(stationX + 5.25, stationZ - 0.65, 1.65);
    dish(stationX - 4.8, stationZ + 1, 0.95);
  } else {
    for (let i = 0; i < 4; i++) array(stationX + 3.4 + i * 3.65, stationZ);
  }
  const mastX = stationX - 3,
    mastZ = stationZ + 1,
    base = sample(mastX, mastZ);
  tube(mastX, base + 3.5, mastZ, 0.075, 0.18, 7, metal);
  for (let i = 0; i < 3; i++) box(mastX, base + 4.2 + i * 0.73, mastZ, 1.1 - i * 0.2, 0.09, 0.1, dark);
  put(new T.SphereGeometry(0.17, 10, 6), light, mastX, base + 7.05, mastZ);
  for (const [material, geometries] of lists) {
    if (!geometries.length) {
      material.dispose();
      continue;
    }
    const geo = T.mergeGeometries(geometries);
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    for (const g of geometries) g.dispose();
  }
}

function rangeSun(T, palette, endX) {
  const sun = new T.DirectionalLight(palette.sun, 3.8);
  const mid = (endX + 6) / 2;
  sun.target.position.set(mid, 3, -4);
  sun.position.set(mid - 45, 40, -32);
  sun.castShadow = true;
  const half = Math.max(34, endX * 0.56 + 5);
  Object.assign(sun.shadow.camera, {
    left: -half,
    right: half,
    top: half * 0.72,
    bottom: -half * 0.72,
    near: 1,
    far: 155,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const shadowSize = matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.normalBias = 0.027;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 1.1;
  return sun;
}

export function createLunarWorld(THREE, scene, chapter, endX, { mobile = false } = {}) {
  const index = Math.max(0, Math.min(2, Math.trunc(chapter)));
  const seed = 4171 + index * 777,
    palette = palettes[index];
  const root = new THREE.Group();
  root.name = 'Lunar range';
  const map = texture(THREE, 'lunar-basalt.webp');
  const breccia = texture(THREE, 'lunar-breccia.webp', true, (loaded) => {
    const relief = normalMapFrom(loaded.image, { strength: 2 });
    textures.push(relief);
    root.traverse(({ material }) => {
      if (material?.map === loaded) material.normalMap = relief;
    });
  });
  const detail = texture(THREE, 'lunar-regolith-normal.webp', false);
  const textures = [map, breccia, detail],
    fields = craters(seed, endX);
  // Mesh rows share a Z coordinate. A row outside a crater's rim cannot
  // receive its displacement, so filter the craters once for that row.
  let previousZ, cratersOnRow;
  const sample = (x, z) => {
    if (z !== previousZ) {
      previousZ = z;
      cratersOnRow = fields.filter((pit) => Math.abs(z - pit.z) <= pit.r * 1.35);
    }
    return heightAt(x, z, seed, cratersOnRow);
  };
  const resolution = terrainResolution(mobile);
  root.add(soilMesh(THREE, endX, seed, palette, map, detail, sample, resolution));
  textures.push(boulderField(THREE, root, endX, seed, palette, breccia, sample, resolution));
  craterEscarps(THREE, root, palette, breccia, sample, seed);
  researchStation(THREE, root, index, sample);
  distantHighlands(THREE, root, textures, index);
  const globe = heavens(THREE, root, index, palette, seed, textures);
  const sunlight = rangeSun(THREE, palette, endX);
  root.add(sunlight.target, sunlight, new THREE.HemisphereLight(palette.sky, '#675e65', 0.6));
  scene.add(root);
  return {
    sunlight,
    update(time) {
      globe.rotation.y = time * 0.009;
    },
    dispose() {
      scene.remove(root);
      sunlight.shadow.dispose();
      const materials = new Set();
      root.traverse((obj) => {
        obj.geometry?.dispose();
        if (obj.isInstancedMesh) obj.dispose();
        if (obj.material) materials.add(obj.material);
      });
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
