// An HDR sky and sun/card reflections keep metal panels readable against the dark sky.
export function lunarReflections(T, scene) {
  const w = 256,
    h = 128,
    data = new Float32Array(w * h * 4);
  const sun = new T.Vector3(-0.72, 0.47, -0.51).normalize(),
    direction = new T.Vector3();
  for (let y = 0; y < h; y++) {
    const latitude = (y / (h - 1) - 0.5) * Math.PI;
    for (let x = 0; x < w; x++) {
      const phi = (x / w - 0.5) * Math.PI * 2;
      direction.set(
        Math.cos(phi) * Math.cos(latitude),
        Math.sin(latitude),
        Math.sin(phi) * Math.cos(latitude),
      );
      const mu = Math.max(0, direction.dot(sun)),
        sky = direction.y > 0;
      const horizon = Math.exp(-Math.abs(direction.y) * 8);
      const solar = 9 * mu ** 160 + 0.7 * mu ** 8;
      const ground = 0.34 + 0.14 * Math.sin(phi * 2.7 + 0.3) * Math.cos(latitude);
      const k = (y * w + x) * 4;
      data[k] = (sky ? 0.075 : ground) + 0.35 * horizon + solar;
      data[k + 1] = (sky ? 0.12 : ground * 0.81) + 0.44 * horizon + solar * 0.87;
      data[k + 2] = (sky ? 0.21 : ground * 0.7) + 0.62 * horizon + solar * 0.7;
      data[k + 3] = 1;
    }
  }
  const sky = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.needsUpdate = true;
  scene.environment = sky;
  scene.environmentIntensity = 0.85;
}

export function plume(T, scene) {
  // A soft ion exhaust cone, with a bright core and an independently tapering outer flame.
  const nozzle = new T.Group();
  scene.add(nozzle);
  const shader = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 }, strength: { value: 1 } },
    vertexShader: `varying vec2 vUV;void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUV;uniform float clock; uniform float strength;
    void main(){float root=1.-vUV.y;float stripe=.78+.22*sin(vUV.y*24.-clock*24.);
      vec3 color=mix(vec3(.12,.51,1.),vec3(.85,.96,1.),pow(root,4.));
      gl_FragColor=vec4(color,strength*root*root*stripe*.64);}`,
  });
  const cone = new T.ConeGeometry(0.29, 1, 24, 3, true);
  cone.translate(0, 0.5, 0);
  cone.rotateZ(Math.PI / 2);
  const flame = new T.Mesh(cone, shader);
  nozzle.add(flame);
  const light = new T.PointLight(0x86dfff, 0, 6, 2);
  nozzle.add(light);
  light.position.x = -0.3;
  return (s, position) => {
    nozzle.visible = s.mode === 'flight';
    if (!nozzle.visible) return;
    nozzle.position.copy(position);
    nozzle.rotation.z = s.pitch;
    nozzle.translateX(-1.22);
    const jet = Math.exp(-s.flightTime * 1.5) * 0.8 + 0.2;
    flame.scale.x = (2.7 + Math.sin(s.time * 32) * 0.18) * jet;
    shader.uniforms.clock.value = s.time;
    shader.uniforms.strength.value = jet * 0.7 + 0.3;
    light.intensity = 2.2 * jet;
  };
}
