// A stepped lane cuts across the lake bank, then returns to the main street.
// Each front door meets a small level court along the descending terraces.
import * as THREE from '../../vendor/three/three.min.js';

const first = 269, last = 346;
const laneWidth = 2.45;
const shoulders = [
  [first, 1.90], [280, 11.6], [292, 19.5], [302, 22.8], [313, 22.6],
  [324, 21.3], [335, 15.1], [last, 1.90],
];
const layouts = [
  // Along the hill, metres past the edge, direction to the lane, yaw offset.
  [280.3, 21.6, 1, 0.25, 2], [293.0, 29.5, 1, 0.08, 1],
  [301.0, 13.5, -1, 0.13, 0], [307.9, 32.0, 1, -0.12, 3],
  [318.6, 13.7, -1, -0.19, 1], [323.4, 30.8, 1, 0.21, 0],
  [337.0, 24.9, 1, -0.18, 2],
];
const box = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const shrub = new THREE.IcosahedronGeometry(0.5, 1);
const up = new THREE.Vector3(0, 1, 0);
const identity = new THREE.Matrix4();

function offset(z) {
  const high = shoulders.findIndex(([station]) => station >= z);
  if (high <= 0) return shoulders[0][1];
  const a = shoulders[high - 1], b = shoulders[high];
  return THREE.MathUtils.lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0]));
}

function worldPoint(lot, x, z) {
  return new THREE.Vector3(lot.x + x * lot.cos + z * lot.sin, lot.floor, lot.z - x * lot.sin + z * lot.cos);
}

function courtDistance(lot, x, z) {
  const dx = x - lot.x, dz = z - lot.z;
  const localX = dx * lot.cos - dz * lot.sin, localZ = dx * lot.sin + dz * lot.cos;
  return Math.max(Math.abs(localX) - 4.65, -localZ - 3.97, localZ - 4.54);
}

function pointAlong(a, b, t) {
  return a.clone().lerp(b, t);
}

function stick(batch, a, b, width, tint) {
  const delta = b.clone().sub(a);
  const mid = a.clone().lerp(b, 0.5);
  const rotation = new THREE.Quaternion().setFromUnitVectors(up, delta.clone().normalize());
  const transform = new THREE.Matrix4().compose(mid, rotation, new THREE.Vector3(width, delta.length() + 0.02, width));
  batch.add(rod, transform, tint);
}

function surface(batch, p, color, tile = 0) {
  const geometry = new THREE.BufferGeometry().setFromPoints(p);
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  batch.add(geometry, identity, color, 0, tile);
  geometry.dispose();
}

function retainingEdge(batch, a, b, terrain) {
  const steps = Math.ceil(a.distanceTo(b) / 1.15);
  for (let k = 0; k < steps; k += 1) {
    const p = pointAlong(a, b, k / steps), q = pointAlong(a, b, (k + 1) / steps);
    const lo = p.clone(), end = q.clone();
    lo.y = Math.min(p.y - 0.18, terrain(p.x, p.z) - 0.60);
    end.y = Math.min(q.y - 0.18, terrain(q.x, q.z) - 0.60);
    surface(batch, [p, lo, end, q], '#cac5ad', 1.85);
  }
}

// A top clipped to the rendered terrain at its foot. House pads are level,
// while individual stair treads stay horizontal across the sloping bank.
function pad(props, masonry, corners, tint, terrain) {
  surface(props, corners, tint);
  for (let i = 0; i < 4; i += 1) retainingEdge(masonry, corners[i], corners[(i + 1) % 4], terrain);
}

function stairs(props, masonry, a, b, width, terrain, startAcross, endAcross) {
  const count = Math.max(1, Math.ceil(Math.abs(a.y - b.y) / 0.165));
  const cross = startAcross || new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(width / 2);
  const end = endAcross || cross;
  for (let i = 0; i < count; i += 1) {
    const p = pointAlong(a, b, i / count), q = pointAlong(a, b, (i + 1) / count);
    q.y = p.y;
    const acrossP = pointAlong(cross, end, i / count);
    const acrossQ = pointAlong(cross, end, (i + 1) / count);
    const left = p.clone().sub(acrossP), right = p.clone().add(acrossP);
    const farLeft = q.clone().sub(acrossQ), farRight = q.clone().add(acrossQ);
    const tint = i % 4 === 1 ? '#a9a89a' : '#b1afa1';
    surface(props, [left, farLeft, farRight, right], tint);
    retainingEdge(masonry, left, farLeft, terrain);
    retainingEdge(masonry, farRight, right, terrain);
    const riser = Math.abs(b.y - a.y) / count + 0.035;
    // The lower edge of the riser belongs to the downhill end of this tread.
    const edge = b.y < a.y ? [farLeft, farRight] : [right, left];
    const l = edge[0].clone(), r = edge[1].clone();
    l.y -= riser; r.y -= riser;
    surface(masonry, [edge[0], l, r, edge[1]], '#aea998', 1.5);
  }
}

