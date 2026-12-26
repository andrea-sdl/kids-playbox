// The road from a 3D scene to the picture on the screen, shared by the 3D
// games. Each frame:
//   1. the scene is drawn into a bright (HDR) picture, with notes about
//      depth, surfaces and light (see `shading.js`);
//   2. ambient shading, contact shadows and reflections are laid over it;
//   3. past frames smooth the edges and, on dense screens, fill in detail;
//   4. fast things leave streaks and bright things glow;
//   5. a last pass works like a lens and a film: light shafts and flares
//      from the sun, color fringes at the edges, sharpening, tone mapping,
//      color grading, a vignette and fine grain.
// Phones draw fewer pixels in step 1 and skip reflections, streaks and most
// of the lens, so step 3 has to do more of the work.

import * as THREE from '../vendor/three/three.min.js';
import { glow } from './bloom.js';
import { shadingScale } from './frame-quality.js';
import { motionPicture, motionStreaks } from './motion.js';
import { screenLight } from './screen-light.js';
import { screenPass } from './screen-pass.js';
import { installShading, setAir, setShadingFrame } from './shading.js';
import { temporalResolve } from './temporal.js';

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
  uniform vec3 tint;
  uniform vec3 shadowTint;
  uniform vec3 sunScreen;
  uniform vec3 sunColor;
  #ifdef USE_GLOW
    uniform sampler2D glow;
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

    #ifdef USE_SHARPEN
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

    #ifdef USE_GLOW
      color += texture2D(glow, vUv).rgb * glowAmount;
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
  sharpen: 0.55,
  rays: 0,
  rayFloor: 1.2,
  flare: 0,
  tint: '#ffffff',
  shadowTint: '#000000',
  sunColor: '#ffffff',
  // Haze glows toward the sun by this much, and thins out over
  // `hazeHeight` meters; 0 keeps it even.
  haze: 0,
  hazeHeight: 0,
};

// What each step down in quality gives up, dearest first.
const COMPUTER_DETAIL = [
  { shading: true, reflections: true, streaks: true, lens: true, glow: true },
  { shading: true, reflections: false, streaks: true, lens: true, glow: true },
  { shading: true, reflections: false, streaks: false, lens: false, glow: true },
  { shading: false, reflections: false, streaks: false, lens: false, glow: false },
];
const PHONE_DETAIL = [
  { shading: true, lens: true, glow: true },
  { shading: true, lens: true, glow: true },
  { shading: true, lens: false, glow: true },
  { shading: false, lens: false, glow: false },
];

// A jump this long (in meters) or turn this wide (as the cosine of half the
// angle) between two frames is a cut to another shot, not a movement.
const CUT_DISTANCE = 15;
const CUT_TURN = 0.93;

// Short, so the ground stays readable at full speed.
const SHUTTER_SECONDS = 1 / 500;

const LENS_SETTINGS = ['vignette', 'grain', 'aberration', 'saturation', 'contrast', 'sharpen', 'rays', 'rayFloor', 'flare'];

function lensPass(full) {
  const defines = { USE_SHARPEN: 1, USE_GLOW: 1 };
  if (full) Object.assign(defines, { USE_ABERRATION: 1, USE_RAYS: 1, USE_FLARE: 1, RAY_STEPS: 14 });
  const inputs = Object.fromEntries(LENS_SETTINGS.map((key) => [key, 0]));
  return screenPass({
    vertex: VERTEX,
    fragment: FRAGMENT,
    last: true,
    defines,
    inputs: {
      ...inputs,
      tDiffuse: null,
      glow: null,
      glowAmount: 0,
      resolution: new THREE.Vector2(1, 1),
      time: 0,
      tint: new THREE.Color(1, 1, 1),
      shadowTint: new THREE.Color(0, 0, 0),
      sunScreen: new THREE.Vector3(0.5, 0.5, 0),
      sunColor: new THREE.Color(1, 1, 1),
    },
  });
}

function sceneTarget(full) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, count: full ? 3 : 1, samples: 0,
  });
  target.depthTexture = new THREE.DepthTexture(1, 1);
  const [, ...notes] = target.textures;
  for (const note of notes) {
    note.type = THREE.UnsignedByteType;
    note.minFilter = THREE.NearestFilter;
    note.magFilter = THREE.NearestFilter;
  }
  return target;
}

