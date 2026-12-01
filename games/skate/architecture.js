// Window bounds on each photographed elevation, in facade UV coordinates
// (bottom left is zero). The door and window openings have physical depth.
import * as THREE from '../../vendor/three/three.min.js';
import { loadModel } from '../../assets/scenery/packed-model.js';

const OPENINGS = [
  [[0.186, 0.342, 0.65, 0.90], [0.687, 0.854, 0.65, 0.90], [0.367, 0.591, 0.035, 0.395]],
  [[0.191, 0.438, 0.657, 0.896], [0.57, 0.789, 0.657, 0.896], [0.213, 0.46, 0.022, 0.419]],
  [[0.105, 0.308, 0.649, 0.914], [0.735, 0.925, 0.649, 0.914], [0.393, 0.612, 0.025, 0.481]],
  [[0.166, 0.332, 0.642, 0.908], [0.678, 0.855, 0.642, 0.908], [0.388, 0.62, 0.025, 0.439]],
];

function surface() {
  return { positions: [], uvs: [], indices: [] };
}

function geometry(surface) {
  const mesh = new THREE.BufferGeometry();
  mesh.setIndex(surface.indices);
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(surface.positions, 3));
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(surface.uvs, 2));
  mesh.computeVertexNormals();
  return mesh;
}

export function houseShell(width, height, depth, quadrant) {
  const wall = surface();
  const glass = surface();
  const openings = OPENINGS[quadrant];
  const column = quadrant % 2;
  const row = 1 - Math.floor(quadrant / 2);

  function elevation(yaw, span, offset, storey, endWall) {
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const nx = -dz, nz = dx;
    function quad(target, corners) {
      const base = target.positions.length / 3;
      corners.forEach(([u, v, recess]) => {
        const along = (u - 0.5) * span;
        const out = offset + recess;
        const y = endWall ? (v - 0.5 + storey * 0.5) * height : v * height;
        target.positions.push(dx * along + nx * out, y, dz * along + nz * out);
        target.uvs.push((column + 0.004 + u * 0.992) / 2, (row + 0.004 + v * 0.992) / 2);
      });
      target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    function panel(target, l, r, b, t, d) {
      quad(target, [[l, b, d], [r, b, d], [r, t, d], [l, t, d]]);
    }
    const holes = endWall ? openings.slice(0, 2) : openings;
    const xs = [...new Set([0, 1, ...holes.flatMap(([l, r]) => [l, r])])].sort((a, b) => a - b);
    const ys = [...new Set([endWall ? 0.5 : 0, 1, ...holes.flatMap(([, , b, t]) => [b, t])])].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) {
      for (let j = 1; j < ys.length; j += 1) {
        const u = (xs[i] + xs[i - 1]) / 2, v = (ys[j] + ys[j - 1]) / 2;
        if (holes.some(([l, r, b, t]) => u > l && u < r && v > b && v < t)) continue;
        panel(wall, xs[i - 1], xs[i], ys[j - 1], ys[j], 0);
      }
    }
    holes.forEach(([l, r, b, t], i) => {
      const d = i === 2 ? -0.24 : -0.17;
      panel(wall, l, r, b, t, d);
      quad(wall, [[l, b, 0], [l, b, d], [l, t, d], [l, t, 0]]);
      quad(wall, [[r, t, 0], [r, t, d], [r, b, d], [r, b, 0]]);
      quad(wall, [[l, b, 0], [r, b, 0], [r, b, d], [l, b, d]]);
      quad(wall, [[l, t, d], [r, t, d], [r, t, 0], [l, t, 0]]);
      if (i < 2) panel(glass, l, r, b, t, -0.075);
    });
  }
  elevation(0, width, depth / 2, 0, false);
  for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const back = yaw === Math.PI;
    for (const storey of [0, 1]) {
      elevation(yaw, back ? width : depth, (back ? depth : width) / 2, storey, true);
    }
  }
  return { wall: geometry(wall), glass: geometry(glass) };
}

// Assemble the authored door, window, cornice and plaster modules once.
// Each finished building has one mesh per material, shared by its copies.
let streetHouses;
export function loadStreetHouses() {
  if (streetHouses) return streetHouses;
  const url = new URL('./models/street-houses.glb', import.meta.url);
  streetHouses = loadModel(url).then(({ scene }) => {
    scene.updateMatrixWorld(true);
    const buildings = {};
    const originals = new Set();
    for (const name of ['Townhouse', 'Apartments']) {
      const surfaces = new Map();
      scene.getObjectByName(name).traverse((part) => {
        if (!part.isMesh) return;
        originals.add(part.geometry);
        if (!surfaces.has(part.material)) surfaces.set(part.material, []);
        surfaces.get(part.material).push(part.geometry.clone().applyMatrix4(part.matrixWorld));
      });
      const building = new THREE.Group();
      for (const [material, panels] of surfaces) {
        const batch = new THREE.Mesh(THREE.mergeGeometries(panels), material);
        panels.forEach((panel) => panel.dispose());
        batch.userData.sharedGeometry = true;
        batch.userData.sharedMaterial = true;
        batch.castShadow = !material.transparent;
        batch.receiveShadow = true;
        building.add(batch);
      }
      buildings[name] = building;
    }
    originals.forEach((part) => part.dispose());
    return buildings;
  }).catch((error) => {
    console.warn('Skate could not load the street buildings.', error);
    streetHouses = null;
    return null;
  });
  return streetHouses;
}

// Transform fittings in building coordinates before batching by material.
export function buildingParts(batches, origin) {
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  function add(batch, shape, x, y, z, w, h, d, color, tile = 0, tilt = 0, roll = 0) {
    pose.position.set(x, y, z);
    pose.rotation.set(tilt, 0, roll);
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    matrix.multiplyMatrices(origin, pose.matrix);
    batches[batch].add(shape, matrix, color, 0, tile);
  }
  return add;
}
