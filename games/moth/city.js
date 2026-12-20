import { lightTime, nearbyGaslights } from './night-lights.js';
import { createReflections } from './reflections.js';
import { flightWorld } from './flight.js';

// A quiet quarter of terraced houses. All repeated architectural parts share
// GPU batches; their placements and the lit windows stay fixed on each visit.
const STREETS = [-48, -24, 0, 24, 48];
const BLOCKS = [-60, -36, -12, 12, 36, 60];
const CANAL = 24;
const TAU = Math.PI * 2;

function load(THREE, name, color = true) {
  const url = new URL('./art/' + name + '.webp', import.meta.url);
  const texture = new THREE.TextureLoader().load(url.href);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function repeat(THREE, texture, x, y) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(x, y);
  return texture;
}

function randomSequence(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function solid(THREE, color, roughness = 0.81) {
  const material = new THREE.MeshStandardMaterial({ color, roughness });
  material.userData.plainFinish = true;
  return material;
}

function batches(THREE, scene, world) {
  const parts = new Map();
  const placement = new THREE.Object3D();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const walls = [];
  const finishes = new Map(), tints = new Map();
  let facade;
  function put(geometry, material, x, y, z, width, height, depth, yaw = 0, pitch = 0, roll = 0) {
    placement.position.set(x, y, z);
    placement.rotation.set(pitch, yaw, roll, 'YXZ');
    placement.scale.set(width, height, depth);
    placement.updateMatrix();
    if (geometry.userData.facade) {
      // The window atlas and lamp program are shared. Each wall retains
      // its original UVs and its emissive intensity in one static mesh.
      facade = material;
      const wall = geometry.clone().applyMatrix4(placement.matrix);
      const glow = new Float32Array(wall.attributes.position.count).fill(material.emissiveIntensity);
      wall.setAttribute('windowLight', new THREE.BufferAttribute(glow, 1));
      walls.push(wall);
      return;
    }
    const tint = material.userData.plainFinish ? material.color : null;
    if (tint) {
      // Tint is an instance attribute; roughness stays in the material.
      if (!finishes.has(material.roughness)) {
        const finish = material.clone();
        finish.color.setHex(0xffffff);
        finishes.set(material.roughness, finish);
      }
      material = finishes.get(material.roughness);
    }
    if (!parts.has(material)) parts.set(material, new Map());
    const surfaces = parts.get(material);
    if (!surfaces.has(geometry)) surfaces.set(geometry, []);
    const matrices = surfaces.get(geometry);
    matrices.push(placement.matrix.clone());
    if (tint) {
      if (!tints.has(matrices)) tints.set(matrices, []);
      tints.get(matrices).push(tint);
    }
  }
  function block(material, x, y, z, w, h, d, yaw = 0) {
    put(box, material, x, y, z, w, h, d, yaw);
  }
  function finish() {
    if (walls.length) {
      const wallMaterial = facade;
      wallMaterial.emissiveIntensity = 1;
      const lightWall = wallMaterial.onBeforeCompile;
      wallMaterial.onBeforeCompile = (shader) => {
        lightWall(shader);
        shader.vertexShader = 'attribute float windowLight; varying float roomGlow;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n roomGlow = windowLight;');
        shader.fragmentShader = 'varying float roomGlow;\n' + shader.fragmentShader.replace(
          '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= roomGlow;');
      };
      const wall = new THREE.Mesh(THREE.mergeGeometries(walls), wallMaterial);
      wall.castShadow = wall.receiveShadow = true;
      scene.add(wall);
      for (const geometry of walls) geometry.dispose();
    }
    for (const [material, surfaces] of parts) {
      for (const [geometry, matrices] of surfaces) {
        const batch = new THREE.InstancedMesh(geometry, material, matrices.length);
        matrices.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
        const colors = tints.get(matrices);
        if (colors) colors.forEach((color, index) => batch.setColorAt(index, color));
        batch.computeBoundingSphere();
        if (material.isMeshStandardMaterial) {
          batch.castShadow = !material.alphaTest;
          batch.receiveShadow = true;
        }
        scene.add(batch);
      }
    }
  }
  return { world, put, block, finish };
}

function mappedPlane(THREE, quadrant, upstairs) {
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.userData.facade = true;
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = ((quadrant % 2) + 0.003 + uv.getX(i) * 0.994) / 2;
    let v = 0.003 + uv.getY(i) * 0.994;
    if (upstairs) v = 0.5 + v * 0.495;
    uv.setXY(i, u, (1 - Math.floor(quadrant / 2) + v) / 2);
  }
  return plane;
}