function trimGardens(props, masonry, lot, terrain) {
  const p = worldPoint(lot, -4.43, -2.35);
  const q = worldPoint(lot, -4.43, 2.35);
  const border = p.clone().lerp(q, 0.5);
  border.y -= 0.03;
  const matrix = new THREE.Matrix4().makeRotationY(lot.yaw).scale(new THREE.Vector3(0.53, 0.31, 4.83)).setPosition(border);
  masonry.add(box, matrix, '#b7ac95', 0, 2);
  const length = lot.variant % 2 ? 5 : 7;
  const foliage = ['#688346', '#546e42', '#8c9050', '#437450'];
  for (let k = 0; k < length; k += 1) {
    const at = pointAlong(p, q, k / (length - 1));
    at.y = Math.max(lot.floor, terrain(at.x, at.z)) + 0.34;
    const w = 0.54 + 0.12 * Math.cos(k * 3);
    const m = new THREE.Matrix4().makeRotationY(k * 2.3).scale(new THREE.Vector3(w, w * 0.9, w * 1.25)).setPosition(at);
    props.add(shrub, m, foliage[(lot.variant + k % 2) % foliage.length]);
    if (lot.variant === 2 || lot.variant === 3) {
      at.y += w * 0.39;
      const flower = new THREE.Matrix4().makeRotationY(k * 1.3).scale(new THREE.Vector3(0.27, 0.14, 0.34)).setPosition(at);
      props.add(shrub, flower, lot.variant === 2 ? '#ac5f78' : '#a9a0bb');
    }
  }
}

