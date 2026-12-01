// A small, periodic lightmap carries canopy and building shadows beyond the
// live shadow camera. Both the track and the hillside sample the same map.
import * as THREE from '../../vendor/three/three.min.js';
import { LAP } from './world.js';

const WIDTH = 288;

// Interpolate four depth comparisons on the road and hillside. The stock
// BasicShadowMap uses a single nearest texel, which makes the outline crawl.
const FILTERED_SUN = `#include <shadowmap_pars_fragment>
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
    float groundSun(sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord) {
      vec2 blend = fract(coord.xy / coord.w * size - 0.5);
      vec2 stepUV = coord.w / size;
      coord.xy -= blend * stepUV;
      vec4 dx = vec4(stepUV.x, 0., 0., 0.);
      vec4 dy = vec4(0., stepUV.y, 0., 0.);
      float a = getShadow(map, size, intensity, bias, radius, coord);
      float b = getShadow(map, size, intensity, bias, radius, coord + dx);
      float c = getShadow(map, size, intensity, bias, radius, coord + dy);
      float d = getShadow(map, size, intensity, bias, radius, coord + dx + dy);
      return mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y);
    }
    #define getShadow groundSun
  #endif`;

export function groundShadows(sun) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / WIDTH, canvas.height / LAP);
  ctx.translate(WIDTH / 2, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.wrapT = THREE.RepeatWrapping;
  const angle = Math.atan2(-sun.z, -sun.x);
  const cast = Math.min(3, Math.hypot(sun.x, sun.z) / sun.y);

  function footprint(x, z, length, radius, rotation, strength) {
    for (const lap of [-1, 0, 1]) {
      const y = z + lap * LAP;
      if (y < -length || y > LAP + length) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.scale(length, radius);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, `rgba(0,0,0,${strength})`);
      gradient.addColorStop(0.68, `rgba(0,0,0,${strength * 0.88})`);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }

  return {
    map,
    tree({ x, z, tall, turn }, radius) {
      const distance = tall * cast * 0.61;
      const cx = x + Math.cos(angle) * distance, cz = z + Math.sin(angle) * distance;
      footprint(x, z, radius * 0.88, radius * 0.82, turn, 0.28);
      for (let branch = 0; branch < 5; branch += 1) {
        const growth = turn + branch * 2.4;
        footprint(cx + Math.cos(growth) * radius * 0.52, cz + Math.sin(growth) * radius * 0.52,
          radius * (0.8 + cast * 0.30), radius * 0.7, angle, 0.46);
      }
    },
    building(x, z, height, radius) {
      const distance = height * cast * 0.5;
      footprint(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance,
        radius + distance, radius, angle, 0.79);
    },
    apply(shader) {
      shader.uniforms.groundShade = { value: map };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vShadeUv;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vShadeUv = vec2(position.x / ${WIDTH.toFixed(1)} + .5, position.z / ${LAP.toFixed(1)});`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vShadeUv;\nuniform sampler2D groundShade;')
        .replace('#include <shadowmap_pars_fragment>', FILTERED_SUN)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float shade = texture2D(groundShade, vShadeUv).r;
          reflectedLight.directDiffuse *= mix(1., shade, smoothstep(19., 37., length(vViewPosition)));
          reflectedLight.indirectDiffuse *= mix(.78, 1., shade);`);
    },
  };
}
