// Compact utility trucks parked at the village houses. The cab is a loft
// through cross sections so the windshield, roof and nose share a silhouette.
import * as THREE from '../../vendor/three/three.min.js';

const trim = '#363b3c';
const steel = '#8e9896';
const box = new THREE.BoxGeometry(1, 1, 1);
const tire = new THREE.CylinderGeometry(0.29, 0.29, 0.18, 20);
tire.rotateZ(Math.PI / 2);
const rim = new THREE.CylinderGeometry(0.17, 0.17, 0.19, 18);
rim.rotateZ(Math.PI / 2);

export function utilityTruck(paint, body, glass, origin) {
  const local = new THREE.Matrix4();
  function add(shape, x, y, z, w, h, d, tint, batch = body) {
    local.makeScale(w, h, d).setPosition(x, y, z);
    batch.add(shape, origin.clone().multiply(local), tint);
  }
  const panel = (x, y, z, w, h, d, tint) => add(box, x, y, z, w, h, d, tint);
  function hull(rows, batch, tint) {
    const positions = [];
    const indices = [];
    for (const [y, half, back, front, bevel] of rows) {
      positions.push(-half + bevel, y, front, half - bevel, y, front, half, y, front - bevel, half, y, back + bevel,
        half - bevel, y, back, -half + bevel, y, back, -half, y, back + bevel, -half, y, front - bevel);
    }
    for (let j = 1; j < rows.length; j += 1) {
      for (let k = 0; k < 8; k += 1) {
        const a = (j - 1) * 8 + k, b = (j - 1) * 8 + (k + 1) % 8;
        indices.push(a, b, a + 8, b, b + 8, a + 8);
      }
    }
    const top = (rows.length - 1) * 8;
    for (let k = 1; k < 7; k += 1) indices.push(top, top + k, top + k + 1);
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    batch.add(flat, origin, tint);
    flat.dispose();
    geo.dispose();
  }
  hull([[0.42, 0.71, -0.13, 1.63, 0.10], [0.75, 0.78, -0.15, 1.72, 0.13], [1.11, 0.75, -0.13, 1.64, 0.11]], body, paint);
  hull([[1.11, 0.735, -0.11, 1.59, 0.11], [1.64, 0.675, -0.09, 1.30, 0.09]], glass, '#81959a');
  hull([[1.62, 0.687, -0.12, 1.33, 0.085], [1.69, 0.66, -0.08, 1.29, 0.095]], body, paint);
  panel(0, 1.09, 1.24, 1.36, 0.11, 0.47, trim);
  for (const x of [-0.37, 0.37]) {
    panel(x, 1.14, 0.40, 0.46, 0.15, 0.48, '#535854');
    panel(x, 1.27, 0.18, 0.46, 0.42, 0.12, '#545954');
    panel(x, 1.49, 0.18, 0.24, 0.13, 0.10, '#464b48');
  }
  panel(0, 0.41, 0, 1.33, 0.17, 3.30, trim);
  panel(0, 0.58, -0.94, 1.48, 0.12, 1.65, steel);
  panel(0, 0.78, -1.73, 1.48, 0.38, 0.055, paint);
  for (const side of [-1, 1]) {
    panel(side * 0.727, 0.78, -0.94, 0.06, 0.38, 1.62, paint);
    panel(side * 0.72, 1.38, 0.15, 0.07, 0.53, 0.055, paint);
    panel(side * 0.72, 1.38, -0.085, 0.07, 0.53, 0.09, paint);
    const pillar = new THREE.Vector3(side * 0.74, 1.11, 1.50);
    const top = new THREE.Vector3(side * 0.665, 1.635, 1.22);
    const along = top.clone().sub(pillar);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize());
    local.compose(top.clone().lerp(pillar, 0.5), rotation, new THREE.Vector3(0.065, along.length(), 0.075));
    body.add(box, origin.clone().multiply(local), paint);
    panel(side * 0.756, 1.02, 0.12, 0.036, 0.045, 0.16, trim);
    panel(side * 0.80, 1.17, 1.18, 0.19, 0.04, 0.05, trim);
    panel(side * 0.89, 1.22, 1.19, 0.075, 0.14, 0.13, trim);
    panel(side * 0.54, 0.88, 1.67, 0.27, 0.13, 0.07, '#dedfce');
    panel(side * 0.59, 0.54, -1.77, 0.19, 0.11, 0.045, '#9c3b2c');
    for (const z of [-1.16, 1.09]) {
      add(tire, side * 0.72, 0.29, z, 1, 1, 1, '#272929');
      add(rim, side * 0.73, 0.29, z, 1, 1, 1, steel);
      add(rim, side * 0.75, 0.29, z, 1, 0.55, 0.55, trim);
    }
  }
  for (let i = 0; i < 4; i += 1) panel(0, 0.72 + i * 0.045, 1.71, 0.62, 0.023, 0.035, trim);
  panel(0, 0.53, 1.69, 1.5, 0.13, 0.12, steel);
  panel(0, 0.56, 1.76, 0.31, 0.13, 0.025, '#d9c189');
}

