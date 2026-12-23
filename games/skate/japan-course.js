import * as THREE from '../../vendor/three/three.min.js';
import { buildingNeighborhoods } from './japan-building-lod.js';
import { civicShop } from './japan-civic.js';
import { japanShop } from './japan-street.js';
import { hangingLanterns } from './japan-lanterns.js';
import { japaneseHouse } from './japan-houses.js';
import { pagoda } from './pagoda.js';

export const japanLook = {
  top: '#2667a3', horizon: '#d1e6e9', bottom: '#9fc8d8', fog: '#b4d2d7', fogDensity: 0.00068,
  sunElevation: 32, sunAzimuth: 44, sunColor: '#fff0d8', sunSize: 0.027, disc: 9, sunPower: 3.05,
  hemiSky: '#d2e8fc', hemiGround: '#958375', hemiPower: 0.92, clouds: 0.37, exposure: 1.0,
  bloom: 0.095, threshold: 1.12, radius: 0.46, rays: 0.09, rayFloor: 2.4, flare: 0.20,
  vignette: 0.12, grain: 0.003, aberration: 0, saturation: 1.06, contrast: 1.08,
  tint: '#fffaf8', shadowTint: '#040912',
  haze: 0.28, hazeHeight: 420,
};

export const japanStyle = {
  seaSide: -1, shoulder: 17, bank: 0.34, seaBelow: 380, kind: 'dust',
  ground: ['#87c65a', '#71a54e'], far: '#568642', rock: ['#a69b84', '#7c796b'],
  sea: '#12658e', shallow: '#49c5ca', land: '#529254', cliff: ['#c5c0a9', '#a8a38e'],
  trees: 132, treeHeight: 9, edge: 'guard', gate: 'torii',
  piece: { side: '#a65536', top: '#d0b385', metal: '#484c54', rail: '#cc482a', post: '#414952', log: '#85654a' },
  roughness: 0.97, trackRoughness: 0.87,
};

export const japanArt = {
  ground: 'tile-grass', soil: 'worn-grass', pavement: 'concrete', track: 'tile-asphalt', rock: 'tile-granite',
  ramp: 'plywood', rampNormal: 'plywood-normal', rampRough: 'plywood-rough', pano: 'pano-japan',
  roof: 'japan-roof', wall: 'tile-stonewall', timber: 'tile-timber', plaster: 'limewash', plasterNormal: 'limewash-normal',
  japanSigns: 'japan-shop-signs', blossom: 'sakura-sprays', cherryBark: 'cherry-bark', foliage: 'branch-sprays', bark: 'tile-bark', edge: 'tile-zinc',
  japanRoad: 'japan-road-details', earth: 'tile-dirt', teaSprigs: 'tea-sprigs',
  festivalPaper: 'japan-chochin', tactile: 'tactile', tactileNormal: 'tactile-normal',
};

// The near slope holds the village. Above it, the ridgeline rises and falls
// in wooded spurs, with valleys that open a view back towards the lake.
export function woodedBank(setback, phase) {
  const inner = Math.min(setback, 25);
  const foot = 0.34 * inner + inner * inner * 0.0035;
  const out = Math.max(0, setback - inner);
  const crest = 24 + 9 * Math.sin(phase * 3 + 0.5) + 5.5 * Math.cos(phase * 5);
  const rise = (1 - Math.exp(-out / 31)) * crest;
  const reverseSlope = THREE.MathUtils.smoothstep(out, 37, 98) * (15 + 4 * Math.cos(phase * 4));
  return foot + rise - reverseSlope;
}

export function hillsideStands(hill, halfWidth, lap, density, terrain, rand) {
  const trees = [];
  for (let stand = 0; stand < 17; stand += 1) {
    const along = (stand + 0.4) * lap / 17;
    const out = 34 + 48 * rand();
    const height = 11 + 6 * rand();
    const count = Math.ceil(16 * density);
    for (let i = 0; i < count; i += 1) {
      const bearing = i * 2.4 + rand() * 0.58;
      const radius = Math.sqrt((i + 1) / count) * (0.78 + 0.23 * rand());
      const z = THREE.MathUtils.euclideanModulo(along + Math.sin(bearing) * radius * 28, lap);
      const x = hill.center(z) + halfWidth + out + Math.cos(bearing) * radius * 16;
      trees.push({ x, z, y: terrain(x, z) - 0.08, turn: rand() * Math.PI * 2, tall: height * (0.67 + 0.55 * rand()) });
    }
  }
  return trees;
}

