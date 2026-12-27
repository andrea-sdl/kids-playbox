// The 3D world: sky, road, scenery and the points to collect, for each of
// the three scenarios. The shapes are built in code. What covers them comes
// from pictures made for the game (art/): photo-like roads and ground,
// building fronts, cut-outs of trees, plants, wrecks and ruins stood
// upright, and a painting of the far skyline or hills all around. A world
// drawn in code shows first, so the game starts at once and still works
// if a picture is missing; the pictures are laid over it as they arrive.
// Surfaces have bumps (normal maps) and wet
// or shiny spots, the sky lights and reflects on everything, and the picture
// is finished like a film: glow, sun shafts, lens flares, speed blur and
// color grading (see gfx/post.js).

import * as THREE from '../../vendor/three/three.min.js';
import { loadCoupe, loadRock } from '../../assets/scenery/models.js';
import { displayBehindWall, nearbyBuildings } from './storefront-culling.js';
import { shopFascia, shopLettering, windowDisplay } from './retail.js';
import { crownTexture, rainforestPlants } from './rainforest.js';
import { jungleMasonry, outsideTemple, templeSites } from './jungle-ruins.js';
import { jungleFloor } from './jungle-floor.js';
import { ruinBuilder } from './wasteland.js';
import { buildMetro } from './metro.js';
import { agaves, cacti } from '../../assets/scenery/succulents.js';
import { abandonedCars, bareTree, palms, plantInstances, snowyOutcrops, talus } from './landscape.js';
import { CIRCUITS, ROAD_WIDTH, sampleTrack, sideMeters, snowiness } from './world.js';
import {
  beamTexture,
  boostTexture,
  checkerTexture,
  facadeFromPicture,
  facadeTextures,
  groundDetail,
  officeGlass,
  oldBrickTexture,
  random,
  roadTextures,
  signTexture,
  softDotTexture,
  strataTexture,
  stripesTexture,
} from './textures.js';
import { tireRoadHeight } from './suspension.js';
import { createEffects } from './effects.js';
import { linkShaders } from '../../gfx/link-shaders.js';
import { createPipeline } from '../../gfx/post.js';
import { frameQuality, pictureRatio } from '../../gfx/frame-quality.js';
import { turnWarnings } from './turn-guide.js';
import { DRIVE_LEVELS, driveDevice, driveFrameClock, driveScenery } from './graphics.js';
import { createSky, skyDirection } from '../../gfx/sky.js';
import { standsStill } from '../../gfx/shading.js';
import { matchTiling, normalMapFrom } from '../../gfx/surface.js';

import { Clearance } from './road-clearance.js';

const HALF = ROAD_WIDTH / 2;

function pickQuality() {
  return driveDevice({
    dpr: window.devicePixelRatio || 1, shortSide: Math.min(window.innerWidth, window.screen.width, window.screen.height),
    coarse: window.matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory,
  });
}

// Sky, light and air for each place, then the lens and the film: glow
// (bloom, threshold), sun shafts (rays, rayFloor), flares, and the color
// grade (saturation, contrast, tint for bright parts, shadowTint for dark
// ones). The wasteland blends from `snow` to `desert` as the car drives on.
// Elevations are in degrees.
const LOOKS = {
  city: {
    top: '#111d45', horizon: '#a85382', bottom: '#21142d', fog: '#403058', fogDensity: 0.0026,
    sunElevation: 3, sunAzimuth: 200, sunColor: '#ffe2bb', sunSize: 0.03, disc: 10, lightElevation: 55,
    sunPower: 1.58, hemiSky: '#c7daf5', hemiGround: '#55354b', hemiPower: 1.14,
    stars: 1, moon: 1, clouds: 0.2, bloom: 0.27, threshold: 1.06, radius: 0.6, exposure: 1.08,
    rays: 0.25, rayFloor: 1.4, flare: 0.2, vignette: 0.23, grain: 0.012, aberration: 0.001,
    saturation: 1.03, contrast: 1.02, tint: '#ffefe6', shadowTint: '#0b102b',
    haze: 0.12, hazeHeight: 90,
  },
  // Late afternoon: low golden light through the mist.
  jungle: {
    top: '#37758e', horizon: '#ffca82', bottom: '#465c39', fog: '#9eae83', fogDensity: 0.00245,
    sunElevation: 13, sunAzimuth: 130, sunColor: '#ffe2b7', sunSize: 0.03, disc: 10, lightElevation: 34,
    sunPower: 2.55, hemiSky: '#c7e4ea', hemiGround: '#51735a', hemiPower: 1.22,
    stars: 0, moon: 0, clouds: 0.46, bloom: 0.24, threshold: 0.95, radius: 0.5, exposure: 1,
    rays: 0.29, rayFloor: 1.8, flare: 0.52, vignette: 0.34, grain: 0.012, aberration: 0.001,
    saturation: 1.12, contrast: 1.06, tint: '#fffdf8', shadowTint: '#050a05',
    haze: 0.32, hazeHeight: 55,
  },
  snow: {
    top: '#60758c', horizon: '#dee4ed', bottom: '#bccbda', fog: '#a6bace', fogDensity: 0.0031,
    sunElevation: 22, sunAzimuth: 160, sunColor: '#eaf0ff', sunSize: 0.03, disc: 6, lightElevation: 40,
    sunPower: 1.5, hemiSky: '#e2e8f3', hemiGround: '#9aa3b2', hemiPower: 1.6,
    stars: 0, moon: 0, clouds: 1, bloom: 0.34, threshold: 1, radius: 0.5, exposure: 1,
    rays: 0.2, rayFloor: 1.6, flare: 0.3, vignette: 0.36, grain: 0.012, aberration: 0.001,
    saturation: 0.96, contrast: 1.06, tint: '#f4f8ff', shadowTint: '#02050c',
    haze: 0.16, hazeHeight: 140,
  },
  desert: {
    top: '#3477a6', horizon: '#ffd299', bottom: '#b2764c', fog: '#dda875', fogDensity: 0.0019,
    sunElevation: 16, sunAzimuth: 230, sunColor: '#ffd29a', sunSize: 0.032, disc: 12, lightElevation: 32,
    sunPower: 3.1, hemiSky: '#ffe2bd', hemiGround: '#a8703a', hemiPower: 1.05,
    stars: 0, moon: 0, clouds: 0.3, bloom: 0.32, threshold: 1.05, radius: 0.55, exposure: 0.9,
    rays: 0.35, rayFloor: 2.2, flare: 0.9, vignette: 0.36, grain: 0.012, aberration: 0.001,
    saturation: 1.12, contrast: 1.08, tint: '#fff1dc', shadowTint: '#0a0402',
    haze: 0.3, hazeHeight: 110,
  },
};

// The pictures each scenario uses (files in art/, without the ending).
const ART = {
  city: {
    pano: 'pano-city', road: 'road-wet', ground: 'ground-city', facades: ['facade-a', 'facade-b'],
    bushes: ['cut-flowerbush'],
  },
  jungle: {
    pano: 'pano-jungle', road: 'road-jungle', ground: 'rainforest-floor', moss: 'rainforest-moss', canopy: 'rainforest-canopy',
    falls: 'cut-waterfall', ruins: ['cut-ruinhead'], masonry: 'temple-stone',
  },
  wasteland: {
    pano: 'pano-snow', panoDesert: 'pano-desert', road: 'road-desert', roadSnow: 'road-snow', ground: 'ground-snow',
    wall: 'tile-ruin', rock: 'tile-redrock',
    towers: ['cut-ruin'], overpasses: ['cut-overpass'],
    spires: ['cut-spire'], pylons: ['cut-pylon'], desertRuins: ['cut-desertruin'],
  },
};

// How high up each painting its horizon is, and how much of its height is
// used: the top is left to the real sky where that has a sun to show.
const PAINTINGS = {
  'pano-city': { horizonAt: 0.12, keep: 1 },
  'pano-jungle': { horizonAt: 0.36, keep: 1 },
  'pano-snow': { horizonAt: 0.2, keep: 0.85 },
  'pano-desert': { horizonAt: 0.14, keep: 0.62 },
};

// Boost pads glow cyan in the neon city, amber elsewhere.
const BOOST_GLOW = { city: '#35e8ff', jungle: '#ffb020', wasteland: '#ffa01e' };

const COURSE_MARKS = {
  city: ['#160f37', '#2ee7fa', '#ff4ab0', '01  /  NIGHT GRID'],
  jungle: ['#152b24', '#ffd060', '#aade8c', '02  /  CANOPY RUN'],
  wasteland: ['#252734', '#ffc080', '#a0d4f4', '03  /  FRONTIER LOOP'],
};

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* ---------- Geometry helpers ---------- */

// A strip that follows the road. Each edge is { side, up }: meters to the
// left of the middle, and meters above the road.
function ribbon(samples, length, first, second, metersPerTile = 16) {
  const count = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  // Flat strips face up whichever edge comes first.
  const flip = second.side < first.side;
  for (let i = 0; i <= count; i += 1) {
    const sample = samples[i % count];
    let distance = sample.s;
    if (i === count) {
      distance = length;
    }
    [first, second].forEach((edge, column) => {
      positions.push(sample.x + sample.nx * edge.side, sample.y + edge.up, sample.z + sample.nz * edge.side);
      uvs.push(column, distance / metersPerTile);
    });
    if (i < count && flip) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    if (i < count && !flip) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Accumulation follows each surface, including the raised concrete curbs.
// Outer shoulders retain more slush than the traveled part of the road.
function snowCover(samples, length) {
  function strip(from, to, up, opacity, u0, u1, tint) {
    const geometry = ribbon(samples, length, { side: from, up }, { side: to, up });
    const color = [];
    const uv = geometry.attributes.uv;
    for (let i = 0; i <= samples.length; i += 1) {
      const alpha = opacity * snowiness(samples[i % samples.length].t);
      color.push(...tint, alpha, ...tint, alpha);
      uv.setX(2 * i, u0);
      uv.setX(2 * i + 1, u1);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    return geometry;
  }
  const ice = [1.13, 1.16, 1.19];
  const slush = [0.83, 0.88, 0.92];
  const sections = [
    strip(HALF, -HALF, 0.065, 0.83, 0, 1, ice),
    strip(HALF + 1.2, HALF, 0.105, 0.94, 0.21, 0.27, slush),
    strip(-HALF, -HALF - 1.2, 0.105, 0.94, 0.73, 0.79, slush),
  ];
  const geometry = THREE.mergeGeometries(sections);
  sections.forEach((section) => section.dispose());
  return geometry;
}

// Many shapes merged into one mesh with per-piece colors: one draw call for
// a whole city block or forest. `shade` darkens undersides a little, a
// cheap stand-in for ambient occlusion.
class Batch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.uvs = [];
    this.indices = [];
  }

  add(geometry, matrix, color, { uv = null, shade = false } = {}) {
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uvs = geometry.attributes.uv;
    const offset = this.positions.length / 3;
    const vector = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const tint = new THREE.Color(color);
    for (let i = 0; i < position.count; i += 1) {
      vector.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.positions.push(vector.x, vector.y, vector.z);
      vector.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      this.normals.push(vector.x, vector.y, vector.z);
      let light = 1;
      if (shade) {
        light = 0.62 + 0.38 * (vector.y * 0.5 + 0.5);
      }
      this.colors.push(tint.r * light, tint.g * light, tint.b * light);
      if (uvs && uv) {
        const mapped = uv(i, uvs.getX(i), uvs.getY(i));
        this.uvs.push(mapped[0], mapped[1]);
      } else if (uvs) {
        this.uvs.push(uvs.getX(i), uvs.getY(i));
      } else {
        this.uvs.push(0, 0);
      }
    }
    if (geometry.index) {
      for (let i = 0; i < geometry.index.count; i += 1) {
        this.indices.push(geometry.index.getX(i) + offset);
      }
    } else {
      for (let i = 0; i < position.count; i += 1) {
        this.indices.push(i + offset);
      }
    }
  }

  get empty() {
    return this.positions.length === 0;
  }

  mesh(material, { cast = false, receive = true } = {}) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

// Group scenery by location so both the camera and the shadow box can
// discard a whole district before submitting its geometry.
const CHUNK = 160;

export class ChunkedBatch {
  constructor(multiDraw) {
    this.multiDraw = multiDraw;
    this.chunks = new Map();
  }

  add(geometry, matrix, color, options) {
    const x = Math.floor(matrix.elements[12] / CHUNK);
    const z = Math.floor(matrix.elements[14] / CHUNK);
    const key = `${x},${z}`;
    if (!this.chunks.has(key)) {
      this.chunks.set(key, new Batch());
    }
    this.chunks.get(key).add(geometry, matrix, color, options);
  }

  display(wall, separate) {
    if (!this.multiDraw && !separate) return this;
    const batch = new Batch();
    batch.wall = wall;
    this.chunks.set(wall, batch);
    return batch;
  }

  mesh(material, options = {}) {
    const parts = Array.from(this.chunks.values(), (batch) => {
      const part = batch.mesh(material, options);
      part.userData.shopDisplay = Boolean(batch.wall);
      if (batch.wall && this.multiDraw) part.userData.hiddenByWall = displayBehindWall(batch.wall, batch.positions);
      return part;
    });
    // The parts have their own copy of every vertex. This batch stays
    // reachable for as long as the world does (through the shader patch below
    // and the city's lamps), so let go of the arrays. It is meshed only once.
    this.chunks.clear();
    // Keep independently sorted glass and lamps. Opaque districts can share
    // one material binding while Three culls each one for camera and shadows.
    if (!this.multiDraw || material.transparent || parts.length < 2) {
      const group = new THREE.Group();
      for (const part of parts) {
        part.userData.sceneryChunk = !options.keepAtDistance;
        group.add(part);
      }
      return group;
    }
    let vertices = 0, indices = 0;
    for (const { geometry } of parts) {
      vertices += geometry.attributes.position.count;
      indices += geometry.index.count;
    }
    const mesh = new THREE.BatchedMesh(parts.length, vertices, indices, material);
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    const shopDisplays = new Set();
    for (const { geometry, userData } of parts) {
      const id = mesh.addInstance(mesh.addGeometry(geometry));
      if (userData.shopDisplay) shopDisplays.add(id);
      geometry.dispose();
    }
    // Batch.add already baked each district's transform into its vertices.
    // Avoid reading four identity matrix texels for every vertex.
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <batching_vertex>', 'mat4 batchingMatrix = mat4(1.0);');
    };
    mesh.userData.sceneryDistricts = !options.keepAtDistance;
    if (shopDisplays.size) mesh.userData.shopDisplays = shopDisplays;
    const behindWall = parts.map((part) => part.userData.hiddenByWall);
    if (behindWall.some(Boolean)) {
      // Three has already discarded districts outside this camera or shadow
      // frustum. Test just the surviving display windows before submission.
      mesh.setCustomSort((list, camera) => {
        let visible = 0;
        for (const item of list) {
          if (!behindWall[item.index]?.(camera)) list[visible++] = item;
        }
        list.length = visible;
        list.sort((a, b) => a.z - b.z);
      });
    }
    mesh.computeBoundingSphere();
    return mesh;
  }
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
UNIT_BOX.translate(0, 0.5, 0);

function place(x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, tiltX = 0, tiltZ = 0) {
  const matrix = new THREE.Matrix4();
  matrix.compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')),
    new THREE.Vector3(sx, sy, sz),
  );
  return matrix;
}

// Box UVs in meters for a facade texture of 8 × 8 windows every `tile`
// meters; roofs and floors use the plain corner. `shift` picks a different
// part of the texture, so neighbors don't look alike.
// Procedural signage is always available, including offline. Both faces
// use the same small texture; the main world keeps its ordinary lighting.
function gantryArt(ink, trim, accent, name) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 512, 64);
  ctx.strokeStyle = trim;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 504, 56);
  ctx.fillStyle = accent;
  for (const x of [26, 458]) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = row % 2; col < 4; col += 2) ctx.fillRect(x + col * 7, 22 + row * 7, 7, 7);
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e8';
  ctx.font = '900 italic 25px system-ui, sans-serif';
  ctx.fillText(name, 256, 32, 355);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function facadeUv(width, height, depth, tile, shift) {
  return (i, u, v) => {
    const face = Math.floor(i / 4);
    if (face === 2 || face === 3) {
      return [0.004, 0.004];
    }
    let across = width;
    if (face === 0 || face === 1) {
      across = depth;
    }
    return [shift + (u * across) / tile, (v * height) / tile];
  };
}

