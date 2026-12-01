// The loggia is open on its street side. The bell hangs in a separate
// four-sided arcade so the sky shows through it from the approaching road.
import * as THREE from '../../vendor/three/three.min.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cream = '#d4c6a9';
const plaster = '#c9ae8b';
const travertine = '#b7ad98';
const copper = '#73827b';

function arch(radius, halfWidth, height, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth, 0);
  shape.lineTo(-radius, 0);
  shape.absarc(0, 0, radius, Math.PI, 0, true);
  shape.lineTo(halfWidth, 0);
  shape.lineTo(halfWidth, height);
  shape.lineTo(-halfWidth, height);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

// Four pitched faces close around a raised ridge. Each facet retains its
// own normal and a projecting eave to cast a shadow on the arcade.
function loggiaRoof() {
  const shape = new THREE.BufferGeometry();
  const a = [-6.92,0,3.01], b = [6.92,0,3.01];
  const c = [6.92,0,-3.01], d = [-6.92,0,-3.01];
  const left = [-4.02,1.29,0], right = [4.02,1.29,0];
  const faces = [a,b,right, a,right,left, b,c,right, c,d,left, c,left,right, d,a,left];
  shape.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3));
  shape.computeVertexNormals();
  return shape;
}

function mason(batch, origin) {
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  return (shape, x, y, z, width, height, depth, color, yaw = 0, roll = 0, tilt = 0, tile = 0) => {
    pose.position.set(x, y, z);
    pose.scale.set(width, height, depth);
    pose.rotation.set(tilt, yaw, roll, 'YXZ');
    pose.updateMatrix();
    matrix.multiplyMatrices(origin, pose.matrix);
    batch.add(shape, matrix, color, 0, tile);
  };
}

export function buildLoggia({ big, walls, tiles }, origin) {
  const trim = mason(big, origin), stone = mason(walls, origin), roof = mason(tiles, origin);
  stone(box, 0, -2.91, 0, 13.3, 5.84, 6.40, '#d4cec2', 0, 0, 0, 2.6);
  trim(box, 0, 0.095, 0, 13.45, 0.17, 6.51, travertine);
  stone(box, -3.65, -2.91, -4.75, 4.86, 5.84, 5.31, '#d4cec2', 0, 0, 0, 2.6);
  trim(box, -3.65, 0.07, -4.75, 4.97, 0.16, 5.42, travertine);
  const arcade = arch(1.70, 2.10, 2.04, 0.66);
  for (const x of [-4.2, 0, 4.2]) {
    trim(arcade, x, 2.14, 2.34, 1, 1, 1, cream);
  }
  arcade.dispose();
  for (const x of [-6.30, -2.10, 2.10, 6.30]) {
    trim(box, x, 1.14, 2.34, 0.68, 2.00, 0.68, plaster);
    trim(box, x, 0.30, 2.34, 0.82, 0.25, 0.85, travertine);
    trim(box, x, 2.09, 2.34, 0.86, 0.16, 0.90, travertine);
  }
  stone(box, 0, 2.15, -2.46, 13.1, 4.00, 0.52, '#c6bfb1', 0, 0, 0, 3.2);
  trim(box, 0, 4.14, 0.02, 13.38, 0.24, 5.72, cream);
  const hip = loggiaRoof();
  roof(hip, 0, 4.31, 0.02, 1, 1, 1, '#c2b9ab', 0, 0, 0, 1.8);
  hip.dispose();
  trim(box, 0, 4.25, 0.02, 13.82, 0.12, 6.01, '#977b66');
  trim(box, 0, 5.62, 0.02, 8.19, 0.11, 0.16, '#9d624c');
  for (const x of [-5.8, -3.8, -1.9, 0, 1.9, 3.8, 5.8]) {
    trim(box, x, 3.99, -0.02, 0.16, 0.21, 5.31, '#776854');
  }
  for (const x of [-4.2, 0, 4.2]) {
    trim(box, x, 1.30, -2.14, 1.37, 2.28, 0.16, '#6d6151');
    trim(box, x, 1.30, -2.02, 0.058, 2.22, 0.08, '#514e43');
  }
}

