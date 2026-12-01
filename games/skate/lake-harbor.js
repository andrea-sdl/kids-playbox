// The opposite bank sits at lake level. All buildings, jetties and trees
// are surveyed against this same periodic shoreline as the hill passes it.
import * as THREE from '../../vendor/three/three.min.js';
import { random } from './textures.js';
import { copyScenery } from './scenery-lap.js';

const tau = 2 * Math.PI;
const profiles = [-12, 0, 7, 18, 30, 48, 73, 110, 178, 275, 430, 660, 940];
const box = new THREE.BoxGeometry(1, 1, 1);

function coastAt(z, period) {
  const phase = z / period * tau;
  const point = Math.exp(-3.8 * (1 - Math.cos(phase - 4.52)));
  return 1140 - 935 * point + 74 * Math.sin(2 * phase + 0.4) + 32 * Math.cos(5 * phase);
}

function elevation(d, z, period) {
  const phase = z / period * tau;
  if (d < 0) return d * 0.32;
  const harbor = Math.exp(-3 * (1 - Math.cos(phase - 4.55)));
  const terraces = 2 + 0.098 * d + 2.4 * Math.sin(phase * 5 + d * 0.02);
  const bluffs = 12 + 45 * Math.sin(phase * 2 - 0.4) ** 2 + 19 * Math.cos(d * 0.016 + phase * 3);
  const slope = THREE.MathUtils.smoothstep(d, 18 + 45 * harbor, 205);
  return THREE.MathUtils.smoothstep(d, 0, 10) * Math.max(0.7, terraces + bluffs * slope);
}

