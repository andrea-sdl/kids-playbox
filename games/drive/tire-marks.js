import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';

// A tiled noise field gives each rut loose margins and gaps where a patch
// of old asphalt shows through the snow. The last row meets the first.
function snowNoise(columns, rows, rand) {
  const values = Float32Array.from({ length: columns * rows }, rand);
  function at(x, y) { return values[(y % rows) * columns + x % columns]; }
  return (u, v) => {
    const x = u * columns, y = v * rows;
    const i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j;
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(at(i, j), at(i + 1, j), fx),
      THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), fx), fy,
    );
  };
}

function packedSnow(ctx, height) {
  const rand = random(273);
  const patches = snowNoise(6, 14, rand), clumps = snowNoise(18, 63, rand);
  const print = ctx.createImageData(96, height);
  const clamp = THREE.MathUtils.clamp;
  for (let y = 0; y < height; y += 1) {
    const v = y / height;
    for (let x = 0; x < 96; x += 1) {
      const u = x / 96, coarse = patches(u, v), fine = clumps(u, v), grit = rand();
      const spread = 0.79 + 0.20 * coarse + 0.10 * fine;
      const center = 2 * u - 1 + (patches(0.5, v) - 0.5) * 0.11;
      const edge = Math.abs(center) / spread;
      const feather = clamp((1 - edge) * 5 + (grit - 0.5) * 0.43, 0, 1);
      // The lugs press dark, staggered blocks into the bed of the rut.
      const phase = (y + Math.abs(center) * 16 + (center > 0 ? 7 : 0) + 4 * fine) % 32;
      const lug = clamp(1 - Math.abs(phase - 15) / 5.2, 0, 1)
        * clamp((0.85 - edge) * 7, 0, 1) * clamp(Math.abs(center) * 12, 0, 1);
      // Only some clumps catch light along the left shoulder.
      const lip = Math.max(0, 1 - Math.abs(center + spread * 0.80) * 8)
        * clamp((fine + coarse - 0.94) * 2.4, 0, 1);
      const shade = 55 + 23 * coarse + 11 * fine + 14 * (grit - 0.5) - 34 * lug + 43 * lip;
      const k = 4 * (y * 96 + x);
      print.data[k] = shade;
      print.data[k + 1] = shade + 10;
      print.data[k + 2] = shade + 15;
      const density = clamp((coarse * 0.59 + fine * 0.41 - 0.18) * 1.65, 0, 1);
      print.data[k + 3] = 255 * feather * (0.08 + 0.55 * density + 0.17 * lug) * (0.70 + grit * 0.30);
    }
  }
  ctx.putImageData(print, 96, 0);
}

function treadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  // Broken shoulder blocks, chevrons and water channels on a soft contact edge.
  const edge = ctx.createLinearGradient(0, 0, 96, 0);
  for (const [t, alpha] of [[0, 0], [0.09, 0.53], [0.22, 0.9], [0.78, 0.9], [0.91, 0.53], [1, 0]]) {
    edge.addColorStop(t, 'rgba(255,255,255,' + alpha + ')');
  }
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 96, canvas.height);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = 'rgba(0,0,0,0.68)';
  ctx.lineWidth = 5;
  for (let y = -24; y <= canvas.height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(42, y + 12);
    ctx.moveTo(54, y + 12);
    ctx.lineTo(96, y);
    ctx.stroke();
  }
  for (const x of [25, 68]) ctx.fillRect(x, 0, 3, canvas.height);
  packedSnow(ctx, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// Store a bounded ribbon for both rear contact patches. Its tread runs in
// meters, so the imprint follows the bend without stretching as speed changes.
export function tireMarks() {
  const capacity = 768;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(capacity * 12), 3);
  const uvs = new THREE.Float32BufferAttribute(new Float32Array(capacity * 8), 2);
  const colors = new THREE.Float32BufferAttribute(new Float32Array(capacity * 16), 4);
  for (const attr of [positions, uvs, colors]) attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('uv', uvs);
  geometry.setAttribute('color', colors);
  const index = [];
  for (let i = 0; i < capacity * 4; i += 4) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, map: treadTexture(), forceSinglePass: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const surfaces = {
    snow: new THREE.Color('#ffffff'), sand: new THREE.Color('#835f48'),
    dust: new THREE.Color('#665046'), smoke: new THREE.Color('#1e2022'),
  };
  let cursor, occupied, last;
  function reset() {
    cursor = occupied = 0;
    last = null;
    geometry.setDrawRange(0, 0);
  }
  reset();
  function draw(wheels, kind, slide, speed) {
    if (speed < 0.3 || (kind === 'smoke' && slide <= 0.18)) {
      last = null;
      return;
    }
    const a = wheels[0], b = wheels[1];
    const span = Math.hypot(a.x - b.x, a.z - b.z);
    const dx = (a.x - b.x) / span, dz = (a.z - b.z) / span;
    const distance = last && Math.hypot(a.x - last.wheels[0].x, a.z - last.wheels[0].z);
    if (last && distance < 0.27) return;
    const next = { wheels, dx, dz, pattern: 0, kind };
    if (last && kind === last.kind && distance < 4) {
      const snow = kind === 'snow';
      next.pattern = last.pattern + distance / (snow ? 4.96 : 4.16);
      const paint = surfaces[kind];
      let alpha = snow ? 0.94 : 0.49;
      if (kind === 'smoke') alpha = Math.min(0.66, slide * 0.75);
      for (let tire = 0; tire < 2; tire += 1) {
        let v = cursor * 4;
        for (const end of [last, next]) {
          const patch = end.wheels[tire];
          const half = patch.width * (snow ? 0.63 : 0.46);
          for (const side of [-1, 1]) {
            positions.setXYZ(v, patch.x + side * half * end.dx, patch.y + (snow ? 0.045 : 0.025), patch.z + side * half * end.dz);
            const column = (snow ? 96 : 0) + (side < 0 ? 0.5 : 95.5);
            uvs.setXY(v, column / 192, end.pattern + tire * 0.37);
            colors.setXYZW(v, paint.r, paint.g, paint.b, alpha);
            v += 1;
          }
        }
        positions.addUpdateRange(cursor * 12, 12);
        uvs.addUpdateRange(cursor * 8, 8);
        colors.addUpdateRange(cursor * 16, 16);
        cursor = (cursor + 1) % capacity;
        occupied = Math.min(capacity, occupied + 1);
      }
      positions.needsUpdate = uvs.needsUpdate = colors.needsUpdate = true;
      geometry.setDrawRange(0, occupied * 6);
      next.pattern %= 1;
    }
    last = next;
  }
  return { mesh, reset, draw };
}