// A roll-formed roadside beam has two ridges. Each fold gets its own
// normal so sunlight travels along the lip as the road bends.
export function coastalBarrier(metal, fittings, hill, halfWidth, lap, side, surface, opening) {
  const section = [[0.008,0.40],[0.085,0.43],[0.112,0.48],[0.018,0.56],
    [0.018,0.59],[0.112,0.67],[0.085,0.72],[0.008,0.75],[-0.014,0.75]];
  const vertices = [], uvs = [], indices = [];
  for (let fold = 1; fold < section.length; fold += 1) {
    const [x0, y0] = section[fold - 1], [x1, y1] = section[fold];
    const start = vertices.length / 3;
    vertices.push(x0,y0,0, x1,y1,0, x1,y1,1, x0,y0,1);
    uvs.push(0,y0, 0,y1, 2,y1, 2,y0);
    indices.push(start,start+1,start+2, start,start+2,start+3);
  }
  const rail = new THREE.BufferGeometry();
  rail.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  rail.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  rail.setIndex(indices);
  rail.computeVertexNormals();
  const fastener = new THREE.CylinderGeometry(0.022, 0.022, 0.019, 6);
  fastener.rotateZ(Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  function shoulder(z) {
    const x = hill.center(z) + side * (halfWidth + 0.90);
    return new THREE.Vector3(x, surface(x, z), z);
  }
  for (let z = 0; z < lap; z += 4) {
    if (opening?.(z + 2)) continue;
    const start = shoulder(z), end = shoulder(z + 4);
    const along = end.clone().sub(start);
    const inward = new THREE.Vector3(-side * along.z, 0, side * along.x).normalize();
    const stretch = new THREE.Matrix4().makeBasis(inward, up, along).setPosition(start);
    metal.add(rail, stretch, '#f4f4ed');
    const tangent = new THREE.Vector3().crossVectors(inward, up);
    const frame = new THREE.Matrix4().makeBasis(inward, up, tangent).setPosition(start);
    function detail(batch, shape, x, y, forward, width, height, depth, tint) {
      const part = new THREE.Matrix4().makeScale(width, height, depth).setPosition(x, y, forward);
      batch.add(shape, part.premultiply(frame), tint);
    }
    detail(metal, box, -0.07,0.25,0,0.085,0.86,0.13,'#c9cac4');
    detail(metal, box, -0.045,0.56,0,0.12,0.19,0.20,'#d7d6cf');
    for (const offset of [-0.08,0.08]) {
      detail(fittings, fastener, 0.031,0.574,offset,1,1,1,'#a6a9a5');
    }
    if (z % 16 === 0) {
      detail(fittings, box, 0.016,0.80,0,0.11,0.13,0.043,'#dddccc');
      detail(fittings, box, 0.018,0.80,-0.029,0.082,0.094,0.019,'#cd6944');
    }
  }
  fastener.dispose();
  rail.dispose();
}

// Poured sidewalk panels, stone curb, and down-slope gutter. Each panel
// follows the centerline and grade so the kerb also joins on the lap seam.
export function coastalPavement(hill, halfWidth, lap, side, surfaceMap, crossings = []) {
  const points = [], colors = [], uv = [], indices = [];
  function corner(z, out, up) {
    if (up > 0.045) {
      for (const crossing of crossings) {
        const opening = 1 - THREE.MathUtils.smoothstep(Math.abs(z - crossing), 1.8, 3.8);
        const ramp = 1 - THREE.MathUtils.smoothstep(out, 0.25, 2.1);
        up -= (up - 0.045) * opening * ramp;
      }
    }
    return [hill.center(z) + side * (halfWidth + out), hill.base(z) + up, z];
  }
  function quad(a, b, c, d, color) {
    const start = points.length / 3;
    for (const p of [a, b, c, d]) {
      points.push(...p);
      colors.push(color.r, color.g, color.b);
      uv.push(p[0] * 0.31, p[2] * 0.31);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const tone = new THREE.Color();
  for (let z = 0; z < lap; z += 2) {
    const end = z + 2;
    for (const [left, right, low, high, tint] of [
      [-0.23, 0.01, 0.039, 0.031, '#8e8b81'], [0.01, 0.04, 0.031, 0.173, '#bbb7ad'],
      [0.04, 0.24, 0.173, 0.182, '#d4cdbf'], [0.24, 2.40, 0.176, 0.219, '#bcb8aa'],
    ]) {
      tone.set(tint).multiplyScalar(0.91 + 0.09 * Math.sin(z * 3.7));
      const last = end - 0.018;
      quad(corner(z, left, low), corner(last, left, low), corner(last, right, high), corner(z, right, high), tone);
      tone.multiplyScalar(0.57);
      quad(corner(last, left, low), corner(end, left, low), corner(end, right, high), corner(last, right, high), tone);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, map: surfaceMap, roughness: 0.95, side: THREE.DoubleSide,
  }));
  mesh.receiveShadow = true;
  return mesh;
}

// Street fittings share the lap's detail batch. Each matrix follows the
// local road direction and grade, including where the next lap starts.
export function streetFittings(batch, hill, side, halfWidth, lap, entrances) {
  const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
  const disk = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
  const wheel = new THREE.TorusGeometry(0.335, 0.025, 8, 36);
  wheel.rotateY(Math.PI / 2);
  const rim = new THREE.TorusGeometry(0.30, 0.013, 6, 32);
  rim.rotateY(Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  let frame;
  function setFrame(z, out, lift) {
    const slope = (hill.base(z + 0.5) - hill.base(z - 0.5));
    const yaw = Math.atan(hill.center(z + 0.5) - hill.center(z - 0.5));
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(slope * Math.cos(yaw)), yaw, 0, 'YXZ'));
    frame = new THREE.Matrix4().compose(new THREE.Vector3(hill.center(z) + side * (halfWidth + out), hill.base(z) + lift, z), rotation, new THREE.Vector3(1, 1, 1));
  }
  function part(shape, x, y, z, w, h, d, tint) {
    const local = new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z);
    batch.add(shape, frame.clone().multiply(local), tint);
  }
  function bar(a, b, radius, tint) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const scale = new THREE.Vector3(radius, delta.length(), radius);
    const rot = new THREE.Quaternion().setFromUnitVectors(up, delta.normalize());
    const local = new THREE.Matrix4().compose(start.lerp(end, 0.5), rot, scale);
    batch.add(rod, frame.clone().multiply(local), tint);
  }
  for (let z = 10; z < lap; z += 37) {
    setFrame(z, -0.18, 0.045);
    part(box, 0, 0, 0, 0.42, 0.022, 0.76, '#464640');
    for (let i = 0; i < 10; i += 1) part(box, 0, 0.016, i * 0.071 - 0.32, 0.33, 0.012, 0.039, '#252723');
  }
  for (let z = 33; z < lap; z += 99) {
    setFrame(z, -2.35, 0.028);
    part(disk, 0, 0, 0, 0.71, 0.016, 0.71, '#5e5e56');
    part(disk, 0, 0.013, 0, 0.62, 0.012, 0.62, '#52534e');
    for (let i = -3; i <= 3; i += 1) {
      const length = 2 * Math.sqrt(0.27 ** 2 - (i * 0.075) ** 2);
      part(box, i * 0.075, 0.024, 0, 0.015, 0.009, length, '#70716b');
    }
  }
  for (let block = 54; block < lap; block += 126) {
    const z = [block, block + 5, block - 5, block + 10].find((site) =>
      entrances.every((entry) => entry < site - 2 || entry > site + 4.5));
    if (z === undefined) continue;
    setFrame(z, 2.45, 0.208);
    // Bench at the back of the walk with timber slats and iron brackets.
    for (const end of [-0.73, 0.73]) {
      bar([-0.16,0,end], [-0.16,0.44,end], 0.041, steel);
      bar([0.16,0,end], [0.16,0.44,end], 0.041, steel);
      bar([side*0.17,0.44,end], [side*0.24,0.92,end], 0.033, trim);
    }
    for (let i = 0; i < 5; i += 1) part(box, -0.18 + i*0.09, 0.46, 0, 0.081, 0.045, 1.91, '#977a58');
    for (let i = 0; i < 3; i += 1) part(box, side*(0.19 + i*0.019), 0.64+i*0.10, 0, 0.045, 0.083, 1.91, '#8e7258');
    // A bicycle leans against its rack, clear of the pedestrian lanes.
    setFrame(z + 2.4, 2.48, 0.22);
    const frameColor = z % 4 === 0 ? '#697c81' : '#9a624d';
    for (const end of [-0.55,0.55]) {
      part(wheel, 0, 0.35, end, 1,1,1,'#302f2e');
      part(rim, 0, 0.35, end, 1,1,1,steel);
      for (let i = 0; i < 12; i += 1) {
        const angle = i * Math.PI / 6;
        bar([0,0.35,end], [0,0.35+0.29*Math.cos(angle),end+0.29*Math.sin(angle)], 0.0045, steel);
      }
    }
    const rear = [0,0.35,-0.55], crank = [0,0.28,-0.04], seat = [0,0.80,-0.20], fork = [0,0.77,0.37];
    for (const [a,b] of [[rear,crank],[crank,seat],[rear,seat],[seat,fork],[crank,fork],[fork,[0,0.35,0.55]]]) bar(a,b,0.023,frameColor);
    bar(seat,[0,0.93,-0.24],0.017,steel);
    part(box,0,0.94,-0.24,0.17,0.042,0.22,trim);
    bar(fork,[0,0.92,0.40],0.021,steel);
    bar([-0.24,0.93,0.40],[0.24,0.93,0.40],0.017,trim);
    bar([0.09,0,0.31],[0.09,0.72,0.31],0.032,steel);
    bar([0.09,0.72,0.31],[0.09,0.72,-0.31],0.032,steel);
    bar([0.09,0.72,-0.31],[0.09,0,-0.31],0.032,steel);
  }
  for (const template of [rod,disk,wheel,rim]) template.dispose();
}
