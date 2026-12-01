// The moth sheds a few scales on each wingbeat. Birth positions stay in the
// street as it flies past. The vertex shader drifts and fades the tiny flecks.
export function createPollen(THREE, scene) {
  const count = 40;
  const origins = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const births = new THREE.BufferAttribute(new Float32Array(count).fill(-10), 1);
  const seeds = Float32Array.from({ length: count }, (_, i) => ((i * 13 + 7) % count) / count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', origins.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('birth', births.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const uniforms = { clock: { value: 0 }, viewHeight: { value: 480 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float birth;
      attribute float seed;
      uniform float clock;
      uniform float viewHeight;
      varying float glint;
      varying float tint;
      void main() {
        float age=max(0.,clock-birth);
        float phase=seed*6.283;
        vec3 drift=vec3(sin(phase+age*2.7),.33-.58*age,cos(phase-age*1.6));
        vec3 world=position+age*.26*drift;
        vec4 mv=modelViewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(viewHeight*(.016+.015*seed)/max(1.,-mv.z),1.,9.);
        glint=(1.-smoothstep(.22,1.08,age))*(.34+.66*pow(.5+.5*sin(age*12.+phase),2.));
        tint=seed;
      }`,
    fragmentShader: `
      varying float glint;
      varying float tint;
      void main() {
        float radius=length(gl_PointCoord-.5)*2.;
        float dust=exp(-radius*radius*4.)*(1.-smoothstep(.66,1.,radius));
        gl_FragColor=vec4(mix(vec3(.32,.89,.82),vec3(1.,.79,.42),tint),glint*dust*.85);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  let emitted = 0,
    last = -1,
    cursor = 0;
  return function update(state, height) {
    uniforms.clock.value = state.time;
    uniforms.viewHeight.value = height;
    if (state.time < last) {
      births.array.fill(-10);
      births.needsUpdate = true;
      emitted = 0;
    }
    last = state.time;
    const beat = Math.floor(last * 18);
    if (beat === emitted) return;
    emitted = beat;
    const wing = (cursor % 2 === 0 ? -1 : 1) * (0.33 + 0.3 * seeds[cursor]);
    const back = 0.12 + 0.13 * seeds[cursor];
    const c = Math.cos(state.yaw),
      s = Math.sin(state.yaw);
    origins.setXYZ(
      cursor,
      state.x + wing * c - back * s,
      state.y + 0.1 + Math.sin(last * 26) * 0.12,
      state.z + wing * s + back * c,
    );
    births.setX(cursor, last);
    origins.needsUpdate = true;
    births.needsUpdate = true;
    cursor = (cursor + 1) % count;
  };
}
