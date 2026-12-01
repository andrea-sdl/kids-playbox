import * as THREE from '../../vendor/three/three.min.js';
import { normalMapFrom } from '../../gfx/surface.js';
import { random, winterBarkTexture } from './textures.js';

// Group nearby instances so a bend in the road can hide a whole grove.
function districts(spots) {
  const cells = new Map();
  for (const spot of spots) {
    const key = Math.floor(spot.x / 96) + ',' + Math.floor(spot.z / 96);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(spot);
  }
  return cells.values();
}

function instanceScenery(geometry, material, spots, poseAt, cached) {
  const group = new THREE.Group();
  const pose = new THREE.Object3D();
  for (const cell of districts(spots)) {
    const mesh = new THREE.InstancedMesh(geometry, material, cell.length);
    mesh.userData.sharedGeometry = cached;
    mesh.userData.sceneryChunk = true;
    mesh.userData.sharedMaps = cached;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cell.forEach((spot, i) => {
      poseAt(pose, spot);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

export function talus(levels, spots) {
  const rock = levels[1];
  const material = rock.material.clone();
  material.color.set('#c99873');
  return instanceScenery(rock.geometry, material, spots, (pose, spot) => {
    const size = 1.7 + 1.3 * Math.sin(spot.x * 2);
    pose.position.set(spot.x, spot.y - 0.18 * size, spot.z);
    pose.rotation.set(0.2 * Math.cos(spot.x), spot.turn, 0.12);
    pose.scale.set(size, size * 0.87, size * 1.23);
  }, true);
}

// Fractured, interlocking outcrops. Snow collects on shelves and crowns;
// the scanned rock color, creases and roughness stay visible on steep faces.
export function snowyOutcrops(rock, sites) {
  const material = rock.material.clone();
  material.color.set('#a0a9b5');
  material.normalScale.set(0.75, 0.75);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float snowSlope;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat3 basis = mat3(instanceMatrix);
        vec3 corrected = normal / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
        snowSlope = normalize(basis * corrected).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float snowSlope;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float grain = dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07));
        float accumulation = smoothstep(0.23, 0.65, snowSlope + 0.6 * (grain - 0.19));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.71, 0.78, 0.84) * (0.91 + 0.28 * grain), accumulation);`);
  };
  const boulders = [];
  for (const site of sites) {
    for (let i = 0; i < 4; i += 1) {
      const turn = site.turn + i * 2.4;
      const offset = i === 0 ? 0 : site.size * 0.55;
      const size = i === 0 ? site.size : site.size * (0.34 + 0.08 * i);
      boulders.push({ x: site.x + Math.cos(turn) * offset, y: site.y - size * 0.19,
        z: site.z + Math.sin(turn) * offset, size, turn });
    }
  }
  return instanceScenery(rock.geometry, material, boulders, (pose, spot) => {
    pose.position.set(spot.x, spot.y, spot.z);
    pose.rotation.set(0.16 * Math.cos(spot.x), spot.turn, 0.11 * Math.sin(spot.z));
    pose.scale.set(spot.size, spot.size * 0.72, spot.size * 0.93);
  }, true);
}

export function abandonedCars(template, spots) {
  const group = new THREE.Group();
  template.updateMatrixWorld(true);
  template.traverse((part) => {
    if (!part.isMesh) return;
    const material = part.material.clone();
    if (material.name.includes('Paint')) {
      material.color.set('#856450');
      material.roughness = 0.91;
      material.metalness = 0.27;
    }
    const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const instances = instanceScenery(geometry, material, spots, (pose, spot) => {
      pose.position.set(spot.x, spot.y - 0.09, spot.z);
      pose.rotation.set(0.035 * Math.sin(spot.x), spot.turn, 0.15 * Math.cos(spot.z));
    }, false);
    instances.children.forEach((mesh) => { mesh.userData.sharedMaps = true; });
    group.add(instances);
  });
  return group;
}

// Each crown has folded individual leaflets along arching ribs. Its trunk
// bends into the crown and retains the collars from older fronds.
export function palms(spots) {
  const positions = [], colors = [], indices = [];
  const color = new THREE.Color();
  function vertex(x, y, z, tint, light) {
    positions.push(x, y, z);
    color.set(tint).multiplyScalar(light);
    colors.push(color.r, color.g, color.b);
    return positions.length / 3 - 1;
  }
  for (let ring = 0; ring <= 50; ring += 1) {
    const t = ring / 50;
    const r = 0.30 - 0.13 * t + (ring % 2) * 0.027 + 0.13 * Math.exp(-t * 26);
    for (let k = 0; k < 10; k += 1) {
      const a = k * Math.PI / 5;
      const n = vertex(0.85 * t * t + r * Math.cos(a), t * 9, r * Math.sin(a), ring % 2 ? '#988876' : '#6a6356', 0.94);
      const next = k === 9 ? n - 9 : n + 1;
      if (ring) indices.push(n - 10, n, next, n - 10, next, next - 10);
    }
  }
  for (let f = 0; f < 19; f += 1) {
    const angle = f * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
    const layer = f / 19, reach = 4.1 - 2.6 * layer;
    const tint = ['#486b38', '#536e3c', '#79884a'][f % 3];
    for (let j = 0; j < 20; j += 1) {
      const t = j / 20;
      const rib = (s) => [0.85 + dx * reach * s, 9 + s * (2.7 + 2.7 * layer) - s * s * (4.7 - 2.2 * layer), dz * reach * s];
      const [x,y,z] = rib(t), [ex,ey,ez] = rib(t + 0.05);
      const a = vertex(x - dz * 0.032,y,z + dx * 0.032,'#abaa61',1);
      vertex(x + dz * 0.032,y,z - dx * 0.032,'#abaa61',1);
      vertex(ex - dz * 0.03,ey,ez + dx * 0.03,'#99945c',1);
      vertex(ex + dz * 0.03,ey,ez - dx * 0.03,'#99945c',1);
      indices.push(a,a+1,a+2,a+1,a+2,a+3);
      for (const side of [-1,1]) {
        const span = (0.25 + 0.69 * Math.sin(Math.PI * (0.1 + t * 0.86))) * side;
        const tipX = x + dx * 0.37 - dz * span, tipZ = z + dz * 0.37 + dx * span;
        const b = vertex(x,y,z,tint,0.65);
        vertex((x+tipX)/2 - dx*0.070,y-0.08,(z+tipZ)/2 - dz*0.070,tint,1);
        vertex((x+tipX)/2,y-0.043,(z+tipZ)/2,tint,1.22);
        vertex((x+tipX)/2 + dx*0.070,y-0.08,(z+tipZ)/2 + dz*0.070,tint,0.9);
        vertex(tipX,y - 0.25 - 0.3*t,tipZ,tint,0.86);
        indices.push(b,b+1,b+2,b,b+2,b+3,b+1,b+4,b+2,b+2,b+4,b+3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  return instanceScenery(geo, mat, spots, (pose, {x,y,z}) => {
    pose.position.set(x,y,z);
    pose.rotation.set(0, x + z, 0);
    pose.scale.setScalar(1 + 0.22 * Math.sin(x*0.3 + z));
  }, false);
}

// One reusable plant or snag per district keeps the roadside detail cheap.
export function plantInstances(template, spots, minHeight, variation) {
  return instanceScenery(template.geometry, template.material, spots, (pose, spot) => {
    pose.position.set(spot.x, spot.y, spot.z);
    pose.rotation.set(0, spot.turn || spot.z * 1.7, 0);
    pose.scale.setScalar(minHeight + variation * (0.5 + 0.5 * Math.sin(spot.x + spot.z)));
  }, false);
}

export function bareTree(lowDetail = false) {
  const segments = [];
  const up = new THREE.Vector3(0,1,0);
  const wood = new THREE.Color('#a69b8a'), frost = new THREE.Color('#ebe8db');
  const normal = new THREE.Vector3(), color = new THREE.Color();
  const rng = random(805);
  function branch(from, azimuth, lean, length, radius, depth) {
    const end = from.clone().add(new THREE.Vector3(Math.cos(azimuth)*lean, 1, Math.sin(azimuth)*lean).normalize().multiplyScalar(length));
    const direction = end.clone().sub(from).normalize();
    const sides = depth > 1 ? 8 : 4;
    const limb = new THREE.CylinderGeometry(radius * 0.52, radius, length, sides, 2, true);
    const pos = limb.attributes.position, uv = limb.attributes.uv;
    for (let i = 0; i < pos.count; i += 1) {
      const t = pos.getY(i) / length + 0.5, angle = uv.getX(i) * Math.PI * 2;
      const ridge = 1 + 0.12 * Math.sin(angle * 3 + azimuth) + 0.065 * Math.cos(angle * 5);
      const bend = 4 * t * (1 - t) * length * (0.03 + 0.045 * Math.sin(azimuth));
      pos.setXYZ(i, pos.getX(i) * ridge + bend, pos.getY(i), pos.getZ(i) * ridge - bend * 0.41);
      uv.setXY(i, uv.getX(i) * radius * 69 + azimuth, t * length * 8 + from.y * 1.3);
    }
    limb.computeVertexNormals();
    limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
    const mid = from.clone().lerp(end, 0.5);
    limb.translate(mid.x, mid.y, mid.z);
    const colors = [];
    for (let i = 0; i < limb.attributes.normal.count; i += 1) {
      normal.fromBufferAttribute(limb.attributes.normal, i);
      color.copy(wood).lerp(frost, THREE.MathUtils.smoothstep(normal.y, 0.10, 0.62) * 0.78);
      colors.push(color.r, color.g, color.b);
    }
    limb.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    segments.push(limb);
    if (!depth) return;
    branch(end, azimuth + (rng() - 0.45) * 1.36, lean * 0.76 + 0.24, length * 0.72, radius * 0.58, depth-1);
    branch(from.clone().lerp(end, 0.64 + rng() * 0.22), azimuth + 1.9 + rng() * 1.50,
      0.68 + rng() * 1.45, length * (0.52 + rng() * 0.18), radius * 0.43, depth-1);
  }
  const depth = lowDetail ? 5 : 6;
  const base = new THREE.Vector3(0, -0.035, 0);
  branch(base, 0.31, 0.16, 0.39, 0.029, depth);
  branch(new THREE.Vector3(0.026,0.18,0.013), 2.43, 0.77, 0.30, 0.017, depth - 1);
  branch(new THREE.Vector3(0.035,0.27,0.013), -1.32, 0.93, 0.25, 0.014, depth - 2);
  // Fluted roots flare into the drift instead of ending in a cut cylinder.
  for (let i = 0; i < 6; i += 1) {
    const a = i * Math.PI / 3;
    branch(new THREE.Vector3(0.053 * Math.cos(a), -0.041, 0.053 * Math.sin(a)),
      a + Math.PI, 0.63, 0.112, 0.009, 0);
  }
  const geo = THREE.mergeGeometries(segments);
  segments.forEach((limb) => limb.dispose());
  const map = winterBarkTexture();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map, normalMap: normalMapFrom(map.image, { strength: 2.8 }), vertexColors: true, roughness: 0.95,
  }));
}
