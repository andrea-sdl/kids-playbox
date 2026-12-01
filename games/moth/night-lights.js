const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function lightTime(time) {
  return reducedMotion.matches ? 0 : time;
}

export function gasFlame(time, x, z) {
  const phase = x * 0.73 + z * 0.37;
  return 1 + 0.055 * Math.sin(time * 2.3 + phase) + 0.032 * Math.sin(time * 4.1 - phase);
}

// The city has fifty fixed lanterns. Only lights near the player need to
// illuminate moving objects. Fade the fifth-nearest boundary before reusing a slot.
export function nearbyGaslights(THREE, scene, fixtures) {
  const lamps = fixtures.map(([x, y, z]) => ({ x, y, z, distance: 0 }));
  const lights = Array.from({ length: 4 }, () => {
    const light = new THREE.PointLight(0xffbf78, 0, 12.5, 2);
    scene.add(light);
    return light;
  });
  return (time, player) => {
    for (const lamp of lamps) lamp.distance = Math.hypot(lamp.x - player.x, lamp.z - player.z);
    lamps.sort((a, b) => a.distance - b.distance);
    const boundary = Math.min(20, lamps[lights.length].distance);
    lights.forEach((light, i) => {
      const lamp = lamps[i];
      light.position.set(lamp.x, lamp.y, lamp.z);
      const fade = THREE.MathUtils.smoothstep(boundary - lamp.distance, 0, 4);
      light.intensity = 25 * fade * gasFlame(time, lamp.x, lamp.z);
    });
  };
}
