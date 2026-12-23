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
      gl_FragColor=vec4(color*2.2,strength*root*root*stripe*.64);}`,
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
    flame.scale.x = (2.7 + (s.reducedMotion ? 0 : Math.sin(s.time * 9) * 0.14)) * jet;
    shader.uniforms.clock.value = s.reducedMotion ? 0 : s.time * 0.35;
    shader.uniforms.strength.value = jet * 0.7 + 0.3;
    light.intensity = 2.2 * jet;
  };
}
