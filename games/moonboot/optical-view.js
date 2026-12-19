import { moonX, moonY } from './flight-camera.js';

// A small triangle renderer keeps perspective flight available when WebGL is disabled.
export function opticalView(T, canvas, camera, budget) {
  const ctx = canvas.getContext('2d'),
    faces = [];
  const horizon = new Image();
  horizon.src = new URL('./art/lunar-horizon.webp', import.meta.url);
  const scene = new T.Scene(),
    pod = new T.Group(),
    launcher = new T.Group(),
    base = new T.Group(),
    friend = new T.Group();
  scene.add(pod, launcher, base, friend);
  function part(group, geometry, color, x, y, z, rz = 0) {
    const object = new T.Mesh(geometry, new T.MeshBasicMaterial({ color }));
    object.position.set(x, y, z);
    object.rotation.z = rz;
    group.add(object);
    return object;
  }
  const ball = new T.SphereGeometry(1, 12, 8),
    box = new T.BoxGeometry(1, 1, 1),
    cylinder = new T.CylinderGeometry(1, 1, 1, 12);
  function shape(group, geometry, color, x, y, z, sx, sy, sz, rz = 0) {
    const mesh = part(group, geometry, color, x, y, z, rz);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  }
  shape(pod, ball, 0xe1dfd3, 0, 0, 0, 1.42, 0.59, 0.63);
  shape(pod, ball, 0x467985, 0.41, 0.32, 0.14, 0.67, 0.39, 0.52);
  shape(pod, cylinder, 0xbd7535, -0.65, 0, 0, 0.62, 0.22, 0.62, Math.PI / 2);
  shape(pod, cylinder, 0x475262, -1.16, 0, 0, 0.43, 0.45, 0.43, Math.PI / 2);
  shape(pod, ball, 0x83dcf5, -1.4, 0, 0, 0.2, 0.29, 0.29);
  for (const z of [-1, 1]) {
    shape(pod, box, 0xb7642b, -0.63, -0.17, z * 0.64, 0.77, 0.13, 0.61);
    shape(launcher, box, 0xc17b35, -0.3, 1.83, z * 0.96, 0.55, 3.8, 0.46, -0.13);
  }
  shape(launcher, cylinder, 0x43535c, 0, 0.25, 0, 2.1, 0.5, 2.1);
  shape(base, cylinder, 0x76adba, 0, 0.35, 0, 3.65, 0.7, 3.65);
  shape(base, ball, 0xd7d8c6, 1.2, 0.9, -2.8, 2.5, 1.6, 2.1);
  shape(friend, ball, 0xf2f1e4, 0, 0.26, 0, 0.46, 0.56, 0.4);
  shape(friend, ball, 0xd8a350, 0.025, 0.75, 0.03, 0.38, 0.35, 0.37);
  shape(friend, box, 0x6799a1, 0, -0.43, 0, 1.36, 0.18, 0.87);
  const ground = new T.PlaneGeometry(240, 110, 42, 19);
  ground.rotateX(-Math.PI / 2);
  const verts = ground.attributes.position;
  for (let i = 0; i < verts.count; i++) {
    const z = verts.getZ(i),
      x = verts.getX(i);
    const strength = Math.min(1, Math.max(0, (Math.abs(z) - 3) / 12));
    verts.setY(i, strength * (Math.sin(x * 0.16 + z) * 0.8 + Math.cos(x * 0.17 - z * 0.3) * 1.5));
  }
  part(scene, ground, 0x817b82, 50, -0.05, -2);
  const V = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    normal = new T.Vector3();
  const light = new T.Vector3(-0.6, 0.85, 0.4).normalize(),
    hue = new T.Color();
  function screen(x, y, z) {
    V.set(x, y, z).project(camera);
    return { x: ((V.x + 1) * canvas.width) / 2, y: ((1 - V.y) * canvas.height) / 2, z: V.z };
  }
  function triangles(mesh) {
    const g = mesh.geometry,
      p = g.attributes.position;
    const world = [],
      pixels = [];
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      world.push(v);
      pixels.push(screen(v.x, v.y, v.z));
    }
    const idx = g.index?.array;
    for (let i = 0; i < (idx?.length || p.count); i += 3) {
      const ids = idx ? [idx[i], idx[i + 1], idx[i + 2]] : [i, i + 1, i + 2];
      const [u, v, w] = ids.map((j) => pixels[j]);
      if (u.z < 0 || v.z < 0 || w.z < 0 || u.z >= 1 || v.z >= 1 || w.z >= 1) continue;
      if ((v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x) >= 0) continue;
      a.subVectors(world[ids[1]], world[ids[0]]);
      b.subVectors(world[ids[2]], world[ids[0]]);
      normal.crossVectors(a, b).normalize();
      const intensity = 0.34 + 0.78 * Math.max(0, normal.dot(light));
      hue.copy(mesh.material.color).multiplyScalar(intensity);
      faces.push({ u, v, w, depth: u.z + v.z + w.z, fill: hue.getStyle() });
    }
  }
  const cubes = [];
  function plotRoute(points, color, dash) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach((s, i) => {
      const p = screen(moonX(s.x), moonY(s.y), 0);
      if (p.z < 0 || p.z > 1) return;
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  return (s, subject) => {
    budget.update(canvas.clientWidth, canvas.clientHeight);
    const density = Math.min(budget.ratio, 1.5);
    const width = Math.round(canvas.clientWidth * density),
      height = Math.round(canvas.clientHeight * density);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.fillStyle = '#101d34';
    ctx.fillRect(0, 0, width, height);
    if (horizon.complete && horizon.naturalWidth) ctx.drawImage(horizon, 0, 0, width, height * 0.8);
    pod.position.copy(subject);
    const sweeping = s.mode === 'flight' && s.sweep.strength > 0;
    pod.rotation.set(!s.reducedMotion && sweeping ? 0.52 * s.sweep.strength : 0, 0, s.pitch, 'ZYX');
    launcher.position.x = 11.6;
    base.position.x = moonX(s.site.gate.x);
    friend.position.set(moonX(s.site.friend.x), moonY(s.site.friend.y), 0);
    friend.visible = !s.aboard;
    while (cubes.length < s.blocks.length) cubes.push(shape(scene, box, 0x80d3df, 0, 0, 0, 1.6, 1.6, 1.2));
    cubes.forEach((o, i) => {
      const b = s.blocks[i];
      o.visible = Boolean(b);
      if (b) {
        o.position.set(moonX(b.x), moonY(b.y), 0);
        o.rotation.z = -b.a;
      }
    });
    scene.updateMatrixWorld();
    faces.length = 0;
    scene.traverseVisible((o) => {
      if (o.isMesh) triangles(o);
    });
    faces.sort((a, b) => b.depth - a.depth);
    for (const { u, v, w, fill } of faces) {
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(v.x, v.y);
      ctx.lineTo(w.x, w.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    plotRoute(s.samples, '#ffe3a2', [3, 5]);
    plotRoute(s.trail, '#b4e9fa', []);
    if (sweeping && !s.reducedMotion) {
      ctx.strokeStyle = '#9de8e5';
      ctx.lineWidth = 2 * density;
      ctx.globalAlpha = 0.10 + s.sweep.strength * 0.54;
      ctx.beginPath();
      const radius = s.sweep.radius * 0.1;
      for (let i = 0; i <= 48; i++) {
        const a = i / 48 * Math.PI * 2;
        const p = screen(subject.x + Math.cos(a) * radius, subject.y + Math.sin(a) * radius, 0.08);
        if (p.z < 0 || p.z > 1) continue;
        ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };
}
