// The reflected camera sees a slightly wider field than the player. A tilted
// surface normal can then sample beyond the edge of the main view during turns.
const mirrorSampling = `
  uniform sampler2D cityMirror;
  uniform mat4 mirrorProject;
  uniform float wetTime;

  vec3 reflected(vec3 world, vec3 view, vec3 surfaceNormal, float lod) {
    vec3 ray = reflect(-view, surfaceNormal);
    float travel = clamp(length(cameraPosition - world) * .68, 3.5, 28.);
    vec4 projected = mirrorProject * vec4(world + ray * travel, 1.);
    vec2 uv = projected.xy / max(.001, projected.w) * .5 + .5;
    vec2 edge = min(uv, 1. - uv);
    float valid = smoothstep(0., .035, min(edge.x, edge.y)) * step(0., projected.w);
    vec3 distantWater = vec3(.025,.046,.071);
    return mix(distantWater, textureLod(cityMirror, clamp(uv,0.,1.), lod).rgb, valid);
  }

  // Subpixel waves contribute roughness instead of flickering distant lines.
  float wave(float phase) {
    return cos(phase) * (1. - smoothstep(.55, 2.8, fwidth(phase)));
  }
`;

function streetSurface(material, uniforms, wetness) {
  const lighting = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    lighting(shader, renderer);
    Object.assign(shader.uniforms, uniforms, { wetness: { value: wetness } });
    shader.fragmentShader =
      mirrorSampling +
      'uniform sampler2D wetness;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 p = streetWorld.xz;
        vec2 mask = texture2D(wetness, p / 13.).rg;
        vec2 aisle = abs(mod(p + 12., 24.) - 12.);
        float wheelRut = 1. - smoothstep(.4, 2., min(aisle.x, aisle.y));
        float pool = smoothstep(.45,.63, mask.r * .85 + wheelRut * .17);
        vec2 stoneSlope = texture2D(normalMap, vNormalMapUv).xy * 2. - 1.;
        vec2 slope = stoneSlope * mix(.10,.003,pool);
        // Long, calm pools sit between the individual rounded crowns of stone.
        slope.y += pool * .0035 * wave(p.y * 8. + sin(p.x * 2.) + wetTime * 1.3);
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        vec3 eye = normalize(cameraPosition - streetWorld);
        float fresnel = .035 + .88 * pow(1. - clamp(dot(eye,n),0.,1.), 4.);
        vec3 image = reflected(streetWorld, eye, n, mix(3.6,.65,pool));
        float coat = mix(.11*fresnel, .19+.78*fresnel, pool);
        outgoingLight = mix(outgoingLight * mix(.77,.37,pool), image, coat);
        #include <opaque_fragment>`,
      );
  };
}

function canalSurface(THREE, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader:
      mirrorSampling +
      `
      varying vec3 world;

      float gasGlint(vec2 offset, vec3 eye, vec3 normal) {
        vec2 source = clamp(floor((world.xz-offset)/24.+.5),-2.,2.)*24. + offset;
        vec3 delta = vec3(source.x,3.69,source.y) - world;
        vec3 halfway = normalize(normalize(delta) + eye);
        vec2 miss = (halfway.xz - normal.xz) / vec2(.054,.096);
        float wick = .92 + .055*sin(wetTime*2.3 + dot(source,vec2(.73,.37)));
        return wick * exp(-dot(miss,miss)) / (1. + .025*dot(delta,delta));
      }

      void main() {
        vec2 p = world.xz;
        vec3 eye = normalize(cameraPosition-world);
        // Wind pushes short crests along the canal. Slowly varying phase
        // bends them around one another without bending the entire skyline.
        float wind = sin(p.x*.56 + p.y*.31 - wetTime*.42);
        float crosswind = sin(p.y*.77 - p.x*.84 + wetTime*.59);
        float a = wave(dot(p,vec2(1.3,4.7)) + wind*.82 - wetTime*1.7);
        float b = wave(dot(p,vec2(-2.6,8.8)) + crosswind*1.18 + wetTime*2.35);
        float c = wave(dot(p,vec2(4.4,17.2)) + wind*1.6 - wetTime*3.1);
        float capillary = wave(dot(p,vec2(-7.3,36.4)) + crosswind*2.3 + wind*1.6 + wetTime*4.2);
        vec2 slope = vec2(.008*a-.009*b+.005*c, .020*a+.018*b+.012*c+.007*capillary);
        vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
        float nv = clamp(dot(eye, normal),0.,1.);
        float fresnel = .026 + .96*pow(1.-nv,3.8);
        float roughness = .55 + .7*abs(b);
        vec3 image = reflected(vec3(p.x,0.,p.y), eye, normal, roughness);
        vec3 water = mix(vec3(.004,.016,.026),vec3(.009,.030,.044),.5+.5*wind);
        vec3 color = mix(water, image, .33 + .65*fresnel);
        float glints = gasGlint(vec2(3.97,5.),eye,normal) + gasGlint(vec2(-4.02,-8.3),eye,normal);
        color += vec3(.90,.43,.12)*glints * (.48+.52*abs(c));
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createReflections(THREE, wetness) {
  const mirror = new THREE.PerspectiveCamera();
  const direction = new THREE.Vector3();
  const look = new THREE.Vector3();
  const viewSize = new THREE.Vector2();
  const lastEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastDirection = new THREE.Vector3();
  const uniforms = {
    cityMirror: { value: null },
    mirrorProject: { value: new THREE.Matrix4() },
    wetTime: { value: 0 },
  };
  const reflectiveSurfaces = [];
  let target,
    capturedAt = -Infinity;

  function capture(renderer, scene, camera, time, level = 0) {
    uniforms.wetTime.value = time;
    camera.getWorldDirection(direction);
    renderer.getDrawingBufferSize(viewSize);
    const scale = Math.min([0.8, 0.67, 0.53, 0.4][level], 1600 / Math.max(viewSize.x, viewSize.y));
    const w = Math.max(32, Math.round(viewSize.x * scale));
    const h = Math.max(32, Math.round(viewSize.y * scale));
    const resized = !target || target.width !== w || target.height !== h;
    const moving =
      lastEye.distanceToSquared(camera.position) > 0.0004 || lastDirection.dot(direction) < 0.99998;
    const interval = time - capturedAt;
    if (!resized && interval >= 0 && interval < (moving ? 0.025 : 0.075) * (1 + level * 0.55)) return;
    if (!target) {
      const type = renderer.extensions.has('EXT_color_buffer_float')
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;
      target = new THREE.WebGLRenderTarget(w, h, {
        type,
        depthBuffer: true,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      target.texture.name = 'Moth wet street reflection';
      uniforms.cityMirror.value = target.texture;
    } else if (resized) {
      target.setSize(w, h);
    }
    mirror.copy(camera, false);
    mirror.zoom = camera.zoom / 1.16;
    mirror.updateProjectionMatrix();
    mirror.position.y *= -1;
    look.copy(direction);
    look.y *= -1;
    look.add(mirror.position);
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    mirror.up.y *= -1;
    mirror.lookAt(look);
    mirror.updateMatrixWorld();
    uniforms.mirrorProject.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    const previous = renderer.getRenderTarget();
    for (const surface of reflectiveSurfaces) surface.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(previous);
      for (const surface of reflectiveSurfaces) surface.visible = true;
    }
    capturedAt = time;
    lastEye.copy(camera.position);
    lastDirection.copy(direction);
  }
  return {
    street(material) {
      streetSurface(material, uniforms, wetness);
    },
    canal() {
      return canalSurface(THREE, uniforms);
    },
    surfaces: reflectiveSurfaces,
    capture,
  };
}