// `full` turns on everything; phones pass false. Call this before the first
// material is compiled. `unit` is the size of a meter in the scene, and
// `streaks: false` keeps moving things sharp. Returns the pipeline: call
// render() each frame.
export function createPipeline(renderer, scene, camera, { full = true, unit = 1, streaks = true } = {}) {
  installShading({ notes: full });
  const target = sceneTarget(full);
  const motion = motionPicture(scene, camera);
  const light = screenLight({ notes: full, radius: 0.85 * unit, reach: 0.4 * unit, mirrorReach: 45 * unit });
  const temporal = temporalResolve({ few: !full, motion: motion.texture, shade: full ? null : light.shade });
  const smear = full && streaks ? motionStreaks(motion.texture) : null;
  const bloom = full ? glow({ sizes: 6, shrink: 2 }) : glow({ sizes: 5, shrink: 4 });
  const lens = lensPass(full);
  const { uniforms } = lens;
  uniforms.glow.value = bloom.texture;
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  let width = 1;
  let height = 1;
  let pixelRatio = renderer.getPixelRatio();
  let current = { ...DEFAULT_LOOK };
  let level = 0;
  let detail = full ? COMPUTER_DETAIL[0] : PHONE_DETAIL[0];
  let rush = 0;
  let frame = 0;
  let drawnAt = 0;
  const sunDirection = new THREE.Vector3(0, 1, 0);
  const shadowDirection = new THREE.Vector3(0, 1, 0);
  const projected = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const steady = new THREE.Matrix4();
  const shift = new THREE.Vector2();
  const backdrop = new THREE.Color();
  const wasAt = new THREE.Vector3();
  const isAt = new THREE.Vector3();
  const wasTurned = new THREE.Quaternion();
  const isTurned = new THREE.Quaternion();

  function resize() {
    const outWidth = Math.max(1, Math.floor(width * pixelRatio));
    const outHeight = Math.max(1, Math.floor(height * pixelRatio));
    const scale = shadingScale(!full, pixelRatio, outWidth * outHeight, level);
    const inWidth = Math.max(1, Math.round(outWidth * scale));
    const inHeight = Math.max(1, Math.round(outHeight * scale));
    target.setSize(inWidth, inHeight);
    motion.setSize(inWidth, inHeight);
    light.setSize(inWidth, inHeight);
    temporal.setSize(inWidth, inHeight, outWidth, outHeight);
    smear?.setSize(outWidth, outHeight);
    bloom.setSize(outWidth, outHeight);
    uniforms.resolution.value.set(outWidth, outHeight);
  }

  function placeSun() {
    camera.getWorldDirection(forward);
    projected.copy(camera.position).addScaledVector(sunDirection, 1000).project(camera);
    const ahead = forward.dot(sunDirection) > 0.05;
    uniforms.sunScreen.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5, ahead ? 1 : 0);
  }

  function placeAir() {
    setAir({
      sun: sunDirection,
      glow: uniforms.sunColor.value,
      strength: current.haze,
      height: current.hazeHeight,
    });
  }

  function cut() {
    motion.cut();
    temporal.cut();
  }

  function noticeCuts() {
    camera.updateMatrixWorld();
    camera.matrixWorld.decompose(isAt, isTurned, projected);
    const jumped = isAt.distanceTo(wasAt) > CUT_DISTANCE * unit || Math.abs(isTurned.dot(wasTurned)) < CUT_TURN;
    if (jumped) cut();
    wasAt.copy(isAt);
    wasTurned.copy(isTurned);
  }

  // A clear would paint the backdrop over the notes too, so each picture
  // gets its own.
  function clearTarget() {
    const gl = renderer.getContext();
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    renderer.clear(false, true, false);
    const flat = scene.background?.isColor ? scene.background : null;
    if (flat) backdrop.copy(flat).multiplyScalar(scene.backgroundIntensity);
    else backdrop.set(0, 0, 0);
    renderer.state.buffers.color.setMask(true);
    gl.clearBufferfv(gl.COLOR, 0, [backdrop.r, backdrop.g, backdrop.b, full ? 1 : 0]);
    if (!full) return;
    gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.5, 1, 0]);
    gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 1]);
  }

  // Draws the scene with the camera shifted by part of a pixel. The shift
  // stays on until the steps that read depth are done.
  function drawScene() {
    const jitter = temporal.nextShift();
    shift.set(jitter.x / target.width, jitter.y / target.height);
    steady.copy(camera.projectionMatrix);
    camera.projectionMatrix.elements[8] -= shift.x * 2;
    camera.projectionMatrix.elements[9] -= shift.y * 2;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    setShadingFrame(Math.log2(target.width / uniforms.resolution.value.x) - 0.35, (frame % 64) * 5.588238);
    clearTarget();
    const { background } = scene;
    if (background?.isColor) scene.background = null;
    renderer.render(scene, camera);
    scene.background = background;
  }

  function steadyCamera() {
    camera.projectionMatrix.copy(steady);
    camera.projectionMatrixInverse.copy(steady).invert();
  }

  // How long the shutter is open, in frames. It stays the same length of
  // time at any frame rate.
  function exposure() {
    const now = performance.now();
    const seconds = Math.min(0.1, Math.max(1 / 240, (now - drawnAt) / 1000));
    drawnAt = now;
    return SHUTTER_SECONDS * (1 + rush * 10) / seconds;
  }

  function compose() {
    motion.render(renderer, target, steady, shift);
    light.setSun(shadowDirection, camera);
    light.renderShade(renderer, target, camera.projectionMatrix, frame);
    let picture = target.texture;
    if (full) picture = light.renderCombined(renderer, target, frame);
    steadyCamera();
    picture = temporal.render(renderer, picture);
    const open = exposure();
    if (smear && detail.streaks && !calm?.matches) picture = smear.render(renderer, picture, open, frame);
    if (detail.glow && current.bloom > 0) bloom.render(renderer, picture);
    uniforms.tDiffuse.value = picture;
    lens.render(renderer, null);
  }

  resize();

  return {
    // The scene is drawn into this one; compile materials against it.
    target,

    // How many frames a still scene needs to reach its final quality.
    get settleFrames() { return temporal.steps * 2; },

    // Changes the look. Missing settings keep the neutral values above.
    look(settings = {}) {
      current = { ...DEFAULT_LOOK, ...settings };
      bloom.look(current.threshold, current.radius);
      uniforms.glowAmount.value = detail.glow ? current.bloom : 0;
      LENS_SETTINGS.forEach((key) => {
        uniforms[key].value = current[key];
      });
      uniforms.tint.value.set(current.tint);
      uniforms.shadowTint.value.set(current.shadowTint);
      uniforms.sunColor.value.set(current.sunColor);
      placeAir();
    },

    // Where the sun is (a direction in the world), for haze, shafts and
    // flares. Pass `light` too when shadows fall from another direction
    // than the sun in the picture.
    setSun(direction, light = direction) {
      sunDirection.copy(direction).normalize();
      shadowDirection.copy(light).normalize();
      placeAir();
    },

    // 0 to 1: how much longer the streaks of a fast ride get.
    setSpeed(amount) {
      rush = amount;
    },

    // Things that move by themselves leave their own streaks and stay
    // sharp from frame to frame. Anything else counts as standing still.
    track: motion.track,
    forget: motion.forget,

    // Say so when the camera jumps to another place.
    cut,

    // 0 is the best quality. The color grade stays the same at every level.
    setDetail(nextLevel) {
      if (nextLevel === level) return;
      level = nextLevel;
      const levels = full ? COMPUTER_DETAIL : PHONE_DETAIL;
      detail = levels[Math.min(level, levels.length - 1)];
      light.shading = detail.shading;
      light.reflections = Boolean(detail.reflections);
      temporal.setShade(detail.shading);
      lens.define('LOW_COST_LENS', !detail.lens);
      uniforms.glowAmount.value = detail.glow ? current.bloom : 0;
      resize();
    },

    get detail() { return detail; },

    setPixelRatio(ratio) {
      if (ratio === pixelRatio) return;
      pixelRatio = ratio;
      resize();
    },

    setSize(nextWidth, nextHeight) {
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      resize();
    },

    // `time` moves the film grain; pass the same number to keep it still.
    render(time = 0) {
      const { autoClear } = renderer;
      frame += 1;
      uniforms.time.value = time;
      noticeCuts();
      if (full) placeSun();
      renderer.autoClear = false;
      drawScene();
      compose();
      renderer.setRenderTarget(null);
      renderer.autoClear = autoClear;
    },

    dispose() {
      [target, motion, light, temporal, smear, bloom, lens].forEach((part) => part?.dispose());
    },
  };
}
