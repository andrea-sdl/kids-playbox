// The narrow residential lanes branch off the shopping street. Pairs of
// houses share a landing cut into the slope above a stepped footpath.
import * as THREE from '../../vendor/three/three.min.js';

export function residentialLots(hill, halfWidth) {
  const houses = [], lanes = [];
  for (const [i, [z, setback]] of [[50, 23], [158, 19.5], [285, 22], [372, 23], [497, 20], [598, 23]].entries()) {
    const x = hill.center(z) + halfWidth + setback;
    const floor = hill.base(z) + 0.34 * setback + 0.0035 * setback * setback - 1.65;
    const entry = hill.center(z) + halfWidth + 2.45;
    const top = x - 5.3;
    const lane = {
      z, x: (entry + top) / 2, side: 1, entry, top, floor, foot: hill.base(z) + 0.217,
      front: (top - entry) / 2, back: (top - entry) / 2, halfWidth: 1.22, lane: true,
    };
    lanes.push(lane);
    for (const side of [-1, 1]) {
      houses.push({
        x, floor, z: z + side * 6.05, side: 1, house: true, laneZ: z,
        halfWidth: 5.3, front: 5.55, back: 4.25, variant: (i + (side > 0 ? 1 : 0)) % 4,
      });
    }
  }
  return { houses, lanes };
}

export function residentialStair(lane, props, masonry, terrain, box, cylinder, place, beam) {
  const { entry, top, z, floor, foot } = lane;
  const rise = floor - foot;
  const flights = Math.max(2, Math.ceil(rise / 2.9));
  const risers = Math.ceil(rise / 0.18 / flights);
  const height = rise / (risers * flights);
  const landing = 0.88;
  const depth = (top - entry - (flights - 1) * landing) / (risers * flights);
  const stone = '#e9e9df', tread = '#c2bdad', metal = '#626960';
  let x = entry;
  let y = foot;
  function step(length) {
    const mid = x + length / 2;
    const bottom = Math.min(terrain(mid, z - 1.15), terrain(mid, z + 1.15), y - 0.36) - 0.18;
    masonry.add(box, place(mid, (y + bottom) / 2, z, 0, length + 0.01, y - bottom, 1.98), stone, 0, 1.9);
    props.add(box, place(mid - 0.01, y - 0.028, z, 0, length + 0.045, 0.066, 2.08), tread);
    x += length;
  }
  function rail(fromX, fromY, toX, toY) {
    for (const side of [-1, 1]) {
      const along = z + side * 0.91;
      const a = new THREE.Vector3(fromX, fromY + 0.90, along);
      const b = new THREE.Vector3(toX, toY + 0.90, along);
      props.add(cylinder, beam(a, b, 0.055), metal);
      for (let i = 0; i <= 2; i += 1) {
        const at = a.clone().lerp(b, i / 2);
        props.add(cylinder, place(at.x, at.y - 0.48, along, 0, 0.048, 0.96, 0.048), metal);
      }
    }
  }
  for (let flight = 0; flight < flights; flight += 1) {
    const startX = x, startY = y;
    for (let stepNo = 0; stepNo < risers; stepNo += 1) {
      y += height;
      step(depth);
    }
    rail(startX, startY, x, y);
    if (flight < flights - 1) {
      rail(x, y, x + landing, y);
      step(landing);
    }
  }
  // The landing connects the two front doors. Its exposed downhill face
  // is a retaining wall; each stone course runs across the grade.
  const length = 22.8;
  const bottom = Math.min(terrain(top, z + length / 2), floor - 1.3) - 0.35;
  masonry.add(box, place(top + 1.28, (bottom + floor) / 2, z, 0, 2.65, floor - bottom, length), stone, 0, 2.25);
  props.add(box, place(top + 1.28, floor - 0.035, z, 0, 2.69, 0.09, length + 0.10), '#aea99a');
  for (const side of [-1, 1]) {
    const z1 = z + side * 1.28, z2 = z + side * (length / 2);
    const a = new THREE.Vector3(top + 0.09, floor + 0.77, z1), b = a.clone();
    b.z = z2;
    props.add(cylinder, beam(a, b, 0.045), metal);
    for (let post = 0; post <= 5; post += 1) {
      const at = a.clone().lerp(b, post / 5);
      props.add(cylinder, place(at.x, floor + 0.39, at.z, 0, 0.043, 0.78, 0.043), metal);
    }
  }
}