function wedge(THREE) {
  // Gable walls sit at x ends; the ridge runs parallel to the street.
  const positions = [];
  const uvs = [];
  function triangle(a, b, c) {
    positions.push(...a, ...b, ...c);
    uvs.push(0, 0, 1, 0, 0.5, 1);
  }
  triangle([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0]);
  triangle([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Two gas lamps repeat along each street. Sampling their falloff on the
// paving and walls gives all fifty lamps local light in one shading pass.
function lamplit(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 streetWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
       vec4 corner = vec4(transformed, 1.0);
       #ifdef USE_INSTANCING
         corner = instanceMatrix * corner;
       #endif
       streetWorld = (modelMatrix * corner).xyz;`,
      );
    shader.fragmentShader =
      `
      varying vec3 streetWorld;
      float lampFalloff(vec2 offset, vec3 facing) {
        vec2 corner = clamp(floor((streetWorld.xz-offset)/24.+.5),-2.,2.)*24. + offset;
        vec3 delta = vec3(corner.x,3.69,corner.y)-streetWorld;
        float r2 = dot(delta,delta);
        if (r2 >= 82.) return 0.;
        vec3 toLamp = normalize(delta);
        float diffuse = .12 + .88 * max(dot(facing, toLamp),0.);
        // Fixtures throw their strongest beam down towards the paving.
        // Leave spill on the walls, rather than painting a flat orange disc.
        float cone = mix(.36, 1., smoothstep(-.18, .66, toLamp.y));
        float range = clamp(1. - r2/82., 0., 1.);
        return 9.5 * diffuse * cone * range * range / (1. + r2 * .53);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Reuse the already mip-filtered façade art. Scumbled plaster and
        // pits in the stone disrupt sheen without a second texture lookup.
        float stoneValue = dot(diffuseColor.rgb,vec3(.21,.72,.07));
        float textureRelief = smoothstep(.035,.38,stoneValue);
        float groundDamp = 1. - smoothstep(.14,1.9,streetWorld.y);
        roughnessFactor *= mix(1.,mix(.69,.90,textureRelief),groundDamp);`,
      ).replace(
        '#include <opaque_fragment>',
        `
      vec3 facing = inverseTransformDirection(normal,viewMatrix);
      float lamplight = lampFalloff(vec2(3.97,5.),facing) + lampFalloff(vec2(-4.02,-8.3),facing);
      // Lower masonry holds rain even outside the pools on the street.
      float damp = (1. - smoothstep(.1,2.1,streetWorld.y)) * (1. - abs(facing.y));
      outgoingLight *= mix(vec3(1.), vec3(.73,.81,.9), damp * .54);
      outgoingLight += diffuseColor.rgb * mix(vec3(1.,.43,.17),vec3(1.,.67,.31),
                       smoothstep(.08,.9,lamplight)) * lamplight;
      #include <opaque_fragment>`,
      );
  };
  return material;
}

function cityPalette(THREE) {
  const map = load(THREE, 'quarter-facades');
  const rooms = load(THREE, 'lamplit-rooms');
  const masonry = [0, 1.03, 2.3].map((intensity) =>
    lamplit(
      new THREE.MeshStandardMaterial({
        map,
        color: 0xc3b7be,
        roughness: 0.88,
        emissive: 0xffffff,
        emissiveMap: rooms,
        emissiveIntensity: intensity,
      }),
    ),
  );
  const roof = new THREE.MeshStandardMaterial({
    color: 0x9a8588,
    map: repeat(THREE, load(THREE, 'roof-tiles'), 2, 1),
    roughness: 0.64,
    side: THREE.DoubleSide,
  });
  const forest = load(THREE, 'cypress');
  const plaster = new THREE.MeshStandardMaterial({
    map: load(THREE, 'weathered-plaster'),
    color: 0xb8a9ab,
    roughness: 0.88,
  });
  const quay = new THREE.MeshStandardMaterial({
    map: repeat(THREE, load(THREE, 'quay-stone'), 2, 1),
    color: 0xb6b0a9,
    roughness: 0.74,
  });
  const pavement = new THREE.MeshStandardMaterial({
    map: repeat(THREE, load(THREE, 'rain-cobbles'), 3, 3),
    color: 0xb6b5ba,
    roughness: 0.61,
  });
  return {
    masonry,
    roof,
    stone: lamplit(quay),
    side: lamplit(plaster),
    edge: solid(THREE, 0x8e7977),
    pavement: lamplit(pavement),
    wood: solid(THREE, 0x76513f),
    copper: solid(THREE, 0x57585b, 0.46),
    iron: solid(THREE, 0x373f43, 0.46),
    brick: solid(THREE, 0x89635b),
    dark: solid(THREE, 0x3c4047),
    glass: new THREE.MeshBasicMaterial({ color: new THREE.Color(6.7, 3.55, 1.05) }),
    tree: new THREE.MeshStandardMaterial({
      map: forest,
      color: 0x92a19d,
      alphaTest: 0.39,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
    front: Array.from({ length: 4 }, (_, n) => mappedPlane(THREE, n, false)),
    upper: Array.from({ length: 4 }, (_, n) => mappedPlane(THREE, n, true)),
    plane: new THREE.PlaneGeometry(1, 1),
    gable: wedge(THREE),
    post: new THREE.CylinderGeometry(0.5, 0.56, 1, 8),
    crown: new THREE.ConeGeometry(0.68, 1, 4),
    orb: new THREE.SphereGeometry(0.5, 10, 7),
  };
}

// A local facade coordinate system keeps cornices, gutters and shutters
// attached to the wall when a house turns around a corner.
function frame(x, z, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return (along, out) => [x + c * along + s * out, z - s * along + c * out];
}

function balcony(batch, p, x, y, z, yaw, width) {
  const at = frame(x, z, yaw);
  const [bx, bz] = at(0, 0.35);
  batch.block(p.stone, bx, y, bz, width + 0.25, 0.13, 0.86, yaw);
  const [rx, rz] = at(0, 0.72);
  for (const h of [0.34, 0.78]) batch.block(p.iron, rx, y + h, rz, width, 0.043, 0.045, yaw);
  for (let i = 0; i <= 8; i++) {
    const [px, pz] = at((i / 8 - 0.5) * width, 0.72);
    batch.block(p.iron, px, y + 0.4, pz, 0.034, 0.75, 0.032, yaw);
  }
}

function elevation(batch, p, home, angle, width, depth, style, intensity, extra) {
  const { x, z, height, base } = home;
  const at = frame(x, z, angle);
  const [fx, fz] = at(0, depth / 2 + 0.011);
  batch.put(p.front[style], p.masonry[intensity], fx, base + height / 2, fz, width, height, 1, angle);
  if (extra)
    batch.put(
      p.upper[style],
      p.masonry[(intensity + 1) % 3],
      fx,
      base + height + extra / 2,
      fz,
      width,
      extra,
      1,
      angle,
    );
  // The two walls facing the narrow service alley keep their painted
  // openings. Railings and drainpipes belong on the public street fronts.
  if (Math.sin(angle) * home.outX + Math.cos(angle) * home.outZ < 0) return;
  const [cx, cz] = at(0, depth / 2 + 0.075);
  batch.block(p.edge, cx, base + height * 0.48, cz, width, 0.1, 0.15, angle);
  batch.block(p.stone, cx, base + 0.14, cz, width, 0.28, 0.16, angle);
  const [dx, dz] = at(-width * 0.47, depth / 2 + 0.11);
  batch.put(p.post, p.copper, dx, base + (height + extra) / 2, dz, 0.085, height + extra, 0.085);
  if (style === 0 || style === 3) {
    const [px, pz] = at(-width * 0.22, depth / 2 + 0.06);
    const y = base + height * 0.61;
    balcony(batch, p, px, y, pz, angle, width * 0.37);
    const [bx, bz] = frame(px, pz, angle)(0, 0.36);
    batch.world.add(bx, bz, width * 0.185 + 0.13, 0.43, y + 0.8, { yaw: angle, bottom: y - 0.065 });
  }
}

function house(batch, p, x, z, yaw, random) {
  const w = 6.6 + random() * 0.7,
    d = 6.5 + random() * 0.8;
  const height = 5.2 + random() * 1.5,
    base = 0.24;
  const extra = random() > 0.53 ? 2.45 + random() * 0.9 : 0;
  const eaves = base + height + extra,
    pitch = 1.7 + random() * 1.3;
  const style = Math.floor(random() * 4);
  const outX = x - (Math.floor(x / 24) * 24 + 12);
  const outZ = z - (Math.floor(z / 24) * 24 + 12);
  const home = { x, z, height, base, outX, outZ };
  const at = frame(x, z, yaw);
  batch.block(p.side, x, base + (height + extra) / 2, z, w - 0.025, height + extra, d - 0.025, yaw);
  for (let wall = 0; wall < 4; wall++) {
    const side = wall % 2;
    elevation(
      batch,
      p,
      home,
      yaw + (wall * Math.PI) / 2,
      side ? d : w,
      side ? w : d,
      (style + wall) % 4,
      Math.floor(random() * 3),
      extra,
    );
  }
  batch.block(p.stone, x, eaves - 0.07, z, w + 0.2, 0.17, d + 0.2, yaw);
  batch.put(p.gable, p.side, x, eaves, z, w, pitch, d, yaw);
  const overhang = d / 2 + 0.27,
    angle = Math.atan2(pitch, overhang);
  const length = Math.hypot(overhang, pitch);
  batch.world.add(x, z, w / 2 + 0.24, overhang, eaves, { yaw, rise: pitch + 0.08 });
  for (const sign of [-1, 1]) {
    const [rx, rz] = at(0, (sign * overhang) / 2);
    batch.put(
      p.plane,
      p.roof,
      rx,
      eaves + pitch * 0.5,
      rz,
      w + 0.47,
      length,
      1,
      yaw,
      -Math.PI / 2 + sign * angle,
    );
  }
  batch.block(p.edge, x, eaves + pitch, z, w + 0.48, 0.16, 0.18, yaw);
  const [cx, cz] = at((random() - 0.5) * w * 0.73, -d * 0.2);
  batch.world.add(cx, cz, 0.32, 0.28, eaves + pitch * 0.76 + 0.9, { yaw });
  batch.block(p.brick, cx, eaves + pitch * 0.76, cz, 0.51, 1.66, 0.47, yaw);
  batch.block(p.stone, cx, eaves + pitch * 0.76 + 0.83, cz, 0.64, 0.14, 0.56, yaw);
}

function square(batch, p, x, z, yaw) {
  const at = frame(x, z, yaw);
  const [tx, tz] = at(0.9, -1.7);
  cypress(batch, p, tx, tz, 6.2);
  const [bx, bz] = at(-1.3, 1.3);
  const bench = frame(bx, bz, yaw);
  for (const zSeat of [-0.21, 0, 0.21]) {
    const [sx, sz] = bench(0, zSeat);
    batch.block(p.wood, sx, 0.68, sz, 2.4, 0.09, 0.16, yaw);
  }
  for (const sx of [-0.91, 0.91]) {
    const [lx, lz] = bench(sx, 0);
    batch.block(p.iron, lx, 0.43, lz, 0.1, 0.55, 0.49, yaw);
    const [rx, rz] = bench(sx, -0.26);
    batch.block(p.iron, rx, 0.85, rz, 0.07, 0.87, 0.07, yaw);
  }
  const [rx, rz] = bench(0, -0.27);
  for (const y of [0.98, 1.18]) batch.block(p.wood, rx, y, rz, 2.4, 0.13, 0.07, yaw);
  batch.put(p.post, p.stone, x, 0.35, z, 1.65, 0.42, 1.65);
  batch.put(p.post, p.copper, x, 0.6, z, 1.27, 0.12, 1.27);
  batch.put(p.post, p.stone, x, 0.88, z, 0.29, 0.57, 0.29);
  batch.put(p.post, p.stone, x, 1.15, z, 0.83, 0.15, 0.83);
}

function terrace(batch, p, x, z, random) {
  batch.block(p.pavement, x, 0.095, z, 16.0, 0.19, 16.0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const facing = sz < 0 ? Math.PI : 0;
      const turn = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
      const yaw = random() < 0.5 ? facing : turn;
      const hx = x + sx * 3.86,
        hz = z + sz * 3.86;
      const courtyard = sx === 1 && sz === -1 && Math.abs(x) < 40 && (x + 2 * z + 108) % 72 === 0;
      if (courtyard) square(batch, p, hx, hz, yaw);
      else house(batch, p, hx, hz, yaw, random);
    }
}

function streetFurniture(batch, p, x, z, yaw, pots) {
  const at = frame(x, z, yaw);
  const [lx, lz] = at(0, -0.43);
  batch.put(p.post, p.iron, x, 0.18, z, 0.35, 0.36, 0.35);
  batch.put(p.post, p.iron, x, 1.76, z, 0.107, 3.1, 0.107);
  batch.put(p.post, p.copper, x, 3.08, z, 0.19, 0.16, 0.19);
  const [ax, az] = at(0, -0.2);
  batch.block(p.iron, ax, 3.34, az, 0.08, 0.08, 0.56, yaw);
  batch.put(p.post, p.iron, lx, 3.4, lz, 0.16, 0.17, 0.16);
  batch.block(p.glass, lx, 3.68, lz, 0.245, 0.44, 0.245, yaw);
  for (const sx of [-0.135, 0.135])
    for (const sz of [-0.135, 0.135]) {
      const [px, pz] = at(sx, -0.43 + sz);
      batch.block(p.iron, px, 3.68, pz, 0.029, 0.47, 0.029, yaw);
    }
  batch.put(p.crown, p.iron, lx, 4.0, lz, 0.52, 0.24, 0.52, yaw + Math.PI / 4);
  batch.put(p.orb, p.copper, lx, 4.15, lz, 0.09, 0.13, 0.09);
  batch.world.add(x, z, 0.09, 0.09, 3.33);
  batch.world.add(lx, lz, 0.26, 0.26, 4.22, { bottom: 3.3 });
  pots.push([lx, 3.69, lz, yaw]);
}

function cypress(batch, p, x, z, h) {
  // The cutout foliage narrows towards the top.
  batch.world.add(x, z, h * 0.14, h * 0.14, h * 0.65);
  batch.world.add(x, z, h * 0.08, h * 0.08, h, { bottom: h * 0.65 });
  for (let i = 0; i < 3; i++)
    batch.put(p.plane, p.tree, x, h / 2 + 0.18, z, h * 0.39, h, 1, (i * Math.PI) / 3);
  batch.put(p.post, p.stone, x, 0.27, z, 1.02, 0.52, 1.02);
}

function quarter(THREE, scene, p, world) {
  const batch = batches(THREE, scene, world),
    pots = [],
    random = randomSequence(52735);
  for (const x of BLOCKS) for (const z of BLOCKS) terrace(batch, p, x, z, random);
  for (const x of STREETS)
    for (const z of STREETS) {
      streetFurniture(batch, p, x + 4.4, z + 5.0, Math.PI / 2, pots);
      streetFurniture(batch, p, x - 4.45, z - 8.3, -Math.PI / 2, pots);
      if (x !== CANAL) cypress(batch, p, x + 5.28, z - 5.0, 4.1 + random() * 2);
    }
  canalBridges(batch, p);
  landmarks(batch, p);
  batch.finish();
  return pots;
}

function canalBridges(batch, p) {
  for (const z of STREETS) {
    batch.block(p.pavement, CANAL, 0.16, z, 8.35, 0.32, 6.35);
    for (const side of [-1, 1]) {
      const railZ = z + side * 3.14;
      batch.block(p.stone, CANAL, 0.38, railZ, 8.35, 0.24, 0.32);
      for (let offset = -4; offset <= 4; offset += 2) {
        batch.block(p.stone, CANAL + offset, 0.7, railZ, 0.23, 0.7, 0.28);
        batch.block(p.edge, CANAL + offset, 1.07, railZ, 0.31, 0.1, 0.34);
      }
      batch.block(p.iron, CANAL, 0.9, railZ, 8.2, 0.068, 0.07);
    }
  }
  for (const x of [CANAL - 4.08, CANAL + 4.08]) batch.block(p.stone, x, 0.1, 0, 0.24, 0.3, 133);
}

function landmarks(batch, p) {
  for (const [x, z, height] of [
    [-12, -62, 21],
    [59, -35, 19],
    [-61, 34, 16],
  ]) {
    batch.world.add(x, z, 2.15, 2.15, height + 3.3);
    batch.world.add(x, z, 2.38, 2.38, height + 3.3, { yaw: Math.PI / 4, bottom: height + 3.3, rise: 4.1 });
    batch.world.add(x, z, 0.12, 0.12, height + 8.24, { bottom: height + 6.9 });
    batch.block(p.side, x, height * 0.5, z, 3.9, height, 4);
    batch.block(p.stone, x, height + 0.17, z, 4.24, 0.34, 4.28);
    batch.block(p.dark, x, height + 1.6, z, 3.5, 2.55, 3.5);
    for (const sx of [-1.62, 1.62])
      for (const sz of [-1.62, 1.62]) batch.block(p.stone, x + sx, height + 1.64, z + sz, 0.42, 2.9, 0.42);
    batch.block(p.edge, x, height + 3.16, z, 4.18, 0.24, 4.18);
    batch.put(p.crown, p.copper, x, height + 5.26, z, 4.75, 4.3, 4.75, Math.PI / 4);
    batch.put(p.post, p.iron, x, height + 7.61, z, 0.08, 1.25, 0.08);
  }
}

function cables(THREE, scene) {
  const wire = [];
  const posts = [
    [
      [-4.8, 7.3, 31],
      [4.8, 6.55, 35],
    ],
    [
      [-4.85, 7.1, 10],
      [4.8, 8.35, 6.9],
    ],
    [
      [-7, 7.5, -4.8],
      [-11, 6.3, 4.8],
    ],
    [
      [-28.8, 8.4, -12],
      [-19.2, 7.8, -10],
    ],
    [
      [28.7, 7.4, 11],
      [19.1, 7.1, 15],
    ],
    [
      [-7, 8.4, -28.8],
      [-12, 8.2, -19.2],
    ],
  ];
  for (const [a, b] of posts) {
    for (let i = 0; i < 16; i++) {
      for (const f of [i / 16, (i + 1) / 16]) {
        wire.push(
          a[0] + (b[0] - a[0]) * f,
          a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 0.82,
          a[2] + (b[2] - a[2]) * f,
        );
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x343543 })));
}

function boats(THREE, scene, p) {
  const positions = [],
    stations = [
      [-1.95, 0.07],
      [-1.49, 0.4],
      [-0.65, 0.56],
      [0.65, 0.53],
      [1.56, 0.33],
      [1.93, 0.03],
    ];
  function face(a, b, c, d) {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (let i = 1; i < stations.length; i++) {
    const [za, wa] = stations[i - 1],
      [zb, wb] = stations[i];
    for (const side of [-1, 1]) {
      face(
        [side * wa * 0.66, 0, za],
        [side * wb * 0.66, 0, zb],
        [side * wb, 0.36, zb],
        [side * wa, 0.36, za],
      );
    }
    face([-wa * 0.66, 0, za], [-wb * 0.66, 0, zb], [wb * 0.66, 0, zb], [wa * 0.66, 0, za]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const hull = new THREE.MeshStandardMaterial({ color: 0x634b43, roughness: 0.43, side: THREE.DoubleSide });
  const fleet = batches(THREE, scene);
  for (const [x, z, yaw] of [
    [CANAL - 2.85, 12, 0.1],
    [CANAL + 2.9, -8, -0.08],
    [CANAL + 2.95, 39, 0.06],
  ]) {
    fleet.put(geometry, hull, x, 0.1, z, 1, 1, 1, yaw);
    const at = frame(x, z, yaw);
    for (const leg of [-0.86, 0, 0.82]) {
      const [sx, sz] = at(0, leg);
      fleet.block(p.wood, sx, 0.41, sz, 0.86, 0.06, 0.22, yaw);
    }
    const [ox, oz] = at(0.21, 0.02);
    fleet.block(p.edge, ox, 0.49, oz, 0.046, 0.048, 2.65, yaw + 0.11);
  }
  fleet.finish();
}

function nightSky(THREE, scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: {
        skyMap: { value: load(THREE, 'moon-sky') },
        lunarDisc: { value: load(THREE, 'lunar-disc') },
        moonVeil: { value: 1 },
      },
      vertexShader: `
      varying vec2 skyUv;
      void main(){
        skyUv=uv;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
      fragmentShader: `
      uniform sampler2D skyMap;
      uniform sampler2D lunarDisc;
      uniform float moonVeil;
      varying vec2 skyUv;
      void main(){
        gl_FragColor=texture2D(skyMap,skyUv);
        // Place the detailed disc inside the existing halo in panorama pixels.
        vec2 skyPixel = skyUv * vec2(3072., 1536.);
        vec2 discUv = (skyPixel - vec2(2295.5, 918.5)) / vec2(48., 43.) + 0.5;
        // Derivatives stay defined at the limb. The rest of the sky uses its panorama alone.
        vec2 dx = dFdx(discUv);
        vec2 dy = dFdy(discUv);
        if (all(lessThan(abs(discUv - .5), vec2(.5)))) {
          vec4 moon = textureGrad(lunarDisc, discUv, dx, dy);
          vec3 moonlight = moon.rgb * vec3(1.34, 1.28, 1.17) * moonVeil;
          float discMask = 1.0 - smoothstep(0.496, 0.5, length(discUv - 0.5));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, moonlight, moon.a * discMask);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 2;
  scene.add(sky);
  return sky.material.uniforms.moonVeil;
}

function road(THREE, scene, mirror) {
  const stone = repeat(THREE, load(THREE, 'rain-cobbles'), 36, 36);
  const relief = repeat(THREE, load(THREE, 'rain-cobbles-normal', false), 36, 36);
  const material = new THREE.MeshStandardMaterial({
    map: stone,
    normalMap: relief,
    normalScale: new THREE.Vector2(0.49, 0.49),
    color: 0xa2aec0,
    roughness: 0.79,
    metalness: 0,
  });
  lamplit(material);
  mirror.street(material);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(176, 176), material);
  ground.receiveShadow = true;
  mirror.surfaces.push(ground);
  ground.renderOrder = 1;
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
}

function canal(THREE, scene, mirror) {
  const water = new THREE.Mesh(new THREE.PlaneGeometry(8, 139), mirror.canal());
  water.rotation.x = -Math.PI / 2;
  water.position.set(CANAL, 0.042, 0);
  mirror.surfaces.push(water);
  scene.add(water);
}

function lampLight(THREE, scene, pots) {
  const unit = new THREE.PlaneGeometry(1, 1);
  const batch = batches(THREE, scene);
  const clock = { value: 0 };
  const glow = new THREE.ShaderMaterial({
    uniforms: { clock },
    vertexShader: `
      varying vec2 coord;
      varying float range;
      varying float phase;
      void main(){
        phase = dot(instanceMatrix[3].xz, vec2(.73,.37));
        coord=uv-.5;
        vec4 point=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        range=-point.z;
        point.xy+=position.xy*3.65;
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying float range;
      varying float phase;
      uniform float clock;
      void main(){
        float flame = 1.+.055*sin(clock*2.3+phase)+.032*sin(clock*4.1-phase);
        float r=length(coord)*2.;
        float core=exp(-r*r*200.);
        float corona=exp(-r*r*11.);
        float flare=exp(-abs(coord.y)*195.)*exp(-abs(coord.x)*16.);
        float haze=(core*.69+corona*.22+flare*.15)*(1.-smoothstep(.72,1.,r));
        gl_FragColor=vec4(1.,.55,.18,haze*flame*(1.-smoothstep(38.,80.,range)));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mist = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 beamUv;
      varying float distanceToEye;
      void main(){
        beamUv=uv;
        vec3 world=instanceMatrix[3].xyz+vec3(0.,-(1.-uv.y)*3.58,0.);
        vec4 eye=modelViewMatrix*vec4(world,1.);
        distanceToEye=-eye.z;
        eye.x+=position.x*5.;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 beamUv;
      varying float distanceToEye;
      void main(){
        float fall=1.-beamUv.y;
        float radius=(beamUv.x-.5)/(.035+.38*fall);
        float core=exp(-radius*radius*3.);
        float profile=exp(-fall*2.8)*smoothstep(0.,.10,fall)*smoothstep(0.,.27,beamUv.y);
        float fade=1.-smoothstep(34.,66.,distanceToEye);
        gl_FragColor=vec4(1.,.54,.22,core*profile*fade*.19);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const [x, y, z] of pots) {
    batch.put(unit, glow, x, y, z, 1, 1, 1);
    batch.put(unit, mist, x, y, z, 1, 1, 1);
  }
  batch.finish();
  return clock;
}

function vapour(THREE, scene) {
  const centers = [];
  for (const z of [-55, -30, -7, 14, 39, 57]) {
    centers.push(CANAL, 0.58, z);
    centers.push(-39, 0.75, z + 11);
  }
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  geo.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geo.instanceCount = centers.length / 3;
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      attribute vec3 center;
      uniform float clock;
      varying vec2 st;
      varying float phase;
      void main(){
        st=uv*2.-1.;phase=center.z;
        vec4 p=modelViewMatrix*vec4(center,1.);
        p.xy+=position.xy*vec2(13.,2.);
        p.x+=sin(clock*.084+phase)*1.1;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 st;
      varying float phase;
      void main(){
        float ribbon=st.y+.24*sin(st.x*4.+phase+clock*.12)+.07*sin(st.x*12.-clock*.16);
        float a=exp(-ribbon*ribbon*6.)*pow(max(0.,1.-st.x*st.x),3.);
        gl_FragColor=vec4(.42,.52,.62,a*.10);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const haze = new THREE.Mesh(geo, material);
  haze.frustumCulled = false;
  scene.add(haze);
  return material.uniforms.clock;
}

export function createCity(THREE, scene) {
  scene.background = new THREE.Color(0x26374c);
  scene.fog = new THREE.Fog(0x425478, 10, 72);
  const ambient = new THREE.HemisphereLight(0x96bad9, 0x303049, 0.71);
  const moonlight = new THREE.DirectionalLight(0xb9d7ff, 2.05);
  // Match the disc in the sky panorama to its direction in the world.
  const longitude = (2 * Math.PI * 2295.5) / 3072;
  const latitude = Math.PI * (918.5 / 1536 - 0.5);
  moonlight.position
    .set(
      -Math.cos(longitude) * Math.cos(latitude),
      Math.sin(latitude),
      Math.sin(longitude) * Math.cos(latitude),
    )
    .multiplyScalar(110);
  moonlight.castShadow = true;
  const shadow = moonlight.shadow;
  const size = matchMedia('(pointer:coarse)').matches ? 1024 : 1536;
  shadow.mapSize.set(size, size);
  Object.assign(shadow.camera, { left: -81, right: 81, top: 81, bottom: -81, near: 1, far: 195 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00022;
  shadow.normalBias = 0.11;
  shadow.radius = 1.5;
  scene.add(ambient, moonlight);
  const moonVeil = nightSky(THREE, scene);
  const wetness = repeat(THREE, load(THREE, 'puddles', false), 1, 1);
  const mirror = createReflections(THREE, wetness);
  road(THREE, scene, mirror);
  const p = cityPalette(THREE);
  const world = flightWorld();
  const fixtures = quarter(THREE, scene, p, world);
  const flameClock = lampLight(THREE, scene, fixtures);
  const lightStreet = nearbyGaslights(THREE, scene, fixtures);
  cables(THREE, scene);
  boats(THREE, scene, p);
  canal(THREE, scene, mirror);
  const fogClock = vapour(THREE, scene);
  return {
    world,
    reflect(renderer, camera, time, level, mobile) {
      mirror.capture(renderer, scene, camera, time, level, mobile);
    },
    update(time, player) {
      fogClock.value = time;
      const t = lightTime(time);
      flameClock.value = t;
      lightStreet(t, player);
      moonVeil.value = 0.92 + 0.065 * Math.cos(t * 0.14) + 0.028 * Math.cos(t * 0.27);
      moonlight.intensity = 1.42 * moonVeil.value;
    },
  };
}

function mothBody(THREE, parent) {
  const silk = new THREE.SphereGeometry(1, 12, 9);
  const fur = new THREE.MeshStandardMaterial({
    color: 0xe7dcb6,
    roughness: 0.98,
    emissive: 0x9c854c,
    emissiveIntensity: 0.23,
  });
  fur.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float furZ;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfurZ=position.z;');
    shader.fragmentShader =
      'varying float furZ;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float band = pow(.5+.5*cos(furZ*16.5),4.);
      diffuseColor.rgb *= mix(vec3(1.),vec3(.48,.53,.45),band*.67);`,
      );
  };
  const pale = new THREE.MeshStandardMaterial({ color: 0xe5cf9f, roughness: 0.81 });
  const eye = new THREE.MeshStandardMaterial({ color: 0x252327, roughness: 0.16 });
  function oval(mat, x, y, z, sx, sy, sz) {
    const part = new THREE.Mesh(silk, mat);
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    parent.add(part);
  }
  oval(fur, 0, 0.005, 0.046, 0.039, 0.037, 0.12);
  oval(fur, 0, 0.016, -0.05, 0.052, 0.05, 0.056);
  oval(pale, 0, 0.008, -0.099, 0.033, 0.031, 0.034);
  const lines = [];
  function segment(a, b) {
    lines.push(...a, ...b);
  }
  for (const sign of [-1, 1]) {
    oval(eye, sign * 0.028, 0.019, -0.113, 0.012, 0.013, 0.012);
    const root = [sign * 0.017, 0.028, -0.111],
      tip = [sign * 0.074, 0.07, -0.206];
    segment(root, tip);
    for (let n = 1; n < 10; n++) {
      const f = n / 11,
        length = Math.sin(f * Math.PI) * 0.032;
      const x = root[0] + (tip[0] - root[0]) * f,
        y = root[1] + (tip[1] - root[1]) * f,
        z = root[2] + (tip[2] - root[2]) * f;
      segment([x, y, z], [x + sign * length, y + 0.002, z + 0.002]);
      segment([x, y, z], [x - sign * length * 0.53, y + 0.003, z - 0.01]);
    }
    for (let n = 0; n < 3; n++) {
      const leg = [sign * 0.045, -0.035, -0.047 + n * 0.036];
      segment([0, -0.015, -0.05 + n * 0.03], leg);
      segment(leg, [sign * (0.063 + n * 0.005), -0.038, leg[2] + 0.025]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  parent.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xd9c38b })));
}

function wingGeometry(THREE, side) {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 7);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const x = (u * 0.485 + 0.002) * side;
    const z = (0.5 - v) * 0.51 + 0.003;
    const y = 0.035 * Math.sin(u * Math.PI) - 0.022 * u * u + 0.012 * Math.sin(v * Math.PI);
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createMoth(THREE) {
  const group = new THREE.Group(),
    body = new THREE.Group();
  group.add(body);
  mothBody(THREE, body);
  const texture = load(THREE, 'luna-silk');
  const material = new THREE.MeshPhysicalMaterial({
    map: texture,
    sheen: 1,
    sheenColor: new THREE.Color(0x8dd3ca),
    sheenRoughness: 0.41,
    iridescence: 0.46,
    iridescenceIOR: 1.29,
    iridescenceThicknessRange: [140, 330],
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.53,
    emissiveMap: texture,
    emissive: 0xffeebe,
    emissiveIntensity: 0.29,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float pearly = pow(1. - abs(dot(normal,normalize(vViewPosition))),1.7);
      float vein = smoothstep(.10,.60,diffuseColor.g);
      outgoingLight += mix(vec3(.03,.24,.18),vec3(.18,.50,.53),vMapUv.x) * (.18 + .9 * pearly) * vein;
      #include <opaque_fragment>`,
    );
  };
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Mesh(wingGeometry(THREE, side), material);
    body.add(wing);
    return wing;
  });
  return {
    group,
    update(time, bank = 0, glide = 0) {
      const beat = time * (TAU * 4.4);
      const flap = THREE.MathUtils.lerp(0.16 + 0.55 * Math.sin(beat) + 0.14 * Math.sin(beat * 2 + 0.45),
                                      .09 + .055 * Math.sin(beat * .56), glide);
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
      body.rotation.z = bank;
      body.rotation.x = 0.27 + 0.055 * Math.sin(beat - 0.5) * (1 - glide) - glide * .12;
      body.position.y = 0.018 * Math.sin(beat) * (1 - glide);
    },
  };
}