/* ---------- Where scenery can go ---------- */

// Spots on both sides of the road, every `step` meters, `from`–`to`
// meters beyond the edge. Spots that would sit on another part of the
// road are skipped.
function roadsideSpots(samples, clearance, rand, { step, from, to, radius, sides = [1, -1] }) {
  const spots = [];
  // Very long built tracks get their scenery spread out, so they stay quick.
  const spread = Math.max(1, samples[samples.length - 1].s / 2600);
  const stride = Math.max(1, Math.round((step * spread) / 2));
  for (let i = 0; i < samples.length; i += stride) {
    sides.forEach((side) => {
      const sampleIndex = (i + Math.floor(rand() * stride)) % samples.length;
      const sample = samples[sampleIndex];
      const away = HALF + from + rand() * (to - from) + radius;
      const x = sample.x + sample.nx * side * away;
      const z = sample.z + sample.nz * side * away;
      if (clearance.isClear(x, z, radius)) {
        spots.push({ x, z, sample, sampleIndex, side, yaw: Math.atan2(sample.dx, sample.dz) });
      }
    });
  }
  return spots;
}

// Bright colors for glowing things: above 1, so they bloom.
function glowColor(hex, strength) {
  return new THREE.Color(hex).multiplyScalar(strength);
}

/* ---------- Scenery for each scenario ---------- */

export function addPlanter(spot, poles, neon, color) {
  const y = spot.sample.y;
  poles.add(UNIT_BOX, place(spot.x, y - 0.3, spot.z, spot.yaw, 2.2, 1, 2.2), '#3b3948', { shade: true });
  // A little below the top: at the same height the two would flicker.
  neon.add(UNIT_BOX, place(spot.x, y + 0.58, spot.z, spot.yaw, 2.3, 0.08, 2.3), glowColor(color, 1.6));
}

