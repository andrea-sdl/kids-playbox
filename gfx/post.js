// The camera's finishing touches, shared by the 3D games (Blocks, Turbo
// Drive, Skate Star). The scene is drawn into a bright (HDR) picture, then:
//   1. glow (bloom) spreads light from anything brighter than white;
//   2. one last pass works like a lens and a film: light shafts and flares
//      from the sun, a speed blur, color fringes at the edges, sharpening,
//      tone mapping, color grading, a vignette and fine grain.
// Phones get the short version of step 2, so it costs about what plain
// tone mapping did.

import * as THREE from '../vendor/three/three.min.js';

const VERTEX = `
  varying vec2 vUv;
  #if defined(USE_FLARE) && !defined(LOW_COST_LENS)
    uniform sampler2D tDiffuse;
    uniform vec3 sunScreen;
    varying float vFlare;
    float sunLight(vec2 at) {
      vec3 s = texture2D(tDiffuse, clamp(at, 0.0, 1.0)).rgb;
      return max(s.r, max(s.g, s.b));
    }
  #endif
  void main() {
    vUv = uv;
    #if defined(USE_FLARE) && !defined(LOW_COST_LENS)
      // Is the sun in view, or behind a building or a tree? Look at how
      // bright the picture is where the sun should be.
      vFlare = 0.0;
      vec2 at = sunScreen.xy;
      if (sunScreen.z > 0.0 && at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
        float light = sunLight(at) + sunLight(at + vec2(0.004, 0.0)) + sunLight(at - vec2(0.004, 0.0)) + sunLight(at + vec2(0.0, 0.006)) + sunLight(at - vec2(0.0, 0.006));
        float inside = min(min(at.x, 1.0 - at.x), min(at.y, 1.0 - at.y));
        vFlare = smoothstep(1.5, 5.0, light / 5.0) * smoothstep(0.0, 0.06, inside);
      }
    #endif
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = `
  uniform sampler2D tDiffuse;
  uniform vec2 resolution;
  uniform float time;
  uniform float vignette;
  uniform float grain;
  uniform float aberration;
  uniform float saturation;
  uniform float contrast;
  uniform float sharpen;
  uniform float rays;
  uniform float rayFloor;
  uniform float flare;
  uniform float speed;
  uniform vec3 tint;
  uniform vec3 shadowTint;
  uniform vec3 sunScreen;
  uniform vec3 sunColor;
  #ifdef PHONE_GLOW
    uniform sampler2D highlights;
    uniform float glowAmount;
  #endif
  varying vec2 vUv;
  #if defined(USE_FLARE) && !defined(LOW_COST_LENS)
    varying float vFlare;
  #endif

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 scene(vec2 uv) {
    return texture2D(tDiffuse, uv).rgb;
  }

  #if defined(USE_CONTACT_AO) && !defined(LOW_COST_LENS)
    uniform sampler2D sceneDepth;
    uniform mat4 inverseProjection;

    vec3 viewPoint(vec2 uv) {
      float z = texture2D(sceneDepth, uv).x * 2.0 - 1.0;
      // The chase cameras use a perspective frustum. Its inverse has
      // separate X/Y scales and a depth pair, including off-center views.
      vec2 xy = (uv * 2.0 - 1.0) * vec2(inverseProjection[0][0], inverseProjection[1][1]) + inverseProjection[3].xy;
      vec2 zw = inverseProjection[2].zw * z + inverseProjection[3].zw;
      return vec3(xy, zw.x) / zw.y;
    }

    // A local horizon estimate from resolved scene depth. Distances are
    // measured in metres so a far silhouette cannot darken the foreground.
    float contactLight(vec2 uv) {
      vec3 point = viewPoint(uv);
      vec3 plane = cross(dFdx(point), dFdy(point));
      float area = dot(plane, plane);
      if (-point.z > 55.0 || area < 1e-14) return 1.0;
      vec3 normal = plane * inversesqrt(area);
      float radius = 0.65;
      float pixels = clamp(radius * resolution.y / (-2.0 * point.z * inverseProjection[1][1]), 2.0, 48.0);
      float occlusion = 0.0;
      vec2 axis = vec2(0.92, 0.392);
      for (int i = 0; i < 10; i++) {
        vec2 delta = axis * pixels * sqrt((float(i) + 0.5) / 10.0) / resolution;
        vec3 sampleDir = viewPoint(clamp(uv + delta, 0.0, 1.0)) - point;
        float dist = max(length(sampleDir), 0.001);
        float abovePlane = max(0.0, dot(normal, sampleDir) / dist - 0.07);
        occlusion += abovePlane * (1.0 - smoothstep(0.025, radius, dist));
        axis = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * axis;
      }
      return 1.0 - min(0.38, occlusion * 0.16) * (1.0 - smoothstep(32.0, 55.0, -point.z));
    }
  #endif

  float disc(vec2 p, float radius) {
    return smoothstep(radius, radius * 0.25, length(p));
  }

  void main() {
    vec2 center = vUv - 0.5;
    float aspect = resolution.x / resolution.y;
    float edge = dot(center, center);

    #if defined(USE_ABERRATION) && !defined(LOW_COST_LENS)
      // Colors split a little toward the corners, like a real lens.
      vec2 shift = center * edge * aberration;
      vec3 color = vec3(scene(vUv + shift).r, scene(vUv).g, scene(vUv - shift).b);
    #else
      vec3 color = scene(vUv);
    #endif

    #if defined(USE_SPEED) && !defined(LOW_COST_LENS)
      // Going very fast: the edges of the picture streak toward the middle.
      if (speed > 0.001) {
        float amount = speed * smoothstep(0.015, 0.28, edge);
        float jitter = hash(gl_FragCoord.xy + time * 60.0);
        vec3 sum = color;
        for (int i = 1; i <= 6; i++) {
          sum += scene(vUv - center * amount * (float(i) - jitter) / 6.0);
        }
        color = sum / 7.0;
      }
    #endif

    #if defined(USE_SHARPEN) && !defined(LOW_COST_LENS)
      vec2 px = 1.0 / resolution;
      vec3 around = scene(vUv + vec2(px.x, 0.0)) + scene(vUv - vec2(px.x, 0.0)) + scene(vUv + vec2(0.0, px.y)) + scene(vUv - vec2(0.0, px.y));
      color = max(vec3(0.0), color + clamp(color - around * 0.25, -0.2, 0.2) * sharpen);
    #endif

    #if defined(USE_RAYS) && !defined(LOW_COST_LENS)
      // Shafts of light: walk from this pixel toward the sun and add up the
      // bright sky seen on the way. Anything in front of the sky is dark,
      // so it cuts the shafts, like trees and buildings do.
      if (rays > 0.001 && sunScreen.z > 0.0) {
        vec2 toSun = sunScreen.xy - vUv;
        float reach = length(toSun * vec2(aspect, 1.0));
        float fall = 1.0 - smoothstep(0.0, 1.15, reach);
        if (fall > 0.0) {
          vec2 stride = toSun / float(RAY_STEPS);
          vec2 at = vUv + stride * hash(gl_FragCoord.xy - time * 40.0);
          float weight = 1.0;
          vec3 shaft = vec3(0.0);
          for (int i = 0; i < RAY_STEPS; i++) {
            vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
            vec3 light = min(scene(at), vec3(5.0));
            float bright = max(light.r, max(light.g, light.b));
            shaft += light * smoothstep(rayFloor, rayFloor * 2.5, bright) * weight * inside.x * inside.y;
            weight *= 0.92;
            at += stride;
          }
          color += shaft / float(RAY_STEPS) * rays * fall * fall;
        }
      }
    #endif

    #if defined(USE_FLARE) && !defined(LOW_COST_LENS)
      // Looking at the sun: soft ghosts across the picture and a wide streak.
      if (vFlare > 0.001 && flare > 0.001) {
        vec2 p = vec2(center.x * aspect, center.y);
        vec2 s = vec2((sunScreen.x - 0.5) * aspect, sunScreen.y - 0.5);
        vec3 ghosts = vec3(1.0, 0.62, 0.32) * disc(p + s * 0.42, 0.07) * 0.22;
        ghosts += vec3(0.4, 0.8, 1.0) * disc(p + s * 0.95, 0.12) * 0.14;
        ghosts += vec3(0.9, 0.5, 1.0) * disc(p - s * 0.4, 0.035) * 0.3;
        float ring = length(p + s * 1.6);
        ghosts += vec3(0.6, 1.0, 0.7) * smoothstep(0.02, 0.0, abs(ring - 0.24)) * 0.08;
        vec2 away = p - s;
        float streak = exp(-abs(away.y) * 70.0) * exp(-abs(away.x) * 2.4);
        float halo = exp(-length(away) * 5.0);
        color += (ghosts + vec3(0.65, 0.8, 1.0) * streak * 0.7 + vec3(halo * 0.3)) * sunColor * vFlare * flare;
      }
    #endif

    #if defined(USE_CONTACT_AO) && !defined(LOW_COST_LENS)
      color *= contactLight(vUv);
    #endif
    #ifdef PHONE_GLOW
      if (glowAmount > 0.0) {
        color += texture2D(highlights, vUv).rgb * glowAmount;
      }
    #endif
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    // Grading, on the picture as the screen will show it.
    vec3 graded = gl_FragColor.rgb;
    float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    graded = mix(vec3(luma), graded, saturation);
    graded = (graded - 0.5) * contrast + 0.5;
    graded += shadowTint * (1.0 - smoothstep(0.0, 0.55, luma));
    graded *= mix(vec3(1.0), tint, smoothstep(0.25, 1.0, luma));
    graded *= 1.0 - vignette * smoothstep(0.1, 0.62, edge);
    graded += (hash(gl_FragCoord.xy + fract(time) * 311.0) - 0.5) * grain * (1.0 - luma * 0.6);
    gl_FragColor = vec4(clamp(graded, 0.0, 1.0), 1.0);
  }
