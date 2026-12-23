// Smooth edges and sharp detail from past frames. Each frame the camera is
// shifted by less than a pixel, so over a few frames every pixel sees a
// little more of what it covers. This step lines up the past with the
// present and mixes the two. When the scene is drawn smaller than the
// screen, the same trick fills in the missing pixels.

import * as THREE from '../vendor/three/three.min.js';
import { lightTarget, screenPass } from './screen-pass.js';

const RESOLVE = `
  varying vec2 vUv;
  uniform sampler2D scene;     // rgb: light, a: smoke, snow and other loose things
  uniform sampler2D motion;
  uniform sampler2D history;
  uniform sampler2D shade;
  uniform vec2 inputSize;
  uniform vec2 outputSize;
  uniform vec2 jitter;         // in input pixels
  uniform float fresh;         // 1: there is no past to use

  #ifdef FEW_TAPS
    #define TAPS 5
    const ivec2 AROUND[5] = ivec2[5](ivec2(0, 0), ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1));
  #else
    #define TAPS 9
    const ivec2 AROUND[9] = ivec2[9](ivec2(0, 0), ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1),
      ivec2(-1, -1), ivec2(1, -1), ivec2(-1, 1), ivec2(1, 1));
  #endif

  // Work with bright light squeezed, so one sparkle can't take over, and
  // with brightness apart from color, where changes are easier to judge.
  vec3 pack(vec3 c) {
    c = max(c, vec3(0.0));
    c /= 1.0 + max(c.r, max(c.g, c.b));
    return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
  }
  vec3 unpack(vec3 c) {
    vec3 rgb = max(vec3(0.0), vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z));
    return rgb / max(1.0 / 512.0, 1.0 - max(rgb.r, max(rgb.g, rgb.b)));
  }

  // A sharp read between pixels, from five smooth reads.
  vec3 past(vec2 uv) {
    vec2 at = uv * outputSize;
    vec2 center = floor(at - 0.5) + 0.5;
    vec2 f = at - center;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 px = 1.0 / outputSize;
    vec2 a = (center - 1.0) * px;
    vec2 b = (center + w2 / w12) * px;
    vec2 c = (center + 2.0) * px;
    vec4 sum = vec4(textureLod(history, vec2(b.x, a.y), 0.0).rgb, 1.0) * w12.x * w0.y;
    sum += vec4(textureLod(history, vec2(a.x, b.y), 0.0).rgb, 1.0) * w0.x * w12.y;
    sum += vec4(textureLod(history, b, 0.0).rgb, 1.0) * w12.x * w12.y;
    sum += vec4(textureLod(history, vec2(c.x, b.y), 0.0).rgb, 1.0) * w3.x * w12.y;
    sum += vec4(textureLod(history, vec2(b.x, c.y), 0.0).rgb, 1.0) * w12.x * w3.y;
    return max(vec3(0.0), sum.rgb / sum.a);
  }

  // How much a surface grew since the last frame, from the movement on both
  // sides of a pixel. Across an outline that says nothing.
  float growth(vec3 here, vec3 before, vec3 after, int axis) {
    if (max(abs(before.z - here.z), abs(after.z - here.z)) > here.z * 0.1) return 0.0;
    return (after[axis] - before[axis]) * inputSize[axis] * 0.5;
  }

  void main() {
    vec2 at = vUv * inputSize;
    ivec2 last = ivec2(inputSize) - 1;
    ivec2 nearest = clamp(ivec2(floor(at + jitter)), ivec2(0), last);
    float enlarge = outputSize.y / inputSize.y;

    #ifdef INLINE_SHADE
      vec2 shading = textureLod(shade, vUv, 0.0).xy;
      float dim = (1.0 - (1.0 - shading.x) * 0.62) * (1.0 - shading.y * 0.42);
    #endif

    vec3 sum = vec3(0.0);
    vec3 wide = vec3(0.0);
    vec3 mean = vec3(0.0);
    vec3 square = vec3(0.0);
    float total = 0.0;
    float wideTotal = 0.0;
    float closest = 1e9;
    vec3 moves[TAPS];
    float loose = 0.0;
    float best = 0.0;
    vec2 moved = vec2(0.0);
    for (int i = 0; i < TAPS; i++) {
      ivec2 texel = clamp(nearest + AROUND[i], ivec2(0), last);
      vec4 light = texelFetch(scene, texel, 0);
      #ifdef INLINE_SHADE
        light.rgb *= dim;
      #endif
      vec3 c = pack(light.rgb);
      vec2 away = vec2(texel) + 0.5 - jitter - at;
      float d = dot(away, away);
      float sharp = exp(-2.3 * d * enlarge * enlarge);
      float broad = exp(-1.8 * d);
      sum += c * sharp;
      total += sharp;
      wide += c * broad;
      wideTotal += broad;
      best = max(best, sharp);
      mean += c;
      square += c * c;
      loose = max(loose, light.a * broad);
      vec3 m = texelFetch(motion, texel, 0).xyz;
      moves[i] = m;
      // Follow the nearest thing around, so its outline moves along too.
      if (m.z < closest) {
        closest = m.z;
        moved = m.xy;
      }
    }
    mean /= float(TAPS);
    vec3 spread = sqrt(max(vec3(0.0), square / float(TAPS) - mean * mean));
    vec3 blurred = wide / max(wideTotal, 1e-4);
    vec3 now = total > 1e-4 ? sum / total : blurred;

    vec2 before = vUv - moved;
    float pixels = length(moved * outputSize);
    float usable = fresh > 0.5 || before.x < 0.0 || before.x > 1.0 || before.y < 0.0 || before.y > 1.0 ? 0.0 : 1.0;
    if (usable < 0.5) {
      gl_FragColor = vec4(unpack(blurred), 1.0);
      return;
    }

    // The past may only differ from the present as much as neighbors do.
    vec3 old = pack(past(before));
    float leeway = mix(1.35, 0.9, clamp(pixels / 24.0, 0.0, 1.0));
    vec3 reach = spread * leeway + 0.0015;
    vec3 offset = old - mean;
    vec3 over = abs(offset) / reach;
    float outside = max(over.x, max(over.y, over.z));
    vec3 kept = outside > 1.0 ? mean + offset / outside : old;

    // Ground rushing closer was smaller a moment ago, so the past holds less
    // detail than the present. Lean on it less the faster that goes.
    float shrunk = 1.0 - clamp(max(growth(moves[0], moves[1], moves[2], 0), growth(moves[0], moves[3], moves[4], 1)), 0.0, 0.5);
    float news = min(0.8, 1.0 - pow(shrunk, 5.0));
    float trust = max(mix(0.12, 0.2, clamp(pixels / 30.0, 0.0, 1.0)), news);
    float amount = trust * best / (0.35 + 0.65 * best);
    amount = max(amount, 0.012);
    // After a big correction the kept color is only a rough guess.
    float wrong = clamp((outside - 1.5) * 0.12, 0.0, 0.25);
    vec3 target = mix(now, blurred, clamp(wrong * 2.0 + loose, 0.0, 1.0));
    amount = max(max(amount, wrong), loose * 0.75);
    // Steady dark-on-bright detail would otherwise flicker.
    float bright = max(kept.x, target.x) + 0.12;
    amount *= mix(1.0, clamp(1.0 - abs(kept.x - target.x) / bright, 0.0, 1.0), 0.5 * (1.0 - loose));
    gl_FragColor = vec4(unpack(mix(kept, target, amount)), 1.0);
  }
`;