export function bellTower(batch, origin) {
  const put = mason(batch, origin);
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 64);
  const circle = drum.clone();
  circle.rotateX(Math.PI / 2);
  const belfry = arch(1.38, 2.21, 1.78, 0.40);
  const roof = new THREE.ConeGeometry(1, 1, 4);
  roof.rotateY(Math.PI / 4);
  const casting = [[0.08,0], [0.73,0], [0.81,0.10], [0.67,0.23], [0.53,0.48],
    [0.44,0.87], [0.38,1.05], [0.27,1.13], [0.14,1.19]];
  const bell = new THREE.LatheGeometry(casting.map(([r,y]) => new THREE.Vector2(r, y)), 40);
  put(box, 0, 4.90, 0, 4.46, 9.80, 4.46, plaster);
  for (const y of [0.32, 5.56, 9.57, 9.88, 14.14, 14.42]) {
    put(box, 0, y, 0, 4.74, 0.22, 4.74, travertine);
  }
  for (const x of [-1.94,1.94]) {
    for (const z of [-1.94,1.94]) {
      put(box, x, 4.97, z, 0.61, 8.98, 0.61, cream);
      put(box, x, 11.13, z, 0.55, 2.4, 0.55, cream);
      put(box, x, 12.26, z, 0.69, 0.18, 0.69, travertine);
    }
  }
  for (let face = 0; face < 4; face += 1) {
    const yaw = face * Math.PI / 2;
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    put(belfry, nx * 2.01, 12.32, nz * 2.01, 1, 1, 1, cream, yaw);
    for (let i = 0; i < 13; i += 1) {
      const angle = (i + 0.5) * Math.PI / 13;
      const along = Math.cos(angle) * 1.49;
      put(box, nx * 2.23 + nz * along, 12.32 + Math.sin(angle) * 1.49, nz * 2.23 - nx * along,
        0.35, 0.21, 0.12, i % 3 ? '#c1af92' : '#cbb89c', yaw, angle - Math.PI / 2);
    }
    for (const edge of [-1, 1]) {
      for (let course = 0; course < 8; course += 1) {
        const width = course % 2 ? 0.42 : 0.63;
        const along = edge * (2.23 - width / 2);
        put(box, nx * 2.25 + nz * along, 0.83 + course * 1.12, nz * 2.25 - nx * along,
          width, 0.48, 0.08, travertine, yaw);
      }
    }
    put(circle, nx * 2.26, 7.72, nz * 2.26, 2.39, 2.39, 0.12, '#787467', yaw);
    put(circle, nx * 2.33, 7.72, nz * 2.33, 2.20, 2.20, 0.06, '#e1d8be', yaw);
    function hand(angle, radius, length, width, color) {
      const along = Math.sin(angle) * radius;
      put(box, nx * 2.38 + nz * along, 7.72 + Math.cos(angle) * radius, nz * 2.38 - nx * along,
        width, length, 0.04, color, yaw, -angle);
    }
    for (let mark = 0; mark < 12; mark += 1) {
      hand(mark * Math.PI / 6, 0.90, 0.19, mark % 3 ? 0.055 : 0.096, '#504e46');
    }
    hand(-0.88, 0.25, 0.57, 0.092, '#393c37');
    hand(0.89, 0.38, 0.83, 0.064, '#393c37');
  }
  put(box, 0, 13.09, 0, 3.85, 0.27, 0.34, '#655746');
  put(bell, 0, 11.81, 0, 1, 1, 1, '#78674a');
  put(drum, 0, 11.78, 0, 0.22, 0.46, 0.22, '#48473e');
  put(box, 0, 14.55, 0, 4.63, 0.18, 4.63, '#736e61');
  put(roof, 0, 16.09, 0, 3.31, 3.04, 3.31, copper);
  put(drum, 0, 17.94, 0, 0.09, 1.02, 0.09, '#625a48');
  put(box, 0, 18.20, 0, 0.62, 0.06, 0.07, '#6a6250');
  for (const part of [drum, circle, belfry, roof, bell]) part.dispose();
}
