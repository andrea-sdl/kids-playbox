// The 3D scene: baseplate, lawn, hills and clouds, sky, sun and moon,
// blocks, the "ghost" preview, camera controls and picking. The sky lights
// and reflects on the blocks, textured blocks have bumps worked out from
// their pictures, and the picture is finished like a photo: glow, sun
// shafts, a lens flare and color grading (see gfx/post.js). Renders only
// when something changes, to save battery.

import * as THREE from '../../vendor/three/three.min.js';
import { GRID, footprint, sunForHour } from './world.js';
import { CELL_HEIGHT, geometryFor } from './shapes.js';
import { createInstances } from './instances.js';
import { createPipeline } from '../../gfx/post.js';
import { standsStill } from '../../gfx/shading.js';
import { normalMapFrom } from '../../gfx/surface.js';
import { surfaceBudget } from '../../gfx/surface-budget.js';

const HALF = GRID / 2;

const TEXTURE_ROUGHNESS = {
  brick: 0.9, stone: 0.95, wood: 0.7, marble: 0.25, metal: 0.35, fabric: 1, tiles: 0.3, leaves: 0.85,
};

// How deep each texture's bumps look.
const TEXTURE_BUMPS = {
  brick: 3.2, stone: 3.4, wood: 1.6, marble: 0.5, metal: 1.2, fabric: 2.6, tiles: 2.8, leaves: 3,
};

// Grass for the lawn, drawn in code: soft patches and many short blades.
function grassPicture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#69a94a';
  ctx.fillRect(0, 0, size, size);
  // A fixed sequence of numbers, so the lawn looks the same every visit.
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 60; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 40 + rand() * 90;
    // Drawn at every edge too, so the picture repeats without a seam.
    [-size, 0, size].forEach((dx) => {
      [-size, 0, size].forEach((dy) => {
        const patch = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        patch.addColorStop(0, rand() < 0.5 ? 'rgba(40, 90, 30, 0.09)' : 'rgba(150, 200, 90, 0.08)');
        patch.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = patch;
        ctx.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
      });
    });
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const green = 110 + Math.floor(rand() * 110);
    ctx.strokeStyle = `rgba(${Math.floor(green * 0.5)}, ${green}, ${Math.floor(green * 0.3)}, 0.7)`;
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 6, y - 4 - rand() * 9);
    ctx.stroke();
  }
  return canvas;
}