function buildCity(group, samples, clearance, groundY, quality, dot, beamMap) {
  const rand = random(101);
  const facade = facadeTextures('city');
  const buildings = new ChunkedBatch(quality.multiDraw);
  const solidBuildings = [], shopWalls = [];
  // The tall towers further back are their own batch, so they can wear a
  // different front.
  const towers = new ChunkedBatch(quality.multiDraw);
  const roofs = new ChunkedBatch(quality.multiDraw);
  const neon = new ChunkedBatch(quality.multiDraw);
  const signs = new ChunkedBatch(quality.multiDraw);
  const signShape = new THREE.PlaneGeometry(1, 1);
  const tints = ['#c9c4e8', '#b8c4ea', '#d8c6d8', '#c2b8dc', '#aebde0', '#d4d0e6'];
  const neonColors = ['#ff3fa4', '#35f2ff', '#a45bff', '#ffd23f', '#39ff88'];
  const poles = new ChunkedBatch(quality.multiDraw);
  const bulbs = new ChunkedBatch(quality.multiDraw);
  const metro = buildMetro({ group, samples, clearance, groundY, poles, bulbs, Batch, box: UNIT_BOX, place });
  const shopGlass = new ChunkedBatch(quality.multiDraw);
  const fascias = new ChunkedBatch(quality.multiDraw);
  const offices = new ChunkedBatch(quality.multiDraw);
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 36);
  drum.translate(0, 0.5, 0);
  function streetFront(spot, width, depth, y, height, index) {
    const { dx, dz, nx, nz } = spot.sample;
    function frame(out, up, along, thick, tall, wide) {
      const face = (width / 2 + out) * spot.side;
      return place(spot.x - nx * face + dx * along, y + up,
        spot.z - nz * face + dz * along, spot.yaw, thick, tall, wide);
    }
    function panel(batch, out, up, along, thick, tall, wide, color) {
      batch.add(UNIT_BOX, frame(out, up, along, thick, tall, wide), color);
    }
    const wall = { x: spot.x - nx * spot.side * width / 2, y, z: spot.z - nz * spot.side * width / 2,
      nx: -nx * spot.side, nz: -nz * spot.side, dx, dz, width, depth, height };
    shopWalls.push(wall);
    const fixtures = roofs.display(wall, quality.name === 'low');
    const merchandise = neon.display(wall, quality.name === 'low');
    const bays = Math.max(2, Math.floor(depth / 3.8));
    const span = (depth - 1) / bays;
    const stone = ['#92989b', '#a69d91', '#857e78'][index % 3];
    panel(roofs, 0.85, 0.25, 0, 2.7, 0.36, depth + 0.6, stone);
    panel(roofs, 0.78, 4.38, 0, 2.42, 0.34, depth + 0.32, stone);
    const kind = index % 3;
    const signWidth = Math.min(depth - 1, 9.8);
    panel(roofs, 1.78, 4.27, 0, 0.20, 1.07, signWidth + 0.12, '#525953');
    const signDistance = spot.side * (width / 2 + 1.90);
    shopFascia(fascias, signShape, place(spot.x - nx * signDistance, y + 4.80, spot.z - nz * signDistance,
      Math.atan2(-nx * spot.side, -nz * spot.side), signWidth, 0.94, 1), kind);
    for (let bay = 0; bay < bays; bay += 1) {
      const along = (bay + 0.5 - bays / 2) * span;
      const entry = bay === Math.floor(bays / 2);
      const light = ['#958878', '#a98b68', '#879591'][kind];
      panel(neon, 0.13, 0.64, along, 0.16, 3.55, span - 0.12, entry ? '#485355' : light);
      if (entry) {
        for (const side of [-1, 1]) {
          panel(roofs, 0.93, 0.65, along + side * 0.68, 0.14, 2.75, 0.10, '#777d77');
          panel(roofs, 0.96, 1.60, along + side * 0.10, 0.14, 0.39, 0.038, '#b1b8ae');
        }
        panel(roofs, 0.93, 3.30, along, 0.14, 0.10, 1.45, '#777d77');
        panel(shopGlass, 0.92, 0.65, along, 0.035, 2.65, 1.33, '#8caaa2');
      } else {
        windowDisplay(kind, span, along, frame, fixtures, merchandise, UNIT_BOX);
        panel(shopGlass, 1.20, 0.63, along, 0.04, 3.7, span - 0.12, '#a2b3af');
      }
      panel(roofs, 1.22, 3.25, along, 0.13, 0.10, span, '#343839');
      panel(roofs, 1.22, 0.66, along, 0.12, 3.66, 0.075, '#353d40');
      panel(roofs, 1.37, 0.57, along - span / 2, 0.36, 3.88, 0.39, stone);
      panel(neon, 1.32, 4.32, along, 0.16, 0.04, span * 0.61, glowColor('#ffe6b7', 1.45));
    }
    const floors = Math.floor(height / 4.1);
    if (index % 4 === 1) {
      // Projecting balconies cast real shadows onto the floors below.
      for (let floor = 2; floor < floors; floor += 1) {
        const level = floor * 4.1;
        const span = depth * 0.62;
        const along = (floor % 2 - 0.5) * depth * 0.22;
        panel(roofs, 0.96, level, along, 2.15, 0.27, span, stone);
        panel(shopGlass, 1.99, level + 0.27, along, 0.07, 0.96, span, '#859a9a');
        panel(roofs, 1.99, level + 1.23, along, 0.09, 0.085, span, '#687879');
        for (const edge of [-1, 1]) {
          panel(roofs, 1.94, level + 0.27, along + edge * span * 0.49, 0.08, 0.99, 0.08, '#55646a');
          panel(shopGlass, 0.99, level + 0.27, along + edge * span / 2, 1.98, 0.96, 0.07, '#8a9e9e');
        }
      }
      return;
    }
    for (let floor = 2; floor < floors; floor += 3) {
      panel(roofs, 0.12, floor * 4.1, 0, 0.43, 0.22, depth, stone);
    }
  }
  let frontIndex = 0;
  const addBuilding = (batch, spot, width, depth, height, withSign) => {
    // Leave room for the platform and lift on the railway side of the street.
    if (spot.side < 0 && metro?.terminals.some((stop) => {
      const x = stop.x - spot.x, z = stop.z - spot.z;
      const along = x * spot.sample.dx + z * spot.sample.dz;
      const across = x * spot.sample.nx + z * spot.sample.nz;
      return Math.abs(along) < depth / 2 + 24 && Math.abs(across) < width / 2 + 7.2;
    })) return;
    const y = groundY(spot.x, spot.z) - 0.5;
    const shift = Math.floor(rand() * 8) / 8;
    const tint = tints[Math.floor(rand() * tints.length)];
    if (withSign && frontIndex % 4 === 1) batch = towers;
    const tile = batch === towers ? 27 : 36;
    const curved = withSign && frontIndex % 4 === 2;
    let podium = height;
    if (curved) podium = 5.2;
    batch.add(UNIT_BOX, place(spot.x, y, spot.z, spot.yaw, width, podium, depth), tint, { uv: facadeUv(width, podium, depth, tile, shift) });
    solidBuildings.push({x: spot.x, z: spot.z, base: y + 0.02, top: y + podium - 0.02,
      radius: Math.min(width, depth) / 2 - 0.02, extent: Math.hypot(width, depth) / 2});
    if (withSign) streetFront(spot, width, depth, y, podium, frontIndex++);
    if (curved) {
      const levels = Math.max(4, Math.floor((height - podium) / 3.65));
      const perimeter = Math.PI * (width + depth) / 2;
      const repeats = Math.max(1, Math.round(perimeter / 26));
      const wall = place(spot.x, y + podium, spot.z, spot.yaw, width, levels * 3.65, depth);
      offices.add(drum, wall, '#d0dde2', { uv: (i, u, v) => [u * repeats + shift, v * levels / 8] });
      for (let level = 0; level <= levels; level += 1) {
        const floorY = y + podium + level * 3.65;
        roofs.add(drum, place(spot.x, floorY, spot.z, spot.yaw, width + 0.21, 0.16, depth + 0.21), '#68737a');
      }
      const parapetY = y + podium + levels * 3.65;
      roofs.add(drum, place(spot.x, parapetY, spot.z, spot.yaw, width + 0.30, 0.66, depth + 0.30), '#626972');
      roofs.add(drum, place(spot.x, parapetY + 0.66, spot.z, spot.yaw, width * 0.68, 2.55, depth * 0.59), '#47545a');
      return;
    }
    // Tall towers step in near the top.
    let top = y + height;
    let topWidth = width;
    let topDepth = depth;
    if (height > 40 && rand() < 0.6) {
      const more = height * (0.18 + rand() * 0.2);
      topWidth = width * 0.66;
      topDepth = depth * 0.66;
      batch.add(UNIT_BOX, place(spot.x, top, spot.z, spot.yaw, topWidth, more, topDepth), tint, { uv: facadeUv(topWidth, more, topDepth, tile, shift) });
      // A glowing band where the tower steps in.
      neon.add(UNIT_BOX, place(spot.x, top - 0.1, spot.z, spot.yaw, topWidth + 0.5, 0.35, topDepth + 0.5), glowColor(neonColors[Math.floor(rand() * neonColors.length)], 2.2));
      top += more;
    }
    // Rooftop machinery and the odd antenna with a red light.
    for (let i = 0; i < 3; i += 1) {
      roofs.add(UNIT_BOX, place(spot.x + (rand() - 0.5) * topWidth * 0.6, top, spot.z + (rand() - 0.5) * topDepth * 0.6, spot.yaw, 2 + rand() * 3, 1 + rand() * 2, 2 + rand() * 3), '#4a4858', { shade: true });
    }
    if (rand() < 0.35) {
      const mast = 8 + rand() * 8;
      roofs.add(UNIT_BOX, place(spot.x, top, spot.z, spot.yaw, 0.3, mast, 0.3), '#3a3846');
      neon.add(UNIT_BOX, place(spot.x, top + mast, spot.z, spot.yaw, 0.7, 0.7, 0.7), glowColor('#ff2a3a', 5));
    }
    if (!withSign || rand() < 0.4) {
      return;
    }
    const front = width / 2 + 0.25;
    // A billboard with a neon picture, facing the road.
    if (rand() < 0.45) {
      const wide = Math.min(depth - 2, 9 + rand() * 5);
      const tall = wide / 2;
      const cell = Math.floor(rand() * 8);
      signs.add(signShape, place(
        spot.x - spot.sample.nx * spot.side * (front + 0.1),
        y + 7 + tall / 2 + rand() * Math.max(1, Math.min(22, height - tall - 12)),
        spot.z - spot.sample.nz * spot.side * (front + 0.1),
        Math.atan2(-spot.side * spot.sample.nx, -spot.side * spot.sample.nz), wide, tall, 1,
      ), glowColor('#ffffff', 2.4), { uv: (i, u, v) => [((cell % 4) + u) / 4, (Math.floor(cell / 4) + v) / 2] });
      return;
    }
    // Or a glowing strip.
    const signHeight = 2 + rand() * 4;
    neon.add(UNIT_BOX, place(
      spot.x - spot.sample.nx * spot.side * front,
      y + 5 + rand() * Math.max(1, height - signHeight - 8),
      spot.z - spot.sample.nz * spot.side * front,
      spot.yaw, 0.4, signHeight, Math.min(depth - 2, 6 + rand() * 6),
    ), glowColor(neonColors[Math.floor(rand() * neonColors.length)], 3));
  };
  roadsideSpots(samples, clearance, rand, { step: 26, from: 6, to: 14, radius: 12 }).forEach((spot) => {
    addBuilding(buildings, spot, 14 + rand() * 12, 14 + rand() * 14, 18 + rand() * 50, true);
  });
  roadsideSpots(samples, clearance, rand, { step: 34, from: 40, to: 80, radius: 16 }).forEach((spot) => {
    addBuilding(towers, spot, 18 + rand() * 14, 18 + rand() * 14, 50 + rand() * 80, false);
  });
  if (quality.multiDraw) nearbyBuildings(shopWalls, solidBuildings);
  const fronts = [buildings, towers].map((batch) => {
    const material = new THREE.MeshStandardMaterial({
      map: facade.map,
      emissiveMap: facade.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 1.25,
      normalMap: facade.normalMap,
      roughnessMap: facade.finishMap,
      metalnessMap: facade.finishMap,
      roughness: 1,
      metalness: 1,
      envMapIntensity: 1.4,
      vertexColors: true,
    });
    group.add(batch.mesh(material, { cast: quality.sceneryShadows }));
    return material;
  });
  drum.dispose();
  group.add(offices.mesh(new THREE.MeshPhysicalMaterial({
    ...officeGlass(), emissive: 0xffffff, emissiveIntensity: 0.78,
    metalness: 0.50, roughness: 0.23, clearcoat: 0.8, vertexColors: true,
  }), { cast: quality.sceneryShadows }));
  group.add(shopGlass.mesh(new THREE.MeshPhysicalMaterial({
    vertexColors: true, transparent: true, opacity: 0.27, depthWrite: false, metalness: 0.28, roughness: 0.12, clearcoat: 0.9,
  })));
  group.add(roofs.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { cast: quality.sceneryShadows }));
  group.add(signs.mesh(new THREE.MeshBasicMaterial({ map: signTexture(), vertexColors: true })));
  group.add(fascias.mesh(new THREE.MeshBasicMaterial({ map: shopLettering() })));

  // Street lights, each with a cone of light in the haze and a warm pool
  // of light on the road.
  const pools = new ChunkedBatch(quality.multiDraw);
  const lampRows = [[], []];
  const cones = new ChunkedBatch(quality.multiDraw);
  // Narrow at the lamp, wide at the road. Turned over so the bright end
  // of the beam picture is at the lamp.
  const cone = new THREE.CylinderGeometry(4.6, 0.35, 8.4, 14, 1, true);
  cone.rotateX(Math.PI);
  cone.translate(0, -4.2, 0);
  const laneLight = ['#d3e6ff', '#ffd69a'];
  // Drape one feathered patch per lamp onto actual road samples. Leave the
  // older floating cones desktop-only; this mobile-friendly approximation
  // stays aligned to both the bulb and the physical slope.
  const poolShape = new THREE.PlaneGeometry(10.2, 15, 2, 5);
  poolShape.rotateX(-Math.PI / 2);
  const local = new THREE.Vector3();
  roadsideSpots(samples, clearance, rand, { step: 34, from: 1.6, to: 1.6, radius: 0.3 }).forEach((spot) => {
    const { sample, side, sampleIndex, yaw } = spot;
    const y = sample.y;
    const row = side === 1 ? 0 : 1;
    const color = laneLight[row];
    poles.add(UNIT_BOX, place(spot.x, y, spot.z, yaw, 0.3, 9, 0.3), '#2e2d3a');
    const armX = spot.x - sample.nx * side * 1.6;
    const armZ = spot.z - sample.nz * side * 1.6;
    poles.add(UNIT_BOX, place((spot.x + armX) / 2, y + 8.8, (spot.z + armZ) / 2, yaw + Math.PI / 2, 0.2, 0.2, 3.2), '#2e2d3a');
    bulbs.add(UNIT_BOX, place(armX, y + 8.5, armZ, yaw, 0.9, 0.2, 0.5), glowColor(color, 6));
    lampRows[row].push(new THREE.Vector3(armX, y + 8.5, armZ));
    const poolX = sample.x + sample.nx * side * (HALF - 5);
    const poolZ = sample.z + sample.nz * side * (HALF - 5);
    const patch = poolShape.clone();
    const positions = patch.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex += 1) {
      local.fromBufferAttribute(positions, vertex);
      const x = poolX + sample.nx * local.x + sample.dx * local.z;
      const z = poolZ + sample.nz * local.x + sample.dz * local.z;
      const hint = (sampleIndex + Math.round(local.z / 2) + samples.length) % samples.length;
      positions.setY(vertex, tireRoadHeight(samples, hint, x, z) - y + 0.014);
    }
    pools.add(patch, place(poolX, y, poolZ, yaw), color);
    patch.dispose();
    if (quality.name === 'high') cones.add(cone, place(armX, y + 8.4, armZ, yaw), color);
  });
  poolShape.dispose();
  cone.dispose();

  // Planters along the road, for palms and flowering bushes.
  const planters = [];
  const extra = random(151);
  roadsideSpots(samples, clearance, extra, { step: 46, from: 3.4, to: 3.4, radius: 0.6 }).forEach((spot) => {
    addPlanter(spot, poles, neon, neonColors[Math.floor(extra() * 2)]);
    planters.push({ x: spot.x, y: spot.sample.y + 0.6, z: spot.z });
  });

  // Neon gateways over the road, every few hundred meters.
  const total = samples[samples.length - 1].s;
  const gates = Math.max(2, Math.round(total / 260));
  for (let i = 0; i < gates; i += 1) {
    const sample = samples[Math.floor(((i + 0.5) / gates) * samples.length)];
    const yaw = Math.atan2(sample.dx, sample.dz);
    const color = neonColors[i % neonColors.length];
    [-1, 1].forEach((side) => {
      const x = sample.x + sample.nx * side * (HALF + 2.4);
      const z = sample.z + sample.nz * side * (HALF + 2.4);
      poles.add(UNIT_BOX, place(x, sample.y - 0.5, z, yaw, 0.7, 11.5, 0.7), '#25242e');
      neon.add(UNIT_BOX, place(x - sample.nx * side * 0.42, sample.y + 0.6, z - sample.nz * side * 0.42, yaw, 0.14, 9.6, 0.14), glowColor(color, 3));
    });
    poles.add(UNIT_BOX, place(sample.x, sample.y + 10.6, sample.z, yaw + Math.PI / 2, 0.8, 0.9, ROAD_WIDTH + 5.6), '#25242e');
    neon.add(UNIT_BOX, place(sample.x, sample.y + 10.3, sample.z, yaw + Math.PI / 2, 0.2, 0.2, ROAD_WIDTH + 3.6), glowColor(color, 3.4));
    // A hologram of rings floating over every other gateway.
    if (i % 2 === 0) {
      [[7, 0.22, 0.2], [4.6, 0.16, -0.5]].forEach(([radius, thick, lean], k) => {
        const ring = new THREE.TorusGeometry(radius, thick, 8, 44);
        neon.add(ring, place(sample.x, sample.y + 21, sample.z, yaw + lean, 1, 1, 1, 0.5 * (k ? -1 : 1)), glowColor(k ? '#ff3fa4' : '#35f2ff', 1.5));
        ring.dispose();
      });
    }
  }
  group.add(neon.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
  if (quality.name === 'high') {
    const coneMesh = cones.mesh(new THREE.MeshBasicMaterial({
      map: beamMap, vertexColors: true, forceSinglePass: true, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }), { receive: false });
    coneMesh.renderOrder = 3;
    group.add(coneMesh);
  }
  group.add(poles.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 })));
  group.add(bulbs.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
  const poolMesh = pools.mesh(new THREE.MeshBasicMaterial({
    map: dot, vertexColors: true, transparent: true, opacity: 0.29, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  poolMesh.renderOrder = 1;
  group.add(poolMesh);
  // Only the closest lamp on each side needs to illuminate the car.
  // Fade it at the midpoint where the next physical fixture takes over.
  // The shader sees the same two lights. Only search nearby physical
  // fixtures, rebuilding that short candidate list when crossing a grid cell.
  const lampCell = 36; // 29 m light range + 6 m transition margin.
  const streetlights = lampRows.map((locations, side) => {
    const light = new THREE.PointLight(laneLight[side], 0, 29, 2);
    group.add(light);
    const grid = new Map();
    for (const point of locations) {
      const row = Math.floor(point.z / lampCell);
      const column = Math.floor(point.x / lampCell);
      const key = `${column},${row}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(point);
    }
    return { grid, nearby: [], light };
  });
  let lampX = NaN;
  let lampZ = NaN;
  function lightStreet(x, z) {
    const i = Math.floor(x / lampCell);
    const j = Math.floor(z / lampCell);
    const changed = i !== lampX || j !== lampZ;
    lampX = i;
    lampZ = j;
    for (const { grid, nearby, light } of streetlights) {
      if (changed) {
        nearby.length = 0;
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const cell = grid.get(`${i + dx},${j + dz}`);
            if (cell) nearby.push(...cell);
          }
        }
      }
      let nearest = null, first = Infinity, second = Infinity;
      for (const point of nearby) {
        const distance = (x - point.x) ** 2 + (z - point.z) ** 2;
        if (distance < first) {
          second = first;
          first = distance;
          nearest = point;
        } else if (distance < second) {
          second = distance;
        }
      }
      if (!nearest || first > light.distance ** 2) {
        light.intensity = 0;
        continue;
      }
      light.position.copy(nearest);
      const margin = Math.sqrt(second) - Math.sqrt(first);
      // Small overlap is less like flickering at every fixture boundary.
      // Tone still fades naturally over distance via the light's falloff.
      light.intensity = 340 * (0.18 + 0.82 * THREE.MathUtils.smoothstep(margin, 0, 6));
    }
  }
  return { fronts, planters, lightStreet, metro };
}

// The road banks use triangles about 14 m wide. Root the shortest plants
// on those triangles even where the continuous hillside bends between them.
function groundSampler(geometry) {
  const pos = geometry.attributes.position;
  const segments = geometry.parameters.widthSegments;
  const stride = segments + 1;
  const left = pos.getX(0), top = pos.getZ(0);
  const cell = geometry.parameters.width / segments;
  return (x, z) => {
    const u = THREE.MathUtils.clamp((x - left) / cell, 0, segments - 1e-6);
    const v = THREE.MathUtils.clamp((z - top) / cell, 0, segments - 1e-6);
    const col = Math.floor(u), row = Math.floor(v);
    const a = row * stride + col;
    const dx = u - col, dz = v - row;
    const b = pos.getY(a + stride), d = pos.getY(a + 1);
    if (dx + dz > 1) return b * (1 - dx) + d * (1 - dz) + pos.getY(a + stride + 1) * (dx + dz - 1);
    return pos.getY(a) * (1 - dx - dz) + b * dz + d * dx;
  };
}

// A stand has an emergent tree, a taller overstory and low crowns that
// close the sunlit gaps. Clearings between stands still expose the temples.
function jungleStands(samples, clearance, groundY, forestSpot) {
  const rand = random(293);
  const mid = roadsideSpots(samples, clearance, rand, { step: 29, from: 22, to: 62, radius: 8 });
  const outer = roadsideSpots(samples, clearance, rand, { step: 42, from: 64, to: 123, radius: 10 });
  const trees = [];
  const occupied = new Map();
  for (const stand of [...mid, ...outer]) {
    const turn = rand() * Math.PI * 2;
    const count = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i += 1) {
      const a = turn + i * 2.4 + rand() * 0.38;
      const r = i ? 5 + Math.sqrt(i / count) * 11 : 0;
      const x = stand.x + r * Math.cos(a), z = stand.z + r * Math.sin(a);
      if (!clearance.isClear(x, z, 13) || !forestSpot({ x, z })) continue;
      const gx = Math.floor(x / 6), gz = Math.floor(z / 6);
      let crowded = false;
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const neighbor = occupied.get((gx + dx) + ',' + (gz + dz));
          if (neighbor && (x - neighbor.x) ** 2 + (z - neighbor.z) ** 2 < 38) crowded = true;
        }
      }
      if (crowded) continue;
      const canopyHeight = i % 3 === 0 ? 21 + rand() * 10 : 9 + rand() * 12;
      const tree = { x, z, y: groundY(x, z) - 0.12, canopyHeight, crownSpan: 1.05 + rand() * 0.33 };
      occupied.set(gx + ',' + gz, tree);
      trees.push(tree);
    }
  }
  return trees;
}

function buildJungle(group, samples, clearance, groundY, quality, wind, plantGround = groundY) {
  const rand = random(202);
  const sites = templeSites(samples, clearance, groundY);
  const low = quality.name === 'low';
  // Keep the entry stairs visible through the gaps between trunks on
  // approach. Smaller understory can still grow beside the forecourt.
  const sightlines = sites.map((site) => {
    const { sample } = clearance.nearest(site.x, site.z);
    const x = sample.x - sample.dx * 58, z = sample.z - sample.dz * 58;
    return { x, z, dx: site.x - x, dz: site.z - z };
  });
  const forestSpot = (spot) => outsideTemple(sites, spot.x, spot.z, 3) && sightlines.every((line) => {
    const px = spot.x - line.x, pz = spot.z - line.z;
    const t = (px * line.dx + pz * line.dz) / (line.dx ** 2 + line.dz ** 2);
    return t < 0.1 || t > 1 || (px - t * line.dx) ** 2 + (pz - t * line.dz) ** 2 > 5.2 ** 2;
  });
  const grounded = (spot) => ({ x: spot.x, z: spot.z, y: plantGround(spot.x, spot.z) - 0.12 });
  const near = roadsideSpots(samples, clearance, rand, { step: 9, from: 2, to: 30, radius: 3 })
    .filter(forestSpot).map(grounded);
  const far = jungleStands(samples, clearance, plantGround, forestSpot);
  const edge = [];
  const rock = new THREE.DodecahedronGeometry(1, 1);
  const rocks = new ChunkedBatch(quality.multiDraw);
  roadsideSpots(samples, clearance, rand, { step: 4, from: 0.4, to: 6, radius: 1.5 }).forEach((spot) => {
    if (!outsideTemple(sites, spot.x, spot.z)) return;
    const y = plantGround(spot.x, spot.z) - 0.055;
    if (rand() < 0.12) {
      const size = 0.7 + rand() * 0.9;
      rocks.add(rock, place(spot.x, y - 0.3, spot.z, rand() * 6, size * 1.4, size, size * 1.2), '#7d8572', { shade: true });
    } else {
      edge.push({ x: spot.x, y, z: spot.z });
      if (rand() < 0.39) {
        const a = rand() * Math.PI * 2;
        const x = spot.x + Math.cos(a) * 2.1, z = spot.z + Math.sin(a) * 2.1;
        if (clearance.isClear(x, z, 1.65) && outsideTemple(sites, x, z)) {
          edge.push({ x, y: plantGround(x, z) - 0.055, z });
        }
      }
    }
  });
  rock.dispose();
  group.add(rocks.mesh(new THREE.MeshStandardMaterial({ roughness: 0.89, vertexColors: true }), { cast: quality.sceneryShadows }));
  // Shorter figs and shade plants fill the space below the taller forest.
  // Palms occupy the open gaps between groups of figs.
  near.forEach((spot, i) => {
    if (i % 3 !== 0) far.push({ ...spot, canopyHeight: 8.5 + 2.5 * Math.sin(spot.x + spot.z) });
    for (let j = 0; j < 3; j++) {
      const turn = rand() * Math.PI * 2;
      const r = 2.6 + rand() * 4.4;
      const x = spot.x + r * Math.cos(turn), z = spot.z + r * Math.sin(turn);
      if (clearance.isClear(x, z, 2.8) && outsideTemple(sites, x, z, 1)) {
        edge.push({ x, z, y: plantGround(x, z) - 0.09, height: 1.6 + rand() * 1.7 });
      }
    }
  });
  const canopy = rainforestPlants(far, true, low, wind, far.length ? crownTexture() : null);
  group.add(canopy);
  group.add(rainforestPlants(edge, false, low, wind));
  group.add(palms(near.filter((spot, i) => i % 3 === 0)));

  const stone = new ChunkedBatch(quality.multiDraw);
  const carved = new ChunkedBatch(quality.multiDraw);
  const vines = new ChunkedBatch(quality.multiDraw);
  const gates = [0.2, 0.55, 0.82].map((t) => {
    const s = samples[Math.floor(t * samples.length)];
    return { x: s.x, y: s.y, z: s.z, turn: Math.atan2(s.dx, s.dz), scale: 1 };
  });
  jungleMasonry(sites, gates, { stone: carved, growth: vines }, place);
  const templeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  group.add(carved.mesh(templeMaterial, { cast: quality.sceneryShadows }));
  group.add(vines.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })));

  // A rope bridge high over the road: posts, sagging planks and ropes.
  const bridgeAt = samples[Math.floor(samples.length * 0.44)];
  const across = { x: bridgeAt.nx, z: bridgeAt.nz };
  const bridgeYaw = Math.atan2(bridgeAt.dx, bridgeAt.dz);
  const reach = HALF + 4;
  const deck = (f) => bridgeAt.y + 10.5 - Math.sin(f * Math.PI) * 1.6;
  [-1, 1].forEach((side) => {
    [-1.1, 1.1].forEach((along) => {
      stone.add(UNIT_BOX, place(bridgeAt.x + across.x * side * reach + bridgeAt.dx * along, bridgeAt.y - 1, bridgeAt.z + across.z * side * reach + bridgeAt.dz * along, bridgeYaw, 0.6, 13.6, 0.6), '#6b4a2c', { shade: true });
    });
  });
  const planks = 26;
  for (let i = 0; i < planks; i += 1) {
    const f = (i + 0.5) / planks;
    const out = (f * 2 - 1) * reach;
    const x = bridgeAt.x + across.x * out;
    const z = bridgeAt.z + across.z * out;
    stone.add(UNIT_BOX, place(x, deck(f), z, bridgeYaw, 2 * reach / planks - 0.12, 0.12, 2), i % 2 ? '#8a6238' : '#7a5530', { shade: true });
    [-1, 1].forEach((along) => {
      stone.add(UNIT_BOX, place(x + bridgeAt.dx * along, deck(f) + 1.15, z + bridgeAt.dz * along, bridgeYaw, 2 * reach / planks + 0.05, 0.07, 0.07), '#d6c59a');
      if (i % 3 === 0) {
        stone.add(UNIT_BOX, place(x + bridgeAt.dx * along, deck(f), z + bridgeAt.dz * along, bridgeYaw, 0.05, 1.2, 0.05), '#d6c59a');
      }
    });
  }
  group.add(stone.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { cast: quality.sceneryShadows }));

  // Where the waterfall and the overgrown gateways (pictures) will stand.
  const extra = random(252);
  const fallsAt = samples[Math.floor(samples.length * 0.3)];
  const fallsOut = HALF + 46;
  const falls = {
    x: fallsAt.x + fallsAt.nx * fallsOut, z: fallsAt.z + fallsAt.nz * fallsOut,
    y: groundY(fallsAt.x + fallsAt.nx * fallsOut, fallsAt.z + fallsAt.nz * fallsOut) - 3,
    turn: Math.atan2(fallsAt.dz, fallsAt.dx),
  };
  const ruins = roadsideSpots(samples, clearance, extra, { step: 150, from: 7, to: 16, radius: 5 }).filter((spot) => outsideTemple(sites, spot.x, spot.z)).map((spot) => ({
    x: spot.x, y: groundY(spot.x, spot.z) - 0.6, z: spot.z, turn: Math.atan2(spot.sample.dz, spot.sample.dx) + (extra() - 0.5) * 0.5,
  }));
  return { falls, ruins, templeMaterial, canopyMaterials: canopy.userData.atlasMaterials, sites };
}

function buildWasteland(group, samples, clearance, groundY, quality) {
  const rand = random(303);
  const ruinFacade = facadeTextures('ruin');
  const walls = new ChunkedBatch(quality.multiDraw);
  const plain = new ChunkedBatch(quality.multiDraw);
  const rocks = new ChunkedBatch(quality.multiDraw);
  // Box wrecks stand in until the pictures of real ones arrive.
  const standIn = new THREE.Group();
  const boxWrecks = new ChunkedBatch(quality.multiDraw);
  const wrecks = [];
  const dune = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);

  const masonry = new ChunkedBatch(quality.multiDraw);
  const addRuin = ruinBuilder({ masonry, walls, plain }, UNIT_BOX, place, facadeUv);
  const addWreck = (x, y, z, yaw) => {
    const rust = ['#7a3f22', '#5e4a3a', '#8c5a2e', '#4a5560'][Math.floor(rand() * 4)];
    const tilt = (rand() - 0.5) * 0.5;
    boxWrecks.add(UNIT_BOX, place(x, y, z, yaw, 2, 1, 4.4, 0, tilt), rust, { shade: true });
    boxWrecks.add(UNIT_BOX, place(x, y + 0.9, z - 0.3, yaw, 1.7, 0.7, 2.2, 0, tilt), '#2b2b30', { shade: true });
  };

  roadsideSpots(samples, clearance, rand, { step: 22, from: 5, to: 40, radius: 12 }).forEach((spot) => {
    const snowy = snowiness(spot.sample.t) > 0.5;
    const y = groundY(spot.x, spot.z);
    if (snowy) {
      addRuin(spot.x, y, spot.z, spot.yaw + (rand() - 0.5) * 0.3, true);
      return;
    }
    if (rand() < 0.3) {
      addRuin(spot.x, y, spot.z, spot.yaw, false);
      return;
    }
    const size = 10 + rand() * 18;
    plain.add(dune, place(spot.x, y - 1, spot.z, rand() * 6, size * 1.6, size * 0.35, size), '#e0ad6a');
  });
  const mesa = new THREE.CylinderGeometry(0.8, 1, 1, 14, 1);
  mesa.translate(0, 0.5, 0);
  const winterRoad = samples.filter((sample, i) => i % 8 === 0 && snowiness(sample.t) > 0.48);
  const nearWinterRoad = (spot, radius) => winterRoad.some((s) => (s.x - spot.x) ** 2 + (s.z - spot.z) ** 2 < radius * radius);
  const outcrops = [];
  roadsideSpots(samples, clearance, rand, { step: 120, from: 80, to: 160, radius: 30 }).forEach((spot) => {
    const size = 20 + rand() * 25;
    const height = 25 + rand() * 40;
    // On a folded circuit, scenery placed from a desert bend can stand
    // directly beside the winter road on the opposite side of the loop.
    if (snowiness(spot.sample.t) > 0.5 || nearWinterRoad(spot, 130 + size)) {
      outcrops.push({ x: spot.x, y: groundY(spot.x, spot.z), z: spot.z, turn: spot.yaw, size: size * 0.64 });
      return;
    }
    rocks.add(mesa, place(spot.x, groundY(spot.x, spot.z) - 2, spot.z, rand() * 6, size, height, size), '#ffffff', { uv: (i, u, v) => [u * 4, v * height / 40] });
  });
  roadsideSpots(samples, clearance, rand, { step: 30, from: 0.8, to: 4, radius: 2.5 }).forEach((spot) => {
    const y = groundY(spot.x, spot.z);
    if (rand() < 0.6) {
      wrecks.push({ x: spot.x, y: y - 0.25, z: spot.z, turn: Math.atan2(spot.sample.dz, spot.sample.dx) + (rand() - 0.5) * 0.5, snowy: snowiness(spot.sample.t) > 0.5 });
      addWreck(spot.x, y, spot.z, spot.yaw + (rand() - 0.5) * 1.5);
      return;
    }
    // A bent lamp post.
    plain.add(UNIT_BOX, place(spot.x, y, spot.z, spot.yaw, 0.3, 8, 0.3, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6), '#4a4744', { shade: true });
  });
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: ruinFacade.map,
    normalMap: ruinFacade.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: ruinFacade.finishMap,
    metalnessMap: ruinFacade.finishMap,
    roughness: 1,
    metalness: 1,
    vertexColors: true,
  });
  const brick = oldBrickTexture();
  const brickMaterial = new THREE.MeshStandardMaterial({
    map: brick, normalMap: normalMapFrom(brick.image, { strength: 2.4 }), vertexColors: true, roughness: 0.97,
  });
  group.add(masonry.mesh(brickMaterial, { cast: quality.sceneryShadows }));
  group.add(walls.mesh(wallMaterial, { cast: quality.sceneryShadows }));
  group.add(plain.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { cast: quality.sceneryShadows }));
  standIn.add(boxWrecks.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { cast: quality.sceneryShadows }));
  group.add(standIn);
  const strata = strataTexture();
  const rockMaterial = new THREE.MeshStandardMaterial({ map: strata, normalMap: normalMapFrom(strata.image, { strength: 4 }), vertexColors: true, roughness: 1 });
  group.add(rocks.mesh(rockMaterial));

  // Where the pictures will stand: dead trees, broken towers and fallen
  // overpasses in the snow; cacti, rock spires, pylons and buried ruins
  // in the desert.
  const extra = random(353);
  const turnOf = (spot) => Math.atan2(spot.sample.dz, spot.sample.dx);
  const split = (spots) => ({
    snow: spots.filter((spot) => snowiness(spot.sample.t) > 0.5),
    sand: spots.filter((spot) => snowiness(spot.sample.t) <= 0.5),
  });
  const at = (spot, sink = 0.3) => ({ x: spot.x, y: groundY(spot.x, spot.z) - sink, z: spot.z, turn: turnOf(spot) + (extra() - 0.5) * 0.4 });
  const small = split(roadsideSpots(samples, clearance, extra, { step: 12, from: 3, to: 34, radius: 2 }));
  const big = split(roadsideSpots(samples, clearance, extra, { step: 70, from: 42, to: 105, radius: 14 }));
  const beside = split(roadsideSpots(samples, clearance, extra, { step: 130, from: 13, to: 20, radius: 7 }));
  const midway = split(roadsideSpots(samples, clearance, extra, { step: 95, from: 16, to: 42, radius: 8 }));
  return {
    standIn,
    wrecks,
    wallMaterial,
    rockMaterial,
    outcrops,
    deadTrees: small.snow.map((spot) => at(spot)),
    cacti: small.sand.map((spot) => at(spot)),
    towers: big.snow.map((spot) => at(spot, 2)),
    spires: big.sand.filter((spot) => !nearWinterRoad(spot, 155)).map((spot) => at(spot, 2)),
    overpasses: beside.snow.map((spot) => at(spot, 1)),
    pylons: beside.sand.map((spot) => at(spot, 0.5)),
    desertRuins: midway.sand.map((spot) => at(spot, 1.2)),
  };
}

/* ---------- Points ---------- */

// Glowing orbs of energy with a ring around them: gold in the city, amber
// in the jungle and the wasteland. They are brighter than white, so they
// bloom.
function pointLook(scenario) {
  const orb = new THREE.SphereGeometry(0.95, 28, 18);
  const ring = new THREE.TorusGeometry(1.35, 0.07, 8, 40);
  ring.rotateX(1.15);
  const geometry = THREE.mergeGeometries([orb, ring]);
  orb.dispose();
  ring.dispose();
  const tones = {
    city: { color: 0xffd04a, emissive: 0xffa200, glow: '#ffd866' },
    jungle: { color: 0xffbe3a, emissive: 0xff8c00, glow: '#ffc04a' },
    wasteland: { color: 0xffae32, emissive: 0xff7a00, glow: '#ffa63a' },
  }[scenario];
  return {
    geometry,
    material: new THREE.MeshStandardMaterial({ color: tones.color, emissive: tones.emissive, emissiveIntensity: scenario === 'city' ? 1.2 : 1.9, metalness: 0.2, roughness: 0.22 }),
    glow: tones.glow,
  };
}

/* ---------- The whole scene ---------- */

export function createScene(container) {
  const quality = pickQuality();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  quality.multiDraw = renderer.extensions.has('WEBGL_multi_draw');
  const adaptive = frameQuality(quality.retina ? 4 : DRIVE_LEVELS.length - 1, quality.initial, quality.bestLevel);
  let pixelRatio = pictureRatio(quality, adaptive.level, container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  // On iOS the hardware PCF sampler can shadow its entire moving frustum.
  // BasicShadowMap compares depth in the shader and preserves sunlit ground.
  renderer.shadowMap.type = quality.name === 'low' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  container.append(renderer.domElement);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  // The fog hides everything past about a kilometer, so nothing further is
  // drawn (the sky is pinned to the far edge, so it still shows).
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1100);

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1.3);
  scene.add(hemisphere);

  // The sun casts shadows in a box that follows the car.
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  // The mobile pass shadows the car and nearby objects.
  const shadowReach = quality.retina ? 16 : 45;
  sun.shadow.camera.left = -shadowReach;
  sun.shadow.camera.right = shadowReach;
  sun.shadow.camera.top = shadowReach;
  sun.shadow.camera.bottom = -shadowReach;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  let lightDirection = new THREE.Vector3(0.3, 1, 0.2).normalize();

  const sky = createSky(1500, { detail: quality.name === 'high' });
  const skyGeometry = sky.mesh.geometry;
  const fullSkyIndex = skyGeometry.index.array.slice();
  // The unblended portion of each panorama covers a known band of the
  // sphere. Keep the original sky triangles everywhere its color can show.
  function maskPaintedSky(low, high) {
    const position = skyGeometry.attributes.position;
    const slopes = Array.from({ length: position.count }, (_, i) =>
      position.getY(i) / Math.max(0.001, Math.hypot(position.getX(i), position.getZ(i))));
    const destination = skyGeometry.index.array;
    let count = 0;
    for (let i = 0; i < fullSkyIndex.length; i += 3) {
      const a = fullSkyIndex[i], b = fullSkyIndex[i + 1], c = fullSkyIndex[i + 2];
      const min = Math.min(slopes[a], slopes[b], slopes[c]);
      const max = Math.max(slopes[a], slopes[b], slopes[c]);
      // The safety margin covers both meshes' chord lengths across a facet.
      if (min >= low + 0.012 && max <= high - 0.012) continue;
      destination[count++] = a;
      destination[count++] = b;
      destination[count++] = c;
    }
    skyGeometry.setDrawRange(0, count);
    skyGeometry.index.needsUpdate = true;
  }
  const wind = { value: 0 };
  scene.add(sky.mesh);
  scene.fog = new THREE.FogExp2(0xffffff, 0.003);

  // Capture the course at car height for roughness-filtered reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probeSize = quality.name === 'high' ? 256 : 128;
  let environment = null;
  function updateEnvironment() {
    const start = track.samples[track.samples.length - 6];
    const position = new THREE.Vector3(start.x, start.y + 1.4, start.z);
    const hidden = scene.children.filter((object) => object.visible && object !== world && object !== sky.mesh && !object.isLight && object !== sun.target);
    hidden.forEach((object) => { object.visible = false; });
    sky.mesh.position.copy(position);
    farViews.forEach((view) => view.mesh.position.copy(position));
    sun.target.position.copy(position);
    sun.position.copy(position).addScaledVector(lightDirection, 120);
    scene.environmentIntensity = 0;
    try {
      const next = pmrem.fromScene(scene, 0, 0.15, 3200, { size: probeSize, position });
      environment?.dispose();
      environment = next;
    } finally {
      hidden.forEach((object) => { object.visible = true; });
      scene.environment = environment?.texture || null;
    }
    scene.environmentIntensity = 0.9;
  }

  // The scene is drawn into a bright picture, then finished: shading,
  // reflections, smooth edges, streaks, glow and the color grade.
  const pipeline = createPipeline(renderer, scene, camera, { full: quality.name === 'high' });

  // Materials need another shader without surroundings than with them. An
  // empty stand-in lets the first probe use the ones the race needs.
  environment = pmrem.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: probeSize });
  scene.environment = environment.texture;

  // Snow for the wasteland: soft flakes in a box that follows the camera.
  const dot = softDotTexture();
  const flakeCount = 2400;
  const flakePositions = new Float32Array(flakeCount * 3);
  const flakeRand = random(9);
  for (let i = 0; i < flakeCount; i += 1) {
    flakePositions[i * 3] = (flakeRand() - 0.5) * 120;
    flakePositions[i * 3 + 1] = flakeRand() * 50;
    flakePositions[i * 3 + 2] = (flakeRand() - 0.5) * 120;
  }
  const flakeGeometry = new THREE.BufferGeometry();
  flakeGeometry.setAttribute('position', new THREE.BufferAttribute(flakePositions, 3));
  const flakeMaterial = new THREE.PointsMaterial({ color: 0xffffff, map: dot, size: 0.45, transparent: true, opacity: 0, depthWrite: false });
  const flakes = new THREE.Points(flakeGeometry, flakeMaterial);
  flakes.frustumCulled = false;
  scene.add(flakes);

  const effects = createEffects(scene, dot);
  const beamMap = beamTexture();

  // Pictures are fetched once and kept. One that fails to load comes back
  // as null, and the part drawn in code stays.
  const images = new Map();
  function loadImage(name) {
    if (!images.has(name)) {
      images.set(name, new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = new URL(`./art/${name}.webp`, import.meta.url).href;
      }));
    }
    return images.get(name);
  }

  // All the pictures of a scenario, by what they are for.
  async function loadArt(name) {
    const entries = await Promise.all(Object.entries(ART[name]).map(async ([key, value]) => {
      if (Array.isArray(value)) {
        return [key, (await Promise.all(value.map(loadImage))).filter(Boolean)];
      }
      return [key, await loadImage(value)];
    }));
    return Object.fromEntries(entries);
  }

  // A picture as a surface. Repeats are mirrored, so no seam shows even
  // if the picture's edges don't match.
  function picture(image, wrap = THREE.MirroredRepeatWrapping) {
    const made = new THREE.Texture(image);
    made.colorSpace = THREE.SRGBColorSpace;
    made.wrapS = wrap;
    made.wrapT = wrap;
    made.anisotropy = anisotropy;
    made.needsUpdate = true;
    return made;
  }

  function bumpsOf(map, strength) {
    const size = { width: Math.min(512, map.image.width), height: Math.min(512, map.image.height) };
    const bumps = matchTiling(normalMapFrom(map.image, { strength, size }), map);
    bumps.anisotropy = anisotropy;
    return bumps;
  }

  let world = null;
  let track = null;
  // This scenario's own copy of the looks: a painting changes the sky's
  // colors to match itself.
  let looks = LOOKS;
  let previousWeather = NaN;
  let building = 0;
  let sceneryReady;
  let built = null;
  let roadSurface = null;
  let groundMesh = null;
  let farViews = [];
  let scenarioName = 'city';
  let points = [];
  let pointGlow = '#ffffff';
  let boosts = [];
  let boostMap = null;
  let width = 1;
  let height = 1;

  function disposeWorld() {
    if (!world) {
      return;
    }
    scene.remove(world);
    points.forEach((point) => pipeline.forget(point.shape));
    built?.metro?.cars.forEach(pipeline.forget);
    world.traverse((object) => {
      if (!object.isBatchedMesh && object.geometry && object.geometry !== UNIT_BOX && !object.userData.sharedGeometry) {
        object.geometry.dispose();
      }
      if (object.isInstancedMesh || object.isBatchedMesh) object.dispose();
      object.customDepthMaterial?.dispose();
      if (object.material) {
        [object.material].flat().forEach((material) => {
          Object.values(material).forEach((value) => {
            if (value && value.isTexture && value !== dot && value !== beamMap && !object.userData.sharedMaps) {
              value.dispose();
            }
          });
          material.dispose();
        });
      }
    });
    world = null;
    built = null;
    roadSurface = null;
    groundMesh = null;
    farViews = [];
    points = [];
    boosts = [];
  }

  function applyLook(look) {
    sky.apply(look);
    lightDirection = skyDirection(look.lightElevation, look.sunAzimuth);
    pipeline.look(look);
    pipeline.setSun(sky.sunDirection, lightDirection);
    scene.fog.color.set(look.fog);
    scene.fog.density = look.fogDensity;
    sun.color.set(look.sunColor);
    sun.intensity = look.sunPower;
    hemisphere.color.set(look.hemiSky);
    hemisphere.groundColor.set(look.hemiGround);
    hemisphere.intensity = look.hemiPower;
    renderer.toneMappingExposure = look.exposure;
  }

  function blendLooks(first, second, amount) {
    const blended = {};
    Object.keys(first).forEach((key) => {
      if (typeof first[key] === 'number') {
        blended[key] = first[key] + (second[key] - first[key]) * amount;
        return;
      }
      blended[key] = `#${new THREE.Color(first[key]).lerp(new THREE.Color(second[key]), amount).getHexString()}`;
    });
    return blended;
  }

  // Street lamps and headlights have short, finite ranges. The stock
  // lighting chunk still evaluates each BRDF when its incident light is zero.
  const nightMaterials = new WeakSet();
  function limitLocalLights(material) {
    if (nightMaterials.has(material) || !material.isMeshStandardMaterial) return;
    nightMaterials.add(material);
    const compile = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey();
    let test = 'directLight.visible';
    if (!material.isMeshPhysicalMaterial) test += ' && dot(geometryNormal, directLight.direction) > 0.0';
    const lights = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if (' + test + ') RE_Direct( directLight,');
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights);
    };
    material.customProgramCacheKey = () => cacheKey + '-finite-lights';
  }

  function sharpen(object) {
    object.traverse((child) => {
      if (!child.material) {
        return;
      }
      [child.material].flat().forEach((material) => {
        if (scenarioName === 'city') limitLocalLights(material);
        ['map', 'roughnessMap', 'emissiveMap', 'normalMap'].forEach((key) => {
          if (material[key]) {
            material[key].anisotropy = anisotropy;
          }
        });
      });
    });
  }

  // Ground height: just under the road near it, rolling hills further out.
  function groundHeight(x, z, sample, distance) {
    let hills = 0;
    if (scenarioName === 'jungle') {
      // The hills rise with the road, so a climb is up a real hillside.
      hills = sample.y * 0.8 + 7 + Math.sin(x * 0.012) * 6 + Math.cos(z * 0.015) * 5 + Math.sin((x + z) * 0.03) * 2;
    }
    if (scenarioName === 'wasteland') {
      hills = 2 + Math.sin(x * 0.02) * 3 + Math.cos(z * 0.017) * 3;
    }
    const near = sample.y - 0.45;
    const blend = smoothstep(HALF + 3, 90, distance);
    return near + (hills - near) * blend - (scenarioName === 'city' ? 0.05 : 0);
  }

  function buildGround(group, samples, clearance) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    samples.forEach((sample) => {
      minX = Math.min(minX, sample.x);
      maxX = Math.max(maxX, sample.x);
      minZ = Math.min(minZ, sample.z);
      maxZ = Math.max(maxZ, sample.z);
    });
    const size = Math.max(maxX - minX, maxZ - minZ) + 1400;
    // About one ground point every 14 m, so it hugs the road on big tracks.
    const segments = Math.min(280, Math.max(160, Math.round(size / 14)));
    const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const position = geometry.attributes.position;
    const colors = [];
    const rand = random(5);
    let base = new THREE.Color('#3e3c48');
    if (scenarioName === 'jungle') {
      base = new THREE.Color('#806e50');
    }
    const sand = new THREE.Color('#e3b277');
    const snow = new THREE.Color('#f2f6fb');
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const { sample, distance } = clearance.nearest(x, z);
      position.setY(i, groundHeight(x, z, sample, distance));
      let color = base.clone();
      if (scenarioName === 'wasteland') {
        color = sand.clone().lerp(snow, snowiness(sample.t));
      }
      // Darker near the road (worn, shaded) and patchy further out.
      const shade = (0.88 + rand() * 0.16) * (0.8 + 0.2 * smoothstep(HALF, HALF + 12, distance));
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    let kind = 'paving';
    if (scenarioName === 'jungle') {
      kind = 'grass';
    }
    if (scenarioName === 'wasteland') {
      kind = 'drift';
    }
    const detail = groundDetail(kind);
    detail.repeat.set(size / 10, size / 10);
    const bumps = matchTiling(normalMapFrom(detail.image, { strength: kind === 'paving' ? 2.5 : 3.5 }), detail);
    const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: detail, normalMap: bumps, vertexColors: true, roughness: kind === 'paving' ? 0.8 : 0.95 }));
    // Terrain covers most of the view below the horizon. Shade only the
    // fragments still visible after the road, structures and car draw.
    ground.renderOrder = 1;
    ground.receiveShadow = true;
    ground.userData.tiles = size / 10;
    groundMesh = ground;
    group.add(ground);
  }

  function buildRoad(group, samples, length) {
    const textures = roadTextures(scenarioName);
    const surface = new THREE.MeshStandardMaterial({
      map: textures.map,
      roughnessMap: textures.roughnessMap,
      normalMap: textures.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 1,
      metalness: 0,
      envMapIntensity: scenarioName === 'city' ? 1.5 : 0.7,
    });
    roadSurface = surface;
    const road = new THREE.Mesh(ribbon(samples, length, { side: HALF, up: 0.05 }, { side: -HALF, up: 0.05 }), surface);
    road.receiveShadow = true;
    group.add(road);

    // A skirt below the edges hides any gap to the ground on slopes.
    const skirtMaterial = new THREE.MeshStandardMaterial({ color: scenarioName === 'jungle' ? 0x6e4426 : 0x2c2c33, side: THREE.DoubleSide, roughness: 1 });
    [1, -1].forEach((side) => {
      group.add(new THREE.Mesh(ribbon(samples, length, { side: side * (HALF + 1.2), up: 0.06 }, { side: side * (HALF + 1.6), up: -2 }), skirtMaterial));
    });

    // Striped curbs, then a low barrier with a glowing (city) or plain top.
    let stripes = stripesTexture('#f4f4f4', '#e3242b');
    if (scenarioName === 'jungle') stripes = stripesTexture('#e8d9a8', '#536c43');
    if (scenarioName === 'wasteland') stripes = stripesTexture('#d9d2c0', '#3c3b39');
    const curbMaterial = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 });
    const guard = new THREE.MeshStandardMaterial({
      color: scenarioName === 'wasteland' ? '#887867' : '#a9ada9',
      side: THREE.DoubleSide, roughness: 0.54, metalness: 0.65,
    });
    const posts = new ChunkedBatch(quality.multiDraw);
    const markers = new ChunkedBatch(quality.multiDraw);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(ribbon(samples, length, { side: side * HALF, up: 0.09 }, { side: side * (HALF + 1.2), up: 0.09 }, 4), curbMaterial);
      curb.receiveShadow = true;
      group.add(curb);
      // Folded steel beam in section. The openings below the beam reveal
      // the ground and the posts that attach it to the shoulder.
      const profile = [[1.45,0.42],[1.30,0.50],[1.41,0.59],[1.30,0.70],[1.45,0.78]];
      const folds = profile.slice(1).map(([out,up], i) => ribbon(samples, length,
        { side: side * (HALF + profile[i][0]), up: profile[i][1] }, { side: side * (HALF + out), up }));
      const rail = new THREE.Mesh(THREE.mergeGeometries(folds), guard);
      folds.forEach((fold) => fold.dispose());
      rail.receiveShadow = true;
      rail.castShadow = true;
      group.add(rail);
      for (let i = 0; i < samples.length; i += 3) {
        const sample = samples[i], yaw = Math.atan2(sample.dx, sample.dz);
        const x = sample.x + sample.nx * side * (HALF + 1.5);
        const z = sample.z + sample.nz * side * (HALF + 1.5);
        posts.add(UNIT_BOX, place(x, sample.y - 0.32, z, yaw, 0.12, 1.12, 0.18), '#717373');
        if (i % 12 === 0) {
          markers.add(UNIT_BOX, place(x, sample.y + 0.78, z, yaw, 0.15, 0.10, 0.06),
            scenarioName === 'city' ? '#88dfde' : '#e1c29b');
        }
      }
    }
    group.add(posts.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.61 }), { keepAtDistance: true }));
    group.add(markers.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), { keepAtDistance: true }));

    // The start line and a gantry over it with a glowing checkered banner.
    const start = samples[0];
    const yaw = Math.atan2(start.dx, start.dz);
    const lineGeometry = new THREE.PlaneGeometry(ROAD_WIDTH, 2.4);
    lineGeometry.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeometry, new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.6 }));
    line.rotation.y = yaw;
    line.position.set(start.x, start.y + 0.08, start.z);
    line.receiveShadow = true;
    group.add(line);
    const [ink, trim, accent, name] = COURSE_MARKS[scenarioName];
    const gantry = new Batch();
    const localX = (side, along = 0) => start.x + start.nx * side + start.dx * along;
    const localZ = (side, along = 0) => start.z + start.nz * side + start.dz * along;
    for (const side of [-1, 1]) {
      const edge = side * (HALF + 2.2);
      for (const along of [-1.15, 1.15]) {
        gantry.add(UNIT_BOX, place(localX(edge, along), start.y - 0.8, localZ(edge, along), yaw, 1, 9.3, 0.82), ink, { shade: true });
        gantry.add(UNIT_BOX, place(localX(edge, along), start.y - 0.4, localZ(edge, along), yaw, 1.65, 1.5, 1.4), ink);
      }
    }
    const panelMaterial = new THREE.MeshBasicMaterial({ map: gantryArt(ink, trim, accent, name) });
    for (const direction of [-1, 1]) {
      const along = direction * 1.15;
      gantry.add(UNIT_BOX, place(localX(0, along), start.y + 8.15, localZ(0, along), yaw, ROAD_WIDTH + 5.2, 1.9, 0.46), ink);
      gantry.add(UNIT_BOX, place(localX(0, along), start.y + 9.9, localZ(0, along), yaw, ROAD_WIDTH + 5.3, 0.18, 0.48), trim);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH + 3.3, 1.55), panelMaterial);
      panel.position.set(localX(0, direction * 1.42), start.y + 9.18, localZ(0, direction * 1.42));
      panel.rotation.y = yaw + (direction < 0 ? Math.PI : 0);
      group.add(panel);
    }
    group.add(gantry.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.53 }), { cast: quality.sceneryShadows }));

    // Warnings mark only substantial turns and stay outside the barrier.
    // The entire course's signs share a mesh and use no shadow pass.
    const guidance = new Batch();
    for (const { index, direction } of turnWarnings(samples)) {
      const sample = samples[index];
      const edge = direction * -(HALF + 1.95);
      const x = sample.x + sample.nx * edge;
      const z = sample.z + sample.nz * edge;
      const face = Math.atan2(sample.dx, sample.dz) + Math.PI;
      guidance.add(UNIT_BOX, place(x, sample.y - 0.4, z, face, 0.22, 3.2, 0.22), ink);
      guidance.add(UNIT_BOX, place(x, sample.y + 1.35, z, face, 2.9, 1.5, 0.18), ink);
      const chevron = -direction;
      for (const center of [-0.62, 0.62]) {
        for (const row of [-1, 1]) {
          const ox = Math.cos(face) * center + Math.sin(face) * 0.13;
          const oz = -Math.sin(face) * center + Math.cos(face) * 0.13;
          guidance.add(UNIT_BOX, place(x + ox, sample.y + 1.9 + row * 0.24, z + oz, face,
            0.7, 0.19, 0.075, 0, -row * chevron * 0.72), trim);
        }
      }
    }
    if (!guidance.empty) {
      group.add(guidance.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), { receive: false }));
    }
  }

  function buildPoints(group, placed) {
    const { geometry, material, glow } = pointLook(scenarioName);
    pointGlow = glow;
    const beamMaterial = new THREE.MeshBasicMaterial({ map: beamMap, color: glowColor(glow, 1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2, side: THREE.DoubleSide, forceSinglePass: true });
    const beamGeometry = new THREE.CylinderGeometry(0.6, 0.6, 26, 16, 1, true);
    beamGeometry.translate(0, 13, 0);
    points = placed.map((point) => {
      const sample = track.samples[point.index];
      const side = sideMeters(point.side);
      const holder = new THREE.Group();
      holder.position.set(sample.x + sample.nx * side, sample.y + 1.5, sample.z + sample.nz * side);
      const shape = pipeline.track(new THREE.Mesh(geometry, material));
      shape.castShadow = true;
      holder.add(shape);
      // Each point fades on its own, so each needs its own glow material.
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: glowColor(glow, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
      halo.scale.setScalar(5.5);
      holder.add(halo);
      const beam = new THREE.Mesh(beamGeometry, beamMaterial);
      beam.position.y = -1.5;
      holder.add(beam);
      group.add(holder);
      return { holder, shape, halo, collected: false, pop: 0 };
    });
  }

  // Boost pads: glowing strips of chevrons flat on the road.
  function buildBoosts(group, placed) {
    boostMap?.dispose();
    boostMap = boostTexture();
    boostMap.repeat.set(1, 1.5);
    const geometry = new THREE.PlaneGeometry(6, 10);
    geometry.rotateX(-Math.PI / 2);
    boosts = placed.map((boost) => {
      const sample = track.samples[boost.index];
      const side = sideMeters(boost.side);
      const material = new THREE.MeshBasicMaterial({
        map: boostMap,
        color: glowColor(BOOST_GLOW[scenarioName], 2.2),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pad = new THREE.Mesh(geometry, material);
      pad.position.set(sample.x + sample.nx * side, sample.y + 0.14, sample.z + sample.nz * side);
      pad.rotation.y = Math.atan2(sample.dx, sample.dz);
      pad.renderOrder = 2;
      group.add(pad);
      return { pad, flash: 0 };
    });
  }

  /* ---------- Pictures over the world ---------- */

  function swapMaps(material, maps) {
    Object.entries(maps).forEach(([key, map]) => {
      material[key]?.dispose();
      material[key] = map;
    });
    material.needsUpdate = true;
  }

  // Cut-outs stood upright: each is one sheet, or two or three crossed so
  // it looks full from every side. `spots` are [{ x, y, z, tall, turn }];
  // all of one picture's cut-outs are one mesh.
  function standing(image, spots, sheets, shadows) {
    const wide = image.width / image.height;
    const positions = [];
    const uvs = [];
    const normals = [];
    const indices = [];
    spots.forEach(({ x, y, z, tall, turn }) => {
      const half = (tall * wide) / 2;
      for (let k = 0; k < sheets; k += 1) {
        const angle = turn + (k * Math.PI) / sheets;
        const dx = Math.cos(angle) * half;
        const dz = Math.sin(angle) * half;
        const base = positions.length / 3;
        positions.push(x - dx, y, z - dz, x + dx, y, z + dz, x - dx, y + tall, z - dz, x + dx, y + tall, z + dz);
        uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
        // Lit as if facing up: the shading is already in the picture.
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    const map = picture(image, THREE.ClampToEdgeWrapping);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3, color: scenarioName === 'city' ? '#ffffff' : '#d9d9d9',
    }));
    if (scenarioName === 'jungle') {
      // These painted cutouts all use an upward canopy normal. Keep that
      // lighting when a fern, flower or distant tree is seen from behind.
      mesh.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;');
      };
    }
    mesh.receiveShadow = false;
    mesh.castShadow = shadows && quality.sceneryShadows;
    if (mesh.castShadow) {
      // Shadows in the shape of the leaves, not of the sheets.
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4 });
    }
    return mesh;
  }

  // Stands `spots` up as cut-outs, shared out between a few pictures.
  // `size` gives each one's height from a number between 0 and 1.
  function plant(pictures, spots, size, { sheets = 2, shadows = true, spin = true } = {}) {
    if (!pictures || pictures.length === 0 || spots.length === 0) {
      return;
    }
    const rand = random(77 + spots.length);
    // Phones get every other one.
    const kept = quality.name === 'low' ? spots.filter((unused, i) => i % 2 === 0) : spots;
    pictures.forEach((image, i) => {
      const mine = kept.filter((unused, k) => k % pictures.length === i).map((spot) => ({
        ...spot, tall: size(rand()), turn: spin ? rand() * Math.PI : spot.turn,
      }));
      if (mine.length > 0) {
        world.add(standing(image, mine, sheets, shadows));
      }
    });
  }

  // The colors of a painting: its sky just above the horizon, and the top
  // of the part of it that is used.
  function paintingTones(image, { horizonAt, keep }) {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 8, 32);
    const row = (share) => {
      const data = ctx.getImageData(0, Math.min(31, Math.max(0, Math.round((1 - share) * 31))), 8, 1).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        sum[0] += data[i];
        sum[1] += data[i + 1];
        sum[2] += data[i + 2];
      }
      return `#${new THREE.Color().setRGB(sum[0] / 2040, sum[1] / 2040, sum[2] / 2040, THREE.SRGBColorSpace).getHexString()}`;
    };
    return { horizon: row(horizonAt + 0.06), top: row(keep - 0.12) };
  }

  // A painting of the far skyline or hills, on a round wall beyond
  // everything, that moves along with the camera. Mirrored copies of the
  // picture carry it all the way around, and its top fades into the sky.
  function farView(image, name) {
    const { horizonAt, keep } = PAINTINGS[name];
    const radius = 900;
    const around = Math.PI * 2 * radius;
    const wide = image.width / image.height;
    // An even number of copies, so the mirrored ends meet.
    const copies = Math.max(2, 2 * Math.round(around / (wide * 470) / 2));
    const tall = around / copies / wide;
    const columns = 72;
    const heights = [0, horizonAt, horizonAt + (keep - horizonAt) * 0.72, keep];
    if (scenarioName !== 'wasteland') {
      maskPaintedSky(-horizonAt * tall / radius, (heights[2] - horizonAt) * tall / radius);
    }
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    for (let c = 0; c <= columns; c += 1) {
      const angle = (c / columns) * Math.PI * 2;
      heights.forEach((v, r) => {
        positions.push(Math.sin(angle) * radius, (v - horizonAt) * tall, Math.cos(angle) * radius);
        uvs.push((c / columns) * copies, v);
        colors.push(1, 1, 1, r === heights.length - 1 ? 0 : 1);
      });
    }
    for (let c = 0; c < columns; c += 1) {
      for (let r = 0; r < heights.length - 1; r += 1) {
        const a = c * heights.length + r;
        const b = a + heights.length;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(indices);
    const map = picture(image);
    map.wrapT = THREE.ClampToEdgeWrapping;
    const mesh = new THREE.Mesh(geometry, standsStill(new THREE.MeshBasicMaterial({
      map, vertexColors: true, transparent: true, forceSinglePass: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = -2;
    return mesh;
  }

  // The far view, and the sky and haze recolored to match it.
  function paintFarView(image, name, lookName) {
    if (!image) {
      return null;
    }
    const mesh = farView(image, name);
    world.add(mesh);
    const tones = paintingTones(image, PAINTINGS[name]);
    const look = looks[lookName];
    // The sky above the painting carries on in the color of its top edge.
    look.horizon = `#${new THREE.Color(tones.top).lerp(new THREE.Color(tones.horizon), 0.25).getHexString()}`;
    look.top = tones.top;
    look.bottom = tones.horizon;
    const fog = new THREE.Color(look.fog).lerp(new THREE.Color(tones.horizon), lookName === 'snow' ? 0.64 : 0.4);
    look.fog = '#' + fog.getHexString();
    if (lookName === 'snow') {
      // The mountain is painted at infinity. Treat its low skyline as
      // distant air while the sunlit peaks rise above the inversion.
      mesh.material.onBeforeCompile = (shader) => {
        shader.uniforms.winterAir = { value: fog };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 winterAir;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float valleyHaze = 0.68 * (1.0 - smoothstep(0.20, 0.66, vMapUv.y));
            diffuseColor.rgb = mix(diffuseColor.rgb, winterAir, valleyHaze);`);
      };
    }
    // The painting has its own clouds.
    look.clouds *= 0.35;
    return mesh;
  }

  // Lays the pictures over the world that was drawn in code.
  function dress(art) {
    const samples = track.samples;
    if (scenarioName === 'wasteland') {
      previousWeather = NaN;
      farViews = [
        { mesh: paintFarView(art.pano, 'pano-snow', 'snow'), snowy: true },
        { mesh: paintFarView(art.panoDesert, 'pano-desert', 'desert'), snowy: false },
      ].filter((view) => view.mesh);
    } else {
      farViews = [{ mesh: paintFarView(art.pano, ART[scenarioName].pano, scenarioName), snowy: null }].filter((view) => view.mesh);
      applyLook(looks[scenarioName]);
    }

    if (art.road) {
      const textures = roadTextures(scenarioName, art.road);
      swapMaps(roadSurface, textures);
      // A photo's grain is finer than drawn stone chips: gentler bumps.
      roadSurface.normalScale.set(0.45, 0.45);
    }
    if (art.roadSnow) {
      const geometry = snowCover(samples, track.length);
      const textures = roadTextures('snowroad', art.roadSnow);
      const cover = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        ...textures, roughness: 1, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      cover.receiveShadow = true;
      world.add(cover);
    }
    if (art.ground && groundMesh) {
      const map = picture(art.ground);
      const tiles = groundMesh.userData.tiles * (scenarioName === 'jungle' ? 3.8 : 1);
      map.repeat.set(tiles, tiles);
      swapMaps(groundMesh.material, { map, normalMap: bumpsOf(map, 3) });
      if (scenarioName === 'jungle') groundMesh.material.normalScale.set(0.65, 0.65);
      if (scenarioName !== 'wasteland') {
        // A photo of the ground has its own colors: only tint it lightly.
        const colors = groundMesh.geometry.attributes.color;
        for (let i = 0; i < colors.count; i += 1) {
          colors.setXYZ(i, colors.getX(i) * 0.3 + 0.66, colors.getY(i) * 0.3 + 0.66, colors.getZ(i) * 0.3 + 0.66);
        }
        colors.needsUpdate = true;
      }
    }

    if (scenarioName === 'city') {
      built.fronts.forEach((material, i) => {
        const image = art.facades[i % Math.max(1, art.facades.length)];
        if (!image) {
          return;
        }
        swapMaps(material, { ...facadeFromPicture(image, i === 1), normalMap: null, roughnessMap: null, metalnessMap: null });
        material.roughness = 0.45;
        material.metalness = 0.25;
        material.emissiveIntensity = 1.15;
      });
      world.add(palms(built.planters.filter((unused, i) => i % 2 === 0)));
      plant(art.bushes, built.planters.filter((unused, i) => i % 2 === 1), (r) => 1.8 + r * 0.8, { sheets: 2, shadows: false });
    }
    if (scenarioName === 'jungle') {
      built.dressFloor(art.moss);
      if (art.canopy && built.canopyMaterials) {
        const previous = built.canopyMaterials[0].map;
        const atlas = picture(art.canopy, THREE.ClampToEdgeWrapping);
        for (const material of built.canopyMaterials) {
          material.map = atlas;
          material.needsUpdate = true;
        }
        previous.dispose();
      }
      if (art.masonry) {
        const map = picture(art.masonry, THREE.RepeatWrapping);
        swapMaps(built.templeMaterial, { map, normalMap: bumpsOf(map, 1.8) });
        built.templeMaterial.normalScale.set(0.65, 0.65);
        // The reused rubble photo supplies the grain and mortar. Preserve
        // the paler reflectance of weathered dressed limestone in the shade.
        built.templeMaterial.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            vec4 sourceStone = texture2D(map, vMapUv);
            float grey = dot(sourceStone.rgb, vec3(0.21, 0.72, 0.07));
            diffuseColor.rgb *= vec3(0.21, 0.23, 0.22) + 0.81 * mix(vec3(grey), sourceStone.rgb, 0.72);`);
        };
      }
      plant(art.ruins, built.ruins, (r) => 8 + r * 3, { sheets: 1, spin: false });
      if (art.falls) {
        world.add(standing(art.falls, [{ ...built.falls, tall: 52 }], 1, false));
      }
    }
    if (scenarioName === 'wasteland') {
      if (art.wall) {
        const map = picture(art.wall);
        swapMaps(built.wallMaterial, { map, normalMap: bumpsOf(map, 3), roughnessMap: null, metalnessMap: null });
        built.wallMaterial.metalness = 0;
        built.wallMaterial.roughness = 0.95;
      }
      if (art.rock) {
        const map = picture(art.rock);
        swapMaps(built.rockMaterial, { map, normalMap: bumpsOf(map, 4) });
      }
      if (art.coupe) {
        world.remove(built.standIn);
        dispose(built.standIn);
        world.add(abandonedCars(art.coupe, built.wrecks));
      }
      if (art.boulder) {
        world.add(talus(art.boulder, built.cacti.filter((spot, i) => i % 3 === 0)));
        world.add(snowyOutcrops(art.boulder[quality.name === 'low' ? 1 : 0], built.outcrops));
      }
      world.add(plantInstances(bareTree(quality.name === 'low'), built.deadTrees, 6, 6));
      plant(art.towers, built.towers, (r) => 34 + r * 26, { sheets: 1, spin: false, shadows: false });
      plant(art.overpasses, built.overpasses, (r) => 13 + r * 4, { sheets: 1, spin: false });
      const specimen = [{ x: 0, y: 0, z: 0, tall: 1, turn: 1.1 }];
      world.add(plantInstances(cacti(specimen, random(318)), built.cacti.filter((spot, i) => i % 3 !== 2), 2.1, 3.8));
      world.add(plantInstances(agaves(specimen, random(74)), built.cacti.filter((spot, i) => i % 3 === 2), 1.0, 0.9));
      plant(art.spires, built.spires, (r) => 24 + r * 24, { sheets: 2, shadows: false });
      plant(art.pylons, built.pylons, (r) => 24 + r * 6, { sheets: 1, spin: false });
      plant(art.desertRuins, built.desertRuins, (r) => 8 + r * 6, { sheets: 1, spin: false });
    }
    sharpen(world);
  }

  function dispose(object) {
    object.traverse((child) => {
      if (child.isBatchedMesh) child.dispose();
      else child.geometry?.dispose();
      [child.material].flat().forEach((material) => {
        if (!material) {
          return;
        }
        Object.values(material).forEach((value) => {
          if (value && value.isTexture) {
            value.dispose();
          }
        });
        material.dispose();
      });
    });
  }

  let scenery = null;
  let detail = adaptive.level;
  let shadowFrame = 0;
  let shadowInterval = 1;
  let activeFlakes = flakeCount;

  function setRatio() {
    const ratio = pictureRatio(quality, adaptive.level, width, height);
    if (ratio === pixelRatio) return;
    pixelRatio = ratio;
    renderer.setPixelRatio(ratio);
    pipeline.setPixelRatio(ratio);
    effects.resize(height * ratio);
  }

  function applyBudget() {
    detail = quality.retina ? Math.min(DRIVE_LEVELS.length - 1, 2 + adaptive.level) : adaptive.level;
    const tier = DRIVE_LEVELS[detail];
    pipeline.setDetail(quality.name === 'low' ? adaptive.level : detail);
    // Keep a moving car aligned with its shadow between scenery updates.
    shadowInterval = quality.retina && tier.shadowInterval > 0 ? 1 : tier.shadowInterval;
    shadowFrame = 0;
    // Turning shadows all the way down keeps the materials as they are.
    // Switching them off would build every one again in the middle of a race.
    sun.shadow.intensity = shadowInterval > 0 ? 1 : 0;
    sun.shadow.autoUpdate = shadowInterval === 1;
    sun.shadow.needsUpdate = true;
    activeFlakes = tier.flakes;
    flakeGeometry.setDrawRange(0, activeFlakes);
    scenery?.use(detail);
    setRatio();
  }

  function indexScenery() {
    scenery = driveScenery(world);
    scenery.use(detail);
    scenery.follow(camera.position.x, camera.position.z);
  }

  function prepareScenario(name) {
    return Promise.all([
      loadArt(name),
      name === 'wasteland' && loadRock('./boulder.glb'),
      name === 'wasteland' && loadCoupe(),
    ]);
  }

  const frameClock = driveFrameClock(adaptive, applyBudget);
  const link = () => linkShaders(renderer, pipeline.target, scene, camera);
  let filmTime = 0;
  applyBudget();

  return {
    renderer,
    camera,
    scene,
    effects,
    quality: quality.name,
    prepareScenario,
    link,

    // The car moves by itself, so it needs to say where it was last frame.
    track: pipeline.track,
    forget: pipeline.forget,

    // Builds a scenario, on its own circuit or on a built track's points.
    // Returns the track samples and length.
    setScenario(name, points = CIRCUITS[name], sceneryAssets = prepareScenario(name)) {
      frameClock.reset();
      disposeWorld();
      skyGeometry.index.array.set(fullSkyIndex);
      skyGeometry.index.needsUpdate = true;
      skyGeometry.setDrawRange(0, fullSkyIndex.length);
      effects.resetTracks();
      building += 1;
      const mine = building;
      scenarioName = name;
      previousWeather = NaN;
      looks = JSON.parse(JSON.stringify(LOOKS));
      track = sampleTrack(points);
      if (name === 'wasteland') {
        applyLook(looks.snow);
      } else {
        applyLook(looks[name]);
      }
      world = new THREE.Group();
      const clearance = new Clearance(track.samples);
      const groundY = (x, z) => {
        const { sample, distance } = clearance.nearest(x, z);
        return groundHeight(x, z, sample, distance);
      };
      buildGround(world, track.samples, clearance);
      buildRoad(world, track.samples, track.length);
      if (name === 'city') {
        built = buildCity(world, track.samples, clearance, groundY, quality, dot, beamMap);
        built.metro?.cars.forEach(pipeline.track);
      }
      if (name === 'jungle') {
        built = buildJungle(world, track.samples, clearance, groundY, quality, wind, groundSampler(groundMesh.geometry));
        built.dressFloor = jungleFloor(groundMesh, track.samples, built.sites, groundMesh.material.map, anisotropy);
      }
      if (name === 'wasteland') {
        built = buildWasteland(world, track.samples, clearance, groundY, quality);
      }
      sharpen(world);
      scene.add(world);
      indexScenery();
      // The pictures go on as soon as they are here (at once, the second
      // time), unless another scenario was built meanwhile.
      sceneryReady = sceneryAssets.then(async ([art, boulder, coupe]) => {
        if (mine === building && world) {
          dress({ ...art, boulder, coupe });
          await link();
          if (mine !== building) return;
          updateEnvironment();
          indexScenery();
          frameClock.reset();
        }
      });
      return track;
    },

    get sceneryReady() {
      return sceneryReady;
    },

    // City nights need headlights; so does the snowstorm.
    get headlights() {
      return scenarioName === 'city';
    },

    // What the wheels kick up here: smoke, dust, sand or snow.
    groundKind(t) {
      if (scenarioName === 'jungle') {
        return 'dust';
      }
      if (scenarioName === 'wasteland') {
        return snowiness(t) > 0.5 ? 'snow' : 'sand';
      }
      return 'smoke';
    },

    resetTraffic() {
      effects.resetTracks();
      built?.metro?.reset();
    },

    setPoints(placed) {
      points.forEach((point) => {
        pipeline.forget(point.shape);
        world.remove(point.holder);
      });
      buildPoints(world, placed);
    },

    setBoosts(placed) {
      boosts.forEach(({ pad }) => {
        world.remove(pad);
        pad.material.dispose();
      });
      buildBoosts(world, placed);
    },

    // A pad flashes when driven over.
    hitBoost(index) {
      if (boosts[index]) {
        boosts[index].flash = 1;
      }
    },

    collectPoint(index) {
      const point = points[index];
      if (point && !point.collected) {
        point.collected = true;
        point.pop = 0.001;
        const at = point.holder.position;
        effects.burst(at.x, at.y, at.z, glowColor(pointGlow, 2));
      }
    },

    pointPosition(index) {
      return points[index]?.holder.position;
    },

    // 0 to 1: how hard the edges of the picture streak (nitro).
    setRush(amount) {
      pipeline.setSpeed(amount);
    },

    // The shadow box and sun follow the car.
    follow(x, y, z) {
      built?.lightStreet?.(x, z);
      sun.target.position.set(x, y, z);
      sun.position.set(x + lightDirection.x * 150, y + lightDirection.y * 150, z + lightDirection.z * 150);
    },

    // Spin and bob the points, play the collect pop, follow the weather.
    animate(dt, time, carT, cameraPosition) {
      scenery?.follow(cameraPosition.x, cameraPosition.z);
      built?.metro?.update(dt);
      wind.value = time;
      sky.setTime(time);
      filmTime = time;
      if (boostMap) {
        boostMap.offset.y = (boostMap.offset.y + dt * 1.6) % 1;
      }
      boosts.forEach((boost) => {
        if (boost.flash <= 0) {
          return;
        }
        boost.flash = Math.max(0, boost.flash - dt * 2);
        boost.pad.material.color.copy(glowColor(BOOST_GLOW[scenarioName], 2.2 + boost.flash * 2.2));
      });
      const animatedRange = detail >= 2 ? 110 : 210;
      const animatedRangeSquared = animatedRange * animatedRange;
      points.forEach((point, i) => {
        if (point.collected && point.pop === 0) {
          return;
        }
        const at = point.holder.position;
        // A far pickup remains drawable, but subpixel motion is not useful.
        // Animation is derived from absolute time when it comes near again.
        if (point.pop > 0 || (at.x - cameraPosition.x) ** 2 + (at.z - cameraPosition.z) ** 2 <= animatedRangeSquared) {
          point.shape.rotation.y = time * 2.2 + i;
          point.shape.position.y = Math.sin(time * 3 + i) * 0.3;
        }
        if (point.pop > 0) {
          // Shrink and fly up (growing would fill the camera).
          point.pop += dt * 3;
          point.holder.scale.setScalar(Math.max(0.01, 1 - point.pop * 0.9));
          point.holder.position.y += dt * 9;
          point.halo.material.opacity = Math.max(0, 0.6 - point.pop);
          if (point.pop >= 1) {
            point.holder.visible = false;
            point.pop = 0;
          }
        }
      });
      if (scenarioName === 'wasteland') {
        const amount = snowiness(carT);
        // Long sections share the same weather. Only a transition changes
        // lighting, the horizon blend and the film settings.
        const weatherStep = Math.round(amount * 96) / 96;
        if (weatherStep !== previousWeather) {
          previousWeather = weatherStep;
          applyLook(blendLooks(looks.desert, looks.snow, weatherStep));
        }
        farViews.forEach((view) => {
          view.mesh.material.opacity = view.snowy ? amount : 1 - amount;
          view.mesh.visible = view.mesh.material.opacity > 0.01;
        });
        flakeMaterial.opacity = amount;
        flakes.visible = amount > 0.01;
        if (flakes.visible) {
          const positions = flakeGeometry.attributes.position;
          for (let i = 0; i < activeFlakes; i += 1) {
            let y = positions.getY(i) - dt * 4;
            if (y < 0) y += 50;
            positions.setY(i, y);
            positions.setX(i, positions.getX(i) + Math.sin(time + i) * dt * 0.6);
          }
          positions.addUpdateRange(0, activeFlakes * 3);
          positions.needsUpdate = true;
        }
        flakes.position.set(cameraPosition.x, cameraPosition.y - 15, cameraPosition.z);
      } else {
        flakes.visible = false;
      }
      sky.mesh.position.copy(cameraPosition);
      farViews.forEach((view) => view.mesh.position.copy(cameraPosition));
      effects.update(dt);
    },

    resetFrameSamples: frameClock.reset,
    measureFrame: frameClock.measure,

    resize(nextWidth, nextHeight) {
      if (nextWidth !== width || nextHeight !== height) frameClock.reset();
      width = nextWidth;
      height = nextHeight;
      setRatio();
      renderer.setSize(width, height, false);
      pipeline.setSize(width, height);
      effects.resize(height * pixelRatio);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },

    // Counted over the whole frame (scene, shadows and glow passes).
    render() {
      if (shadowInterval > 1) {
        sun.shadow.needsUpdate = (shadowFrame++ % shadowInterval) === 0;
      }
      renderer.info.reset();
      pipeline.render(filmTime);
    },

    // For the ?stats overlay.
    stats() {
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        ratio: pixelRatio,
        tier: DRIVE_LEVELS[detail].name,
        shadowInterval,
        bloom: pipeline.detail.glow,
        shadows: shadowInterval > 0,
      };
    },
  };
}
