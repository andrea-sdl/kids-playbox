import { Props } from './props.js';
import { coastalGrove, loadCoastalTree, loadCoupe, loadRock } from '../../assets/scenery/models.js';
// The 3D world for each hill: the sky, the endless slope with its track,
// the jumps, ledges and rails on it, the scenery beside it (trees, fences,
// gates, houses, a viaduct, a ski lift) and, far below, the sea.
// Authored models and procedural meshes share the same daylight, shadows
// and environment reflections. Surface maps and distant panoramas are in art/.
//
// The hill is one lap that repeats (see world.js). The lap is built once
// and shown several times in a row, each copy DROP meters lower, moving
// along with the rider. The sea and the far hills stay the same distance
// away, so the ride never reaches the bottom.

import * as THREE from '../../vendor/three/three.min.js';
import { DROP, HALF_WIDTH, LAP, buildHill, kickerHeight } from './world.js';
import {
  groundTexture,
  letterTexture,
  rampTexture,
  random,
  softDotTexture,
  trackTexture,
  windowsTexture,
} from './textures.js';
import { houseShell, loadStreetHouses } from './architecture.js';
import { rampFrame } from './ramp-frame.js';
import { snowBanks } from './snow-jump.js';
import { rockField } from './rock-models.js';
import { groundShadows } from './ground-shadows.js';
import { skiCourse } from './ski-course.js';
import { alpineHut } from './alpine.js';
import { japanLook, japanStyle, japanArt, shoppingStreet, japaneseBuildings, festivalLights, tactilePaving, woodedBank, hillsideStands } from './japan-course.js';
import { lakeRailAlignment, lakesideRailway } from './japan-railway.js';
import { parkedBicycles } from './japan-bicycles.js';
import { japanCrossings, japanRoad } from './japan-road.js';
import { residentialLots, residentialStair } from './japan-neighborhood.js';
import { teaGardens, teaPlotContains } from './tea-gardens.js';
import { japanForest } from './japan-forest.js';
import { japanUnderstory } from './japan-understory.js';
import { lakesideVillage } from './lakeside-village.js';
import { shopCuttings } from './shop-cuttings.js';
import { shrineGates } from './shrine-gates.js';
import { japanUtilities } from './japan-utilities.js';
import { sakuraGrove } from './sakura.js';
import { sakuraPetals } from './sakura-petals.js';
import { canyonMesas } from './canyon-mesas.js';
import { sandstoneArch } from './sandstone-arch.js';
import { terraceHouse, terracePlots } from './terraces.js';
import { buildLoggia, bellTower } from './campanile.js';
import { coastalShop, shopSigns } from './shops.js';
import { coastalBarrier, coastalPavement, streetFittings, utilityTruck } from './roadside.js';
import { lakeHarbor } from './lake-harbor.js';
import { belowWater, copyScenery, prepareScenery, sceneryCamera, SceneryLap, softwareRasterizer, terrainOcclusion } from './scenery-lap.js';
import { headlands } from './headlands.js';
import { agaves, cacti } from '../../assets/scenery/succulents.js';
import { grassPatch, grove } from './vegetation.js';
import { createEffects } from './effects.js';
import { createPipeline } from '../../gfx/post.js';
import { frameQuality } from '../../gfx/frame-quality.js';
import { createSky, skyDirection } from '../../gfx/sky.js';
import { createSea } from '../../gfx/sea.js';
import { matchTiling, normalMapFrom } from '../../gfx/surface.js';

function pickQuality() {
  const small = Math.min(window.innerWidth, window.screen.width, window.screen.height) < 700;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const limitedMemory = navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;
  const limitedCores = navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4;
  if (small || touch || limitedMemory || limitedCores) {
    const constrained = (limitedMemory && navigator.deviceMemory <= 2) || (limitedCores && navigator.hardwareConcurrency <= 2);
    return {
      name: 'low', initial: constrained ? 3 : 2, bestLevel: 2, maxRatio: Math.min(window.devicePixelRatio, constrained ? 1.15 : 1.5),
      pixels: constrained ? 900000 : 1250000, shadowSize: constrained ? 512 : 1024, msaa: 0, laps: 3, plants: 0.5,
    };
  }
  return { name: 'high', initial: 0, bestLevel: 0, maxRatio: Math.min(window.devicePixelRatio, 2), pixels: 5600000, shadowSize: 2048, msaa: 4, laps: 4, plants: 1 };
}

// Level zero keeps the full art direction. Lower levels bring in the
// existing distant models sooner. Collision and trick geometry stay fixed.
const FRAME_LEVELS = [
  { resolution: 1,    scenery: 1,    shadowInterval: 0 },
  { resolution: .88,  scenery: .86,  shadowInterval: 0 },
  { resolution: .75,  scenery: .70,  shadowInterval: 1 / 30 },
  { resolution: .62,  scenery: .53,  shadowInterval: 1 / 20 },
  { resolution: .50,  scenery: .38,  shadowInterval: Infinity },
];

// Sky, light and air for each hill, then the lens and the film: glow
// (bloom, threshold), sun shafts (rays, rayFloor), flares, and the color
// grade (saturation, contrast, tint for bright parts, shadowTint for dark
// ones). Elevations are in degrees; the rider looks toward azimuth 0.
const LOOKS = {
  japan: japanLook,
  meadow: {
    top: '#1458d2', horizon: '#b9e0ff', bottom: '#8fc4f2', fog: '#bfdcf6', fogDensity: 0.00072,
    sunElevation: 29, sunAzimuth: 52, sunColor: '#fff4e0', sunSize: 0.028, disc: 9, sunPower: 3,
    hemiSky: '#c4e2ff', hemiGround: '#827461', hemiPower: 0.72, clouds: 0.6, exposure: 0.94,
    bloom: 0.12, threshold: 1, radius: 0.55, rays: 0.12, rayFloor: 2.4, flare: 0.3,
    vignette: 0.26, grain: 0.008, aberration: 0.0005, saturation: 0.96, contrast: 1.06, tint: '#fffaf0', shadowTint: '#000612',
  },
  sea: {
    top: '#1559d8', horizon: '#a8dcff', bottom: '#7fbdf0', fog: '#b4daf8', fogDensity: 0.0007,
    sunElevation: 32, sunAzimuth: -48, sunColor: '#fff6e6', sunSize: 0.028, disc: 9, sunPower: 2.9,
    hemiSky: '#bfe2ff', hemiGround: '#827b70', hemiPower: 0.68, clouds: 0.55, exposure: 0.95,
    bloom: 0.11, threshold: 0.98, radius: 0.55, rays: 0.122, rayFloor: 2.3, flare: 0.3,
    vignette: 0.26, grain: 0.008, aberration: 0.0005, saturation: 0.96, contrast: 1.05, tint: '#fffaf0', shadowTint: '#000612',
  },
  mountain: {
    top: '#2f78dc', horizon: '#dcebfa', bottom: '#b9cfe8', fog: '#dde9f6', fogDensity: 0.00085,
    sunElevation: 27, sunAzimuth: 40, sunColor: '#fff2dc', sunSize: 0.03, disc: 9, sunPower: 2.4,
    hemiSky: '#dfeaff', hemiGround: '#8c9ab4', hemiPower: 0.9, clouds: 0.34, exposure: 0.84,
    bloom: 0.11, threshold: 1.3, radius: 0.55, rays: 0.12, rayFloor: 2.6, flare: 0.3,
    vignette: 0.3, grain: 0.0082, aberration: 0.0005, saturation: 0.98, contrast: 1.07, tint: '#fff8f0', shadowTint: '#000814',
  },
  // Late sunlight over the canyon reservoir.
  desert: {
    top: '#3a5fc0', horizon: '#ffc58a', bottom: '#f0a070', fog: '#f0c09a', fogDensity: 0.0007,
    sunElevation: 13, sunAzimuth: -28, sunColor: '#ffd0a2', sunSize: 0.036, disc: 8, sunPower: 3.1,
    hemiSky: '#e5d7cf', hemiGround: '#99775f', hemiPower: 0.94, clouds: 0.3, exposure: 1,
    bloom: 0.11, threshold: 1.15, radius: 0.6, rays: 0.12, rayFloor: 2.8, flare: 0.3,
    vignette: 0.32, grain: 0.0085, aberration: 0.0006, saturation: 0.98, contrast: 1.07, tint: '#fff6e8', shadowTint: '#05050b',
  },
};

// What each hill is made of. `seaSide` is the side the ground falls away
// on (1 is +x, the left of the screen); the other side is a bank that
// rises. `shoulder` is how far the gentle ground reaches before the cliff.
const STYLES = {
  japan: japanStyle,
  meadow: {
    seaSide: 1, shoulder: 30, bank: 0.3, seaBelow: 520, kind: 'dust',
    ground: ['#86d456', '#4fa73c'], far: '#3f8a45', rock: ['#b3a88e', '#8b8371'],
    flowers: ['#ff9ad1', '#c9a4ff', '#ffe98a', '#ffffff'],
    sea: '#0a3f9e', shallow: '#2fb7c9', land: '#5aa35a', cliff: ['#ece6d6', '#cfc5ae'],
    trees: 150, treeHeight: 9, edge: 'fence', gate: 'timber',
    piece: { side: '#8a6a45', top: '#c9a878', metal: '#cfd5de', rail: '#f4f4f0', post: '#8a6a45', log: '#7a5534' },
    roughness: 0.95, trackRoughness: 0.95,
  },
  sea: {
    seaSide: -1, shoulder: 7, bank: 0.42, seaBelow: 480, kind: 'dust',
    ground: ['#7ccb55', '#56a844'], far: '#4b9050', rock: ['#b9ad95', '#93897a'],
    flowers: ['#ffb6d0', '#ffffff'],
    sea: '#093c9c', shallow: '#35c2cf', land: '#5fa466', cliff: ['#efe9da', '#d3c9b3'],
    trees: 120, treeHeight: 9, edge: 'guard', gate: 'torii',
    piece: { side: '#8ec1ea', top: '#f3eee2', metal: '#f4f6f8', rail: '#e04a3a', post: '#e8e8e2', log: '#8a5a3a' },
    roughness: 0.95, trackRoughness: 0.93,
  },
  mountain: {
    seaSide: 1, shoulder: 24, bank: 0.36, seaBelow: 560, kind: 'snow',
    ground: ['#f6f9fe', '#dfe8f4'], far: '#c9d6e8', rock: ['#7f8898', '#5f6878'],
    sea: '#0b3d66', shallow: '#4f9db8', land: '#b8c6da',
    trees: 190, treeHeight: 10, edge: 'net', gate: 'arch',
    piece: { side: '#dfe7f2', top: '#3a8dff', metal: '#879397', rail: '#a7afad', post: '#ff7a1a', log: '#6b4a30' },
    roughness: 0.7, trackRoughness: 0.6,
  },
  desert: {
    seaSide: -1, shoulder: 20, bank: 0.38, seaBelow: 500, kind: 'sand',
    ground: ['#e3b77c', '#cf9a5e'], far: '#b96e43', rock: ['#c0703f', '#9c5632'],
    sea: '#1b4f8c', shallow: '#3fb0b0', land: '#b8714a', cliff: ['#d08a58', '#a85e38'],
    trees: 70, treeHeight: 5, edge: 'rope', gate: 'stone',
    piece: { side: '#c48f55', top: '#d7aa70', metal: '#9a6a3c', rail: '#7a4a28', post: '#7a5230', log: '#8a6038' },
    roughness: 1, trackRoughness: 0.95,
  },
};

// The pictures each hill uses (files in art/, without the ending).
const ART = {
  japan: japanArt,
  meadow: {
    ground: 'tile-grass', soil: 'worn-grass', track: 'tile-dirt', path: 'meadow-path', edge: 'tile-timber', rock: 'tile-limestone', ramp: 'plywood', rampNormal: 'plywood-normal', rampRough: 'plywood-rough', pano: 'pano-meadow',
    wall: 'tile-stonewall', roof: 'tile-roof', facade: 'house-fronts', canopy: 'branch-sprays', bark: 'tile-bark',
    trees: ['cut-oak', 'cut-oak', 'cut-cypress'], bushes: ['cut-bush'], flowers: ['cut-pink', 'cut-lilac', 'cut-daisy', 'cut-grass'],
  },
  sea: {
    ground: 'tile-grass', soil: 'worn-grass', pavement: 'concrete', plaster: 'limewash', plasterNormal: 'limewash-normal', track: 'tile-asphalt', edge: 'tile-zinc', rock: 'tile-limestone', ramp: 'plywood', rampNormal: 'plywood-normal', rampRough: 'plywood-rough', pano: 'pano-coast',
    wall: 'tile-stonewall', roof: 'tile-roof', facade: 'house-fronts', canopy: 'branch-sprays', bark: 'tile-bark',
    trees: ['cut-pine', 'cut-pine', 'cut-cherry', 'cut-cypress'], bushes: ['cut-bush'], flowers: ['cut-pink', 'cut-daisy', 'cut-grass'],
  },
  mountain: {
    ground: 'tile-snow', timber: 'tile-timber', track: 'tile-corduroy', ramp: 'tile-corduroy', rock: 'tile-granite', pano: 'pano-fjord',
    wall: 'tile-granite', roof: 'tile-snow', facade: 'house-fronts', canopy: 'branch-sprays', bark: 'tile-bark',
    trees: ['cut-snowpine'], bushes: [], flowers: [],
  },
  desert: {
    ground: 'tile-sand', track: 'tile-reddirt', rock: 'tile-sandstone', ramp: 'tile-sandstone', pano: 'pano-canyon',
    wall: 'tile-strata',
    trees: ['cut-cactus'], bushes: ['cut-drybush'], flowers: ['cut-drybush'],
  },
};

const LETTER_COLORS = ['#ff3fa4', '#ffd23f', '#35f2ff', '#7cff6a', '#ff8a3a'];
const TURN = (Math.PI * 2) / LAP;
// The hillside is a sheet of points: across the strip, then further and
// further out on both sides (meters past the strip's edge).
const OUT = [0.8, 2, 4, 7, 11, 16, 22, 30, 40, 54, 72, 96, 128];
const ACROSS = [
  ...OUT.map((s) => -HALF_WIDTH - s).reverse(),
  -9, -6, -3, 0, 3, 6, 9,
  ...OUT.map((s) => HALF_WIDTH + s),
];
const ROW = 2;

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* ---------- Building helpers ---------- */

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scaleVector = new THREE.Vector3();
const spot = new THREE.Vector3();

function place(x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, tilt = 0) {
  euler.set(tilt, yaw, 0, 'YXZ');
  quaternion.setFromEuler(euler);
  return matrix.compose(spot.set(x, y, z), quaternion, scaleVector.set(sx, sy, sz)).clone();
}

// Simple shapes, kept low on triangles: thousands of them make the scenery.
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CONE = new THREE.ConeGeometry(0.5, 1, 7);
const BLADE = new THREE.ConeGeometry(0.5, 1, 4);
const SPHERE = new THREE.SphereGeometry(0.5, 9, 6);
const SHARED = new Set([BOX, CYLINDER, CONE, BLADE, SPHERE]);

// The minted edge projects beyond the inset enamel on both faces. UVs
// face outward on each side so the letter reads correctly from either.
const medalProfile = [[0, -0.035], [0.451, -0.035], [0.467, -0.044], [0.48, -0.052],
  [0.493, -0.045], [0.50, -0.035], [0.50, 0.035], [0.493, 0.045], [0.48, 0.052],
  [0.467, 0.044], [0.451, 0.035], [0, 0.035]];
const MEDAL = new THREE.LatheGeometry(medalProfile.map(([r, h]) => new THREE.Vector2(r, h)), 72).rotateX(Math.PI / 2);
for (let i = 0; i < MEDAL.attributes.position.count; i += 1) {
  const pos = MEDAL.attributes.position;
  const side = Math.sign(pos.getZ(i));
  MEDAL.attributes.uv.setXY(i, 0.5 + side * pos.getX(i), 0.5 + pos.getY(i));
}
SHARED.add(MEDAL);