`;

// The neutral look: games change only what they need (see `look()`).
const DEFAULT_LOOK = {
  bloom: 0.4,
  threshold: 0.95,
  radius: 0.45,
  vignette: 0.32,
  grain: 0.03,
  aberration: 0.012,
  saturation: 1.08,
  contrast: 1.05,
  sharpen: 0.35,
  rays: 0,
  rayFloor: 1.2,
  flare: 0,
  tint: '#ffffff',
  shadowTint: '#000000',
  sunColor: '#ffffff',
};

// One big triangle that covers the screen.
function screenTriangle() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return geometry;
}

// The last pass. It has the few things EffectComposer asks of a pass.
class FinishPass {
  constructor(full, occlusionCamera, phoneGlow, targetOptions) {
    this.enabled = true;
    // The lens writes directly to the screen, so the next frame can
    // reuse the same HDR scene texture and multisample attachments.
    this.needsSwap = false;
    this.clear = false;
    this.renderToScreen = false;
    const defines = {};
    if (full) {
      Object.assign(defines, { USE_ABERRATION: '', USE_SPEED: '', USE_SHARPEN: '', USE_RAYS: '', USE_FLARE: '', RAY_STEPS: 14 });
    }
    if (occlusionCamera) defines.USE_CONTACT_AO = 1;
    if (phoneGlow) defines.PHONE_GLOW = 1;
    this.material = new THREE.ShaderMaterial({
      defines,
      uniforms: {
        tDiffuse: { value: null },
        highlights: { value: null },
        glowAmount: { value: 0 },
        sceneDepth: { value: null },
        inverseProjection: { value: occlusionCamera?.projectionMatrixInverse },
        resolution: { value: new THREE.Vector2(1, 1) },
        time: { value: 0 },
        vignette: { value: 0 },
        grain: { value: 0 },
        aberration: { value: 0 },
        saturation: { value: 1 },
        contrast: { value: 1 },
        sharpen: { value: 0 },
        rays: { value: 0 },
        rayFloor: { value: 1 },
        flare: { value: 0 },
        speed: { value: 0 },
        tint: { value: new THREE.Color(1, 1, 1) },
        shadowTint: { value: new THREE.Color(0, 0, 0) },
        sunScreen: { value: new THREE.Vector3(0.5, 0.5, 0) },
        sunColor: { value: new THREE.Color(1, 1, 1) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(screenTriangle(), this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    if (phoneGlow) {
      // Keep both extraction and the five-tap blur at 1/8 width and height.
      // The Retina finish samples the already blurred result just once.
      const options = { ...targetOptions, depthBuffer: false, samples: 0 };
      this.highlights = new THREE.WebGLRenderTarget(1, 1, options);
      this.blurredGlow = new THREE.WebGLRenderTarget(1, 1, options);
      this.material.uniforms.highlights.value = this.blurredGlow.texture;
      this.extract = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: null },
          stepUV: { value: new THREE.Vector2() },
          threshold: { value: 1 },
        },
        vertexShader: VERTEX,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform vec2 stepUV;
          uniform float threshold;
          varying vec2 vUv;
          vec3 bright(vec2 uv) {
            vec3 c = texture2D(tDiffuse, uv).rgb;
            float peak = max(c.r, max(c.g, c.b));
            return min(c, vec3(8.0)) * smoothstep(threshold, threshold + 0.6, peak);
          }
          void main() {
            vec2 crossStep = vec2(stepUV.x, -stepUV.y);
            gl_FragColor = vec4(0.25 * (bright(vUv + stepUV) + bright(vUv - stepUV)
              + bright(vUv + crossStep) + bright(vUv - crossStep)), 1.0);
          }`,
        depthTest: false, depthWrite: false, toneMapped: false,
      });
      this.blur = new THREE.ShaderMaterial({
        uniforms: {
          source: { value: this.highlights.texture },
          stepUV: { value: new THREE.Vector2() },
        },
        vertexShader: VERTEX,
        fragmentShader: `
          uniform sampler2D source;
          uniform vec2 stepUV;
          varying vec2 vUv;
          void main() {
            vec2 crossStep = vec2(stepUV.x, -stepUV.y);
            vec3 c = texture2D(source, vUv).rgb * 0.5;
            c += 0.125 * (texture2D(source, vUv + stepUV).rgb + texture2D(source, vUv - stepUV).rgb
              + texture2D(source, vUv + crossStep).rgb + texture2D(source, vUv - crossStep).rgb);
            gl_FragColor = vec4(c, 1.0);
          }`,
        depthTest: false, depthWrite: false, toneMapped: false,
      });
    }
  }

  setSize(width, height) {
    this.material.uniforms.resolution.value.set(width, height);
    if (this.highlights) {
      this.highlights.setSize(Math.max(1, Math.ceil(width / 8)), Math.max(1, Math.ceil(height / 8)));
      this.blurredGlow.setSize(this.highlights.width, this.highlights.height);
      this.blur.uniforms.stepUV.value.set(1 / this.highlights.width, 1 / this.highlights.height);
      this.extract.uniforms.stepUV.value.copy(this.blur.uniforms.stepUV.value).multiplyScalar(0.25);
    }
  }

  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    this.material.uniforms.sceneDepth.value = readBuffer.depthTexture;
    if (this.highlights && this.material.uniforms.glowAmount.value > 0) {
      this.extract.uniforms.tDiffuse.value = readBuffer.texture;
      this.mesh.material = this.extract;
      renderer.setRenderTarget(this.highlights);
      renderer.render(this.scene, this.camera);
      this.mesh.material = this.blur;
      renderer.setRenderTarget(this.blurredGlow);
      renderer.render(this.scene, this.camera);
      this.mesh.material = this.material;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.material.dispose();
    this.highlights?.dispose();
    this.blurredGlow?.dispose();
    this.blur?.dispose();
    this.extract?.dispose();
    this.mesh.geometry.dispose();
  }
}