// A soft dark ring for under the baseplate: where it meets the lawn.
function shadePicture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const shade = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
  shade.addColorStop(0, 'rgba(0, 20, 0, 0.55)');
  shade.addColorStop(0.72, 'rgba(0, 20, 0, 0.42)');
  shade.addColorStop(1, 'rgba(0, 20, 0, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

// The light left in the sky when the sun is down: deep blue overhead, paler
// near the ground, and an orange band where the sun went.
function twilightDome() {
  const material = standsStill(new THREE.ShaderMaterial({
    uniforms: {
      zenith: { value: new THREE.Color('#0a1330') },
      horizon: { value: new THREE.Color('#2c3d70') },
      ember: { value: new THREE.Color('#ff7a3c') },
      toSun: { value: new THREE.Vector3(0, 0, 1) },
      night: { value: 0 },
      afterglow: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 ember;
      uniform vec3 toSun;
      uniform float night;
      uniform float afterglow;
      varying vec3 vDirection;
      void main() {
        vec3 direction = normalize(vDirection);
        float up = max(direction.y, 0.0);
        vec3 color = mix(horizon, zenith, 1.0 - exp(-up * 5.0)) * night;
        float near = 0.5 + 0.5 * dot(normalize(direction.xz + 1e-5), normalize(toSun.xz + 1e-5));
        color += ember * afterglow * exp(-up * 9.0) * near * near;
        color += ember.brg * afterglow * 0.35 * exp(-up * 3.0) * near;
        gl_FragColor = vec4(color, 1.0);
      }`,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  }));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), material);
  dome.frustumCulled = false;
  return dome;
}

// Tufts of grass around the baseplate, thinning out with distance.
function grassTufts(count) {
  const blades = [];
  const colors = [];
  const normals = [];
  const root = new THREE.Color('#57a038');
  const tip = new THREE.Color('#a3dc6a');
  for (let blade = 0; blade < 5; blade += 1) {
    const turn = blade * 2.4;
    const lean = 0.05 + (blade % 3) * 0.05;
    const tall = 0.2 + ((blade * 7) % 5) * 0.035;
    const at = [Math.cos(turn) * 0.05, Math.sin(turn) * 0.05];
    const side = [-Math.sin(turn) * 0.016, Math.cos(turn) * 0.016];
    const bent = (up) => [at[0] + Math.cos(turn) * lean * up * up, tall * up, at[1] + Math.sin(turn) * lean * up * up];
    const [x, y, z] = bent(0.55);
    const low = [[at[0] - side[0], 0, at[1] - side[1]], [at[0] + side[0], 0, at[1] + side[1]]];
    const middle = [[x - side[0] * 0.75, y, z - side[1] * 0.75], [x + side[0] * 0.75, y, z + side[1] * 0.75]];
    for (const corner of [low[0], low[1], middle[0], middle[0], low[1], middle[1], middle[0], middle[1], bent(1)]) {
      blades.push(...corner);
      const shade = root.clone().lerp(tip, corner[1] / tall);
      colors.push(shade.r, shade.g, shade.b);
      // Lit like the lawn they stand on, so they blend into it.
      normals.push(Math.cos(turn) * 0.25, 1, Math.sin(turn) * 0.25);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  // Thin blades catch the same light on both sides.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  const tufts = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  let seed = 11;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    do {
      const reach = HALF + 0.12 + rand() ** 2 * 26;
      const along = (rand() * 2 - 1) * reach;
      const side = rand() < 0.5 ? -reach : reach;
      if (rand() < 0.5) spot.set(side, -0.21, along);
      else spot.set(along, -0.21, side);
    } while (Math.max(Math.abs(spot.x), Math.abs(spot.z)) < HALF + 0.1);
    turn.setFromAxisAngle(up, rand() * Math.PI * 2);
    const grown = 0.6 + rand() * 0.9;
    size.set(grown * 1.2, grown, grown * 1.2);
    tufts.setMatrixAt(i, matrix.compose(spot, turn, size));
  }
  tufts.receiveShadow = true;
  return tufts;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

// Account for the horizontal field of view shrinking on a phone while
// preserving the child's relative zoom as the viewport changes.
export function builderFramingScale(aspect) {
  return Math.min(1.6, 1 + Math.max(0, 1 - aspect) * 1.15);
}

export function createScene(container, { onReady } = {}) {
  // Phones get the short version of the finishing pass, and smaller shadows.
  const budget = surfaceBudget({ maxDpr: 2 });
  const phone = budget.mobile;
  budget.update(container.clientWidth, container.clientHeight);
  budget.reset();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: phone ? 'default' : 'high-performance' });
  renderer.setPixelRatio(budget.ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe8ff, 60, 160);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  camera.position.set(15, 9, 21);

  // Building needs a steady eye, so nothing leaves streaks here.
  const pipeline = createPipeline(renderer, scene, camera, { full: !phone, streaks: false });

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 5;
  controls.maxDistance = 70;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.screenSpacePanning = true;

  /* ---------- Sky, sun, moon, stars ---------- */

  const sky = new THREE.Sky();
  sky.scale.setScalar(4000);
  const skyUniforms = sky.material.uniforms;
  skyUniforms.turbidity.value = 4.5;
  skyUniforms.rayleigh.value = 2.65;
  skyUniforms.mieCoefficient.value = 0.005;
  skyUniforms.mieDirectionalG.value = 0.8;
  skyUniforms.cloudCoverage.value = 0.42;
  skyUniforms.cloudDensity.value = 0.45;
  skyUniforms.cloudElevation.value = 0.55;
  scene.add(sky);
  const twilight = twilightDome();
  twilight.scale.setScalar(3900);
  scene.add(twilight);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  // Smaller shadow maps on phones: cheaper, and the screen is small anyway.
  let shadowSize = 2048;
  if (phone) {
    shadowSize = 1024;
  }
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const moon = new THREE.DirectionalLight(0x9db8ff, 0);
  scene.add(moon);

  const hemisphere = new THREE.HemisphereLight(0xcfe8ff, 0x4a6b3a, 1);
  scene.add(hemisphere);

  // A soft light from behind the viewer, so the sides you look at are never
  // too dark to see their colors.
  const fill = new THREE.DirectionalLight(0xffffff, 0.8);
  fill.position.set(0.3, 0.6, 1);
  camera.add(fill);
  scene.add(camera);

  // The moon, opposite the sun: brighter than white, so it glows.
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(26, 24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.8, 2.1), fog: false }),
  );
  scene.add(moonDisc);

  // The sky and the lawn also light the blocks and show in their shine.
  // They are redrawn into a small all-around picture a moment after the
  // time changes.
  let pmrem;
  const skyScene = new THREE.Scene();
  const skyCopy = new THREE.Mesh(sky.geometry, sky.material);
  skyCopy.scale.setScalar(100);
  const twilightCopy = new THREE.Mesh(twilight.geometry, twilight.material);
  twilightCopy.scale.setScalar(99);
  const lawnGlow = new THREE.MeshBasicMaterial({ color: '#69a94a' });
  const lawnCopy = new THREE.Mesh(new THREE.CircleGeometry(90, 32), lawnGlow);
  lawnCopy.rotation.x = -Math.PI / 2;
  lawnCopy.position.y = -2;
  skyScene.add(skyCopy, twilightCopy, lawnCopy);
  let environment = null;
  let environmentTimer = null;

  function updateEnvironment() {
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromScene(skyScene, 0.03, 0.1, 200);
    environment?.dispose();
    environment = next;
    scene.environment = environment.texture;
    requestRender();
  }

  function scheduleEnvironment() {
    clearTimeout(environmentTimer);
    environmentTimer = setTimeout(updateEnvironment, 140);
  }

  const starPositions = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.95);
    starPositions[i * 3] = 1500 * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = 1500 * Math.cos(phi);
    starPositions[i * 3 + 2] = 1500 * Math.sin(phi) * Math.sin(theta);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = standsStill(new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  const stars = new THREE.Points(starGeometry, starMaterial);
  scene.add(stars);

  /* ---------- Ground: a studded baseplate on a big lawn ---------- */

  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const lawnMaterial = new THREE.MeshStandardMaterial({ color: '#69a94a', roughness: 1, envMapIntensity: 0.4 });
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(400, 64), lawnMaterial);
  function finishGrass() {
    const grass = new THREE.CanvasTexture(grassPicture());
    grass.colorSpace = THREE.SRGBColorSpace;
    const bumps = normalMapFrom(grass.image, { strength: 3 });
    for (const texture of [grass, bumps]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(110, 110);
      texture.anisotropy = anisotropy;
    }
    lawnMaterial.color.set('#ffffff');
    lawnMaterial.map = grass;
    lawnMaterial.normalMap = bumps;
    // Repeated this often the picture would show a pattern. Broad patches
    // of lighter and darker grass hide it.
    lawnMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 broad = texture(map, vMapUv * 0.071).rgb + texture(map, vMapUv.yx * 0.019 + 0.3).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), broad / vec3(0.27, 0.80, 0.14), 0.62);`);
    };
    lawnMaterial.needsUpdate = true;
    hillMaterial.map = grass.clone();
    hillMaterial.map.repeat.set(14, 7);
    hillMaterial.normalMap = bumps.clone();
    hillMaterial.normalMap.repeat.set(14, 7);
    hillMaterial.color.set('#dcead2');
    hillMaterial.needsUpdate = true;
    requestRender();
  }
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.21;
  lawn.receiveShadow = true;
  scene.add(lawn);
  scene.add(grassTufts(phone ? 2600 : 7000));

  // The grass is darker right around the plate.
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID * 1.55, GRID * 1.55),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadePicture()), transparent: true, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = -0.2;
  scene.add(shade);

  // Far away: rolling hills in the haze.
  const hillMaterial = new THREE.MeshStandardMaterial({ color: 0x5c9a48, roughness: 1, envMapIntensity: 0.3 });
  const blob = new THREE.SphereGeometry(1, 48, 24);
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2 + Math.sin(i * 7.3) * 0.2;
    const far = 96 + ((i * 37) % 50);
    const hill = new THREE.Mesh(blob, hillMaterial);
    hill.position.set(Math.cos(angle) * far, -3, Math.sin(angle) * far);
    hill.scale.set(26 + ((i * 13) % 22), 9 + ((i * 5) % 9), 22 + ((i * 11) % 18));
    scene.add(hill);
  }

  const plateMaterial = new THREE.MeshPhysicalMaterial({ color: 0x3fa34d, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(GRID, 0.2, GRID), plateMaterial);
  plate.position.y = -0.1;
  plate.receiveShadow = true;
  plate.userData.isGround = true;
  scene.add(plate);

  const plateStuds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 16), plateMaterial, GRID * GRID);
  const matrix = new THREE.Matrix4();
  let index = 0;
  for (let x = 0; x < GRID; x += 1) {
    for (let z = 0; z < GRID; z += 1) {
      matrix.makeTranslation(x - HALF + 0.5, 0.07, z - HALF + 0.5);
      plateStuds.setMatrixAt(index, matrix);
      index += 1;
    }
  }
  plateStuds.receiveShadow = true;
  plateStuds.castShadow = true;
  scene.add(plateStuds);

  /* ---------- Materials and textures ---------- */

  const textureLoader = new THREE.TextureLoader();
  const textures = new Map();
  const materials = new Map(); // texture (null for plain) -> material

  // If a texture can't load (e.g. offline before it was saved), fall back
  // to plain color instead of showing black blocks.
  function dropTexture(name) {
    const material = materials.get(name);
    material.map = null;
    material.needsUpdate = true;
    requestRender();
  }

  const bumps = new Map();

  // Once a texture's picture is here, its bumps are worked out from it and
  // given to the material that uses it.
  function addBumps(name, texture) {
    const normalMap = normalMapFrom(texture.image, { strength: TEXTURE_BUMPS[name], size: { width: 512, height: 512 } });
    normalMap.anisotropy = texture.anisotropy;
    bumps.set(name, normalMap);
    const material = materials.get(name);
    material.normalMap = normalMap;
    material.needsUpdate = true;
    requestRender();
  }

  function loadTexture(name) {
    if (!textures.has(name)) {
      const texture = textureLoader.load(`art/tex-${name}.webp`, (loaded) => addBumps(name, loaded), undefined, () => dropTexture(name));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      textures.set(name, texture);
    }
    return textures.get(name);
  }

  // Each block brings its own color, see instances.js.
  function materialFor(texture) {
    if (!materials.has(texture)) {
      let material = null;
      if (texture) {
        let metalness = 0;
        if (texture === 'metal') {
          metalness = 0.6;
        }
        material = new THREE.MeshStandardMaterial({
          map: loadTexture(texture),
          normalMap: bumps.get(texture) || null,
          roughness: TEXTURE_ROUGHNESS[texture],
          metalness,
        });
      } else {
        // Shiny toy plastic, with a clear glossy coat that shows the sky.
        material = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.14 });
      }
      materials.set(texture, material);
    }
    return materials.get(texture);
  }

  /* ---------- Blocks ---------- */

  const blockGroup = new THREE.Group();
  scene.add(blockGroup);
  const instances = createInstances(blockGroup);
  const meshes = new Map(); // id -> mesh, for picking
  const animations = [];

  function placeMesh(mesh, block) {
    const [width, depth] = footprint(block.shape, block.rotation);
    mesh.position.set(block.x - HALF + width / 2, block.y * CELL_HEIGHT, block.z - HALF + depth / 2);
    mesh.rotation.y = -block.rotation * (Math.PI / 2);
  }

  function addBlock(id, block, { animate = false } = {}) {
    const studs = !block.texture;
    const mesh = new THREE.Mesh(geometryFor(block.shape, studs), materialFor(block.texture));
    mesh.userData.blockId = id;
    mesh.userData.color = block.color;
    placeMesh(mesh, block);
    instances.add(mesh);
    meshes.set(id, mesh);
    renderer.shadowMap.needsUpdate = true;
    if (animate) {
      animations.push({ mesh, start: performance.now(), y: mesh.position.y });
    }
    requestRender();
  }

  function removeBlock(id) {
    const mesh = meshes.get(id);
    if (!mesh) {
      return;
    }
    // It may still be dropping in.
    const dropping = animations.findIndex((animation) => animation.mesh === mesh);
    if (dropping !== -1) animations.splice(dropping, 1);
    instances.remove(mesh);
    meshes.delete(id);
    renderer.shadowMap.needsUpdate = true;
    requestRender();
  }

  function updateBlock(id, block) {
    const mesh = meshes.get(id);
    if (!mesh) {
      return;
    }
    instances.remove(mesh);
    mesh.geometry = geometryFor(block.shape, !block.texture);
    mesh.material = materialFor(block.texture);
    mesh.userData.color = block.color;
    instances.add(mesh);
    renderer.shadowMap.needsUpdate = true;
    requestRender();
  }

  function clearBlocks() {
    animations.length = 0;
    instances.clear();
    meshes.clear();
    renderer.shadowMap.needsUpdate = true;
    requestRender();
  }

  // Blocks drop in with a little bounce.
  function runAnimations(now) {
    if (animations.length) renderer.shadowMap.needsUpdate = true;
    for (let i = animations.length - 1; i >= 0; i -= 1) {
      const animation = animations[i];
      const t = Math.min(1, (now - animation.start) / 280);
      const drop = (1 - t) ** 2 * 1.5;
      const squash = 1 + Math.sin(t * Math.PI) * 0.06;
      animation.mesh.position.y = animation.y + drop;
      animation.mesh.scale.set(squash, 1 / squash, squash);
      if (t >= 1) {
        animation.mesh.position.y = animation.y;
        animation.mesh.scale.set(1, 1, 1);
        animations.splice(i, 1);
      }
      instances.update(animation.mesh);
    }
  }

  /* ---------- Ghost preview ---------- */

  const ghostMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
  const ghost = new THREE.Mesh(geometryFor('brick', true), ghostMaterial);
  ghost.visible = false;
  scene.add(ghost);

  function setGhost(block, valid) {
    if (!block) {
      if (ghost.visible) {
        ghost.visible = false;
        requestRender();
      }
      return;
    }
    ghost.geometry = geometryFor(block.shape, !block.texture);
    // Red when the block doesn't fit there.
    ghostMaterial.color.set('#ff3b3b');
    ghostMaterial.opacity = 0.35;
    if (valid) {
      ghostMaterial.color.set(block.color);
      ghostMaterial.opacity = 0.5;
    }
    placeMesh(ghost, block);
    ghost.position.y += 0.01;
    ghost.visible = true;
    requestRender();
  }

  /* ---------- Picking ---------- */

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function cellOfPoint(point) {
    return [Math.floor(point.x + HALF), Math.floor(point.y / CELL_HEIGHT), Math.floor(point.z + HALF)];
  }

  // What is under the screen point: the block hit (if any), and the empty
  // cell next to the face that was hit (where a new block would go).
  function pick(clientX, clientY) {
    // Blocks still dropping in would be hit in the wrong place: land them.
    runAnimations(Number.POSITIVE_INFINITY);
    // The camera and blocks may have moved since the last frame was drawn.
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...meshes.values(), plate, plateStuds], false);
    if (hits.length === 0) {
      return null;
    }
    const hit = hits[0];
    const blockId = hit.object.userData.blockId ?? null;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (blockId === null) {
      // Ground or baseplate stud: build on the plate.
      const cell = cellOfPoint(hit.point);
      cell[1] = 0;
      return { blockId: null, cell };
    }
    // Snap the face direction to the nearest axis and step into the next cell.
    let axis = 'x';
    ['y', 'z'].forEach((key) => {
      if (Math.abs(normal[key]) > Math.abs(normal[axis])) {
        axis = key;
      }
    });
    const step = { x: 0, y: 0, z: 0 };
    step[axis] = Math.sign(normal[axis]);
    const inside = hit.point.clone().addScaledVector(normal, -0.02);
    const insideCell = cellOfPoint(inside);
    const cell = [insideCell[0] + step.x, insideCell[1] + step.y, insideCell[2] + step.z];
    return { blockId, cell };
  }

  /* ---------- Time of day ---------- */

  const sunDirection = new THREE.Vector3();
  const warm = new THREE.Color(0xffa25c);
  const white = new THREE.Color(0xfff4e0);
  const daySky = new THREE.Color(0xcfe8ff);
  const nightSky = new THREE.Color(0x7484b8);
  const nightHaze = new THREE.Color(0x1c2a52);
  const lawnColor = new THREE.Color(0x69a94a);
  const dayGround = new THREE.Color(0x4a6b3a);
  const nightGround = new THREE.Color(0x3c4a50);
  const sunsetGlow = new THREE.Color(0xffa27a);

  function setTime(hour) {
    const { elevation, azimuth, daylight } = sunForHour(hour);
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    sunDirection.setFromSphericalCoords(1, phi, theta);
    skyUniforms.sunPosition.value.copy(sunDirection);

    sun.position.copy(sunDirection).multiplyScalar(60);
    sun.intensity = 2.6 * Math.max(0, Math.min(1, (elevation + 2) / 12));
    // Low sun is warm and orange; high sun is white.
    sun.color.copy(warm).lerp(white, Math.min(1, Math.max(0, elevation / 35)));
    sun.castShadow = elevation > 0;
    renderer.shadowMap.needsUpdate = true;

    moon.position.copy(sunDirection).multiplyScalar(-60);
    moon.intensity = 2.1 * (1 - daylight);
    moonDisc.position.copy(sunDirection).multiplyScalar(-1400);
    moonDisc.visible = daylight < 0.6;

    // Nights are moonlit, not black, so building still works. (The sky's
    // own light comes on top of these, see updateEnvironment.)
    hemisphere.intensity = mix(1.6, 1.05, daylight);
    fill.intensity = mix(0.6, 0.65, daylight);
    // The day sky is very bright, so a little of it goes a long way.
    scene.environmentIntensity = mix(0.35, 0.07, Math.min(1, daylight / 0.3));
    scheduleEnvironment();
    // The sky stays lit for a while after the sun has set.
    const down = Math.min(1, Math.max(0, (6 - elevation) / 12));
    const afterglow = Math.min(1, Math.max(0, (elevation + 24) / 18)) * down;
    hemisphere.color.copy(nightSky).lerp(daySky, daylight);
    hemisphere.groundColor.copy(nightGround).lerp(dayGround, daylight);
    // Around sunrise and sunset, everything gets a warm glow.
    const glow = Math.max(0, 1 - Math.abs(elevation - 2) / 14);
    hemisphere.color.lerp(sunsetGlow, Math.max(glow * 0.6, afterglow * 0.35));

    Object.assign(twilight.material.uniforms.toSun.value, sunDirection);
    twilight.material.uniforms.night.value = down;
    twilight.material.uniforms.afterglow.value = afterglow * 0.9;
    lawnGlow.color.copy(lawnColor).multiplyScalar(mix(0.12, 5, daylight));

    scene.fog.color.copy(nightHaze).lerp(daySky, Math.max(daylight, afterglow * 0.2));
    scene.fog.color.lerp(sunsetGlow, afterglow * 0.3);
    starMaterial.opacity = Math.max(0, 1 - daylight / 0.35);
    renderer.toneMappingExposure = mix(0.95, 0.85, daylight);
    // The lens: more glow at night and at sunset, shafts while the sun is up.
    pipeline.setSun(sunDirection);
    pipeline.look({
      // By day this sky is many times brighter than white, so only the
      // sun itself may glow. At night the moon, the stars and the shine
      // on the blocks do.
      bloom: mix(0.45, 0.25, daylight) + glow * 0.2,
      threshold: mix(1.2, 40, Math.min(1, daylight / 0.3)),
      radius: 0.55,
      rays: 0.3 * Math.min(1, Math.max(0, (elevation + 2) / 10)),
      rayFloor: 30,
      flare: 0.7,
      sunColor: `#${sun.color.getHexString()}`,
      vignette: mix(0.26, 0.17, daylight),
      grain: 0.012,
      aberration: 0.006,
      saturation: 1.1,
      contrast: 1.05,
      tint: glow > 0.3 ? '#fff0dc' : '#fffaf2',
      shadowTint: daylight > 0.5 ? '#00030a' : '#02041a',
    });
    requestRender();
  }

  /* ---------- Camera zoom ---------- */

  function zoomBy(factor) {
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(distance);
    camera.position.copy(controls.target).add(offset);
    requestRender();
  }

  /* ---------- Render loop ---------- */

  let needsRender = true;
  let renderFrame = null, framingScale = 1;
  let resolveFirst, rejectFirst;
  const firstFrame = new Promise((resolve, reject) => { resolveFirst = resolve; rejectFirst = reject; });
  let activeLevel = -1;
  // A still picture keeps improving for a few frames, then drawing stops.
  let settling = 0;

  function scheduleFrame() {
    if (renderFrame === null && !document.hidden) renderFrame = requestAnimationFrame(loop);
  }

  function requestRender() {
    needsRender = true;
    scheduleFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) requestRender();
  });

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    pipeline.setSize(width, height);
    camera.aspect = width / height;
    const nextFraming = builderFramingScale(camera.aspect);
    if (nextFraming !== framingScale) {
      zoomBy(nextFraming / framingScale);
      framingScale = nextFraming;
    }
    camera.updateProjectionMatrix();
    requestRender();
  }

  new ResizeObserver(resize).observe(container);
  controls.addEventListener('change', requestRender);

  function loop(now) {
    renderFrame = null;
    if (document.hidden) { budget.skip(); return; }
    const moved = controls.update();
    if (animations.length > 0) {
      runAnimations(now);
      needsRender = true;
    }
    if (needsRender || moved) settling = pipeline.settleFrames;
    if (settling === 0) {
      budget.skip();
      return;
    }
    settling -= 1;
    needsRender = false;
    // The extra frame at the end resets adaptation timing.
    scheduleFrame();
    // The same film grain every time: the picture only changes when the
    // scene does.
    budget.update(container.clientWidth, container.clientHeight, now);
    if (renderer.getPixelRatio() !== budget.ratio) {
      renderer.setPixelRatio(budget.ratio);
      pipeline.setPixelRatio(budget.ratio);
    }
    if (budget.level !== activeLevel) {
      activeLevel = budget.level;
      pipeline.setDetail(activeLevel);
    }
    if (!resolveFirst) { pipeline.render(0); return; }
    try {
      pipeline.render(0);
      resolveFirst();
      resolveFirst = null;
      if (onReady) onReady();
      // Let the interactive first frame paint before generating 9,000
      // blades and their full normal map.
      if (window.requestIdleCallback) requestIdleCallback(finishGrass, { timeout: 500 });
      else setTimeout(finishGrass, 0);
    } catch (error) {
      rejectFirst(error);
      resolveFirst = null;
    }
  }

  resize();
  scheduleFrame();

  return {
    canvas: renderer.domElement,
    firstFrame,
    addBlock,
    removeBlock,
    updateBlock,
    clearBlocks,
    setGhost,
    pick,
    setTime,
    zoomBy,
  };
}