function shoreline(period, side) {
  const positions = [], colors = [], indices = [];
  const count = 160, stride = profiles.length;
  const pebble = new THREE.Color('#a19e84'), meadow = new THREE.Color('#739448'), forest = new THREE.Color('#385743');
  const paint = new THREE.Color();
  for (let i = 0; i <= count; i++) {
    const z = i * period / count, shore = coastAt(z, period);
    for (const d of profiles) {
      const y = elevation(d, z, period);
      positions.push(side * (shore + d), y, z);
      paint.copy(pebble).lerp(meadow, THREE.MathUtils.smoothstep(d, 3, 32));
      paint.lerp(forest, THREE.MathUtils.smoothstep(d, 46, 159));
      paint.multiplyScalar(0.91 + 0.09 * Math.cos(z / period * tau * 15 + d * 0.08));
      colors.push(paint.r, paint.g, paint.b);
    }
    if (!i) continue;
    for (let j = 0; j < stride - 1; j++) {
      const a = (i - 1) * stride + j, b = a + stride;
      if (side < 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry().setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function hippedRoof() {
  const p = [[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[0,1,-.28],[0,1,.28]];
  const faces = [0,4,1,1,4,5,1,5,2,2,5,3,3,5,4,3,4,0];
  const geo = new THREE.BufferGeometry().setFromPoints(faces.map(i => new THREE.Vector3(...p[i])));
  geo.computeVertexNormals();
  return geo;
}

function village(props, period, side, place) {
  const rand = random(1269), roof = hippedRoof();
  const wall = ['#d6c6a9','#c9aa87','#a99378','#b9b9a2','#dfd8c2'];
  const tile = ['#444c53','#515b61','#655a54','#505a67','#835d49'];
  const siteAt = (z, d) => {
    const x = side * (coastAt(z, period) + d);
    const yaw = Math.atan2(side * (coastAt(z + 1, period) - coastAt(z - 1, period)), 2);
    return { x, z, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw) };
  };
  function add(site, shape, x, y, z, sx, sy, sz, color, shade = 0) {
    props.add(shape, place(site.x + site.cos * x + site.sin * z, y, site.z - site.sin * x + site.cos * z,
      site.yaw, sx, sy, sz), color, shade);
  }
  function building(z, d, width, length, tall, hotel) {
    const s = siteAt(z, d);
    const heights = [];
    for (const x of [-width / 2, width / 2]) {
      for (const along of [-length / 2, length / 2]) {
        const wz = z - s.sin * x + s.cos * along;
        heights.push(elevation(side * (s.x + s.cos * x + s.sin * along) - coastAt(wz, period), wz, period));
      }
    }
    const floor = Math.max(...heights) + 0.30, base = Math.min(...heights) - 0.55;
    add(s, box, 0, (base + floor) * .5, 0, width + .5, floor - base, length + .5, '#817d70');
    add(s, box, 0, floor + tall * .5, 0, width, tall, length, wall[Math.floor(rand() * wall.length)], .12);
    add(s, roof, 0, floor + tall, 0, width + 1.4, width * .30, length + 1.5, tile[Math.floor(rand() * tile.length)]);
    const bays = hotel ? 8 : 3;
    for (let k = 0; k < bays; k++) {
      const along = length * ((k + .5) / bays - .5);
      add(s, box, -side * (width * .5 + .025), floor + tall * .68, along,
        .15, hotel ? 2 : 1.25, length / bays * .62, '#53666c');
    }
    if (hotel) {
      add(s, box, -side * (width * .5 + .4), floor + 3.8, 0, 1.6, .32, length, '#d8c9ae');
      add(s, box, 0, floor + tall + 1.7, 0, width * .32, 1.8, length * .35, '#a29c8d');
    }
  }
  for (const [row, range] of [[16,[.6,.72]], [30,[.58,.81]], [49,[.65,.78]], [77,[.63,.70]]]) {
    for (let z = period * range[0]; z < period * range[1]; z += 13 + rand() * 12) {
      if (Math.abs(z - period * .733) < 27 && row < 40) continue;
      building(z, row + rand() * 4, 6 + rand() * 3.8, 7.5 + rand() * 4.8, 3.1 + (rand() > .38 ? 2.8 : 0), false);
    }
  }
  building(period * .733, 23, 12, 34, 9.6, true);
  // One quay follows the waterline. The decks stand on piles underwater.
  const quay = siteAt(period * .731, 4);
  add(quay, box, 0, .74, 0, 7.2, 1.65, 53, '#a7a597');
  for (const along of [-15, 15]) {
    add(quay, box, -side * 17, 1.06, along, 31, .55, 2.8, '#b3946c');
    for (const out of [8, 17, 28]) {
      for (const offset of [-1, 1]) add(quay, box, -side * out, -.22, along + offset, .36, 3.3, .36, '#665d4d');
    }
  }
  roof.dispose();
}

function woods(period, side, woodMaterial) {
  const rand = random(8782);
  const tree = new THREE.IcosahedronGeometry(1, 0);
  const pos = tree.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = 1 + .14 * Math.sin(5 * x + 3 * z) + .09 * Math.cos(5 * z - y);
    pos.setXYZ(i, r * x, y + .09 * Math.sin(4 * x + 5 * z), z * r);
  }
  tree.computeVertexNormals();
  const tint = new THREE.Color(), pose = new THREE.Object3D(), group = new THREE.Group();
  const light = new THREE.Color('#829f55'), shade = new THREE.Color('#335a41');
  for (let district = 0; district < 6; district++) {
    const spots = [];
    for (let j = 0; j < 80; j++) {
      const z = (district + rand()) * period / 6;
      const settled = z >= period * .565 && z <= period * .83;
      const d = (settled ? 100 : 13) + rand() ** 1.3 * 210;
      const x = side * (coastAt(z, period) + d);
      for (let k = 0; k < 5; k++) {
        const ax = x + (rand() - .5) * 32, az = z + (rand() - .5) * 30;
        const inland = side * ax - coastAt(az, period);
        if (inland > 10) spots.push([ax, elevation(inland, az, period), az]);
      }
    }
    const trees = new THREE.InstancedMesh(tree, woodMaterial, spots.length);
    spots.forEach(([x, y, z], i) => {
      const w = 3.8 + 5.3 * rand(), h = 3.8 + 4.6 * rand();
      pose.position.set(x, y + h * .53, z);
      pose.rotation.y = rand() * tau;
      pose.scale.set(w, h, w * (0.72 + rand() * .30));
      pose.updateMatrix();
      trees.setMatrixAt(i, pose.matrix);
      trees.setColorAt(i, tint.copy(shade).lerp(light, rand() * .8));
    });
    trees.computeBoundingSphere();
    group.add(trees);
  }
  return group;
}

// The far shoreline shares the lake's blue air. Lower the most distant
// land below the water before the repeated terrain reaches its last tile.
function lakesideAir(shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    float shoreDistance = length(mvPosition.xz);
    mvPosition.xyz -= mat3(viewMatrix) * vec3(0., 340. * smoothstep(1500., 2300., shoreDistance), 0.);
    gl_Position = projectionMatrix * mvPosition;
  `);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float air = .49 * smoothstep(190., 2300., length(vViewPosition));
    outgoingLight = mix(outgoingLight, vec3(.19, .40, .52), air);
    #include <opaque_fragment>
  `);
}

export function lakeHarbor(period, side, Props, place) {
  const villageParts = new Props();
  village(villageParts, period, side, place);
  const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94, envMapIntensity: .45, fog: false });
  const forest = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .32, fog: false });
  surface.onBeforeCompile = forest.onBeforeCompile = lakesideAir;
  const bank = new THREE.Group();
  bank.add(new THREE.Mesh(shoreline(period, side), surface),
    villageParts.mesh(surface, { cast: false, receive: false }), woods(period, side, forest));
  const harbor = new THREE.Group();
  for (const i of [-1, 0, 1, 2]) {
    const copy = i === 0 ? bank : copyScenery(bank);
    copy.position.z = i * period;
    harbor.add(copy);
  }
  return harbor;
}