function halton(index, base) {
  let result = 0;
  let fraction = 1 / base;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    result += fraction * (i % base);
    fraction /= base;
  }
  return result;
}

// `few` compares with fewer neighbors, for phones. `shade` dims the scene
// on the way through when there was no separate step for it.
export function temporalResolve({ few, motion, shade }) {
  let read = lightTarget();
  let write = lightTarget();
  const inputSize = new THREE.Vector2(1, 1);
  const outputSize = new THREE.Vector2(1, 1);
  const jitter = new THREE.Vector2();
  const defines = {};
  if (few) defines.FEW_TAPS = 1;
  if (shade) defines.INLINE_SHADE = 1;
  const pass = screenPass({
    fragment: RESOLVE,
    inputs: { scene: null, motion, history: null, shade, inputSize, outputSize, jitter, fresh: 1 },
    defines,
  });
  let index = 0;
  let steps = 8;
  let fresh = true;
  return {
    jitter,
    // Frames until every pixel has seen all the shifts.
    get steps() { return steps; },

    setSize(width, height, outWidth, outHeight) {
      inputSize.set(width, height);
      if (outputSize.x !== outWidth || outputSize.y !== outHeight) fresh = true;
      outputSize.set(outWidth, outHeight);
      read.setSize(outWidth, outHeight);
      write.setSize(outWidth, outHeight);
      steps = Math.max(8, Math.ceil(8 * (outWidth * outHeight) / Math.max(1, width * height)));
    },

    nextShift() {
      index = (index % steps) + 1;
      jitter.set(halton(index, 2) - 0.5, halton(index, 3) - 0.5);
      return jitter;
    },

    cut() {
      fresh = true;
    },

    setShade(enabled) {
      if (shade) pass.define('INLINE_SHADE', enabled);
    },

    render(renderer, scene) {
      pass.set({ scene, history: read.texture, fresh: fresh ? 1 : 0 });
      pass.render(renderer, write);
      fresh = false;
      [read, write] = [write, read];
      return read.texture;
    },

    dispose() {
      pass.dispose();
      read.dispose();
      write.dispose();
    },
  };
}
