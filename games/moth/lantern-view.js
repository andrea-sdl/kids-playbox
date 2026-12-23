import { catchDuration, lanternArt, lanternPose, lanternSparks, sparkCapacity } from './lantern.js';

export function createLantern(THREE, scene) {
  const texture = new THREE.TextureLoader().load(lanternArt);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    // Brighter than white, so it glows.
    color: new THREE.Color(1.2, 1.2, 1.2),
    transparent: true,
    depthWrite: false,
  });
  const bell = new THREE.Sprite(material);
  const spill = new THREE.PointLight(0x9beee4, 18, 8, 2);
  const afterglow = new THREE.PointLight(0xffcf81, 0, 8, 2);
  scene.add(bell, spill, afterglow);

  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(sparkCapacity * 3), 3);
  const traits = new THREE.BufferAttribute(new Float32Array(sparkCapacity * 3), 3);
  geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('traits', traits.setUsage(THREE.DynamicDrawUsage));
  const dust = new THREE.ShaderMaterial({
    uniforms: { focal: { value: 1 } },
    vertexShader: `
      uniform float focal;
      attribute vec3 traits;
      varying float opacity;
      varying float warm;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(focal * traits.x / max(0.1, -eye.z), 1.5, 58.);
        opacity = traits.y;
        warm = traits.z;
      }`,
    fragmentShader: `
      varying float opacity;
      varying float warm;
      void main() {
        vec2 p = abs(gl_PointCoord * 2. - 1.);
        float core = exp(-dot(p,p) * 6.);
        float ray = pow(max(0., 1. - p.x - p.y), 3.);
        vec3 hue = mix(vec3(.29,.83,1.), vec3(1.,.65,.23), warm);
        gl_FragColor = vec4(mix(hue,vec3(1.,.96,.81),core*.7), opacity * (core + .7*ray));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(geometry, dust);
  sparks.frustumCulled = false;
  sparks.renderOrder = 2;
  scene.add(sparks);

  let count = 0;
  function emit(x, y, z, size, alpha, index) {
    positions.setXYZ(count, x, y, z);
    traits.setXYZ(count, size, alpha, index % 3 === 0 ? 0 : 1);
    count++;
  }
  return (state, pixelHeight, camera) => {
    const pose = lanternPose(state.target, state.time);
    bell.visible = !state.finished;
    bell.position.set(pose.x, pose.y, pose.z);
    bell.scale.set(pose.width, pose.width * 1.5, 1);
    material.rotation = pose.tilt;
    spill.position.copy(bell.position);
    spill.intensity = bell.visible ? 16 + 3 * Math.sin(pose.phase * 2) : 0;
    // Keep the gathered light with the sparks while the next flower wakes.
    const age = state.catchLight ? Math.min(1, (state.time - state.catchLight.time) / catchDuration) : 1;
    const gather = age * age * (3 - 2 * age);
    spill.intensity *= state.catchLight ? Math.min(1, age * 3) : 1;
    afterglow.intensity = 0;
    if (age < 1) {
      const source = state.catchLight;
      afterglow.position.set(
        source.x + (state.x - source.x) * gather,
        source.y + (state.y + 0.5 - source.y) * gather,
        source.z + (state.z - source.z) * gather,
      );
      afterglow.intensity = 13 * (1 - gather);
    }
    count = 0;
    lanternSparks(state, pose, emit);
    positions.needsUpdate = traits.needsUpdate = true;
    geometry.setDrawRange(0, count);
    dust.uniforms.focal.value = pixelHeight * camera.projectionMatrix.elements[5] * 0.5;
  };
}