// `full` turns on everything; phones pass false. `msaa` is how many samples
// smooth the edges. Returns the pipeline: call render() each frame.
export function createPipeline(renderer, scene, camera, { full = true, msaa = 4, halfBloom = false, contactAO = false, compactHDR = false, phoneGlow = false } = {}) {
  const options = { type: THREE.HalfFloatType, samples: msaa, resolveDepthBuffer: contactAO };
  // The finish pass reads RGB. Pack highlights into four bytes per pixel
  // on phones that support this render target, including transparent scenery.
  if (compactHDR && !msaa && renderer.extensions.has('EXT_color_buffer_float')) {
    options.format = THREE.RGBFormat;
    options.type = THREE.UnsignedInt101111Type;
  }
  const target = new THREE.WebGLRenderTarget(1, 1, options);
  if (contactAO) target.depthTexture = new THREE.DepthTexture(1, 1);
  const composer = new THREE.EffectComposer(renderer, target);
  composer.addPass(new THREE.RenderPass(scene, camera));
  const bloom = compactHDR ? null : new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.95);
  if (bloom) composer.addPass(bloom);
  const finish = new FinishPass(full, contactAO ? camera : null, phoneGlow, options);
  composer.addPass(finish);
  const uniforms = finish.material.uniforms;

  let width = 1;
  let height = 1;
  let pixelRatio = renderer.getPixelRatio();
  composer.setPixelRatio(pixelRatio);
  const sunDirection = new THREE.Vector3(0, 1, 0);
  const projected = new THREE.Vector3();
  const forward = new THREE.Vector3();
  let current = { ...DEFAULT_LOOK };
  let glowEnabled = true;

  function setBloomEnabled(enabled) {
    glowEnabled = enabled;
    if (bloom) bloom.enabled = enabled;
    if (phoneGlow) uniforms.glowAmount.value = enabled ? current.bloom : 0;
  }

  // Phones blur the glow at half size: it's soft anyway.
  function sizeBloom() {
    if (halfBloom && bloom) {
      bloom.setSize(Math.round((width * pixelRatio) / 2), Math.round((height * pixelRatio) / 2));
    }
  }

  function placeSun() {
    camera.getWorldDirection(forward);
    projected.copy(camera.position).addScaledVector(sunDirection, 1000).project(camera);
    const ahead = forward.dot(sunDirection) > 0.05;
    uniforms.sunScreen.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5, ahead ? 1 : 0);
  }

  return {
    composer,
    full,

    // Changes the look. Missing settings keep the neutral values above.
    look(settings = {}) {
      current = { ...DEFAULT_LOOK, ...settings };
      if (bloom) {
        bloom.strength = current.bloom;
        bloom.threshold = current.threshold;
        bloom.radius = current.radius;
      }
      if (phoneGlow) {
        finish.extract.uniforms.threshold.value = current.threshold;
        setBloomEnabled(glowEnabled);
      }
      ['vignette', 'grain', 'aberration', 'saturation', 'contrast', 'sharpen', 'rays', 'rayFloor', 'flare'].forEach((key) => {
        uniforms[key].value = current[key];
      });
      uniforms.tint.value.set(current.tint);
      uniforms.shadowTint.value.set(current.shadowTint);
      uniforms.sunColor.value.set(current.sunColor);
    },

    // Where the sun is (a direction in the world), for shafts and flares.
    setSun(direction) {
      sunDirection.copy(direction).normalize();
    },

    // 0 to about 0.2: how much the edges streak.
    setSpeed(amount) {
      uniforms.speed.value = amount;
    },

    get bloomOn() {
      return glowEnabled && Boolean(bloom || phoneGlow);
    },

    setBloomEnabled,

    setSamples(samples) {
      for (const buffer of [composer.readBuffer, composer.writeBuffer]) {
        if (buffer.samples === samples) continue;
        buffer.samples = samples;
        buffer.dispose();
      }
    },

    // Keep the course color grade at every level. The short lens variant
    // also skips all the depth taps, ray marching and speed blur.
    setLensDetail(enabled) {
      const defines = finish.material.defines;
      if (Boolean(defines.LOW_COST_LENS) === !enabled) return;
      if (enabled) delete defines.LOW_COST_LENS;
      else defines.LOW_COST_LENS = 1;
      finish.material.needsUpdate = true;
    },

    // For devices that struggle: no more glow.
    dropBloom() {
      setBloomEnabled(false);
    },

    setPixelRatio(ratio) {
      pixelRatio = ratio;
      composer.setPixelRatio(ratio);
      sizeBloom();
    },

    setSize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      composer.setSize(width, height);
      sizeBloom();
    },

    // `time` moves the film grain; pass the same number to keep it still.
    render(time = 0) {
      uniforms.time.value = time;
      if (full) placeSun();
      composer.render();
    },
  };
}
