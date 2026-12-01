// Buffers change in place during flight so the camera never waits for a new trail mesh.
export function flightEffects(T, scene) {
  function line(color, opacity, dashed) {
    const geometry = new T.BufferGeometry();
    const positions = new T.Float32BufferAttribute(new Float32Array(400 * 3), 3);
    positions.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', positions);
    geometry.setDrawRange(0, 0);
    const material = new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = dashed ? new T.LineSegments(geometry, material) : new T.Line(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    let lastPoints, lastCount = 0;
    return (points) => {
      const n = Math.min(points.length, positions.count);
      const start = points === lastPoints && lastCount <= n ? lastCount : 0;
      if (points === lastPoints && lastCount === n) return;
      lastPoints = points;
      lastCount = n;
      for (let i = start; i < n; i++) positions.setXYZ(i, points[i].x * 0.1, (350 - points[i].y) * 0.1, 0.03);
      if (n > start) {
        positions.addUpdateRange(start * 3, (n - start) * 3);
        positions.needsUpdate = true;
      }
      geometry.setDrawRange(0, n);
    };
  }
  const predict = line(0xffde80, 1, true),
    wake = line(0x9feaff, 0.67, false),
    last = line(0xf6b885, 0.5, true);
  const lightDots = new T.InstancedMesh(
    new T.SphereGeometry(0.072, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffe6a4, toneMapped: false }),
    100,
  );
  const dot = new T.Matrix4();
  lightDots.frustumCulled = false;
  scene.add(lightDots);
  const ring = new T.Mesh(
    new T.TorusGeometry(1.58, 0.045, 10, 64),
    new T.MeshBasicMaterial({ color: 0xffe19b, toneMapped: false }),
  );
  scene.add(ring);
  const flash = new T.PointLight(0xffaf52, 0, 10, 2);
  scene.add(flash);
  const count = 72,
    positions = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const dustGeometry = new T.BufferGeometry();
  dustGeometry.setAttribute('position', positions);
  const dustMaterial = new T.PointsMaterial({
    color: 0xd9cbb9,
    size: 0.115,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const dust = new T.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  scene.add(dust);
  const debris = Array.from({ length: count }, (_, i) => ({
    a: i * 2.39996,
    speed: 0.7 + ((i * 19) % 41) / 9,
    up: 0.9 + ((i * 13) % 27) / 7,
  }));
  let previousSamples;
  let burstAge = 5,
    previousMode = '';
  return (s, pod, camera, elapsed) => {
    if (previousSamples !== s.samples) {
      previousSamples = s.samples;
      lightDots.count = 0;
      for (let i = 1; i < s.samples.length; i += 2) {
        const p = s.samples[i];
        dot.makeTranslation(p.x * 0.1, (350 - p.y) * 0.1, 0);
        lightDots.setMatrixAt(lightDots.count++, dot);
      }
      if (lightDots.count) lightDots.instanceMatrix.needsUpdate = true;
    }
    predict(s.samples);
    wake(s.trail);
    last(s.previousTrail);
    const target = s.site.friend;
    ring.position.set(target.x * 0.1, (350 - target.y) * 0.1, 0);
    ring.quaternion.copy(camera.quaternion);
    ring.scale.setScalar(1 + Math.sin(s.time * 3) * 0.035);
    ring.visible = !s.aboard;
    if (s.mode !== previousMode && ['flight', 'impact', 'landed'].includes(s.mode)) {
      burstAge = 0;
      dust.position.set(pod.x, 0.08, pod.z);
    }
    previousMode = s.mode;
    burstAge += elapsed;
    flash.intensity = Math.max(0, 1 - burstAge * 4) * 12;
    flash.position.copy(pod);
    dust.visible = burstAge < 1.6;
    if (!dust.visible) return;
    dustMaterial.opacity = 0.64 * (1 - burstAge / 1.6);
    debris.forEach(({ a, speed, up }, i) => {
      const r = burstAge * speed + 0.2;
      positions.setXYZ(
        i,
        Math.cos(a) * r,
        Math.max(0.02, up * burstAge - 2.2 * burstAge * burstAge),
        Math.sin(a) * r,
      );
    });
    positions.needsUpdate = true;
  };
}
