// Glow around bright things. The picture is halved again and again, then
// added back up from the smallest size, so the glow is wide, smooth and
// steady. It costs less than one full-size blur.

import * as THREE from '../vendor/three/three.min.js';
import { lightTarget, screenPass } from './screen-pass.js';

const FIRST = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 px;
  uniform float threshold;
  // Weigh by brightness, or a single glittering pixel would pulse.
  vec4 bright(vec2 at) {
    vec3 c = min(textureLod(source, at, 0.0).rgb, vec3(40.0));
    float peak = max(c.r, max(c.g, c.b));
    c *= smoothstep(threshold * 0.8, threshold * 1.6, peak);
    return vec4(c, 1.0) / (1.0 + peak);
  }
  void main() {
    vec4 sum = bright(vUv + px * vec2(-SPREAD, -SPREAD)) + bright(vUv + px * vec2(SPREAD, -SPREAD))
      + bright(vUv + px * vec2(-SPREAD, SPREAD)) + bright(vUv + px * vec2(SPREAD, SPREAD));
    gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
  }
`;

const DOWN = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 px;
  vec3 at(float x, float y) { return textureLod(source, vUv + px * vec2(x, y), 0.0).rgb; }
  void main() {
    vec3 sum = at(0.0, 0.0) * 0.125;
    sum += (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.125;
    sum += (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0)) * 0.0625;
    sum += (at(-2.0, -2.0) + at(2.0, -2.0) + at(-2.0, 2.0) + at(2.0, 2.0)) * 0.03125;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const UP = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform sampler2D same;
  uniform vec2 px;
  uniform float width;
  vec3 at(float x, float y) { return textureLod(source, vUv + px * vec2(x, y), 0.0).rgb; }
  void main() {
    vec3 sum = at(0.0, 0.0) * 0.25;
    sum += (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 0.125;
    sum += (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.0625;
    gl_FragColor = vec4(mix(textureLod(same, vUv, 0.0).rgb, sum, width), 1.0);
  }
`;

// `shrink` is how much smaller the largest glow picture is than the screen.
export function glow({ sizes, shrink }) {
  const down = Array.from({ length: sizes }, () => lightTarget({ compact: true }));
  const up = Array.from({ length: sizes - 1 }, () => lightTarget({ compact: true }));
  const px = new THREE.Vector2();
  const first = screenPass({
    fragment: FIRST, inputs: { source: null, px, threshold: 1 }, defines: { SPREAD: (shrink / 4).toFixed(1) },
  });
  const smaller = screenPass({ fragment: DOWN, inputs: { source: null, px } });
  const larger = screenPass({ fragment: UP, inputs: { source: null, same: null, px, width: 0.6 } });
  const full = new THREE.Vector2(1, 1);
  return {
    texture: up[0].texture,

    look(threshold, radius) {
      first.set({ threshold });
      larger.set({ width: 0.42 + radius * 0.5 });
    },

    setSize(width, height) {
      full.set(width, height);
      down.forEach((target, i) => {
        const scale = shrink * 2 ** i;
        target.setSize(Math.max(1, Math.round(width / scale)), Math.max(1, Math.round(height / scale)));
        up[i]?.setSize(target.width, target.height);
      });
    },

    render(renderer, source) {
      px.set(1 / full.x, 1 / full.y);
      first.set({ source });
      first.render(renderer, down[0]);
      for (let i = 1; i < sizes; i++) {
        px.set(1 / down[i - 1].width, 1 / down[i - 1].height);
        smaller.set({ source: down[i - 1].texture });
        smaller.render(renderer, down[i]);
      }
      let below = down[sizes - 1];
      for (let i = sizes - 2; i >= 0; i--) {
        px.set(1 / below.width, 1 / below.height);
        larger.set({ source: below.texture, same: down[i].texture });
        larger.render(renderer, up[i]);
        below = up[i];
      }
    },

    dispose() {
      [first, smaller, larger, ...down, ...up].forEach((part) => part.dispose());
    },
  };
}
