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
        // Peaks of the same cobblestone normal texture interrupt the water
        // at the pool edge, while deeper water keeps a coherent reflection.
        float relief = clamp(dot(stoneSlope, stoneSlope) * 2.4, 0., 1.);
        float fringe = 4. * pool * (1. - pool);
        pool = max(0., pool - fringe * relief * .22);
        vec2 slope = stoneSlope * mix(.10,.003,pool);
        // Long, calm pools sit between the individual rounded crowns of stone.
        slope.y += pool * .0035 * wave(p.y * 8. + sin(p.x * 2.) + wetTime * 1.3);
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        vec3 eye = normalize(cameraPosition - streetWorld);
        float fresnel = .035 + .88 * pow(1. - clamp(dot(eye,n),0.,1.), 4.);
        vec3 image = reflected(streetWorld, eye, n, mix(3.6,.65,pool));
        float coat = mix(.11*fresnel, .19+.78*fresnel, pool);
        float dry = mix(.77,.37,pool);
        outgoingLight = mix(outgoingLight * dry, image, coat);
        #ifdef SCREEN_NOTES
          // The street has its own mirror, so it needs no other reflections.
          litSun *= dry * (1. - coat);
          litAmbient *= dry * (1. - coat);
          litReflectance = 0.;
        #endif
        #include <opaque_fragment>`,
      );
  };
}

// The canal, and with `shore` the open water around a city that wide.
function waterSurface(THREE, uniforms, shore) {
  return new THREE.ShaderMaterial({
    uniforms,
    defines: shore ? { SHORE: shore.toFixed(2) } : {},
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
      uniform vec3 mist;
      uniform vec2 mistRange;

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
        #ifdef SHORE
          if (max(abs(p.x), abs(p.y)) < SHORE) discard;
        #endif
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
        // A low silver line of moonlit moisture carries the eye upriver.
        float distanceVeil = 1. - exp(-length(cameraPosition - world) * .012);
        vec3 color = mix(mix(water, image, .33 + .65*fresnel),
                         vec3(.022, .038, .064), distanceVeil * .32);
        float glints = gasGlint(vec2(3.97,5.),eye,normal) + gasGlint(vec2(-4.02,-8.3),eye,normal);
        color += vec3(.90,.43,.12)*glints * (.48+.52*abs(c));
        color = mix(color, mist, smoothstep(mistRange.x, mistRange.y, length(cameraPosition - world)));
        gl_FragColor = vec4(color,1.);
      }`,
  });
}

// Reflections are already blurred by surface roughness. Spend the samples
// on the view the player steers, not equally on the reflected view.
export function reflectionBudget(width, height, level, moving, mobile) {
  const scale = Math.min([0.72, 0.6, 0.48, 0.36][level], (mobile ? 840 : 1350) / Math.max(1, width, height));
  const interval = (moving ? (mobile ? 1 / 24 : 1 / 36) : 1 / 10) * (1 + level * 0.42);
  // Snap to small blocks to avoid reallocating during tiny viewport changes.
  return { width: Math.max(32, Math.round(width * scale / 16) * 16),
    height: Math.max(32, Math.round(height * scale / 16) * 16), interval };
}

export function createReflections(THREE, wetness) {
  const mirror = new THREE.PerspectiveCamera();
  const direction = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lastEye = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastDirection = new THREE.Vector3();
  const uniforms = {
    cityMirror: { value: null },
    mirrorProject: { value: new THREE.Matrix4() },
    wetTime: { value: 0 },
    // The color of the sky where it meets the sea.
    mist: { value: new THREE.Color(0x4a5a79) },
    mistRange: { value: new THREE.Vector2(10, 72) },
  };
  const reflectiveSurfaces = [];
  let target,
    capturedAt = -Infinity;

  function capture(renderer, scene, camera, view, time, level = 0, mobile = false) {
    uniforms.wetTime.value = time;
    camera.getWorldDirection(direction);
    const moving =
      lastEye.distanceToSquared(camera.position) > 0.0025 || lastDirection.dot(direction) < 0.9998;
    const { width: w, height: h, interval } = reflectionBudget(view.width, view.height, level, moving, mobile);
    const resized = !target || target.width !== w || target.height !== h;
    const sinceCapture = time - capturedAt;
    if (!resized && sinceCapture >= 0 && sinceCapture < interval) return;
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
      return waterSurface(THREE, uniforms);
    },
    bay(shore) {
      return waterSurface(THREE, uniforms, shore);
    },
    air({ near, far }) {
      uniforms.mistRange.value.set(near, far);
    },
    surfaces: reflectiveSurfaces,
    capture,
  };
}
