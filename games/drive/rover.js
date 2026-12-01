// Exposed tires and formed wheel arches on the off-road chassis.
import * as THREE from '../../vendor/three/three.min.js';

export function sidewallRubber() {
  // Lathe UVs run around the wheel and from one rim seat to the other.
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#30302f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(1024, 128);
    ctx.scale(sign, sign);
    for (const y of [-113, -102, -75]) {
      ctx.fillStyle = '#383938';
      ctx.fillRect(-1024, y, 2048, 2);
    }
    ctx.fillStyle = '#646460';
    ctx.fillText('ALL  TERRAIN', -530, -94);
    ctx.fillText('ROVER    A / T', 490, -94);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('RADIAL   •   TUBELESS', 0, -94);
    ctx.fillText('285 / 75   R 16', 916, -94);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.0007, roughness: 0.84 });
}

// Staggered tread blocks curve around the crown and taper off at the shoulders.
// Every block has a bevel and a narrow cut across its contact surface.
export function treadBlocks(radius, width) {
  const pos = [],
    index = [],
    uv = [];
  const count = 34;
  const pitch = (Math.PI * 2) / count;
  function block(x1, x2, phase, sweep, shoulder) {
    const start = pos.length / 3;
    const profile = [
      [0, -0.34],
      [0.16, -0.42],
      [1, -0.26],
      [1, 0.24],
      [0.81, 0.34],
      [0, 0.25],
    ];
    for (const [level, inset] of [
      [-0.007, 1],
      [0.016, 1],
      [0.022, 0.9],
    ]) {
      for (const [u, v] of profile) {
        const f = (u - 0.5) * inset + 0.5;
        const x = x1 + f * (x2 - x1);
        const angle = phase + pitch * (v * inset + sweep * f);
        let r = radius + level;
        if (shoulder) r -= radius * 0.1 * f ** 2;
        pos.push(x, r * Math.cos(angle), r * Math.sin(angle));
        uv.push(f, 0.49 + v * 0.025);
      }
    }
    const ring = profile.length;
    const tri = (a, b, c) => {
      if (x2 > x1) index.push(start + a, start + c, start + b);
      else index.push(start + a, start + b, start + c);
    };
    for (let i = 0; i < ring; i += 1) {
      const j = (i + 1) % ring;
      for (const base of [0, ring]) {
        tri(base + i, base + j, base + j + ring);
        tri(base + i, base + j + ring, base + i + ring);
      }
      if (i > 0 && i < ring - 1) tri(2 * ring, 2 * ring + i, 2 * ring + i + 1);
    }
  }
  for (let i = 0; i < count; i += 1) {
    for (const sign of [-1, 1]) {
      const phase = (i + sign * 0.18) * pitch;
      block(sign * width * 0.012, sign * width * 0.169, phase, 0.19, false);
      block(sign * width * 0.179, sign * width * 0.272, phase + pitch * 0.19, 0.12, false);
      block(sign * width * 0.287, sign * width * 0.495, phase + pitch * 0.46, -0.31, true);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

export function roverFender(bin, spec, side, z, polymer, fasteners) {
  const positions = [],
    uv = [],
    indices = [];
  // A return flange closes the outboard lip of the molded arch.
  const section = [
    [-0.36, -0.01],
    [-0.31, 0.035],
    [-0.13, 0.078],
    [0.07, 0.063],
    [0.14, 0.026],
    [0.15, -0.028],
    [0.115, -0.066],
    [0.09, -0.059],
    [0.09, -0.015],
    [-0.15, 0.02],
    [-0.36, -0.01],
  ];
  const sweep = 28;
  for (let i = 0; i <= sweep; i += 1) {
    const angle = -1.22 + (2.44 * i) / sweep;
    for (const [across, rise] of section) {
      const r = spec.wheel + 0.1 + rise;
      positions.push(side * (spec.track + across), spec.wheel + r * Math.cos(angle), z + r * Math.sin(angle));
      uv.push(i / sweep, across + 0.5);
    }
    if (!i) continue;
    for (let j = 0; j < section.length - 1; j += 1) {
      const a = (i - 1) * section.length + j,
        b = a + section.length;
      if (side > 0) indices.push(a, b, b + 1, a, b + 1, a + 1);
      else indices.push(a, b + 1, b, a, a + 1, b + 1);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  bin.add(shape, polymer);
  shape.dispose();
  for (const angle of [-0.93, -0.46, 0, 0.46, 0.93]) {
    const r = spec.wheel + 0.1;
    const x = side * (spec.track + 0.15);
    const y = spec.wheel + r * Math.cos(angle);
    const at = z + r * Math.sin(angle);
    bin.tube(fasteners, [x, y, at], [x + side * 0.006, y, at], 0.011);
  }
}

// Chassis pivots follow the sprung body. Outboard pivots follow the hubs,
// so the wishbones articulate and the seven-turn coil shortens under load.
export function roverLinkage(group, body, wheels, materials) {
  function instances(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const points = [];
  for (let i = 0; i <= 84; i += 1) {
    const t = i / 84, angle = t * Math.PI * 14;
    points.push(new THREE.Vector3(0.064 * Math.cos(angle), 0.1 + t * 0.78, 0.064 * Math.sin(angle)));
  }
  const wire = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 84, 0.012, 6, false);
  const coils = instances(wire, materials.spring, wheels.length);
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 8);
  shaft.translate(0, 0.5, 0);
  const arms = instances(shaft, materials.chrome, wheels.length * 3);
  const shocks = instances(shaft, materials.dark, wheels.length);
  const upper = new THREE.Vector3(), lower = new THREE.Vector3(), axis = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), pose = new THREE.Object3D();
  function connect(mesh, i, radius) {
    axis.subVectors(upper, lower);
    pose.scale.set(radius, axis.length(), radius);
    pose.position.copy(lower);
    pose.quaternion.setFromUnitVectors(up, axis.normalize());
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  }
  return function updateLinkage() {
    body.updateMatrix();
    wheels.forEach(({ holder }, i) => {
      const { x, y, z } = holder.position;
      const side = Math.sign(x);
      lower.set(x - side * 0.24, y, z);
      upper.set(side * 0.50, 0.74, z - 0.22).applyMatrix4(body.matrix);
      connect(arms, i * 3, 0.030);
      upper.set(side * 0.50, 0.74, z + 0.22).applyMatrix4(body.matrix);
      connect(arms, i * 3 + 1, 0.030);
      lower.y += 0.20;
      upper.set(side * 0.45, 1.0, z).applyMatrix4(body.matrix);
      connect(arms, i * 3 + 2, 0.025);
      lower.set(x - side * 0.34, y + 0.12, z);
      upper.set(side * 0.62, 1.22, z).applyMatrix4(body.matrix);
      connect(shocks, i, 0.025);
      connect(coils, i, 1);
    });
    for (const mesh of [coils, arms, shocks]) mesh.instanceMatrix.needsUpdate = true;
  };
}

// A pressed alloy wheel has a dished center, stamped openings and a bolted beadlock.
export function roverRim(bin, radius, halfWidth, side, materials, round) {
  const rim = new THREE.Shape();
  rim.absarc(0, 0, radius, 0, Math.PI * 2, false);
  for (let i = 0; i < 10; i += 1) {
    const center = (i * Math.PI) / 5;
    const opening = new THREE.Path();
    const corners = [
      [0.43, -0.115],
      [0.83, -0.18],
      [0.83, 0.18],
      [0.43, 0.115],
    ].map(([r, a]) => new THREE.Vector2(Math.cos(center + a) * r * radius, Math.sin(center + a) * r * radius));
    for (let j = 0; j < corners.length; j += 1) {
      const current = corners[j];
      const before = current.clone().lerp(corners[(j + 3) % 4], 0.14);
      const after = current.clone().lerp(corners[(j + 1) % 4], 0.14);
      if (j === 0) opening.moveTo(before.x, before.y);
      else opening.lineTo(before.x, before.y);
      opening.quadraticCurveTo(current.x, current.y, after.x, after.y);
    }
    opening.closePath();
    rim.holes.push(opening);
  }
  const dish = new THREE.ExtrudeGeometry(rim, {
    depth: 0.011,
    curveSegments: 14,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  const position = dish.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const r = Math.hypot(position.getX(i), position.getY(i)) / radius;
    const depth = halfWidth * (0.51 + 0.4 * r * r);
    position.setZ(i, position.getZ(i) + depth);
  }
  dish.computeVertexNormals();
  dish.rotateY((side * Math.PI) / 2);
  bin.add(dish, materials.rim);
  dish.dispose();
  const hex = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
  const hub = halfWidth * 0.54;
  bin.tube(materials.dark, [side * hub, 0, 0], [side * (hub + 0.046), 0, 0], radius * 0.23, round);
  for (let i = 0; i < 24; i += 1) {
    const angle = (i * Math.PI) / 12;
    const y = Math.cos(angle),
      z = Math.sin(angle);
    const outer = radius * 0.93;
    const face = halfWidth * 0.86 + 0.015;
    bin.tube(materials.chrome, [side * face, outer * y, outer * z], [side * (face + 0.009), outer * y, outer * z], 0.009, hex);
    if (i % 4) continue;
    const inner = radius * 0.31;
    bin.tube(materials.chrome, [side * hub, inner * y, inner * z], [side * (hub + 0.033), inner * y, inner * z], 0.016, hex);
  }
  hex.dispose();
}

export function winch(bin, front, materials) {
  const z = front + 0.13;
  // The winch sits in a cradle behind the fairlead. The line comes from the
  // exposed drum, between the rollers and down to a hook on the recovery lug.
  bin.box(materials.dark, 0.83, 0.065, 0.29, 0, 0.8, z);
  for (const x of [-0.29, 0.29]) bin.box(materials.dark, 0.075, 0.19, 0.21, x, 0.9, z);
  bin.tube(materials.dark, [-0.27, 0.92, z], [0.27, 0.92, z], 0.087);
  for (let i = 0; i < 20; i += 1) {
    const x = -0.24 + i * 0.024;
    bin.tube(materials.upholstery, [x, 0.92, z], [x + 0.019, 0.92, z], 0.094);
  }
  for (const h of [0.81, 0.872]) bin.tube(materials.chrome, [-0.19, h, z + 0.18], [0.19, h, z + 0.18], 0.018);
  for (const x of [-0.18, 0.18]) bin.tube(materials.chrome, [x, 0.79, z + 0.19], [x, 0.89, z + 0.19], 0.016);
  bin.tube(materials.upholstery, [0.08, 0.84, z + 0.17], [-0.12, 0.75, z + 0.23], 0.012);
  const hook = new THREE.TorusGeometry(0.037, 0.012, 8, 24, Math.PI * 1.72);
  hook.rotateZ(1.05);
  hook.translate(-0.15, 0.75, z + 0.23);
  bin.add(hook, materials.spring);
  hook.dispose();
}

export function doorHardware(bin, side, hull, materials) {
  const panel = (z, y, lift) => [side * (hull.sideX(z, y) + lift), y, z];
  const seam = [
    [0.88, 1.27],
    [0.85, 1.16],
    [0.74, 0.83],
    [0.66, 0.77],
    [-0.39, 0.77],
    [-0.47, 0.82],
    [-0.54, 1.15],
    [-0.56, 1.29],
  ];
  for (let i = 1; i < seam.length; i += 1) {
    bin.tube(materials.dark, panel(...seam[i - 1], 0.005), panel(...seam[i], 0.005), 0.005);
  }
  const pull = panel(-0.41, 1.2, 0.014);
  bin.ball(materials.dark, 0.036, 0.055, 0.18, ...pull);
  bin.tube(materials.upholstery, panel(-0.47, 1.21, 0.032), panel(-0.34, 1.21, 0.032), 0.014);
  for (const z of [0.81, -0.51]) {
    const x = side * 0.91;
    bin.box(materials.dark, 0.21, 0.035, 0.25, x, 0.63, z);
    for (let i = -2; i <= 2; i += 1) bin.box(materials.upholstery, 0.17, 0.008, 0.012, x, 0.651, z + i * 0.04);
  }
}
