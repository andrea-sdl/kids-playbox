// Fallen petals and windfall share their source trees and the same lap transform.
import * as THREE from '../../vendor/three/three.min.js';
import { HALF_WIDTH, LAP } from './world.js';
import { random } from './textures.js';

const turn = 2 * Math.PI;
const up = new THREE.Vector3(0, 1, 0);

// One cupped petal, with a split lip, rounded lobes and a darker narrow base.
// Its local Y points up when it comes to rest on a surface.
function petalShape() {
  const rim = [
    [0, 0, -0.023], [-0.008, 0.001, -0.017], [-0.015, 0.003, -0.004],
    [-0.017, 0.006, 0.010], [-0.010, 0.007, 0.02], [0, 0.003, 0.014],
    [0.008, 0.006, 0.021], [0.016, 0.005, 0.013], [0.015, 0.003, 0],
    [0.007, 0.001, -0.015],
  ];
  const color = new THREE.Color();
  const base = new THREE.Color('#db7b9b'), tip = new THREE.Color('#fff0ed');
  const positions = [0, -0.001, 0], colors = [], indices = [];
  for (const [i, point] of [[0, -0.001, 0], ...rim].entries()) {
    color.copy(base).lerp(tip, THREE.MathUtils.smoothstep(point[2], -0.024, 0.02));
    colors.push(color.r, color.g, color.b);
    if (i === 0) continue;
    positions.push(...point);
    indices.push(0, i, 1 + i % rim.length);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

function petalMaterial(time) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#25151b' });
  const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const moving = { value: preference?.matches ? 0 : 1 };
  const change = () => { moving.value = preference.matches ? 0 : 1; };
  preference?.addEventListener('change', change);
  material.addEventListener('dispose', () => preference?.removeEventListener('change', change));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.petalTime = time;
    shader.uniforms.petalMotion = moving;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      uniform float petalTime, petalMotion;
      attribute vec4 flight;
      attribute float releasePhase;
      mat2 spin(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float age = fract(releasePhase + petalTime * flight.w);
        float phase = releasePhase * 6.28318;
        mat2 roll = mat2(1.0), pivot = mat2(1.0);
        if (flight.w > 0.0) {
          float flutter = sin(age * 20.0 + phase);
          roll = spin(phase + age * (9.0 + 2.0 * sin(phase)) + flutter * .54);
          pivot = spin(.78 * flutter + age * 4.0);
          objectNormal.xy = roll * objectNormal.xy;
          objectNormal.xz = pivot * objectNormal.xz;
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (flight.w > 0.0) {
          transformed.xy = roll * transformed.xy;
          transformed.xz = pivot * transformed.xz;
          transformed *= petalMotion * smoothstep(0.0, .06, age) * (1.0 - smoothstep(.91, 1.0, age));
          float loop = sin(age * 3.14159);
          vec3 travel = flight.xyz * age;
          travel.x += loop * .29 * sin(age * 16.0 + phase);
          travel.y += loop * .085 * sin(age * 23.0 + phase);
          travel.z += loop * .41 * cos(age * 13.0 + phase);
          transformed += travel / length(instanceMatrix[0].xyz);
        }`);
  };
  return material;
}

function falling(tree, rand, terrain, safe, count, add) {
  for (let i = 0; i < count; i += 1) {
    const bearing = tree.turn + rand() * turn;
    const spread = tree.tall * (0.17 + rand() * 0.23);
    const x = tree.x + Math.cos(bearing) * spread, z = tree.z + Math.sin(bearing) * spread;
    const y = tree.y + tree.tall * (0.57 + rand() * 0.27);
    const dx = -1.3 - rand() * 3.1, dz = 0.65 + rand() * 2.1;
    const endX = x + dx, endZ = z + dz;
    if (z < 0 || endZ >= LAP || !safe(endX, endZ)) continue;
    const endY = terrain(endX, endZ) + 0.2;
    if (y <= endY + 1) continue;
    const fallSpeed = 0.53 + rand() * 0.37;
    add(x, y, z, 0.98 + rand() * 0.45, up, 0, [dx, endY - y, dz, fallSpeed / (y - endY)]);
  }
}

// A short run of petals gathers below a nearby uphill crown in the gutter.
// The other deposits follow the ground on the sheltered side of their trunk.
function settled(tree, hill, terrain, safe, entrances, rand, density, add) {
  const fromRoad = tree.x - hill.center(tree.z);
  const gutter = fromRoad > HALF_WIDTH && fromRoad < HALF_WIDTH + 7 && rand() < 0.8;
  const centerZ = tree.z + 0.55 + rand() * 1.5;
  const centerX = tree.x - 0.55 - rand() * 0.75;
  const count = Math.round(density * (37 + rand() * 52));
  for (let i = 0; i < count; i += 1) {
    // Most of a drift sits in one pocket with a sparse tail down the grade.
    const z = centerZ + (rand() - rand()) * 1.35 + Math.pow(rand(), 4) * 1.8;
    if (z < 0.1 || z > LAP - 0.1 || entrances.some((entry) => Math.abs(z - entry) < 4.25)) continue;
    const across = (rand() - rand()) * (gutter ? 0.23 : 0.71);
    const x = gutter ? hill.center(z) + HALF_WIDTH - 0.63 + across : centerX + across;
    if (!gutter && Math.abs(x - hill.center(z)) < HALF_WIDTH + 2.65) continue;
    if (!safe(x, z)) continue;
    const dx = (terrain(x + 0.05, z) - terrain(x - 0.05, z)) * 10;
    const dz = (terrain(x, z + 0.05) - terrain(x, z - 0.05)) * 10;
    const normal = new THREE.Vector3(-dx, 1, -dz).normalize();
    if (normal.y < 0.82) continue;
    const lift = gutter ? 0.017 : 0.006;
    add(x, terrain(x, z) + lift, z, 0.76 + rand() * 0.43, normal, rand() * turn, [0, 0, 0, 0]);
  }
}

export function sakuraPetals(trees, hill, terrain, safe, entrances, time, high) {
  const group = new THREE.Group();
  if (!trees.length) return group;
  const rand = random(731), cells = new Map(), pose = new THREE.Object3D();
  const material = petalMaterial(time);
  const tint = new THREE.Color(), pink = new THREE.Color('#e6a3bd'), sun = new THREE.Color('#fff7f0');
  function add(x, y, z, size, normal, angle, flight) {
    const key = Math.floor(z / 64);
    if (!cells.has(key)) cells.set(key, []);
    pose.position.set(x, y, z);
    pose.quaternion.setFromUnitVectors(up, normal);
    pose.rotateY(angle);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    tint.copy(pink).lerp(sun, rand()).multiplyScalar(flight[3] ? 1 : 0.78 + 0.19 * rand());
    cells.get(key).push({ matrix: pose.matrix.clone(), flight, phase: rand(), tint: tint.clone() });
  }
  for (const tree of trees) {
    const roadside = Math.abs(tree.x - hill.center(tree.z)) < HALF_WIDTH + 12;
    falling(tree, rand, terrain, safe, roadside ? (high ? 11 : 6) : (high ? 3 : 1), add);
    if (roadside) settled(tree, hill, terrain, safe, entrances, rand, high ? 1 : 0.53, add);
  }
  for (const [key, petals] of cells) {
    const shape = petalShape();
    shape.setAttribute('flight', new THREE.InstancedBufferAttribute(new Float32Array(petals.flatMap((p) => p.flight)), 4));
    shape.setAttribute('releasePhase', new THREE.InstancedBufferAttribute(new Float32Array(petals.map((p) => p.phase)), 1));
    const mesh = new THREE.InstancedMesh(shape, material, petals.length);
    const lod = new THREE.LOD();
    const z = key * 64 + 32;
    lod.position.set(hill.center(z), hill.base(z), z);
    const position = new THREE.Vector3();
    petals.forEach((p, i) => {
      position.setFromMatrixPosition(p.matrix).sub(lod.position);
      p.matrix.setPosition(position);
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.tint);
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    // The shader moves the flying instances away from their source branches.
    mesh.boundingSphere.radius += 16;
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Group(), high ? 86 : 70, 0.12);
    group.add(lod);
  }
  if (!cells.size) material.dispose();
  return group;
}