// Two rows of 300 mm warning tiles follow the lowered sidewalk at each
// crossing. Tile heights interpolate the same two-meter joints as the kerb.
export function tactilePaving(hill, halfWidth, crossings, map, normalMap) {
  const positions = [], uv = [], indices = [];
  for (const center of crossings) {
    for (const side of [-1, 1]) {
      const start = positions.length / 3;
      for (let row = 0; row <= 10; row += 1) {
        const z = center + (row - 5) * 0.3;
        const joint = Math.floor(z / 2) * 2;
        const t = (z - joint) / 2;
        for (const [col, out] of [0.26, 0.86].entries()) {
          const across = (out - 0.24) / 2.16;
          function cornerHeight(at) {
            const opening = 1 - THREE.MathUtils.smoothstep(Math.abs(at - center), 1.8, 3.8);
            return hill.base(at) + THREE.MathUtils.lerp(0.176 - (0.176 - 0.045) * opening, 0.219, across);
          }
          positions.push(THREE.MathUtils.lerp(hill.center(joint), hill.center(joint + 2), t) + side * (halfWidth + out),
            THREE.MathUtils.lerp(cornerHeight(joint), cornerHeight(joint + 2), t) + 0.008, z);
          uv.push(col * 2, row);
        }
        if (row === 0) continue;
        const a = start + 2 * row - 2;
        if (side > 0) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const tile = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.83 }));
  tile.receiveShadow = true;
  return tile;
}

// Stores share a street frontage within each block. Larger gaps give the
// rider a view of the temple, groves, and shops farther down the grade.
export function shoppingStreet(hill, halfWidth) {
  const sites = [];
  const tea = 0, soba = 1, sweets = 2, dye = 3;
  const alternate = 4;
  // Both banks appear in the same downhill sightline. Each paired block
  // has one tea gable and a different set of neighbors across the road.
  const blocks = [
    [15, 1, [soba, sweets + alternate, dye]],
    [41, -1, [dye + alternate, tea + alternate, sweets]],
    [123, 1, [soba + alternate, dye, tea]],
    [126, -1, [sweets + alternate, soba, dye + alternate]],
    [232, 1, [dye + alternate, sweets, soba]],
    [241, -1, [tea + alternate, soba + alternate, sweets + alternate]],
    [341, 1, [soba, sweets, tea + alternate]],
    [358, -1, [dye, sweets, soba + alternate]],
    [454, 1, [soba, dye + alternate, tea]],
    [550, 1, [dye, soba, sweets]],
    [561, -1, [tea + alternate, sweets + alternate, soba + alternate]],
  ];
  for (const [start, side, merchants] of blocks) {
    for (const [door, variant] of merchants.entries()) {
      const z = start + door * 8.6;
      const x = hill.center(z) + side * (halfWidth + 7.6 + (door === 1 ? 0.22 : 0));
      const floor = Math.max(hill.base(z - 4.1), hill.base(z + 4.1)) + 0.24;
      const lot = { x, z, floor, side, variant, halfWidth: 4.1, front: 3.85, back: 3.4 };
      if (door === 1 && start === 341) lot.tenant = 'post';
      if (door === 1 && start === 550) lot.tenant = 'cycles';
      sites.push(lot);
    }
  }
  const z = 84;
  sites.push({ x: hill.center(z) + halfWidth + 11.6, z, floor: hill.base(z) + 2.15, side: 1, temple: true, halfWidth: 5.7, front: 6.2, back: 5.7 });
  return sites;
}

// Each lap contains the entire village. Nested distance levels retain the
// close interiors and simplify the roofs and facades farther downhill.
export function japaneseBuildings(sites, Props, near, far, materials) {
  const origin = new THREE.Matrix4();
  const village = buildingNeighborhoods(sites, Props, materials, (lot, batches) => {
    if (lot.temple) pagoda(batches, origin);
    else if (lot.house) japaneseHouse(batches, origin, lot.variant);
    else if (lot.tenant) civicShop(batches, origin, lot.tenant);
    else japanShop(batches, origin, lot.variant);
  });
  far.add(village);
}

// Consecutive rows share a lantern batch. Their pivot points lie on the
// same cable vertices used for the supporting spans.
export function festivalLights(group, props, hill, halfWidth, box, cylinder, place, beam, time, map) {
  const rows = [];
  const spans = [116, 130, 143, 231, 245, 339, 354, 550, 566];
  for (const z of spans) {
    const y = hill.base(z), middle = hill.center(z), half = halfWidth + 2.7;
    for (const side of [-1, 1]) {
      props.add(box, place(middle + side * half, y + 4.95, z, 0, 0.13, 10.3, 0.14), '#57443a');
    }
    const cable = (t) => new THREE.Vector3(middle + (2 * t - 1) * half, y + 9.98 - 0.98 * 4 * t * (1 - t), z);
    const row = [];
    for (let i = 0; i < 10; i++) {
      const from = cable(i / 10), to = cable((i + 1) / 10);
      props.add(cylinder, beam(from, to, 0.029), '#423931');
      if (i > 0) row.push(from);
    }
    rows.push(row);
  }
  group.add(hangingLanterns(rows, time, map));
}