export function lakesideVillage(hill, halfWidth) {
  function lane(z) {
    const out = offset(z);
    return new THREE.Vector3(hill.center(z) - halfWidth - out,
      hill.base(z) + 0.20 - (out - 1.9) * 0.25, z);
  }
  const houses = layouts.map(([z, out, direction, turn, variant]) => {
    const yaw = direction * Math.PI / 2 + turn;
    const floor = lane(z).y + (direction > 0 ? -0.38 : 0.52);
    return { x: hill.center(z) - halfWidth - out, z, floor, yaw, sin: Math.sin(yaw), cos: Math.cos(yaw),
      house: true, side: -1, variant, halfWidth: 4.95, front: 5.2, back: 4.7 };
  });

  function grade(x, z, natural) {
    const out = hill.center(z) - halfWidth - x;
    if (out <= 1.4 || out >= 56 || z <= 251 || z >= 360) return natural;
    // The outer end is an earthen apron that blends back into the cliff.
    // Shoreline height and all adjoining laps retain their natural shape.
    const apron = 43 + 1.8 * Math.sin((z - first) * 0.083);
    const slope = hill.base(z) - 0.14 * out - 0.18 * Math.max(out - 11, 0) - 0.38;
    const length = THREE.MathUtils.smoothstep(z, 251, 276) * (1 - THREE.MathUtils.smoothstep(z, 341, 360));
    const across = THREE.MathUtils.smoothstep(out, 2.0, 7.3) * (1 - THREE.MathUtils.smoothstep(out, apron, 56));
    let y = THREE.MathUtils.lerp(natural, slope, length * across);
    for (const lot of houses) {
      if (Math.abs(lot.z - z) > 10) continue;
      // The bank is triangulated in two-metre rows with up to ten metres
      // between columns here. Support the columns on either side of a lot.
      const across = (Math.abs(x - lot.x) - 8.9) / 3.3;
      const along = (Math.abs(z - lot.z) - 5.85) / 2.6;
      const weight = 1 - THREE.MathUtils.smoothstep(Math.max(across, along), 0, 1);
      y = THREE.MathUtils.lerp(y, lot.floor - 0.74, weight);
    }
    if (z >= first - 2 && z <= last + 2) {
      const centre = lane(z);
      const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(centre.x - x), 3.2, 6.8);
      y = THREE.MathUtils.lerp(y, Math.min(y, centre.y - 0.98), weight * THREE.MathUtils.smoothstep(out, 1.4, 2.8));
    }
    return y;
  }

  function contains(x, z, margin = 0) {
    if (z < first - margin - 2 || z > last + margin + 2) return false;
    const centre = lane(z);
    if (Math.abs(x - centre.x) < laneWidth / 2 + 0.8 + margin) return true;
    return houses.some((lot) => {
      if (courtDistance(lot, x, z) < margin + 0.85) return true;
      if (Math.abs(lot.z - z) > margin + 7) return false;
      const door = worldPoint(lot, -1.71, 4.51);
      return Math.abs(z - door.z) < margin + 0.85
        && x > Math.min(centre.x, door.x) - margin && x < Math.max(centre.x, door.x) + margin;
    });
  }

  function laneAcross(z) {
    const tangent = lane(z + 0.12).sub(lane(z - 0.12));
    return new THREE.Vector3(tangent.z, 0, -tangent.x).normalize().multiplyScalar(laneWidth / 2);
  }

  function laneHandrails(hardware) {
    // Change sides at landings, leaving the direct walk to each door clear.
    for (const [from, to, side] of [[273, 278, 1], [285, 291, 1], [303, 310, 1], [312, 317, -1], [329, 335, 1], [340, 344, -1]]) {
      const spans = Math.ceil((to - from) / 2.2);
      let previous;
      for (let n = 0; n <= spans; n += 1) {
        const z = THREE.MathUtils.lerp(from, to, n / spans);
        const foot = lane(z).addScaledVector(laneAcross(z), side * 0.83);
        const top = foot.clone().addScaledVector(up, 0.93);
        foot.y -= 0.18;
        stick(hardware, foot, top, 0.052, '#657273');
        if (previous) stick(hardware, previous, top, 0.074, '#a2997b');
        previous = top;
      }
    }
  }

  function build(props, masonry, hardware, terrain) {
    // Short flights follow each turn of the lane, with expansion joints
    // and rail breaks near the entrances. They meet the actual sidewalk.
    for (let i = 1; i < shoulders.length; i += 1) {
      const a = lane(shoulders[i - 1][0]), b = lane(shoulders[i][0]);
      // Subdivide on gentle road curvature before laying out each flight.
      const pieces = Math.ceil((b.z - a.z) / 2.6);
      for (let part = 0; part < pieces; part += 1) {
        const p = lane(THREE.MathUtils.lerp(a.z, b.z, part / pieces));
        const q = lane(THREE.MathUtils.lerp(a.z, b.z, (part + 1) / pieces));
        stairs(props, masonry, p, q, laneWidth, terrain, laneAcross(p.z), laneAcross(q.z));
      }
    }
    laneHandrails(hardware);
    for (const lot of houses) {
      const corners = [[-4.65, -3.97], [-4.65, 4.54], [4.65, 4.54], [4.65, -3.97]]
        .map(([dx, dz]) => worldPoint(lot, dx, dz));
      for (const corner of corners) corner.y -= 0.065;
      pad(props, masonry, corners, '#bdb5a3', terrain);
      trimGardens(props, masonry, lot, terrain);
      const door = worldPoint(lot, -1.71, 4.51);
      door.y -= 0.051;
      const entry = lane(door.z);
      entry.x += Math.sign(door.x - entry.x) * (laneWidth * 0.49);
      const rise = door.y - entry.y;
      // The entrance lands on a stair tread, above the smooth grade line.
      entry.y += 0.074;
      stairs(props, masonry, entry, door, 1.52, terrain);
      if (Math.abs(rise) < 0.35) continue;
      const along = door.clone().sub(entry);
      const side = new THREE.Vector3(along.z, 0, -along.x).normalize().multiplyScalar(0.73);
      const start = entry.clone().add(side), finish = door.clone().add(side);
      for (const foot of [start, finish]) stick(hardware, foot, foot.clone().addScaledVector(up, 0.91), 0.051, '#707970');
      stick(hardware, start.addScaledVector(up, 0.92), finish.addScaledVector(up, 0.92), 0.067, '#8e8d75');
    }
  }

  return { houses, entrances: [first, last], grade, contains, build };
}