const UP = new THREE.Vector3(0, 1, 0);
const beamMiddle = new THREE.Vector3();
const beamAlong = new THREE.Vector3();

// A bar from a to b: `across` wide and `tall` thick. For bars that run
// mostly down the hill, `tall` is the up-and-down size.
function beam(a, b, across, tall = across) {
  beamAlong.copy(b).sub(a);
  const length = beamAlong.length();
  quaternion.setFromUnitVectors(UP, beamAlong.normalize());
  return new THREE.Matrix4().compose(beamMiddle.copy(a).add(b).multiplyScalar(0.5), quaternion, scaleVector.set(across, length, tall));
}

// A filled gable under the two pitched tile planes.
const gable = new THREE.Shape();
gable.moveTo(-0.5, 0);
gable.lineTo(0.5, 0);
gable.lineTo(0, 1);
gable.closePath();
const GABLE = new THREE.ExtrudeGeometry(gable, { depth: 1, bevelEnabled: false });
GABLE.translate(0, 0, -0.5);

/* ---------- The scene ---------- */

export function createScene(container) {
  const quality = pickQuality();
  const frames = frameQuality(FRAME_LEVELS.length - 1, quality.initial, quality.bestLevel);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  let pixelRatio = quality.maxRatio;
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.append(renderer.domElement);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 8000);

  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
  scene.add(hemisphere);
  // A broad fill near the shop camera lets the player inspect dark fabric
  // and skin even when the selected hill puts the sun behind the rider.
  const shopFill = new THREE.PointLight('#fff1df', 0, 8, 2);
  scene.add(shopFill);
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 300 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.014;
  scene.add(sun, sun.target);
  const sceneryView = sceneryCamera(camera, sun, softwareRasterizer(renderer), quality.name === 'low');
  let lightDirection = new THREE.Vector3(0.3, 1, 0.2).normalize();

  const sky = createSky(1800, { detail: quality.name === 'high' });
  scene.add(sky.mesh);
  scene.fog = new THREE.FogExp2(0xffffff, 0.003);

  // Capture the hill once for roughness-filtered reflections in glass,
  // metal and varnish. The same probe serves all copies of its scenery.
  const pmrem = new THREE.PMREMGenerator(renderer);
  let environment = null;
  function updateEnvironment() {
    const z = 32;
    const position = new THREE.Vector3(hill.center(z), hill.base(z) + 2.1, z);
    sun.target.position.copy(position);
    sun.position.copy(position).addScaledVector(lightDirection, 120);
    sky.mesh.position.copy(position);
    const hidden = scene.children.filter((object) => object.visible && object !== world && object !== sky.mesh && !object.isLight && object !== sun.target);
    hidden.forEach((object) => { object.visible = false; });
    scene.environment = null;
    // All six cube views share this light and the same stationary casters.
    // Update the shadow on the first face and reuse it for the other five.
    const autoShadow = sun.shadow.autoUpdate;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    try {
      const size = quality.name === 'high' ? 256 : 128;
      const next = pmrem.fromScene(scene, 0, 0.15, 8000, { size, position });
      environment?.dispose();
      environment = next;
    } finally {
      sun.shadow.autoUpdate = autoShadow;
      sun.shadow.needsUpdate = true;
      hidden.forEach((object) => { object.visible = true; });
      scene.environment = environment?.texture || null;
    }
    scene.environmentIntensity = 0.65;
  }

  // The scene is drawn with smooth edges (multisampling) into a bright
  // picture, then finished: glow, sun shafts, flares and the color grade.
  const pipeline = createPipeline(renderer, scene, camera, {
    full: quality.name === 'high',
    contactAO: quality.name === 'high',
    compactHDR: quality.name === 'low',
    msaa: quality.msaa,
    halfBloom: quality.name === 'low',
  });

  const dot = softDotTexture();
  const effects = createEffects(scene, dot);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: dot, color: '#29231e', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  contact.geometry.rotateX(-Math.PI / 2);
  contact.renderOrder = 1;
  scene.add(contact);
  const contactNormal = new THREE.Vector3();
  const contactAlong = new THREE.Vector3();
  const contactSide = new THREE.Vector3();
  const contactFrame = new THREE.Matrix4();

  // In the air: snow in the mountains, cherry petals by the sea, blowing
  // sand in the desert, drifting seeds over the meadow. Points in a box
  // that follows the camera.
  const weatherCount = quality.name === 'high' ? 760 : 360;
  const weatherPositions = new Float32Array(weatherCount * 3);
  const weatherRand = random(9);
  for (let i = 0; i < weatherCount; i += 1) {
    weatherPositions[i * 3] = (weatherRand() - 0.5) * 90;
    weatherPositions[i * 3 + 1] = weatherRand() * 40;
    weatherPositions[i * 3 + 2] = (weatherRand() - 0.5) * 90;
  }
  const weatherGeometry = new THREE.BufferGeometry();
  weatherGeometry.setAttribute('position', new THREE.BufferAttribute(weatherPositions, 3));
  const weatherMaterial = new THREE.PointsMaterial({ color: 0xffffff, map: dot, size: 0.4, transparent: true, opacity: 0.9, depthWrite: false });
  const weather = new THREE.Points(weatherGeometry, weatherMaterial);
  weather.frustumCulled = false;
  scene.add(weather);
  const WEATHER = {
    meadow: { color: '#d8d4c9', size: 0.055, fall: 0.3, drift: 0.9, opacity: 0.45 },
    mountain: { color: '#ffffff', size: 0.13, fall: 2.1, drift: 0.6, opacity: 0.95 },
    sea: { color: '#ffb7d2', size: 0.10, fall: 1.1, drift: 2.2, opacity: 0.95 },
    desert: { color: '#f3d29b', size: 0.14, fall: 0.2, drift: 7, opacity: 0.6 },
  };

  // Pictures are fetched once and kept. One that fails to load comes back
  // as null, and the code-drawn stand-in is used instead.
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

  // All the pictures of a hill, by what they are for.
  async function loadArt(name) {
    const entries = await Promise.all(Object.entries(ART[name]).map(async ([key, value]) => {
      if (Array.isArray(value)) {
        return [key, (await Promise.all(value.map(loadImage))).filter(Boolean)];
      }
      return [key, await loadImage(value)];
    }));
    return Object.fromEntries(entries);
  }

  let art = {};
  let building = 0;
  let world = null;
  let scenarioName = 'meadow';
  let hill = null;
  let style = null;
  let slots = [];
  let detailDistances = [];
  let streetEntrances = [];
  let sites = [];
  let residentialLanes = [];
  let lakeVillage = null;
  let gradedLots = [];
  let backdrop = null;
  let coast = null;
  let shade = null;
  let terrainVertices = null;
  let train = null;
  let lakeRail = null;
  let lakeLine = null;
  let lift = null;
  const windTime = { value: 0 };
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let shownLap = null;
  let letters = [];
  let sea = null;
  let width = 1;
  let height = 1;
  const owned = new Set();
  const pictureSources = new WeakMap();
  let normalMaps = new WeakMap();

  function own(thing) {
    owned.add(thing);
    return thing;
  }

  function texture(made, repeatX = 1, repeatY = repeatX) {
    made.repeat.set(repeatX, repeatY);
    made.anisotropy = anisotropy;
    return own(made);
  }

  function disposeWorld() {
    if (!world) {
      return;
    }
    scene.remove(world);
    const resources = new Set(owned);
    world.traverse((object) => {
      if (object.geometry && !object.userData.sharedGeometry && !SHARED.has(object.geometry)) {
        resources.add(object.geometry);
      }
      if (object.isInstancedMesh) object.dispose();
      if (object.customDepthMaterial) resources.add(object.customDepthMaterial);
      if (object.material && !object.userData.sharedMaterial) {
        for (const material of [object.material].flat()) resources.add(material);
      }
    });
    resources.forEach((thing) => thing.dispose());
    terrainVertices = null;
    owned.clear();
    normalMaps = new WeakMap();
    plantMaps.clear();
    world = null;
    slots = [];
    detailDistances = [];
    backdrop = null;
    coast = null;
    shade = null;
    train = null;
    lakeRail = null;
    lakeLine = null;
    lakeVillage = null;
    lift = null;
    shownLap = null;
    letters = [];
    sea = null;
  }

  function applyLook(look) {
    sky.apply(look);
    pipeline.look(look);
    pipeline.setSun(sky.sunDirection);
    scene.fog.color.set(look.fog);
    scene.fog.density = look.fogDensity;
    lightDirection = skyDirection(look.sunElevation, look.sunAzimuth);
    sun.color.set(look.sunColor);
    sun.intensity = look.sunPower;
    hemisphere.color.set(look.hemiSky);
    hemisphere.groundColor.set(look.hemiGround);
    hemisphere.intensity = look.hemiPower;
    renderer.toneMappingExposure = look.exposure;
  }

  // A picture as a surface. Repeats are mirrored, so no seam shows even
  // if the picture's edges don't match.
  function picture(image, wrap = THREE.MirroredRepeatWrapping) {
    const made = new THREE.Texture(image);
    // Allow different UV transforms with one GPU upload per image/sampler.
    if (pictureSources.has(image)) made.source = pictureSources.get(image);
    else pictureSources.set(image, made.source);
    made.colorSpace = THREE.SRGBColorSpace;
    made.wrapS = wrap;
    made.wrapT = wrap;
    made.anisotropy = anisotropy;
    made.needsUpdate = true;
    return own(made);
  }

  // Bumps worked out from a surface's own picture, tiled the same way.
  function bumpsOf(map, strength = 2.5) {
    const image = map.image;
    if (!normalMaps.has(image)) normalMaps.set(image, new Map());
    const depths = normalMaps.get(image);
    let bumps;
    if (depths.has(strength)) {
      bumps = depths.get(strength).clone();
    } else {
      const size = { width: Math.min(512, image.width), height: Math.min(512, image.height) };
      bumps = normalMapFrom(image, { strength, size });
      depths.set(strength, bumps);
    }
    matchTiling(bumps, map);
    bumps.anisotropy = anisotropy;
    return own(bumps);
  }

  /* ---------- The hillside ---------- */

  // Lumps and hollows that match up where one lap meets the next.
  function rough(x, z) {
    return Math.sin(x * 0.11 + Math.sin(TURN * 5 * z) * 1.7) * 0.5
      + Math.sin(TURN * 13 * z + x * 0.05) * 0.3
      + Math.sin(x * 0.31 + TURN * 29 * z) * 0.2;
  }

  // Site the buildings before grading the hillside or scattering plants.
  function planSites() {
    if (scenarioName === 'japan') {
      lakeLine = lakeRailAlignment(hill);
      const district = residentialLots(hill, HALF_WIDTH);
      lakeVillage = lakesideVillage(hill, HALF_WIDTH);
      residentialLanes = district.lanes;
      sites = [...shoppingStreet(hill, HALF_WIDTH), ...district.houses, ...lakeVillage.houses];
      gradedLots = [...sites, ...district.lanes];
      return;
    }
    const lots = { meadow: 12, sea: 27, mountain: 4, desert: 0 }[scenarioName];
    const rand = random(hill.spec.seed + 778);
    sites = [];
    gradedLots = [];
    for (let i = 0; i < lots; i += 1) {
      const z = (i + 0.5) * LAP / lots + rand() * 4;
      let setback = 5.8 + rand() * 6 + (i % 3) * 2;
      if (scenarioName === 'mountain' && (i === 0 || i === 2)) {
        const patrol = i === 2;
        const halfWidth = patrol ? 3.9 : 5.2;
        const front = patrol ? 4.2 : 5;
        setback = front + 4.1;
        const x = hill.center(z) - style.seaSide * (HALF_WIDTH + setback);
        const floor = Math.max(hill.base(z - halfWidth), hill.base(z + halfWidth)) + 0.7;
        const site = { x, z, setback, halfWidth, front, back: front - 0.8, floor, patrol };
        gradedLots.push(site);
        sites.push(site);
      } else if (scenarioName === 'sea' && [0, 6, 12, 19, 24].includes(i)) {
        const x = hill.center(z) - style.seaSide * (HALF_WIDTH + 8.6);
        const row = terracePlots(x, z, Math.round(i / 3), hill.base);
        gradedLots.push(...row);
        sites.push({ x, z, row });
      } else if (scenarioName === 'sea' && [2, 5, 7].includes(i)) {
        const loggia = i === 5;
        setback = loggia ? 8.3 : 7;
        const x = hill.center(z) - style.seaSide * (HALF_WIDTH + setback);
        const halfWidth = loggia ? 6.8 : 5.0;
        const floor = Math.max(hill.base(z - halfWidth), hill.base(z + halfWidth)) + 0.30;
        const lot = { x, z, setback, halfWidth, front: loggia ? 3.3 : 4.2, back: loggia ? 7.0 : 3.0, floor };
        gradedLots.push(lot);
        sites.push(lot);
      } else {
        sites.push({ x: hill.center(z) - style.seaSide * (HALF_WIDTH + setback), z, setback });
      }
    }
  }

  // Distances are negative inside the graded rectangle, positive outside.
  function lotDistance(lot, x, z) {
    const bank = (lot.x - x) * (lot.side ? -lot.side : style.seaSide);
    return Math.max(Math.abs(z - lot.z) - lot.halfWidth, bank - lot.back, -bank - lot.front);
  }

  // The shoulder gives way to a cliff on one side and a rising bank on the other.
  function ground(x, z, middle = hill.center(z), base = hill.base(z), lots = gradedLots) {
    const u = x - middle;
    const s = Math.abs(u) - HALF_WIDTH;
    // House foundations and stair cuts start behind the paved sidewalk.
    // Keep its two terrain columns on street grade, including at a bend
    // where subtracting the road centre can move an edge by a fraction.
    const villagePavement = scenarioName === 'japan' && Math.sign(u) !== style.seaSide;
    if (s <= 0 || (villagePavement && s <= 2.01)) {
      return base;
    }
    const lumps = rough(x, z) * Math.min(1, s / 10);
    if (Math.sign(u) === style.seaSide) {
      let y = base - s * 0.1 + lumps * 1.6;
      if (s > style.shoulder) {
        // The cliff, with ledges and gullies cut into it.
        const drop = (s - style.shoulder) ** 1.35 * 1.3;
        y -= drop * (1 + 0.16 * Math.sin(TURN * 17 * z + x * 0.08) + 0.1 * Math.sin(TURN * 41 * z));
      }
      return lakeVillage ? lakeVillage.grade(x, z, y) : y;
    }
    const relief = scenarioName === 'japan' ? woodedBank(s, TURN * z) : s * style.bank + s * s * 0.0035;
    const bank = relief + lumps * 2.4;
    let surface = base + bank;
    if (art.pavement) surface = base + bank * smoothstep(2.6, 6.8, s);
    for (const lot of lots) {
      const distance = lotDistance(lot, x, z);
      if (distance >= 4.3) continue;
      let level = lot.floor - 0.36;
      if (lot.lane) level = THREE.MathUtils.lerp(lot.foot, lot.floor, THREE.MathUtils.clamp((x - lot.entry) / (lot.top - lot.entry), 0, 1)) - 0.48;
      const cut = lot.house ? level : Math.min(surface, level);
      surface = THREE.MathUtils.lerp(cut, surface, smoothstep(1.6, 4.3, distance));
    }
    if (villagePavement) return THREE.MathUtils.lerp(base, surface, smoothstep(2.0, 4.0, s));
    return surface;
  }

  function paint(x, z, u, color, palette) {
    const s = Math.abs(u) - HALF_WIDTH;
    const n = rough(x * 1.7 + 40, z) * 0.5 + 0.5;
    color.copy(palette.ground[0]).lerp(palette.ground[1], n);
    if (style.flowers && s > 1.5) {
      // Drifts of flowers.
      const patch = Math.sin(x * 0.09 + Math.sin(TURN * 7 * z) * 2.4) * Math.sin(TURN * 11 * z + x * 0.04);
      if (patch > 0.3) {
        const pick = palette.flowers[Math.floor(n * 7.9) % palette.flowers.length];
        color.lerp(pick, Math.min(0.7, (patch - 0.3) * 3));
      }
    }
    if (Math.sign(u) === style.seaSide) {
      color.lerp(palette.rock[n > 0.5 ? 0 : 1], smoothstep(style.shoulder - 2, style.shoulder + 9, s));
    } else {
      color.lerp(palette.far, smoothstep(26, 100, s) * 0.85);
    }
    // A photo of the ground has its own colors: only tint it lightly.
    if (art.ground) {
      color.lerp(palette.white, 0.72);
    }
  }

  function buildTerrain(group) {
    const rows = LAP / ROW;
    const cols = ACROSS.length;
    const count = (rows + 1) * cols;
    const positions = new Float32Array(count * 3);
    terrainVertices = positions;
    const colors = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const color = new THREE.Color();
    const palette = {
      ground: style.ground.map((value) => new THREE.Color(value)),
      flowers: style.flowers?.map((value) => new THREE.Color(value)),
      rock: style.rock.map((value) => new THREE.Color(value)),
      far: new THREE.Color(style.far), white: new THREE.Color('#ffffff'),
    };
    for (let r = 0; r <= rows; r += 1) {
      const z = r * ROW;
      const middle = hill.center(z);
      const base = hill.base(z);
      const lots = gradedLots.filter((lot) => Math.abs(z - lot.z) - lot.halfWidth < 4.3);
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const x = middle + ACROSS[c];
        positions[i * 3] = x;
        positions[i * 3 + 1] = ground(x, z, middle, base, lots);
        positions[i * 3 + 2] = z;
        paint(x, z, x - middle, color, palette);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
        uvs[i * 2] = x / 8;
        uvs[i * 2 + 1] = z / 8;
      }
    }
    const indices = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols - 1; c += 1) {
        const a = r * cols + c;
        const b = a + cols;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    // The first and last rows are the same ground: give them the same
    // light, so no line shows where laps meet.
    const normal = geometry.attributes.normal;
    for (let c = 0; c < cols; c += 1) {
      const last = rows * cols + c;
      const nx = normal.getX(c) + normal.getX(last);
      const ny = normal.getY(c) + normal.getY(last);
      const nz = normal.getZ(c) + normal.getZ(last);
      const length = Math.hypot(nx, ny, nz);
      normal.setXYZ(c, nx / length, ny / length, nz / length);
      normal.setXYZ(last, nx / length, ny / length, nz / length);
    }
    const map = art.ground ? picture(art.ground) : texture(groundTexture(scenarioName));
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, map, normalMap: bumpsOf(map, 3), roughness: style.roughness, envMapIntensity: 0.5,
    });
    rockOnSteepGround(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.fixedScenery = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Where the ground is steep nothing grows: it shows bare rock. With a
  // picture of rock, that is laid on the cliff face; without one, layers
  // and cracks are worked out.
  function rockOnSteepGround(material) {
    const light = new THREE.Color(style.rock[0]);
    const dark = new THREE.Color(style.rock[1]);
    const rockMap = art.rock ? picture(art.rock) : null;
    const soil = art.soil ? picture(art.soil, THREE.RepeatWrapping) : null;
    const villageBank = scenarioName === 'japan';
    material.onBeforeCompile = (shader) => {
      shade.apply(shader);
      shader.uniforms.soilMap = { value: soil };
      shader.uniforms.rockLight = { value: light };
      shader.uniforms.rockDark = { value: dark };
      shader.uniforms.rockMap = { value: rockMap };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRockAt;\nvarying vec3 vRockNormal;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvRockNormal = normalize(mat3(modelMatrix) * objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          ${rockMap ? '#define ROCK_PICTURE' : ''}
          ${soil ? '#define WORN_GRASS' : ''}
          ${villageBank ? '#define VILLAGE_BANK' : ''}
          uniform sampler2D soilMap;
          uniform vec3 rockLight;
          uniform vec3 rockDark;
          uniform sampler2D rockMap;
          varying vec3 vRockAt;
          varying vec3 vRockNormal;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          #ifdef WORN_GRASS
            // Exposed grass, packed soil and living turf break up at
            // different scales across a hillside.
            vec2 p = vRockAt.xz;
            float exposure = .5 + .22 * sin(p.x * .093 + sin(p.y * .047))
                                + .18 * sin(p.y * .12 + .8 * sin(p.x * .19));
            vec2 soilUV = mat2(.8, .6, -.6, .8) * p * .25;
            vec3 worn = texture2D(soilMap, soilUV).rgb;
            diffuseColor.rgb = mix(diffuseColor.rgb, worn, .36 + .61 * smoothstep(.13, .88, exposure));
          #endif
          vec3 bankNormal = normalize(vRockNormal);
          float steep = 1.0 - smoothstep(0.5, 0.72, bankNormal.y);
          #ifdef ROCK_PICTURE
            // The cliff runs along z, so the picture is laid along z and up.
            vec3 rock = texture2D(rockMap, vec2(vRockAt.z + vRockAt.x * 0.4, vRockAt.y) * 0.03).rgb;
            rock *= 0.82 + 0.3 * texture2D(rockMap, vec2(vRockAt.z, vRockAt.y) * 0.006).g;
            #ifdef VILLAGE_BANK
              // A cutting can face the street or the side of a house lot.
              // Project stone onto both vertical planes at metre scale.
              vec2 walls = pow(abs(bankNormal.xz), vec2(3.0));
              float across = walls.x / max(0.001, walls.x + walls.y);
              vec3 cut = mix(texture2D(rockMap, vRockAt.xy * 0.28).rgb,
                             texture2D(rockMap, vRockAt.zy * 0.28).rgb, across);
              float mineral = dot(cut, vec3(0.25, 0.63, 0.12));
              rock = mix(cut, mineral * vec3(0.94, 0.88, 0.74), 0.58);
              // Small outcrops interrupt the turf rather than marking
              // all faces at exactly the same slope.
              float ledge = bankNormal.y + 0.22 * (mineral - 0.25);
              steep = 1.0 - smoothstep(0.52, 0.83, ledge);
            #endif
          #else
            float sway = sin(vRockAt.x * 0.07 + vRockAt.z * 0.05) * 2.5 + sin(vRockAt.z * 0.021) * 4.0 + sin(vRockAt.x * 0.31 + vRockAt.z * 0.27) * 0.8;
            float layer = vRockAt.y * 0.5 + sway;
            float strata = smoothstep(0.1, 0.9, abs(fract(layer * 0.37) - 0.5) * 2.0) * 0.45 + (sin(layer * 2.3 + sin(layer * 0.7) * 2.0) * 0.5 + 0.5) * 0.35 + 0.1;
            float cracks = smoothstep(0.9, 1.0, sin(vRockAt.x * 0.9 + sin(vRockAt.y * 0.4) * 2.0) * sin(vRockAt.z * 0.8 + vRockAt.y * 0.3));
            vec3 rock = mix(rockDark, rockLight, strata) * (1.0 - cracks * 0.45);
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);`);
    };
    material.customProgramCacheKey = () => `hill-rock-${Boolean(rockMap)}-${Boolean(soil)}-${villageBank}`;
  }

  // The strip the rider goes down, laid just above the hillside.
  function buildTrack(group) {
    const rows = LAP / ROW;
    const half = HALF_WIDTH + 1.5;
    // Share the hillside's lateral edges. A wide, sloping road triangle
    // crossing the kerb can dip below the soil and expose grass in the paint.
    const offsets = [-half, ...ACROSS.filter((x) => Math.abs(x) < half), half];
    const across = offsets.length - 1;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let r = 0; r <= rows; r += 1) {
      const z = r * ROW;
      const middle = hill.center(z);
      for (let c = 0; c <= across; c += 1) {
        const x = middle + offsets[c];
        // Barely above the hillside, or it would cover a thin snowboard.
        positions.push(x, terrainSurface(x, z) + 0.012, z);
        uvs.push((offsets[c] + half) / (2 * half), z / 16);
      }
    }
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < across; c += 1) {
        const a = r * (across + 1) + c;
        const b = a + across + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const map = texture(trackTexture(scenarioName, { ground: art.ground, track: art.track, path: art.path }));
    map.wrapT = THREE.MirroredRepeatWrapping;
    const grain = art.track ? picture(art.track) : map;
    const normals = bumpsOf(grain, 1.4);
    normals.repeat.set(12, 9);
    const material = new THREE.MeshStandardMaterial({
      map, normalMap: normals, normalScale: new THREE.Vector2(0.48, 0.48), roughness: style.trackRoughness, envMapIntensity: 0.35,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    // Sample the aggregate at its physical scale. The large map still
    // controls where the road, paint, wheel tracks and shoulders appear.
    const crossingPaint = scenarioName === 'japan';
    material.customProgramCacheKey = () => crossingPaint ? 'sakura-crosswalks' : 'track';
    material.onBeforeCompile = (shader) => {
      shade.apply(shader);
      shader.uniforms.grainMap = { value: grain };
      let roadMap = '#include <map_fragment>';
      if (crossingPaint) {
        shader.uniforms.crossings = { value: new THREE.Vector3(...japanCrossings) };
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 crossings;');
        roadMap = `
          vec3 fromCrossing = abs(vMapUv.y * 16.0 - crossings);
          vec2 asphaltUv = vMapUv;
          if (min(fromCrossing.x, min(fromCrossing.y, fromCrossing.z)) < 2.5 && abs(asphaltUv.x - 0.5) < 0.008) {
            asphaltUv.x += 0.02;
          }
          diffuseColor *= texture2D(map, asphaltUv);
        `;
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D grainMap;')
        .replace('#include <map_fragment>', `${roadMap}
          vec3 detail = texture2D(grainMap, vMapUv * vec2(12., 9.)).rgb;
          diffuseColor.rgb *= 0.79 + 0.39 * sqrt(dot(detail, vec3(0.2126, 0.7152, 0.0722)));
        `);
    };
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    mesh.userData.fixedScenery = true;
    group.add(mesh);
  }

  /* ---------- Scenery ---------- */

  // Plants are pictures stood upright: each one is two or three sheets
  // crossed, so it looks full from every side. `spots` are
  // [{ x, y, z, tall, turn }]; all of one picture's plants are one mesh.
  const plantMaps = new Map();
  function plantMap(image) {
    if (!plantMaps.has(image)) plantMaps.set(image, picture(image, THREE.ClampToEdgeWrapping));
    return plantMaps.get(image);
  }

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
    const map = plantMap(image);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.3, color: '#d9d9d9',
    }));
    mesh.receiveShadow = false;
    mesh.castShadow = shadows;
    if (shadows) {
      // Shadows in the shape of the leaves, not of the sheets.
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4 });
    }
    return mesh;
  }

  // Shares `spots` out between a few pictures and adds one mesh for each.
  function plant(group, pictures, spots, sheets, shadows) {
    pictures.forEach((image, i) => {
      const mine = spots.filter((unused, k) => k % pictures.length === i);
      if (mine.length > 0) {
        group.add(standing(image, mine, sheets, shadows));
      }
    });
  }

  // Interpolate the same triangle that buildTerrain draws. The analytic
  // cliff can sit meters above its coarse outer triangles.
  function terrainSurface(x, z) {
    if (z < 0 || z >= LAP) return ground(x, z);
    const row = Math.floor(z / ROW);
    const v = z / ROW - row;
    const cols = ACROSS.length;
    const start = row * cols * 3;
    const next = start + cols * 3;
    const leftEdge = terrainVertices[start] * (1 - v) + terrainVertices[next] * v;
    const across = x - leftEdge + ACROSS[0];
    const right = ACROSS.findIndex((offset) => offset >= across);
    if (right < 1) return ground(x, z);
    const left = right - 1;
    const u = (across - ACROSS[left]) / (ACROSS[right] - ACROSS[left]);
    const a = start + left * 3 + 1;
    const b = next + left * 3 + 1;
    if (u + v <= 1) {
      return terrainVertices[a] * (1 - u - v) + terrainVertices[a + 3] * u + terrainVertices[b] * v;
    }
    return terrainVertices[b + 3] * (u + v - 1) + terrainVertices[a + 3] * (1 - v) + terrainVertices[b] * (1 - u);
  }

  // Calls `each(x, y, z, s)` at `count` places beside the strip, between
  // `from` and `to` meters past its edge. `side`: 'sea', 'bank' or 'both'.
  function scatter(rand, count, from, to, side, each) {
    for (let i = 0; i < count; i += 1) {
      const z = rand() * LAP;
      const s = from + rand() * (to - from);
      let sign = style.seaSide;
      if (side === 'bank' || (side === 'both' && rand() < 0.5)) {
        sign = -style.seaSide;
      }
      const x = hill.center(z) + sign * (HALF_WIDTH + s);
      if (art.pavement && sign !== style.seaSide && s < 2.75) continue;
      if (gradedLots.some((lot) => lotDistance(lot, x, z) < 1.6)) continue;
      if (scenarioName === 'japan' && teaPlotContains(hill, HALF_WIDTH, x, z, 0.9)) continue;
      if (lakeVillage?.contains(x, z, 1.3)) continue;
      each(x, terrainSurface(x, z), z, s);
    }
  }

  const pointA = new THREE.Vector3();
  const pointB = new THREE.Vector3();

  // A point beside the strip: `out` meters past the edge on `side`.
  function beside(target, z, side, out, lift = 0) {
    const x = hill.center(z) + side * (HALF_WIDTH + out);
    return target.set(x, ground(x, z) + lift, z);
  }

  // The color of a piece of stonework: its own when drawn plain, nearly
  // white under a picture of stones, which has colors of its own.
  function stone(color) {
    return art.wall ? '#e8e8e8' : color;
  }

  // What marks the edges: a wooden fence, a guardrail and a stone wall,
  // safety nets, or posts with a rope.
  function buildEdges(props, walls) {
    const colors = style.piece;
    const span = 4;
    for (let z = 0; z < LAP; z += span) {
      [-1, 1].forEach((side) => {
        const seaward = side === style.seaSide;
        const post = beside(pointA, z, side, 0.9);
        if (style.edge === 'fence') {
          props.add(CYLINDER, place(post.x, post.y + 0.55, post.z, 0, 0.16, 1.1, 0.16), '#aa9683', 0.18);
          [0.45, 0.9].forEach((up) => {
            props.add(BOX, beam(beside(pointA, z, side, 0.9, up), beside(pointB, z + span, side, 0.9, up), 0.09, 0.14), '#c4ad91', 0.20);
          });
        }
        if (style.edge === 'guard' && !seaward && !streetEntrances.some((entry) => Math.abs(entry - z - span / 2) < 3.4)) {
          walls.add(BOX, beam(beside(pointA, z, side, 2.65, 0.40), beside(pointB, z + span + 0.05, side, 2.65, 0.40), 0.55, 1.1), stone(z % 8 === 0 ? '#b9b2a3' : '#a9a294'), 0, 2.5);
        }
        if (style.edge === 'rope') {
          props.add(CYLINDER, place(post.x, post.y + 0.45, post.z, 0, 0.18, 0.9, 0.18), colors.post);
          props.add(BOX, beam(beside(pointA, z, side, 0.9, 0.78), beside(pointB, z + span, side, 0.9, 0.78), 0.05, 0.05), '#e8d8b0');
        }
      });
    }
  }

  // A gate over the strip.
  function gate(props, walls, z) {
    const half = HALF_WIDTH + 1.8;
    const middle = hill.center(z);
    const y = hill.base(z) - 0.4;
    const left = middle - half;
    const right = middle + half;
    if (style.gate === 'torii') {
      const lacquer = '#a54631';
      for (const side of [-1, 1]) {
        const foot = middle + side * half;
        const crown = foot - side * 0.38;
        const groundY = terrainSurface(foot, z);
        walls.add(CYLINDER, place(foot, groundY + 0.19, z, 0, 1.02, 0.38, 1.02), stone('#8f8e83'), 0, 2.2);
        props.add(CYLINDER, beam(new THREE.Vector3(foot, groundY + 0.28, z), new THREE.Vector3(crown, y + 8.92, z), 0.64), lacquer);
        props.add(CYLINDER, place(foot, groundY + 0.77, z, 0, 0.68, 0.9, 0.68), '#44423d');
        props.add(BOX, place(crown, y + 8.86, z, 0, 1.08, 0.29, 0.94), '#8a4835');
        props.add(BOX, place(crown + side * 0.45, y + 7.33, z, 0, 0.22, 0.23, 0.66), '#725042');
      }
      // The ends of the copper cap turn up beyond the pillars.
      const cap = (x, up) => new THREE.Vector3(middle + x, y + up + 0.53 * (Math.abs(x) / (half + 2.0)) ** 4, z);
      for (let j = 0; j < 16; j += 1) {
        const x = (j / 8 - 1) * (half + 2.0);
        const next = ((j + 1) / 8 - 1) * (half + 2.0);
        for (const [up, h, d, tint] of [[9.08, 0.34, 0.84, lacquer], [9.31, 0.18, 1.04, '#48453e'], [9.45, 0.13, 1.20, '#555e57']]) {
          const start = cap(x, up), end = cap(next, up);
          const delta = end.clone().sub(start);
          const mid = start.lerp(end, 0.5);
          const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(delta.y, delta.x));
          props.add(BOX, new THREE.Matrix4().compose(mid, rotation, new THREE.Vector3(delta.length() + 0.015, h, d)), tint);
        }
      }
      props.add(BOX, place(middle, y + 7.24, z, 0, half * 2 + 1.3, 0.42, 0.42), lacquer);
      props.add(BOX, place(middle, y + 8.11, z, 0, 0.61, 1.52, 0.38), '#95503a');
    }
    if (style.gate === 'timber') {
      [left, right].forEach((x) => props.add(CYLINDER, place(x, y + 3.6, z, 0, 0.5, 7.2, 0.5), '#7a5534'));
      props.add(CYLINDER, beam(pointA.set(left - 1, y + 7, z), pointB.set(right + 1, y + 7, z), 0.45), '#8a6a45');
      // Bunting.
      const flags = ['#ff5fb4', '#ffd23f', '#35c8ff', '#7cff6a', '#ff7a1a'];
      for (let i = 0; i < 15; i += 1) {
        const t = (i + 0.5) / 15;
        const sag = Math.sin(t * Math.PI) * 1.2;
        const tie = (j) => new THREE.Vector3(left + (right - left) * j / 15, y + 6.75 - Math.sin(j / 15 * Math.PI) * 1.2, z);
        props.add(CYLINDER, beam(tie(i), tie(i + 1), 0.035), '#76644b');
        props.add(BLADE, place(left + (right - left) * t, y + 6.3 - sag, z, 0, 0.7, -0.9, 0.08), flags[i % flags.length]);
      }
    }
    if (style.gate === 'stone') {
      if (z !== 370) {
        const arch = sandstoneArch(half, z * 0.032, z === 590);
        walls.add(arch, place(middle, y, z), '#e6ccac');
        arch.dispose();
        return;
      }
      const stonework = (x, cy, width, height, depth) => walls.add(BOX, place(x, y + cy, z, 0, width, height, depth), '#decab3', 0, 3.4);
      for (const x of [left - 0.6, right + 0.6]) {
        stonework(x, 0.2, 3.25, 1.8, 3.15);
        for (let i = 0; i < 7; i += 1) stonework(x + 0.05 * Math.sin(i * 3), 1.5 + i * 0.97, 2.75 - i * 0.09, 0.95, 2.55 - i * 0.06);
        stonework(x, 8.13, 3.15, 0.65, 2.88);
      }
      stonework(middle, 9.12, half * 2 + 4.5, 1.38, 2.47);
      stonework(middle, 9.96, half * 2 + 3, 0.32, 2.04);
    }
  }

  function frontsMaterial() {
    if (art.facade) {
      const map = picture(art.facade, THREE.ClampToEdgeWrapping);
      return new THREE.MeshStandardMaterial({
        vertexColors: true, map, normalMap: bumpsOf(map, 1.15), roughness: 0.88, envMapIntensity: 0.45,
      });
    }
    const fronts = windowsTexture('house');
    const finish = texture(fronts.finish);
    return new THREE.MeshStandardMaterial({
      vertexColors: true, map: texture(fronts.map), normalMap: bumpsOf(texture(fronts.height), 3),
      roughnessMap: finish, metalnessMap: finish, roughness: 1, metalness: 1,
    });
  }

  function streetSteps(props, masonry, doorX, doorY, z, side = -style.seaSide) {
    streetEntrances.push(z);
    const sidewalkX = hill.center(z) + side * (HALF_WIDTH + 2.25);
    const walk = doorX - sidewalkX;
    const foot = hill.base(z) + 0.21;
    const rise = doorY - foot;
    const count = Math.max(1, Math.ceil(rise / 0.19));
    for (let i = 0; i < count; i += 1) {
      const x = sidewalkX + walk * (i + 0.5) / count;
      const top = foot + rise * (i + 1) / count;
      const depth = Math.max(0.5, top - terrainSurface(x, z) + 0.65);
      const tread = Math.abs(walk) / count;
      masonry.add(BOX, place(x, top - depth / 2 - 0.06, z, 0, tread + 0.015, depth, 1.46), stone('#9b9486'), 0, 2.0);
      props.add(BOX, place(x, top - 0.035, z, 0, tread + 0.045, 0.07, 1.50), '#a7a295', 0.11);
      if (i % 5 === 0) props.add(CYLINDER, place(x, top + 0.41, z + 0.68, 0, 0.045, 0.82, 0.045), '#454a46');
    }
    props.add(CYLINDER, beam(new THREE.Vector3(sidewalkX, foot + 0.92, z + 0.68),
      new THREE.Vector3(doorX, doorY + 0.83, z + 0.68), 0.052), '#4f514c');
  }

  function buildHouse(batches, rand, z, setback, quadrant, lodge = false) {
    const side = -style.seaSide;
    const x = hill.center(z) + side * (HALF_WIDTH + setback);
    const width = lodge ? 13 : 6.8 + rand() * 2.5;
    const depth = lodge ? 8 : 5.5 + rand() * 1.8;
    const height = lodge ? 6.6 : 5.6 + rand() * 0.8;
    // The front points toward the trail. A stone plinth takes up the fall
    // of the land under the corners without stretching the ground floor.
    const yaw = -side * Math.PI / 2 + (rand() - 0.5) * 0.28;
    const base = ground(x, z) + 0.65;
    shade.building(x, z, height, width * 0.6);
    const origin = place(x, base, z, yaw);
    const add = (batch, shape, dx, dy, dz, w, h, d, color, tile = 0, roll = 0) => {
      const local = place(dx, dy, dz, 0, w, h, d);
      if (roll) {
        local.compose(spot.set(dx, dy, dz), quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll), scaleVector.set(w, h, d));
      }
      batch.add(shape, origin.clone().multiply(local), color, 0, tile);
    };
    const { houses, windows, tiles, walls, big } = batches;
    add(walls, BOX, 0, -2.2, 0, width + 0.32, 4.5, depth + 0.32, stone('#b3aa9a'), 2.3);
    const shell = houseShell(width, height, depth, quadrant);
    houses.add(shell.wall, origin, '#e6dfd4');
    windows.add(shell.glass, origin, '#c6dae1');
    shell.wall.dispose();
    shell.glass.dispose();
    // The window sills project beyond the plaster and catch the sun from above.
    const sill = (u, v, length) => add(big, BOX, (u - 0.5) * width, v * height - 0.035, depth / 2 + 0.04, width * length, 0.075, 0.18, '#8e8374');
    const upperWindows = [
      [[0.264, 0.65, 0.175], [0.771, 0.65, 0.187]],
      [[0.315, 0.657, 0.265], [0.68, 0.657, 0.236]],
      [[0.207, 0.649, 0.223], [0.83, 0.649, 0.21]],
      [[0.249, 0.642, 0.187], [0.767, 0.642, 0.197]],
    ];
    upperWindows[quadrant].forEach(([u, v, span]) => sill(u, v, span));
    const eave = width / 2 + 0.5;
    const pitch = lodge ? 0.52 : 0.37;
    const rise = Math.tan(pitch) * eave;
    add(big, GABLE, 0, height - 0.04, 0, width, rise, depth, lodge ? '#6e5039' : '#b5a995');
    const roofColor = lodge ? '#ecf1f3' : ['#a68872', '#657077', '#8a7369', '#c28a76'][quadrant];
    for (const sign of [-1, 1]) {
      add(tiles, BOX, sign * eave / 2, height + rise / 2, 0, eave / Math.cos(pitch), 0.2, depth + 1.0, roofColor, 1.8, -sign * pitch);
      add(big, BOX, sign * eave, height - 0.10, 0, 0.14, 0.23, depth + 1, '#4f443a');
      add(big, CYLINDER, sign * (width / 2 + 0.05), height * 0.48, depth / 2 - 0.15, 0.09, height, 0.09, '#71685a');
    }
    for (const end of [-1, 1]) {
      const face = end * (depth / 2 + 0.055);
      for (const side of [-1, 1]) {
        add(big, BOX, side * eave / 2, height + rise / 2 - 0.07, face + end * 0.35,
          eave / Math.cos(pitch), 0.19, 0.17, '#625448', 0, -side * pitch);
      }
      const atticY = height + rise * 0.38;
      add(big, BOX, 0, atticY, face, 0.90, 0.57, 0.12, '#4a4740');
      for (let blade = -2; blade <= 2; blade += 1) {
        add(big, BOX, 0, atticY + blade * 0.10, face + end * 0.08, 0.82, 0.045, 0.085, '#958779');
      }
      if (lodge) {
        add(big, BOX, 0, height + rise / 2, face, 0.22, rise, 0.19, '#483b2e');
        add(big, BOX, 0, height + 0.11, face, width, 0.22, 0.20, '#483b2e');
      }
    }
    add(big, BOX, -width * 0.21, height + rise * 0.85, -depth * 0.24, 0.58, 1.65, 0.7, '#877366');
    add(big, BOX, -width * 0.21, height + rise * 0.85 + 0.85, -depth * 0.24, 0.71, 0.13, 0.84, '#4e4947');
    add(tiles, BOX, 0, height + rise + 0.095, 0, 0.24, 0.24, depth + 1.1, roofColor, 1.8);
    const veranda = lodge || quadrant === 1;
    const porchWidth = veranda ? width * 0.95 : width * 0.42;
    const reach = veranda ? 1.55 : 0.95;
    for (const sign of [-1, 1]) {
      add(big, BOX, sign * (porchWidth / 2 - 0.1), 1.24, depth / 2 + reach - 0.08, 0.13, 2.5, 0.13, '#605041');
    }
    add(tiles, BOX, 0, 2.56, depth / 2 + reach / 2, porchWidth + 0.4, 0.16, reach + 0.4, roofColor, 1.8);
    add(walls, BOX, 0, -0.3, depth / 2 + reach / 2, porchWidth, 0.65, reach, stone('#b3aa9a'), 2.3);
    const front = depth / 2 + reach - 0.06;
    if (veranda) {
      // Leave the centre clear for the flight of steps.
      const wing = (porchWidth - 1.8) / 2;
      for (const side of [-1, 1]) {
        const center = side * (0.9 + wing / 2);
        for (const y of [0.41, 0.91]) add(big, BOX, center, y, front, wing, 0.08, 0.10, '#675545');
        const posts = Math.ceil(wing / 0.9);
        for (let p = 0; p <= posts; p += 1) add(big, BOX, side * (0.9 + p * wing / posts), 0.48, front, 0.08, 0.96, 0.08, '#655444');
      }
    }
    const lightX = (quadrant === 1 ? 0.025 : 0.16) * width;
    add(big, BOX, lightX, 1.94, depth / 2 + 0.06, 0.18, 0.29, 0.12, '#454541');
    add(big, BOX, lightX, 1.94, depth / 2 + 0.13, 0.125, 0.18, 0.05, '#ddcba5');
    if (scenarioName === 'sea') {
      const threshold = new THREE.Vector3(0, 0, depth / 2 + reach).applyMatrix4(origin);
      streetSteps(big, walls, threshold.x, threshold.y, threshold.z);
      return;
    }
    for (let step = 0; step < 6; step += 1) {
      add(walls, BOX, 0, -0.2 - step * 0.18 - 1, depth / 2 + reach + 0.16 + step * 0.32, 1.65, 2, 0.34, stone('#b3aa9a'), 2.3);
    }
  }

  // A stone viaduct along the bank, with a train on it.
  function buildViaduct(props, walls) {
    const side = -style.seaSide;
    const out = 58;
    const top = (z) => -(z / LAP) * DROP + 53 + Math.sin(z * TURN) * 3;
    const railX = (z) => side * (HALF_WIDTH + out) + 7 * Math.sin(z * TURN);
    const pointOnRail = (z) => new THREE.Vector3(railX(z), top(z), z);
    for (let z = 0; z < LAP; z += 16) {
      const x = railX(z);
      const deck = top(z);
      const tall = Math.max(6, deck - ground(x, z) + 4);
      walls.add(BOX, place(x, deck - tall / 2, z, 0, 3.4, tall, 3), stone(z % 32 === 0 ? '#cfc6b2' : '#c3baa6'), 0, 5);
      const next = pointOnRail(z + 16);
      const here = new THREE.Vector3(x, deck, z);
      walls.add(BOX, beam(here, next, 5, 1.4), stone('#d6cdb9'), 0, 5);
      for (const offset of [-0.72, 0.72]) {
        props.add(BOX, beam(new THREE.Vector3(x + offset, deck + 0.78, z), new THREE.Vector3(next.x + offset, next.y + 0.78, z + 16), 0.08, 0.12), '#595752');
      }
      // The stone spandrel fills the space between a round opening and
      // the sloping deck. The extruded curve also gives it a solid soffit.
      const span = new THREE.Shape();
      span.moveTo(0, 0);
      span.lineTo(16, 0);
      span.lineTo(16, -8);
      span.lineTo(14.5, -8);
      span.absarc(8, -8, 6.5, 0, Math.PI, false);
      span.lineTo(0, -8);
      span.closePath();
      const arch = new THREE.ExtrudeGeometry(span, { depth: 3.4, bevelEnabled: false, curveSegments: 12 });
      const along = next.clone().sub(here).multiplyScalar(1 / 16);
      const cross = new THREE.Vector3(-along.z, 0, along.x).normalize();
      const transform = new THREE.Matrix4().makeBasis(along, UP, cross);
      transform.setPosition(here.clone().addScaledVector(cross, -1.7));
      walls.add(arch, transform, stone('#bdaf97'), 0, 3.3);
      arch.dispose();
      [-2.4, 2.4].forEach((edge) => {
        walls.add(BOX, beam(new THREE.Vector3(x + edge, deck + 1, z), new THREE.Vector3(next.x + edge, next.y + 1, z + 16), 0.3, 0.8), stone('#c9c0ac'), 0, 5);
      });
    }
    // The carriages share one body mesh. Their axles sample the actual
    // rail profile so each car follows the viaduct through a bend.
    const carriage = new Props();
    const shell = new THREE.RoundedBoxGeometry(2.65, 2.72, 12.8, 2, 0.28);
    carriage.add(shell, place(0, 2.82, 0), '#b5b6a8');
    shell.dispose();
    carriage.add(BOX, place(0, 1.79, 0, 0, 2.67, 0.37, 12.25), '#50746d');
    carriage.add(BOX, place(0, 1.24, 0, 0, 2.24, 0.43, 11.7), '#343738');
    carriage.add(BOX, place(0, 4.21, -1.4, 0, 1.38, 0.26, 3.1), '#777d7a');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        carriage.add(BOX, place(side * 1.328, 3.13, (i - 3) * 1.55, 0, 0.04, 0.85, 1.14), '#344b53');
      }
      carriage.add(BOX, place(0, 3.17, side * 6.402, 0, 1.78, 0.71, 0.03), '#344a50');
      carriage.add(BOX, place(0, 1.10, side * 4.26, 0, 2.47, 0.66, 1.85), '#333738');
    }
    const car = carriage.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.17 }));
    const cars = [car, car.clone(), car.clone()];
    world.add(...cars);
    train = {
      update(time, riderZ) {
        const phase = 123 + time * 8;
        const lap = Math.round((riderZ - phase + LAP * 0.32) / LAP);
        cars.forEach((body, i) => {
          const z = phase + lap * LAP - i * 13.35;
          body.position.copy(pointOnRail(z));
          body.lookAt(railX(z + 2), top(z + 2), z + 2);
        });
      },
    };
  }

  // A chairlift up the bank.
  function buildLift(props) {
    const side = -style.seaSide;
    const span = 64;
    const tops = [];
    const steel = '#626e73';
    const cable = '#383d3e';
    for (let z = 20; z < LAP + 20; z += span) {
      const foot = beside(pointA, z, side, 22);
      props.add(BOX, place(foot.x, foot.y, z, 0, 1.8, 2, 1.8), '#abb2b0');
      props.add(CYLINDER, place(foot.x, foot.y + 6.5, z, 0, 0.65, 13, 0.65), steel);
      props.add(BOX, place(foot.x, foot.y + 12.7, z, 0, 6.5, 0.35, 0.5), steel);
      for (const offset of [-2.8, 2.8]) {
        for (const dz of [-0.85, 0, 0.85]) {
          const axle = new THREE.Vector3(foot.x + offset - 0.12, foot.y + 13, z + dz);
          props.add(CYLINDER, beam(axle, axle.clone().add(new THREE.Vector3(0.24, 0, 0)), 0.70), cable);
        }
      }
      tops.push(new THREE.Vector3(foot.x, foot.y + 13.33, z));
    }
    tops.push(tops[0].clone().add(new THREE.Vector3(0, -DROP, LAP)));
    const cableAt = (out, z, offset) => {
      const section = Math.floor((z - 20) / span);
      const index = THREE.MathUtils.euclideanModulo(section, tops.length - 1);
      const t = (z - 20) / span - section;
      out.lerpVectors(tops[index], tops[index + 1], t);
      out.x += offset;
      out.y -= 1.05 * 4 * t * (1 - t) + DROP * Math.floor(section / (tops.length - 1));
      out.z = z;
      return out;
    };
    for (const offset of [-2.8, 2.8]) {
      for (let z = 20; z < LAP + 20; z += 8) {
        props.add(CYLINDER, beam(cableAt(pointA, z, offset), cableAt(pointB, z + 8, offset), 0.057), cable);
      }
    }
    const chair = new Props();
    const rail = (a, b, width) => chair.add(CYLINDER, beam(new THREE.Vector3(...a), new THREE.Vector3(...b), width), steel);
    rail([0, 0.05, 0], [0.82, -0.74, -0.12], 0.085);
    rail([0.82, -0.74, -0.12], [0.82, -2.42, -0.24], 0.085);
    for (const x of [-0.82, 0.82]) {
      rail([x, -2.48, 0.32], [x, -2.48, -0.28], 0.078);
      rail([x, -2.48, -0.28], [x, -1.75, -0.42], 0.078);
    }
    for (let n = 0; n < 3; n += 1) {
      const x = (n - 1) * 0.54;
      chair.add(BOX, place(x, -2.42, 0, 0, 0.52, 0.12, 0.64), '#454e50');
      chair.add(BOX, place(x, -2.08, -0.32, 0, 0.52, 0.58, 0.10, -0.18), '#975239');
    }
    rail([-0.86, -2.03, 0.32], [0.86, -2.03, 0.32], 0.055);
    const template = chair.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.65 }));
    const chairs = new THREE.InstancedMesh(template.geometry, template.material, 112);
    chairs.frustumCulled = false;
    chairs.castShadow = true;
    world.add(chairs);
    const interval = 24;
    lift = (time, riderZ) => {
      for (let i = 0; i < chairs.count; i += 1) {
        const direction = i % 2 === 0 ? 1 : -1;
        const phase = time * 3.4 * direction;
        const first = Math.floor((riderZ - 185 - phase) / interval);
        const z = (first + Math.floor(i / 2)) * interval + phase;
        cableAt(pointA, z, direction * 2.8);
        matrix.makeRotationY(direction > 0 ? 0 : Math.PI).setPosition(pointA);
        chairs.setMatrixAt(i, matrix);
      }
      chairs.instanceMatrix.needsUpdate = true;
    };
  }

  // Poles with wires along the road.
  function buildPoles(props) {
    if (scenarioName === 'japan') {
      japanUtilities(props, hill, terrainSurface, sites, lakeLine, place, beam);
      return;
    }
    const side = -style.seaSide;
    const tops = [];
    for (let post = 8; post <= LAP + 8; post += 32) {
      // Take the street power lines above the railway's contact wire.
      // Keep the utility mast itself outside the railcar clearance.
      const z = lakeLine && post === 104 ? 93 : post;
      const extension = lakeLine && (post === 104 || post === 136) ? 5.7 : 0;
      const foot = beside(pointA, z, side, 3.2);
      props.add(CYLINDER, place(foot.x, foot.y + (8.8 + extension) / 2, z, 0, 0.24, 8.8 + extension, 0.24), '#8b8f96');
      props.add(BOX, place(foot.x, foot.y + 8.3 + extension, z, 0, 2.2, 0.15, 0.15), '#5a5e66');
      for (const dx of [-0.9, 0.9]) {
        for (let j = 0; j < 3; j += 1) props.add(CYLINDER, place(foot.x + dx, foot.y + 8.41 + extension + j * 0.08, z, 0, 0.19, 0.08, 0.19), '#b7c0b5');
      }
      tops.push(new THREE.Vector3(foot.x, foot.y + 8.64 + extension, z));
    }
    for (let i = 1; i < tops.length; i += 1) {
      [-0.9, 0.9].forEach((offset) => {
        const a = tops[i - 1].clone().setX(tops[i - 1].x + offset);
        const b = tops[i].clone().setX(tops[i].x + offset);
        let previous = a;
        for (let step = 1; step <= 6; step += 1) {
          const t = step / 6;
          const next = a.clone().lerp(b, t);
          next.y -= 0.72 * Math.sin(t * Math.PI);
          props.add(CYLINDER, beam(previous, next, 0.045), '#363534');
          previous = next;
        }
      });
    }
  }

  function buildJapanStreet(far, near, props, masonry, hardware) {
    const surface = (source, roughness, normalStrength) => {
      const map = source ? picture(source, THREE.RepeatWrapping) : null;
      return new THREE.MeshStandardMaterial({ map, normalMap: map && bumpsOf(map, normalStrength), vertexColors: true, roughness });
    };
    const materials = {
      big: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 }),
      small: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 }),
      plaster: surface(art.plaster, 0.9, 1.35),
      timber: surface(art.timber, 0.79, 1.55),
      tiles: surface(art.roof, 0.57, 1.95),
      walls: surface(art.wall, 0.93, 2.15),
      windows: new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, opacity: 0.28, roughness: 0.12, clearcoat: 1, depthWrite: false }),
      shopLights: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      japanSigns: new THREE.MeshStandardMaterial({ map: art.japanSigns && picture(art.japanSigns, THREE.ClampToEdgeWrapping), vertexColors: true, roughness: 0.91, side: THREE.DoubleSide }),
    };
    // At grazing angles a pane reflects the street more strongly. Facing
    // a window head-on reveals the curtains or the stock behind its glass.
    materials.windows.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float grazing = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
        diffuseColor.a = mix(diffuseColor.a, 0.88, pow(grazing, 4.0));
        #include <opaque_fragment>
      `);
    };
    japaneseBuildings(sites, Props, near, far, materials);
    const gates = { lacquer: new Props(), granite: new Props(), timber: new Props(), metal: new Props(), small: props };
    shrineGates(hill, sites.find((lot) => lot.temple), terrainSurface, gates, place, beam);
    const lacquer = new THREE.MeshPhysicalMaterial({
      vertexColors: true, normalMap: materials.timber.normalMap, normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.54, clearcoat: 0.26, clearcoatRoughness: 0.41,
    });
    far.add(gates.lacquer.mesh(lacquer), gates.timber.mesh(materials.timber),
      gates.granite.mesh(surface(art.rock, 0.91, 1.58)),
      gates.metal.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.56, roughness: 0.42 })));
    near.add(parkedBicycles(sites));
    lakeVillage.build(props, masonry, hardware, terrainSurface);
    shopCuttings(sites, hill, HALF_WIDTH, terrainSurface, props, masonry);
    far.add(teaGardens(hill, HALF_WIDTH, terrainSurface, art.earth && picture(art.earth, THREE.RepeatWrapping),
      art.teaSprigs && picture(art.teaSprigs, THREE.ClampToEdgeWrapping)));
    if (art.japanRoad) {
      const markings = picture(art.japanRoad, THREE.ClampToEdgeWrapping);
      near.add(japanRoad(hill, HALF_WIDTH, terrainSurface, markings, art.track && picture(art.track)));
    }
    if (art.tactile && art.tactileNormal) {
      const normal = picture(art.tactileNormal, THREE.RepeatWrapping);
      normal.colorSpace = THREE.NoColorSpace;
      near.add(tactilePaving(hill, HALF_WIDTH, japanCrossings, picture(art.tactile, THREE.RepeatWrapping), normal));
    }
    festivalLights(near, props, hill, HALF_WIDTH, BOX, CYLINDER, place, beam, windTime,
      art.festivalPaper ? picture(art.festivalPaper, THREE.ClampToEdgeWrapping) : null);
    near.getObjectByName('Festival paper lanterns')?.traverse((lamp) => {
      if (lamp.isMesh) lamp.material.userData.windMargin = .085;
    });
    const grass = new THREE.MeshStandardMaterial({ map: art.ground && picture(art.ground), color: '#d3dfbc', roughness: 0.97 });
    lakeRail = lakesideRailway(lakeLine, terrainSurface, hill, HALF_WIDTH, props, masonry, hardware, far, grass);
    world.add(lakeRail.group);
    streetEntrances.push(...japanCrossings);
    far.add(coastalPavement(hill, HALF_WIDTH, LAP, style.seaSide, art.pavement && picture(art.pavement), japanCrossings));
    for (const lot of sites) {
      if (lot.house) {
        shade.building(lot.x, lot.z, 7.5, 4.4);
        continue;
      }
      // Enter at the uphill end of the continuous shop veranda. The street
      // is several steps closer to shop-floor height at that corner.
      const doorZ = lot.temple ? lot.z : lot.z - 3.03;
      const doorstep = lot.temple ? 5.0 : 3.67;
      streetSteps(props, masonry, lot.x - lot.side * doorstep, lot.floor + 0.13, doorZ, lot.side);
      shade.building(lot.x, lot.z, lot.temple ? 18 : 6.5, lot.halfWidth);
    }
    for (const lane of residentialLanes) {
      streetEntrances.push(lane.z);
      residentialStair(lane, props, masonry, terrainSurface, BOX, CYLINDER, place, beam);
    }
    const cherries = [];
    const rand = random(hill.spec.seed + 251);
    function cherryTree(x, z, tall) {
      if (gradedLots.some((lot) => lotDistance(lot, x, z) < 2.2)) return;
      if (teaPlotContains(hill, HALF_WIDTH, x, z, 2)) return;
      if (lakeVillage.contains(x, z, 2.2)) return;
      const y = terrainSurface(x, z) - 0.06;
      if (!lakeLine.clearOfTree(x, y, z, tall)) return;
      const tree = { x, y, z, tall, turn: rand() * Math.PI * 2 };
      cherries.push(tree);
      shade.tree(tree, tall * 0.4);
    }
    for (let z = 7; z < LAP; z += 13 + rand() * 8) {
      const bank = Math.floor(z) % 3 === 0;
      const x = hill.center(z) + (bank ? 1 : -1) * (HALF_WIDTH + 2.8 + rand() * 4.1);
      cherryTree(x, z, 5.7 + 2.5 * rand());
    }
    // Older flowering trees grow in groups above the roofs, leaving the
    // temple and the open-water side of the street clear.
    for (const center of [45, 136, 265, 406, 578]) {
      for (let i = 0; i < 6; i += 1) {
        const z = center + i * 4.1 + rand() * 4;
        const x = hill.center(z) + HALF_WIDTH + 17 + rand() * 25;
        cherryTree(x, z, 7.3 + 3.8 * rand());
      }
    }
    const blossom = art.blossom && picture(art.blossom, THREE.ClampToEdgeWrapping);
    const clearForPetals = (x, z) => !gradedLots.some((lot) => lotDistance(lot, x, z) < 0.6)
      && !lakeVillage.contains(x, z, 0.5) && !teaPlotContains(hill, HALF_WIDTH, x, z, 0.4);
    far.add(sakuraPetals(cherries, hill, terrainSurface, clearForPetals, streetEntrances, windTime, quality.name === 'high'));
    const orchard = sakuraGrove(cherries, blossom, art.cherryBark && picture(art.cherryBark), windTime);
    orchard.traverse((mesh) => { if (mesh.isMesh) mesh.material.userData.windMargin = .032; });
    far.add(orchard);
  }

  // Everything that stands beside the strip. `far` things are shown on
  // every copy of the lap; `near` ones only close to the rider.
  function buildScenery(far, near) {
    let tower = null;
    const rand = random(31 + hill.spec.seed);
    const big = new Props();
    const small = new Props();
    // Stonework and roof tiles get their own pictures.
    const walls = new Props();
    const tiles = new Props();
    const plants = quality.plants;

    const sheets = quality.name === 'high' ? 3 : 2;
    const turn = () => rand() * Math.PI;
    const trees = [];
    if (scenarioName === 'japan') {
      trees.push(...hillsideStands(hill, HALF_WIDTH, LAP, plants, terrainSurface, random(hill.spec.seed + 941)));
    }
    scatter(rand, Math.round(style.trees * plants), 4, 95, 'bank', (x, y, z, s) => trees.push({ x, y: y - 0.4, z, tall: style.treeHeight * (0.75 + rand() * 0.6) + s * 0.03, turn: turn() }));
    scatter(rand, Math.round(style.trees * 0.2 * plants), 4, style.shoulder, 'sea', (x, y, z) => trees.push({ x, y: y - 0.4, z, tall: style.treeHeight * (0.6 + rand() * 0.4), turn: turn() }));
    streetEntrances = [];
    const groveTrees = [];
    const distantTrees = [];
    trees.forEach((tree) => {
      if (lakeLine && !lakeLine.clearOfTree(tree.x, tree.y, tree.z, tree.tall)) return;
      if (lakeVillage?.contains(tree.x, tree.z, 1.8)) return;
      if (scenarioName === 'japan' && teaPlotContains(hill, HALF_WIDTH, tree.x, tree.z, 1.8)) return;
      if (sites.some((lot) => Math.hypot(lot.x - tree.x, lot.z - tree.z) < (scenarioName === 'mountain' ? 12 : 10))) return;
      const crownRadius = { desert: 0.09, mountain: 0.23, meadow: 0.31, sea: 0.28, japan: 0.30 }[scenarioName];
      shade.tree(tree, tree.tall * crownRadius);
      if (scenarioName === 'japan') distantTrees.push(tree);
      else if ((art.canopy || scenarioName === 'desert') && Math.abs(tree.x - hill.center(tree.z)) < HALF_WIDTH + 30) {
        groveTrees.push(tree);
      } else {
        distantTrees.push(tree);
      }
    });
    if (scenarioName === 'japan') {
      const forest = japanForest(distantTrees, windTime, art.foliage && plantMap(art.foliage));
      // The tree shader bends x by .006 times normalized height squared.
      forest.traverse((mesh) => { if (mesh.isMesh) mesh.material.userData.windMargin = .008; });
      far.add(forest);
    } else if (art.coastalTree) {
      const coastal = distantTrees.filter((_, i) => i % 5 !== 0);
      if (coastal.length) far.add(coastalGrove(art.coastalTree, 'Distant', coastal, windTime));
      plant(far, art.trees.slice(2), distantTrees.filter((_, i) => i % 5 === 0), sheets, true);
    } else {
      plant(far, art.trees || [], distantTrees, sheets, true);
    }
    if (groveTrees.length) {
      const leaves = art.canopy ? plantMap(art.canopy) : null;
      const bark = art.bark ? picture(art.bark) : null;
      // Cull in sections and draw whole-tree silhouettes at distance.
      for (let z = 0; z < LAP; z += 80) {
        const section = groveTrees.filter((tree) => tree.z >= z && tree.z < z + 80);
        if (!section.length) continue;
        const lod = new THREE.LOD();
        const center = z + 40;
        lod.position.set(hill.center(center), hill.base(center), center);
        let high;
        if (art.coastalTree) high = coastalGrove(art.coastalTree, 'Crown', section, windTime);
        else if (scenarioName === 'desert') high = cacti(section, rand);
        else high = grove(section, scenarioName, rand, leaves, bark, windTime);
        high.position.copy(lod.position).negate();
        lod.addLevel(high, 0);
        const low = new THREE.Group();
        if (art.coastalTree) low.add(coastalGrove(art.coastalTree, 'Distant', section, windTime));
        else plant(low, art.trees || [], section, 2, false);
        low.position.copy(high.position);
        lod.addLevel(low, quality.name === 'high' ? 145 : 92, 0.12);
        far.add(lod);
      }
    }
    if (scenarioName !== 'mountain') {
      const grassRand = random(hill.spec.seed + 1387);
      for (let z = 0; z < LAP; z += 40) {
        const grass = [];
        const dry = scenarioName === 'desert';
        const tufts = dry ? 24 : 100;
        for (let i = 0; i < tufts * plants; i += 1) {
          const along = z + grassRand() * 40;
          const verge = grassRand() < 0.5 ? -1 : 1;
          const out = 0.65 + grassRand() ** 2 * 8;
          if (art.pavement && verge !== style.seaSide && out < 2.75) continue;
          for (let tuft = 0; tuft < 3; tuft += 1) {
            const pz = along + grassRand() * 1.2;
            const px = hill.center(pz) + verge * (HALF_WIDTH + out + grassRand() * 0.45);
            if (gradedLots.some((lot) => lotDistance(lot, px, pz) < 0.75)) continue;
            if (scenarioName === 'japan' && teaPlotContains(hill, HALF_WIDTH, px, pz)) continue;
            if (lakeVillage?.contains(px, pz, 0.45)) continue;
            grass.push({ x: px, z: pz, y: terrainSurface(px, pz) - 0.04, tall: 0.15 + grassRand() * 0.31 });
          }
        }
        const center = z + 20;
        const section = new THREE.LOD();
        section.position.set(hill.center(center), hill.base(center), center);
        const patch = grassPatch(grass, grassRand, windTime, dry);
        patch.position.copy(section.position).negate();
        section.addLevel(patch, 0);
        section.addLevel(new THREE.Group(), quality.name === 'high' ? 73 : 43, 0.1);
        near.add(section);
      }
    }
    if (scenarioName === 'japan') {
      near.add(japanUnderstory(hill, plants, terrainSurface, (x, y, z, radius) => {
        if (gradedLots.some((lot) => lotDistance(lot, x, z) < radius + 0.7)) return false;
        if (teaPlotContains(hill, HALF_WIDTH, x, z, radius + 0.3)) return false;
        if (lakeVillage.contains(x, z, radius + 0.3)) return false;
        return lakeLine.clearOfTree(x, y, z, radius + 0.3);
      }, shade));
    } else {
      const bushes = [];
      scatter(rand, Math.round(90 * plants), 2, 40, 'both', (x, y, z) => bushes.push({ x, y: y - 0.15, z, tall: 1.2 + rand() * 1.3, turn: turn() }));
      plant(far, art.bushes || [], bushes, 2, true);
      const flowers = [];
      const flowerCount = scenarioName === 'desert' ? 160 : 1500;
      scatter(rand, Math.round(flowerCount * plants), 0.5, 22, 'both', (x, y, z) => flowers.push({ x, y: y - 0.05, z, tall: 0.5 + rand() * 0.75, turn: turn() }));
      plant(near, art.flowers || [], flowers, 2, false);
    }
    if (scenarioName === 'desert') {
      const rosettes = [];
      scatter(rand, Math.round(140 * plants), 1.8, 22, 'both', (x, y, z) => {
        rosettes.push({ x, y, z, tall: 0.28 + rand() ** 2 * 0.84, turn: turn() });
      });
      near.add(agaves(rosettes, rand));
    }
    // Break up the silhouette as well as the surface of field stones.
    const rocks = new Props();
    const outcrops = [];
    const crag = new THREE.IcosahedronGeometry(0.54, 1);
    const points = crag.attributes.position;
    for (let i = 0; i < points.count; i += 1) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      const chip = 0.92 + Math.sin(9 * x + 7 * y) * Math.cos(8 * z - 3 * x) * 0.19;
      points.setXYZ(i, x * chip, y * chip * 0.85, z * chip);
    }
    crag.computeVertexNormals();
    scatter(rand, Math.round(60 * plants), 1.5, 40, 'both', (x, y, z) => {
      const size = 0.6 + rand() * 1.8;
      if (art.boulder) {
        outcrops.push(place(x, y - size * 0.17, z, rand() * 6.28, size * 0.90, size * 0.97, size * 0.87, (rand() - 0.5) * 0.32));
        return;
      }
      rocks.add(crag, place(x, y + size * 0.2, z, rand() * 3, size * 1.5, size, size * 1.2), art.rock ? '#e2ded4' : style.rock[0], 0, 1.6);
    });
    crag.dispose();
    if (outcrops.length) {
      if (scenarioName === 'desert') {
        // Talus gathers in fans below the rock faces.
        scatter(rand, 32, 3, 32, 'bank', (x, y, z) => {
          for (let i = 0; i < 8; i += 1) {
            const px = x + (rand() - 0.5) * 6, pz = z + (rand() - 0.5) * 8;
            if (Math.abs(px - hill.center(pz)) < HALF_WIDTH + 0.8) continue;
            if (scenarioName === 'japan' && teaPlotContains(hill, HALF_WIDTH, px, pz)) continue;
            if (lakeVillage?.contains(px, pz, 0.85)) continue;
            const size = 0.14 + rand() ** 2 * 1.5;
            outcrops.push(place(px, terrainSurface(px, pz) - size * 0.16, pz, rand() * Math.PI * 2, size, size * 0.72, size * 0.88));
          }
        });
      }
      const tint = { meadow: '#e5e1c4', sea: '#e7dfc6', mountain: '#d8dedd', desert: '#dfb194', japan: '#daead1' }[scenarioName];
      far.add(rockField(art.boulder, outcrops, hill, quality.name === 'high', tint));
    }
    if (scenarioName !== 'mountain' && scenarioName !== 'japan') [150, 370, 590].forEach((z) => gate(big, walls, z));

    if (scenarioName === 'meadow') {
      buildViaduct(big, walls);
      // White stones like the ones on the trail.
      scatter(rand, Math.round(40 * plants), 0.6, 8, 'both', (x, y, z) => {
        const size = 0.3 + rand() * 0.5;
        small.add(SPHERE, place(x, y + size * 0.25, z, rand() * 3, size * 1.6, size, size * 1.2), '#f1efe8');
      });
    }
    if (art.pavement) {
      buildPoles(big);
      const crossings = scenarioName === 'japan' ? japanCrossings : [];
      far.add(coastalPavement(hill, HALF_WIDTH, LAP, -style.seaSide, picture(art.pavement), crossings));
    }
    if (scenarioName === 'mountain') buildLift(big);
    if (scenarioName === 'desert') {
      // Red rock towers on the bank, and ruined columns by the track.
      const cliffFaces = [];
      scatter(rand, 26, 26, 110, 'bank', (x, y, z) => {
        const wide = 8 + rand() * 16;
        const tall = 14 + rand() * 34;
        if (art.cliff) {
          const yaw = rand() * 6.28;
          cliffFaces.push(place(x, y - tall * 0.27, z, yaw, wide * 0.64, tall * 0.54, wide * 0.52, (rand() - 0.5) * 0.30));
          cliffFaces.push(place(x - wide * 0.21, y - tall * 0.32, z + wide * 0.44, yaw + 1.4, wide * 0.47, tall * 0.39, wide * 0.63));
          return;
        }
        const tiers = [[0, 0.30, 1.12], [0.30, 0.68, 0.84], [0.68, 0.91, 0.71], [0.91, 1, 0.76]];
        const yaw = rand() * 3;
        for (const [lo, hi, breadth] of tiers) {
          const bandHeight = tall * (hi - lo);
          const band = new THREE.CylinderGeometry(0.45, 0.54, 1, 10);
          const vertices = band.attributes.position;
          for (let i = 0; i < vertices.count; i += 1) {
            const px = vertices.getX(i), pz = vertices.getZ(i);
            const erosion = 1 + Math.sin(px * 11 + pz * 9 + yaw) * 0.14;
            vertices.setXYZ(i, px * erosion, vertices.getY(i) + Math.sin(px * 5 + yaw) * 0.06, pz * erosion);
          }
          band.computeVertexNormals();
          walls.add(band, place(x + lo * wide * 0.07, y - 3 + tall * lo + bandHeight / 2, z, yaw, wide * breadth, bandHeight + 0.15, wide * breadth * 0.85), '#ded1bf', 0, 4.7);
          band.dispose();
        }
      });
      if (cliffFaces.length) far.add(rockField(art.cliff, cliffFaces, hill, quality.name === 'high', '#d9a17d'));
      for (let z = 100; z < LAP; z += 54) {
        const at = beside(pointA, z, style.seaSide, 3 + (z % 3));
        const tall = 3 + rand() * 5;
        walls.add(CYLINDER, place(at.x, at.y + tall / 2, z, 0, 1.3, tall, 1.3), stone('#d9b07a'), 0.3, 4);
        big.add(BOX, place(at.x, at.y + tall + 0.2, z, 0, 1.7, 0.4, 1.7), '#c9995e');
      }
    }

    if (scenarioName === 'japan') {
      buildJapanStreet(far, near, big, walls, small);
    } else if (scenarioName !== 'desert') {
      const houses = new Props();
      const windows = new Props();
      const plaster = new Props();
      const timber = new Props();
      const batches = { big, small, houses, windows, tiles, walls, plaster, timber };
      const signs = scenarioName === 'sea' ? shopSigns() : [];
      signs.forEach((sign) => own(sign.map));
      const plans = { meadow: [0, 3], sea: [1, 1, 3], mountain: [2] }[scenarioName];
      const parked = new Props();
      const windscreens = new Props();
      sites.forEach(({ x, z, setback, floor, row, patrol }, i) => {
        if (patrol !== undefined) {
          const origin = place(x, floor, z, style.seaSide * Math.PI / 2);
          const hut = alpineHut(batches, origin, patrol);
          const entry = new THREE.Vector3(...hut.entry).applyMatrix4(origin);
          streetSteps(big, walls, entry.x, entry.y, entry.z);
          shade.building(x, z, hut.height, patrol ? 3.9 : 5.2);
        } else if (row) {
          const yaw = style.seaSide * Math.PI / 2;
          for (const lot of row) {
            const origin = place(lot.x, lot.floor, lot.z, yaw);
            const height = terraceHouse(batches, origin, lot);
            const entry = new THREE.Vector3(-lot.halfWidth / 2, 0.16, 3.64).applyMatrix4(origin);
            streetSteps(big, walls, entry.x, entry.y, entry.z);
            shade.building(lot.x, lot.z, height, lot.halfWidth);
          }
        } else if (scenarioName === 'sea' && i === 5) {
          const yaw = style.seaSide * Math.PI / 2;
          const front = x + style.seaSide * 3.2;
          buildLoggia(batches, place(x, floor, z, yaw));
          const clock = new Props();
          bellTower(clock, place(x - style.seaSide * 4.65, floor, z - 3.65, yaw));
          tower = clock.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));
          streetSteps(big, walls, front, floor + 0.18, z - 4.3);
          shade.building(x, z, 4.5, 6.6);
        } else if (scenarioName === 'sea' && (i === 2 || i === 7)) {
          const doorX = x + style.seaSide * 2.7;
          const bakery = i === 7;
          coastalShop(batches, near, place(x, floor, z, style.seaSide * Math.PI / 2), bakery, signs);
          streetSteps(big, walls, doorX + style.seaSide * 1.41, floor + 0.14, z - 3.45);
          shade.building(x, z, bakery ? 4.3 : 7.1, 5);
        } else if (art.streetHouses && [0, 3, 4, 10, 15, 21, 25].includes(i)) {
          const taller = i === 3 || i === 10 || i === 21;
          const model = taller ? art.streetHouses.Apartments : art.streetHouses.Townhouse;
          const building = model.clone();
          const at = beside(pointA, z, -style.seaSide, setback, 0.65);
          const yaw = style.seaSide * Math.PI / 2;
          building.position.copy(at);
          building.rotation.y = yaw;
          far.add(building);
          const width = taller ? 12 : 9, height = taller ? 9 : 6;
          const entryZ = z + (taller ? 1.5 : 0);
          streetSteps(big, walls, at.x + style.seaSide * 3, at.y, entryZ);
          shade.building(at.x, z, height, width * 0.6);
          walls.add(BOX, place(at.x, at.y - 2.38, z, yaw, width + 0.13, 4.8, 6.13), stone('#a8a398'), 0, 2.3);
          big.add(BOX, place(at.x, at.y + height + 0.12, z, yaw, width, 0.25, 6), '#8a887e');
          // Inner walls give the glazed openings depth. The roof sits
          // behind the parapet and carries two small ventilation cowls.
          big.add(BOX, place(at.x, at.y + height * 0.49, z, yaw, width - 1.75, height * 0.98, 4.2), '#695f53');
          for (const offset of [-1.6, 2.1]) {
            big.add(BOX, place(at.x + 0.7, at.y + height + 0.50, z + offset, yaw, 0.85, 0.54, 0.75), '#9a9b90');
            big.add(BOX, place(at.x + 0.7, at.y + height + 0.84, z + offset, yaw, 1.02, 0.15, 0.94), '#655f57');
          }
        } else {
          buildHouse(batches, rand, z, setback, plans[i % plans.length], scenarioName === 'mountain');
        }
        if (scenarioName !== 'mountain' && i % 4 === 1) {
          const bayZ = z + 7.2;
          const bay = beside(pointA, bayZ, -style.seaSide, 4.45, 0.70);
          const yaw = Math.atan2(hill.center(bayZ + 1) - hill.center(bayZ - 1), 2);
          walls.add(BOX, place(bay.x, bay.y - 1.25, bayZ, yaw, 3.3, 2.5, 5.2), stone('#a6a29a'), 0, 2.5);
          big.add(BOX, place(bay.x, bay.y, bayZ, yaw, 3.36, 0.11, 5.25), '#98968a');
          const paint = ['#e3ddd0', '#708f89', '#a7b7c1'][Math.floor(i / 4) % 3];
          if (art.coupe && i % 8 === 1) {
            const vehicle = art.coupe.clone();
            vehicle.position.set(bay.x, bay.y + 0.06, bayZ);
            vehicle.rotation.y = yaw + Math.PI;
            near.add(vehicle);
          } else {
            utilityTruck(paint, parked, windscreens, place(bay.x, bay.y + 0.06, bayZ, yaw));
          }
          if (scenarioName === 'sea') {
            const endZ = bayZ - 10;
            const start = new THREE.Vector3(bay.x, bay.y + 0.035, bayZ - 2.5);
            const end = new THREE.Vector3(hill.center(endZ) - style.seaSide * (HALF_WIDTH + 0.3), hill.base(endZ) + 0.19, endZ);
            big.add(BOX, beam(start, end, 2.85, 0.12), '#a8a79c');
            streetEntrances.push(endZ + 1.5);
          }
        }
      });
      if (parked.parts.length) {
        far.add(parked.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.48 })));
        far.add(windscreens.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.18, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.46, depthWrite: false })));
      }
      if (timber.parts.length) {
        const map = art.timber && picture(art.timber, THREE.RepeatWrapping);
        far.add(timber.mesh(new THREE.MeshStandardMaterial({
          map, normalMap: map && bumpsOf(map, 1.35), vertexColors: true, roughness: 0.88,
        })));
      }
      if (plaster.parts.length) {
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
        if (art.plaster) material.map = picture(art.plaster, THREE.RepeatWrapping);
        if (art.plasterNormal) {
          material.normalMap = picture(art.plasterNormal, THREE.RepeatWrapping);
          material.normalMap.colorSpace = THREE.NoColorSpace;
          material.normalScale.setScalar(0.65);
        }
        far.add(plaster.mesh(material));
      }
      far.add(houses.mesh(frontsMaterial()));
      const glazing = new THREE.MeshPhysicalMaterial({
        vertexColors: true, metalness: 0.05, roughness: 0.14, clearcoat: 1, envMapIntensity: 1.3,
        transparent: true, opacity: 0.21, depthWrite: false,
      });
      far.add(windows.mesh(glazing, { cast: false }));
    }
    const edging = new Props();
    if (scenarioName === 'mountain') {
      skiCourse({ group: far, hill, beside, entrances: streetEntrances, props: big, own, windTime, cylinder: CYLINDER, box: BOX, beam, place });
    } else {
      buildEdges(edging, walls);
    }
    if (art.pavement) {
      const outsideLots = sites.filter((lot) => lot.side === style.seaSide && !lot.house);
      const atShop = (z) => outsideLots.some((lot) => Math.abs(z - lot.z) < lot.halfWidth + 2)
        || (scenarioName === 'japan' && japanCrossings.some((center) => Math.abs(z - center) < 3.5))
        || lakeVillage?.entrances.some((center) => Math.abs(z - center) < 3);
      coastalBarrier(edging, small, hill, HALF_WIDTH, LAP, style.seaSide, ground, atShop);
      streetFittings(small, hill, -style.seaSide, HALF_WIDTH, LAP, streetEntrances);
    }
    if (edging.parts.length) {
      const edgeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
      if (art.edge) {
        edgeMaterial.map = picture(art.edge);
        edgeMaterial.normalMap = bumpsOf(edgeMaterial.map, 1.4);
        if (style.edge === 'guard') {
          edgeMaterial.color.setScalar(1.65);
          edgeMaterial.roughness = 0.48;
          edgeMaterial.metalness = 0.42;
          edgeMaterial.side = THREE.DoubleSide;
        }
      }
      near.add(edging.mesh(edgeMaterial));
    }
    [[walls, art.wall, 0.95], [tiles, art.roof, 0.8], [rocks, art.rock, 0.94]].forEach(([props, image, roughness]) => {
      if (!props.parts.length) return;
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
      if (image) {
        material.map = picture(image);
        material.normalMap = bumpsOf(material.map, 3);
      }
      const mesh = props.mesh(material);
      if (mesh) {
        far.add(mesh);
      }
    });

    const bigMesh = big.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    if (bigMesh) {
      far.add(bigMesh);
    }
    const smallMesh = small.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 }));
    if (smallMesh) {
      near.add(smallMesh);
    }
    return tower;
  }

  /* ---------- Things to trick on ---------- */

  // The top of a piece, following the slope under it, and a skirt down to
  // the ground around it.
  function pieceGeometry(piece, framed, corner) {
    const along = piece.type === 'kicker' ? 10 : 2;
    const top = [];
    const uvs = [];
    const indices = [];
    const inset = piece.bankWidth ? 1 : 0.999;
    const point = (i, j) => {
      const u = (-piece.l / 2 + (piece.l * i) / along) * inset;
      const v = (j === 0 ? -1 : 1) * (piece.w / 2) * inset;
      const x = piece.x + piece.sin * u + piece.cos * v;
      const z = piece.z + piece.cos * u - piece.sin * v;
      // Transforming a point exactly on the lip back to local coordinates
      // can round it outside the collision bounds. Sample the jump directly.
      if (piece.bankWidth) {
        let lift = piece.h;
        if (piece.type === 'kicker') lift = kickerHeight(piece.h, i / along);
        return [x, hill.base(z) + lift, z];
      }
      return [x, hill.height(x, z), z];
    };
    for (let i = 0; i <= along; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        top.push(...point(i, j));
        const repeat = framed ? 2.44 : 4;
        uvs.push((j * piece.w) / repeat, ((i / along) * piece.l) / repeat);
      }
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    surface.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    surface.setIndex(indices);
    surface.computeVertexNormals();

    if (piece.bankWidth) return { surface, skirt: snowBanks(piece, corner) };

    // The outline, walked once around.
    const outline = [];
    for (let i = 0; i <= along; i += 1) {
      outline.push(point(i, 0));
    }
    for (let i = along; i >= 0; i -= 1) {
      outline.push(point(i, 1));
    }
    const walls = [];
    for (let i = 0; i < outline.length; i += 1) {
      const [ax, ay, az] = outline[i];
      const [bx, by, bz] = outline[(i + 1) % outline.length];
      const aLow = framed ? ay - 0.065 : hill.base(az) - 0.4;
      const bLow = framed ? by - 0.065 : hill.base(bz) - 0.4;
      walls.push(ax, ay, az, bx, by, bz, ax, aLow, az, bx, by, bz, bx, bLow, bz, ax, aLow, az);
    }
    const skirt = new THREE.BufferGeometry();
    skirt.setAttribute('position', new THREE.Float32BufferAttribute(walls, 3));
    const wallUvs = [];
    for (let i = 0; i < walls.length; i += 18) {
      const length = Math.hypot(walls[i + 3] - walls[i], walls[i + 5] - walls[i + 2]) / 2.5;
      const a = (walls[i + 1] - walls[i + 7]) / 2.5;
      const b = (walls[i + 4] - walls[i + 13]) / 2.5;
      wallUvs.push(0, a, length, b, 0, 0, length, b, length, 0, 0, 0);
    }
    skirt.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
    skirt.computeVertexNormals();
    return { surface, skirt };
  }

  function buildPieces(group) {
    const colors = style.piece;
    const framed = Boolean(art.pavement) || scenarioName === 'meadow';
    const ramp = art.ramp ? picture(art.ramp, THREE.RepeatWrapping) : texture(rampTexture(scenarioName));
    const lumber = new Props();
    const logs = new Props();
    const logShape = new THREE.CylinderGeometry(0.47, 0.51, 1, 25, 16, true);
    const barkVertices = logShape.attributes.position;
    for (let i = 0; i < barkVertices.count; i += 1) {
      const x = barkVertices.getX(i), y = barkVertices.getY(i), z = barkVertices.getZ(i);
      const angle = Math.atan2(x, z);
      const ridge = 1 + 0.029 * Math.cos(angle * 7 + y) + 0.022 * Math.sin(angle * 11 - y * 1.5);
      barkVertices.setXYZ(i, x * ridge + 0.028 * Math.cos(y * 3), y, z * ridge);
    }
    logShape.computeVertexNormals();
    const endGrain = new Props();
    const round = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    const tops = [];
    const skirts = [];
    const trim = new Props();
    const corner = (piece, u, v, lift = 0) => {
      const x = piece.x + piece.sin * u + piece.cos * v;
      const z = piece.z + piece.cos * u - piece.sin * v;
      return new THREE.Vector3(x, hill.base(z) + lift, z);
    };
    hill.pieces.forEach((piece) => {
      if (piece.type === 'rail') {
        const a = new THREE.Vector3(...piece.a);
        const b = new THREE.Vector3(...piece.b);
        trim.add(CYLINDER, beam(a, b, 0.11), colors.rail);
        const posts = Math.round(piece.l / 4);
        for (let i = 0; i <= posts; i += 1) {
          const at = a.clone().lerp(b, i / posts);
          const foot = hill.base(at.z);
          trim.add(BOX, place(at.x, foot + 0.017, at.z, 0, 0.23, 0.035, 0.28), '#777b78');
          let support = colors.rail;
          if (scenarioName === 'mountain') {
            support = '#ae6041';
            trim.add(BOX, place(at.x, foot + 0.055, at.z, 0, 0.32, 0.055, 0.43), '#5a6260');
            trim.add(CYLINDER, place(at.x, at.y - 0.082, at.z, 0, 0.125, 0.074, 0.125), '#5b6060');
          }
          trim.add(CYLINDER, place(at.x, (at.y + foot) / 2 - 0.1, at.z, 0, 0.09, at.y - foot + 0.2, 0.09), support);
        }
        return;
      }
      if (piece.style === 'log') {
        // A tree trunk lying down the hill.
        const radius = piece.h / 2 + 0.03;
        const start = corner(piece, -piece.l / 2, 0, piece.h - radius);
        const finish = corner(piece, piece.l / 2, 0, piece.h - radius);
        logs.add(logShape, beam(start, finish, radius * 2), '#c1ab90');
        const axis = finish.clone().sub(start).normalize();
        for (const end of [-1, 1]) {
          const at = end < 0 ? start.clone() : finish.clone();
          // Concentric growth rings just proud of the sawn face.
          for (let ring = 0; ring < 12; ring += 1) {
            const next = at.clone().addScaledVector(axis, end * 0.0015);
            const diameter = radius * (end < 0 ? 1.99 : 1.86) * (1 - ring / 12);
            endGrain.add(round, beam(at, next, diameter), ring % 2 ? '#ab8864' : '#c1a47d');
            at.copy(next);
          }
        }
        return;
      }
      if (framed) rampFrame(piece, corner, lumber, trim, BOX, beam);
      const made = pieceGeometry(piece, framed, corner);
      tops.push(made.surface);
      skirts.push(made.skirt);
      if (piece.type === 'box') {
        // Metal edges to grind along.
        const edges = piece.w <= 1.3 ? [0] : [-1, 1];
        edges.forEach((side) => {
          const v = side * (piece.w / 2 - 0.03);
          trim.add(BOX, beam(corner(piece, -piece.l / 2, v, piece.h), corner(piece, piece.l / 2, v, piece.h), piece.w <= 1.3 ? piece.w + 0.04 : 0.08, 0.06), colors.metal);
        });
      } else if (piece.bankWidth) {
        // Course workers dye the takeoff so it stays visible in flat light.
        const t = 1 - 0.11 / piece.l;
        const at = (t - 0.5) * piece.l;
        const y = kickerHeight(piece.h, t) + 0.014;
        trim.add(BOX, beam(corner(piece, at, -piece.w / 2, y), corner(piece, at, piece.w / 2, y), 0.012, 0.055), '#598f9f');
      } else {
        const lip = piece.l / 2 - 0.02;
        trim.add(CYLINDER, beam(corner(piece, lip, -piece.w / 2, piece.h), corner(piece, lip, piece.w / 2, piece.h), 0.1), colors.metal);
      }
    });
    logShape.dispose();
    round.dispose();
    if (logs.parts.length) {
      const bark = art.bark ? picture(art.bark, THREE.RepeatWrapping) : null;
      if (bark) bark.repeat.set(2, 7);
      group.add(logs.mesh(new THREE.MeshStandardMaterial({
        map: bark, normalMap: bark && bumpsOf(bark, 2.8), vertexColors: true, roughness: 0.95,
      })));
      group.add(endGrain.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 })));
    }
    if (tops.length > 0) {
      const normalMap = art.rampNormal ? picture(art.rampNormal, THREE.RepeatWrapping) : bumpsOf(ramp);
      const roughnessMap = art.rampRough ? picture(art.rampRough, THREE.RepeatWrapping) : null;
      normalMap.colorSpace = THREE.NoColorSpace;
      if (roughnessMap) roughnessMap.colorSpace = THREE.NoColorSpace;
      const top = new THREE.Mesh(THREE.mergeGeometries(tops), new THREE.MeshStandardMaterial({
        map: ramp, normalMap, roughnessMap, roughness: scenarioName === 'mountain' ? 0.6 : 0.8, side: THREE.DoubleSide,
      }));
      const packedSnow = scenarioName === 'mountain' && art.ground;
      const sideMap = packedSnow ? picture(art.ground) : ramp;
      const side = new THREE.Mesh(THREE.mergeGeometries(skirts), new THREE.MeshStandardMaterial({
        map: sideMap, color: packedSnow ? '#e5ecf1' : '#bbb4a6',
        normalMap: packedSnow ? bumpsOf(sideMap, 1.7) : normalMap, roughness: 0.88, side: THREE.DoubleSide,
      }));
      [top, side].forEach((mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      });
      [...tops, ...skirts].forEach((geometry) => geometry.dispose());
    }
    if (lumber.parts.length) {
      group.add(lumber.mesh(new THREE.MeshStandardMaterial({ map: ramp, vertexColors: true, roughness: 0.92 })));
    }
    const trimMesh = trim.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: scenarioName === 'desert' ? 0 : 0.55 }));
    if (trimMesh) {
      group.add(trimMesh);
    }
  }

  /* ---------- Far away ---------- */

  // The sea far below and, beyond it, the painted coast and clouds. This
  // all moves along with the rider, so it never gets nearer.
  function buildBackdrop(group) {
    const look = LOOKS[scenarioName];
    const seaY = -style.seaBelow;
    const paintA = new THREE.Color();
    const paintB = new THREE.Color();

    // With a painting behind it, the sea fades into the painting's own
    // sea, and mirrors the painting's sky.
    const tones = art.pano ? paintingTones(art.pano) : { sea: look.fog, horizon: look.horizon, top: look.top };
    scene.fog.color.set(look.fog).lerp(paintA.set(tones.horizon), 0.6);
    const pano = art.pano ? picture(art.pano) : null;
    const horizonAt = { meadow: 0.125, sea: 0.135, mountain: 0.085, desert: 0.125, japan: 0.107 }[scenarioName];
    const panoHeight = (style.seaBelow - 30) / horizonAt;
    const panoRadius = 6000;
    const spread = pano ? panoHeight * art.pano.width / art.pano.height / (2 * panoRadius) : 1;
    sea = createSea(7400, { detail: quality.name === 'high' });
    sea.apply({
      coastMap: pano, coastSpread: spread,
      lakePanorama: scenarioName === 'japan' ? new THREE.Vector3(panoRadius, panoHeight, horizonAt) : null,
      deep: paintA.set(tones.sea).lerp(paintB.set(style.sea), 0.34), shallow: paintB.set(tones.sea).lerp(new THREE.Color(style.shallow), 0.2), haze: tones.sea, top: tones.top, horizon: tones.horizon,
      sunColor: look.sunColor, sunDirection: skyDirection(look.sunElevation, look.sunAzimuth),
      shoreSide: style.seaSide, shoreDistance: HALF_WIDTH + style.shoulder + 80, hazeDensity: 0.0003, surf: false,
    });
    sea.mesh.position.y = seaY;
    group.add(sea.mesh);
    coast = headlands(scenarioName, style.seaSide, random(hill.spec.seed), art.rock ? picture(art.rock) : null, tones.sea);
    if (scenarioName === 'desert') {
      const sandstone = art.wall ? picture(art.wall, THREE.RepeatWrapping) : null;
      coast.group.add(canyonMesas(style.seaSide, coast.period, sandstone));
    }
    if (scenarioName === 'japan') {
      const harbor = lakeHarbor(coast.period, style.seaSide, Props, place);
      harbor.traverse((mesh) => { if (mesh.isMesh) mesh.material.userData.worldSink = 340; });
      coast.group.add(harbor);
    }
    coast.group.position.y = seaY;
    group.add(coast.group);

    // The hill going on up behind, for when the view turns that way.
    const behind = new THREE.Mesh(CONE, new THREE.MeshStandardMaterial({ color: new THREE.Color(style.far).lerp(paintA.set(tones.horizon), 0.5), roughness: 1, fog: false }));
    behind.position.set(-style.seaSide * 500, 700, -2300);
    behind.scale.set(5200, 2600, 4200);
    group.add(behind);
    if (art.pano) {
      group.add(farView(pano, seaY, panoRadius, panoHeight, spread, scenarioName === 'japan' ? horizonAt : 0));
    }
  }

  // The colors of a painting's sea, of its sky just above the horizon and
  // of the top of its sky.
  function paintingTones(image) {
    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 16;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 8, 16);
    const row = (y) => {
      const data = ctx.getImageData(0, y, 8, 1).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        sum[0] += data[i];
        sum[1] += data[i + 1];
        sum[2] += data[i + 2];
      }
      return `#${new THREE.Color().setRGB(sum[0] / 2040, sum[1] / 2040, sum[2] / 2040, THREE.SRGBColorSpace).getHexString()}`;
    };
    return { sea: row(15), horizon: row(9), top: row(1) };
  }

  // The painting of the far coast and the clouds, on a curved wall beyond
  // the sea. One copy of the picture faces the rider; mirrored copies
  // carry it on to both sides, and its edges fade into the sky.
  function farView(map, seaY, radius, tall, spread, lakeShore) {
    const columns = 48;
    const heights = [0, 0.02, 0.04, 0.06, 0.08, 0.10, 0.14, 0.20, 0.5, 0.82, 1];
    if (lakeShore) heights.push(1.13, 1.31, 1.50, 1.68);
    const positions = [];
    const uvs = [];
    const colors = [];
    const solid = [], feather = [];
    for (let c = 0; c <= columns; c += 1) {
      const t = c / columns;
      const angle = spread * 2 * (1 - 2 * t);
      heights.forEach((v) => {
        positions.push(Math.sin(angle) * radius, seaY + v * tall, Math.cos(angle) * radius);
        uvs.push(-0.5 + 2 * t, v);
        const sides = Math.min(smoothstep(0, 0.1, t), smoothstep(1, 0.9, t));
        const fade = sides * (1 - smoothstep(0.8, lakeShore ? 1.68 : 1, v));
        colors.push(1.12, 1.12, 1.12, fade);
      });
    }
    for (let c = 0; c < columns; c += 1) {
      for (let r = 0; r < heights.length - 1; r += 1) {
        const a = c * heights.length + r;
        const b = a + heights.length;
        const opaque = [a, a + 1, b, b + 1].every((i) => colors[4 * i + 3] === 1);
        (opaque ? solid : feather).push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setIndex(feather);
    map.wrapT = THREE.ClampToEdgeWrapping;
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    // Bring the photograph down to the same low-frequency water color
    // used by the ocean shader at this radius, without stretching pixels.
    mesh.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec4 photograph = texture2D(map, vMapUv);
        ${lakeShore ? `
          // Carry the blue at the top of the panorama into the sky dome.
          // Increasing blur above the image keeps cloud edges from stretching.
          if (vMapUv.y > 1.0) {
            photograph.rgb = textureLod(map, vec2(vMapUv.x, 1.), smoothstep(1., 1.55, vMapUv.y) * 8.).rgb;
          }` : ''}
        vec3 openWater = textureLod(map, vec2(vMapUv.x, 0.026), 6.0).rgb;
        diffuseColor.rgb *= mix(openWater, photograph.rgb, smoothstep(0.0, 0.085, vMapUv.y));
        ${lakeShore ? `
          if (vMapUv.y < ${lakeShore}) {
            float depth = ${lakeShore} - vMapUv.y;
            float ripple = sin(vMapUv.y * 4630. + sin(vMapUv.x * 91.)) * .0023;
            vec3 reflected = textureLod(map, vec2(vMapUv.x, ${lakeShore} + depth + ripple), 2.7).rgb;
            diffuseColor.rgb = mix(diffuseColor.rgb, reflected * vec3(.79,.91,1.), smoothstep(0., .012, depth) * .67);
          }` : ''}
      `);
    };
    mesh.renderOrder = -2;
    // Let the solid photograph occlude the procedural sky behind it.
    // Only its feathered border needs transparent sorting.
    const center = geometry.clone().setIndex(solid);
    const paint = mesh.material.clone();
    paint.onBeforeCompile = mesh.material.onBeforeCompile;
    paint.transparent = false;
    paint.depthWrite = true;
    const horizon = new THREE.Mesh(center, paint);
    horizon.renderOrder = 80;
    return new THREE.Group().add(mesh, horizon);
  }

  /* ---------- Letters ---------- */

  function buildLetters(word) {
    letters = hill.letters.map((spot, i) => {
      const map = own(letterTexture(word[i], LETTER_COLORS[i % LETTER_COLORS.length]));
      const medal = new THREE.Mesh(MEDAL, new THREE.MeshPhysicalMaterial({
        map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.30,
        metalness: 0.26, roughness: 0.32, clearcoat: 0.76, clearcoatRoughness: 0.18,
      }));
      medal.position.set(spot.x, spot.y, spot.z);
      medal.scale.setScalar(1.4);
      medal.castShadow = true;
      medal.receiveShadow = true;
      world.add(medal);
      return { medal, spot, base: spot.y, collected: false, pop: 0, color: LETTER_COLORS[i % LETTER_COLORS.length] };
    });
  }

  // Each letter floats at its place on the lap ahead: once the rider has
  // passed it, it waits on the next lap.
  function placeLetters(riderZ) {
    letters.forEach((letter) => {
      if (letter.collected) {
        return;
      }
      const lap = Math.ceil((riderZ - 14 - letter.spot.z) / LAP);
      letter.base = letter.spot.y - lap * DROP;
      letter.medal.position.x = letter.spot.x;
      letter.medal.position.z = letter.spot.z + lap * LAP;
    });
  }

  // Lines the copies of the lap up from the one behind the rider onward.
  function placeLaps(lap) {
    shownLap = lap;
    slots.forEach((slot) => {
      const index = lap + slot.offset;
      slot.group.position.set(0, -index * DROP, index * LAP);
      slot.group.updateMatrix();
      if (slot.tower) slot.tower.visible = index % 4 === 0;
    });
  }

  function buildWorld(word) {
    world = new THREE.Group();
    const far = new THREE.Group();
    const near = new THREE.Group();
    shade = groundShadows(lightDirection);
    own(shade.map);
    planSites();
    buildTerrain(far);
    buildTrack(far);
    const campanile = buildScenery(far, near);
    buildPieces(near);
    const hiddenByHill = terrainOcclusion(terrainVertices, ACROSS.length, ROW, DROP);
    function hiddenByLandscape(box, camera) {
      if (!backdrop || !sea) return false;
      return belowWater(box, camera, backdrop.position, backdrop.position.y + sea.mesh.position.y, 7400)
        || (Math.abs(hill.lapOf(camera.position.z) - shownLap) < 1 && hiddenByHill(box, camera));
    }
    // One copy behind the rider, the one they are on, and the ones ahead.
    // Only the first two ahead need the small things.
    for (let offset = -1; offset < quality.laps; offset += 1) {
      const group = new SceneryLap();
      const hillside = offset === 0 ? far : copyScenery(far);
      if (offset !== 0 && offset !== 1) {
        hillside.traverse((object) => {
          object.castShadow = false;
        });
      }
      group.add(hillside);
      let roadside = null;
      if (offset === 0 || offset === 1) {
        roadside = offset === 0 ? near : copyScenery(near);
        group.add(roadside);
      }
      world.add(group);
      const tower = campanile && (offset === 0 ? campanile : copyScenery(campanile));
      if (tower) group.add(tower);
      prepareScenery(hillside, sceneryView, hiddenByLandscape);
      if (roadside) prepareScenery(roadside, sceneryView, hiddenByLandscape);
      slots.push({ offset, group, tower });
    }
    backdrop = new THREE.Group();
    buildBackdrop(backdrop);
    prepareScenery(backdrop, sceneryView, hiddenByLandscape);
    world.add(backdrop);
    buildLetters(word);
    world.traverse((object) => {
      if (!object.isLOD) return;
      for (const level of object.levels.slice(1)) {
        detailDistances.push({ level, distance: level.distance });
      }
    });
    applyFrameQuality();
    placeLaps(0);
    scene.add(world);
  }

  function fitResolution() {
    const cap = Math.min(quality.maxRatio, Math.sqrt(quality.pixels / (width * height)));
    const ratio = Math.min(cap, Math.max(.60, cap * FRAME_LEVELS[frames.level].resolution));
    if (pixelRatio === ratio) return;
    pixelRatio = ratio;
    renderer.setPixelRatio(pixelRatio);
    pipeline.setPixelRatio(pixelRatio);
  }

  function applyFrameQuality() {
    const level = frames.level, settings = FRAME_LEVELS[level];
    fitResolution();
    effects.resize(height * pixelRatio);
    pipeline.setSamples(level > 1 ? 0 : Math.min(quality.msaa, level === 0 ? 4 : 2));
    pipeline.setBloomEnabled(level < 2);
    pipeline.setLensDetail(level < 2);
    sun.castShadow = Number.isFinite(settings.shadowInterval);
    sun.shadow.autoUpdate = settings.shadowInterval === 0;
    sun.shadow.needsUpdate = true;
    nextShadow = 0;
    for (const { level: lod, distance } of detailDistances) lod.distance = distance * settings.scenery;
    weatherGeometry.setDrawRange(0, Math.round(weatherCount * settings.scenery));
  }

  let nextShadow = 0;
  let filmTime = 0;

  return {
    renderer,
    camera,
    scene,
    effects,
    shopFill,
    startRide() {
      lakeRail?.restart();
    },

    // Builds a hill; resolves with its riding data (see world.js), or
    // with null if another hill was asked for while this one was loading.
    async setScenario(name, word) {
      building += 1;
      const mine = building;
      const [loaded, boulder, cliff, streetHouses, coastalTree, coupe] = await Promise.all([
        loadArt(name), loadRock('./boulder.glb'), name === 'desert' ? loadRock(new URL('./models/cliff.glb', import.meta.url).href) : null,
        name === 'sea' ? loadStreetHouses() : null, name === 'sea' ? loadCoastalTree() : null,
        name === 'sea' ? loadCoupe() : null,
      ]);
      if (mine !== building) {
        return null;
      }
      disposeWorld();
      art = { ...loaded, boulder, cliff, streetHouses, coastalTree, coupe };
      scenarioName = name;
      style = STYLES[name];
      hill = buildHill(name);
      applyLook(LOOKS[name]);
      buildWorld(word);
      updateEnvironment();
      frames.reset();
      const air = WEATHER[name];
      weather.visible = Boolean(air);
      if (air) {
        weatherMaterial.color.set(air.color);
        weatherMaterial.size = air.size;
        weatherMaterial.opacity = air.opacity;
      }
      if (quality.name === 'low') {
        // Compile even the distant scenery with the lighting and HDR target
        // used during the ride. Restore the target before yielding to a frame.
        const previous = renderer.getRenderTarget();
        let compiling;
        try {
          renderer.setRenderTarget(pipeline.composer.readBuffer);
          compiling = renderer.compileAsync(scene, camera);
        } finally {
          renderer.setRenderTarget(previous);
        }
        await compiling;
        if (mine !== building) return null;
      }
      return hill;
    },

    // Shows the letters again, with new faces if the word changed.
    resetLetters(word) {
      letters.forEach(({ medal }) => {
        world.remove(medal);
        medal.material.map.dispose();
        owned.delete(medal.material.map);
        medal.material.dispose();
      });
      buildLetters(word);
    },

    letterPosition(index) {
      const letter = letters[index];
      return letter && !letter.collected ? letter.medal.position : null;
    },

    collectLetter(index) {
      const letter = letters[index];
      if (letter && !letter.collected) {
        letter.collected = true;
        letter.pop = 0.001;
        const at = letter.medal.position;
        effects.burst(at.x, at.y, at.z, letter.color);
      }
    },

    // What the board or wheels kick up here.
    groundKind() {
      return style.kind;
    },

    // The sun, its shadows, the laps and the far view follow the rider.
    follow(x, y, z, heading, boardLength) {
      const surface = hill.surface(x, z);
      const gap = Math.max(0, y - surface.h);
      contact.visible = gap < 2;
      if (contact.visible) {
        contactNormal.set(-surface.gx, 1, -surface.gz).normalize();
        contactAlong.set(Math.sin(heading), 0, Math.cos(heading));
        contactSide.crossVectors(contactNormal, contactAlong).normalize();
        contactAlong.crossVectors(contactSide, contactNormal);
        contact.quaternion.setFromRotationMatrix(contactFrame.makeBasis(contactSide, contactNormal, contactAlong));
        contact.position.set(x, surface.h + 0.022, z);
        contact.scale.set(0.62 + gap * 0.5, 1, boardLength * 1.45 + gap * 0.5);
        contact.material.opacity = 0.48 * (1 - gap / 2) ** 2;
      }
      sun.target.position.set(x, y, z);
      sun.position.set(x + lightDirection.x * 120, y + lightDirection.y * 120, z + lightDirection.z * 120);
      const lap = hill.lapOf(z);
      if (lap !== shownLap) {
        placeLaps(lap);
      }
      placeLetters(z);
      backdrop.position.set(x, y, z);
      coast.group.position.x = -x;
      coast.group.position.z = -((z + coast.period / 2) % coast.period - coast.period / 2);
    },

    animate(dt, time, cameraPosition) {
      sky.setTime(time);
      filmTime = time;
      sky.mesh.position.copy(cameraPosition);
      sea.update(time, backdrop.position);
      windTime.value = reducedMotion?.matches ? 0 : time;
      lakeRail?.update(dt, backdrop.position.z);
      if (train) train.update(time, backdrop.position.z);
      if (lift) lift(time, backdrop.position.z);
      letters.forEach((letter, i) => {
        if (letter.collected && letter.pop === 0) {
          return;
        }
        letter.medal.position.y = letter.base + Math.sin(time * 2.5 + i) * 0.25;
        // The reflective edge turns through the light without hiding the letter.
        letter.medal.rotation.set(0.20 + 0.09 * Math.sin(time + i), 0.42 * Math.sin(time * 1.57 + i), 0.05 * Math.cos(time + i));
        letter.medal.scale.setScalar(1.4);
        if (letter.pop > 0) {
          letter.pop += dt * 3;
          letter.medal.scale.setScalar(Math.max(0.01, 1.4 * (1 - letter.pop)));
          letter.medal.rotation.y += letter.pop * Math.PI;
          if (letter.pop >= 1) {
            letter.medal.visible = false;
            letter.pop = 0;
          }
        }
      });
      const style = WEATHER[scenarioName];
      if (style) {
        const positions = weatherGeometry.attributes.position;
        for (let i = 0; i < weatherGeometry.drawRange.count; i += 1) {
          let y = positions.getY(i) - dt * style.fall * (0.7 + (i % 5) * 0.12);
          if (y < 0) {
            y += 40;
          }
          positions.setY(i, y);
          let x = positions.getX(i) + (Math.sin(time * 0.8 + i) * 0.5 + (scenarioName === 'desert' ? 1 : 0.3)) * style.drift * dt;
          if (x > 45) {
            x -= 90;
          }
          positions.setX(i, x);
        }
        positions.needsUpdate = true;
        weather.position.set(cameraPosition.x, cameraPosition.y - (scenarioName === 'desert' ? 6 : 15), cameraPosition.z);
      }
      effects.update(dt);
    },

    adapt(frameMs) {
      if (frames.sample(frameMs)) applyFrameQuality();
    },
    resetFrameTiming: frames.reset,

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      fitResolution();
      renderer.setSize(width, height, false);
      pipeline.setSize(width, height);
      effects.resize(height * pixelRatio);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },

    render() {
      sceneryView.update();
      const interval = FRAME_LEVELS[frames.level].shadowInterval;
      if (sun.castShadow && !sun.shadow.autoUpdate && filmTime >= nextShadow) {
        sun.shadow.needsUpdate = true;
        nextShadow = filmTime + interval;
      }
      try {
        pipeline.render(filmTime);
      } finally {
        sceneryView.close();
      }
    },
  };
}
