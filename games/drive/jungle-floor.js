// A living moss layer follows the dry litter terrain.
// A small map follows the actual circuit, including tracks from the editor.
import * as THREE from '../../vendor/three/three.min.js';
import { normalMapFrom } from '../../gfx/surface.js';
import { ROAD_WIDTH } from './world.js';

function growthMap(samples, sites) {
  const box = new THREE.Box2();
  for (const p of samples) box.expandByPoint(new THREE.Vector2(p.x, p.z));
  box.expandByScalar(72);
  const size = box.getSize(new THREE.Vector2());
  const step = Math.max(0.85, size.x / 1024, size.y / 1024);
  const width = Math.ceil(size.x / step),
    height = Math.ceil(size.y / step);
  const data = new Uint8Array(width * height).fill(255);

  function stamp(x, z, radius, value) {
    const x0 = Math.max(0, Math.floor((x - radius - box.min.x) / step));
    const x1 = Math.min(width - 1, Math.ceil((x + radius - box.min.x) / step));
    const z0 = Math.max(0, Math.floor((z - radius - box.min.y) / step));
    const z1 = Math.min(height - 1, Math.ceil((z + radius - box.min.y) / step));
    for (let j = z0; j <= z1; j += 1) {
      const dz = box.min.y + (j + 0.5) * step - z;
      for (let i = x0; i <= x1; i += 1) {
        const k = j * width + i;
        if (!data[k]) continue;
        const dx = box.min.x + (i + 0.5) * step - x;
        data[k] = Math.min(data[k], Math.round(255 * value(dx, dz)));
      }
    }
  }

  for (const p of samples) {
    const dry = ROAD_WIDTH / 2 + 1.15;
    const wet = dry + 3.8 + 1.3 * Math.sin(p.s * 0.079) + 0.65 * Math.cos(p.s * 0.103);
    stamp(p.x, p.z, wet, (dx, dz) => THREE.MathUtils.smoothstep(dx * dx + dz * dz, dry * dry, wet * wet));
  }
  for (const site of sites) {
    const cos = Math.cos(site.turn),
      sin = Math.sin(site.turn);
    stamp(site.x, site.z, 34 * site.scale, (dx, dz) => {
      const side = Math.abs(dx * cos - dz * sin) - 15.4 * site.scale;
      const front = dx * sin + dz * cos;
      const edge = Math.max(side, front - 20 * site.scale, -12.4 * site.scale - front);
      return THREE.MathUtils.smoothstep(edge, 0, 3.6);
    });
  }
  // Three's stock alpha map reads green. Bake wet hollows and exposed
  // litter here so their distribution stays stable as the camera moves.
  const pixels = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j += 1) {
    const z = box.min.y + (j + 0.5) * step;
    for (let i = 0; i < width; i += 1) {
      const x = box.min.x + (i + 0.5) * step;
      const k = j * width + i;
      const hollow = Math.sin(x * 0.23 + z * 0.13 + 1.7 * Math.sin(z * 0.11));
      const moisture = 0.54 + 0.27 * hollow + 0.22 * Math.sin(z * 0.59 - x * 0.32);
      const cover = 0.2 + 0.78 * THREE.MathUtils.smoothstep(moisture, 0.1, 0.71);
      const outer = Math.min(i, j, width - i - 1, height - j - 1) * step;
      pixels[k * 4 + 1] = Math.round(data[k] * cover * THREE.MathUtils.smoothstep(outer, 0, 10));
      pixels[k * 4 + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.channel = 1;
  map.needsUpdate = true;
  return { map, bounds: new THREE.Vector4(box.min.x, box.min.y, 1 / (width * step), 1 / (height * step)) };
}

// The mask maps once across the circuit. Moss and its normal map repeat
// every 1.56 m. Reuse the terrain's triangle heights so both layers meet.
function bankGeometry(base, bounds) {
  const geo = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'uv']) geo.setAttribute(key, base.attributes[key]);
  const pos = base.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) - bounds.x) * bounds.z, (pos.getZ(i) - bounds.y) * bounds.w);
  }
  geo.setAttribute('uv1', uv);
  const indices = [];
  const inside = (i) => uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1;
  for (let i = 0; i < base.index.count; i += 3) {
    const a = base.index.getX(i),
      b = base.index.getX(i + 1),
      c = base.index.getX(i + 2);
    if (inside(a) || inside(b) || inside(c)) indices.push(a, b, c);
  }
  geo.setIndex(indices);
  return geo;
}

function mossTexture(image, repeat, anisotropy) {
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.repeat.setScalar(repeat);
  map.needsUpdate = true;
  return map;
}

export function jungleFloor(terrain, samples, sites, detail, anisotropy) {
  const { map, bounds } = growthMap(samples, sites);
  const repeat = terrain.userData.tiles * 6.4;
  const material = new THREE.MeshStandardMaterial({
    map: mossTexture(detail.image, repeat, anisotropy),
    alphaMap: map,
    color: '#678746',
    roughness: 0.96,
    transparent: true,
    alphaTest: 0.015,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const banks = new THREE.Mesh(bankGeometry(terrain.geometry, bounds), material);
  banks.receiveShadow = true;
  terrain.add(banks);

  return (image) => {
    if (!image) return;
    // The fallback has already been uploaded. A larger photograph needs
    // fresh GPU storage, including a new Source and mip levels.
    const previous = material.map;
    material.map = mossTexture(image, repeat, anisotropy);
    previous.dispose();
    material.color.set('#ffffff');
    const relief = normalMapFrom(image, { strength: 2.1, size: { width: 384, height: 384 } });
    relief.repeat.setScalar(repeat);
    relief.anisotropy = anisotropy;
    relief.wrapS = relief.wrapT = THREE.MirroredRepeatWrapping;
    material.normalMap?.dispose();
    material.normalMap = relief;
    material.normalScale.set(0.65, 0.65);
    material.needsUpdate = true;
  };
}
