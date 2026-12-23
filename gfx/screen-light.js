// Light that depends on what else is in the picture. Shadow maps and light
// probes miss the small things: the dark line where a tire meets the road,
// the crease under a bench, the car mirrored in a puddle. These steps find
// them from the depth and surface notes that `shading.js` left behind.
//   - ambient shading: how much open sky each spot can see;
//   - contact shadows: a short walk toward the sun, looking for blockers;
//   - reflections: a longer walk along the mirror direction.
// All three work at half size, then get laid over the scene in one go.

import * as THREE from '../vendor/three/three.min.js';
import { lightTarget, NOISE, screenPass, VIEW_POSITION } from './screen-pass.js';

const UNPACK_NORMAL = `
  vec3 unpackNormal(vec2 folded) {
    vec2 p = folded * 2.0 - 1.0;
    vec3 n = vec3(p, 1.0 - abs(p.x) - abs(p.y));
    float under = max(-n.z, 0.0);
    n.xy += vec2(n.x >= 0.0 ? -under : under, n.y >= 0.0 ? -under : under);
    return normalize(n);
  }
`;

const SHADE = `
  ${VIEW_POSITION}
  ${NOISE}
  ${UNPACK_NORMAL}
  varying vec2 vUv;
  uniform sampler2D surface;
  uniform vec2 size;       // of the target, in pixels
  uniform vec3 sun;        // toward the sun, as the camera sees it
  uniform float radius;    // how far ambient shading looks, in meters
  uniform float reach;     // how far contact shadows look, in meters

  #define PI 3.14159265

  #ifdef SURFACE_NOTES
    vec3 normalAt(vec3 point) {
      return unpackNormal(textureLod(surface, vUv, 0.0).rg);
    }
  #else
    // Without notes, lean on the neighbors that lie on the same surface.
    vec3 normalAt(vec3 point) {
      vec2 px = 1.0 / vec2(textureSize(sceneDepth, 0));
      vec3 right = viewAt(vUv + vec2(px.x, 0.0)) - point;
      vec3 left = point - viewAt(vUv - vec2(px.x, 0.0));
      vec3 up = viewAt(vUv + vec2(0.0, px.y)) - point;
      vec3 down = point - viewAt(vUv - vec2(0.0, px.y));
      vec3 across = abs(right.z) < abs(left.z) ? right : left;
      vec3 along = abs(up.z) < abs(down.z) ? up : down;
      vec3 n = cross(across, along);
      return n / max(length(n), 1e-9);
    }
  #endif

  // For a few directions, find how high the surroundings rise on both sides.
  // What stays open between the two horizons lets ambient light in. Each
  // direction is compared with what it would see in the open: at a flat angle
  // that differs a lot, and bare ground must not shade itself.
  float openSky(vec3 point, vec3 normal, float grain) {
    vec3 toEye = normalize(-point);
    float pixels = min(radius * projection[1][1] * 0.5 * size.y / -point.z, size.y * 0.16);
    if (pixels < 1.5) return 1.0;
    float open = 0.0;
    float most = 0.0;
    float start = fract(grain * 7.13 + 0.37);
    for (int slice = 0; slice < SLICES; slice++) {
      float angle = (float(slice) + grain) * PI / float(SLICES);
      vec2 heading = vec2(cos(angle), sin(angle));
      vec3 along = vec3(heading, 0.0);
      vec3 flat_ = along - dot(along, toEye) * toEye;
      vec3 axis = normalize(cross(flat_, toEye));
      vec3 lean = normal - axis * dot(normal, axis);
      float leanLength = max(length(lean), 1e-4);
      float cosLean = clamp(dot(lean, toEye) / leanLength, 0.0, 1.0);
      float tilt = sign(dot(flat_, lean)) * acos(cosLean);
      float sinTilt = sin(tilt);
      most += leanLength * (cosLean + tilt * sinTilt);
      for (int side = 0; side < 2; side++) {
        float way = side == 0 ? -1.0 : 1.0;
        float lowest = cos(tilt + way * PI * 0.5);
        float horizon = lowest;
        for (int i = 0; i < STEPS; i++) {
          float far = (float(i) + start) / float(STEPS);
          vec2 at = vUv + heading * way * (1.0 + pixels * far * far) / size;
          vec3 toward = viewAt(at) - point;
          float dist = max(length(toward), 1e-4);
          float fade = clamp(1.0 - dist * dist / (radius * radius), 0.0, 1.0);
          float rise = mix(lowest, dot(toward, toEye) / dist, fade);
          // A thin leaf or pole blocks less than a wall would.
          horizon = rise > horizon ? mix(horizon, rise, 0.8) : mix(horizon, rise, 0.18);
        }
        float edge = way * acos(clamp(horizon, -1.0, 1.0));
        edge = tilt + clamp(edge - tilt, -PI * 0.5, PI * 0.5);
        open += leanLength * (cosLean + 2.0 * edge * sinTilt - cos(2.0 * edge - tilt)) * 0.25;
      }
    }
    return clamp(open / max(most, 1e-4), 0.0, 1.0);
  }

  float contactShadow(vec3 point, vec3 normal, float grain) {
    float facing = dot(normal, sun);
    if (facing < 0.02) return 0.0;
    float dist = -point.z;
    // Farther away a pixel covers more ground, so walk farther.
    float far = reach * clamp(dist * 0.12, 0.6, 3.0);
    // Clear the ground by more than the height one pixel covers.
    float pixel = 2.0 * dist / (projection[1][1] * float(textureSize(sceneDepth, 0).y));
    vec3 from = point + normal * (0.004 + max(dist * 0.0016, pixel));
    for (int i = 0; i < SHADOW_STEPS; i++) {
      float along = (float(i) + grain) / float(SHADOW_STEPS);
      vec3 at = from + sun * far * along * along;
      if (at.z > -0.05) return 0.0;
      vec4 clip = projection * vec4(at, 1.0);
      vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
      float behind = -at.z - distanceOf(textureLod(sceneDepth, uv, 0.0).r);
      if (behind > 0.004 + dist * 0.001 && behind < far * 0.7) {
        return smoothstep(0.02, 0.2, facing) * (1.0 - along * along);
      }
    }
    return 0.0;
  }

  void main() {
    vec2 middle = pixelMiddle(vUv);
    float depth = textureLod(sceneDepth, middle, 0.0).r;
    float dist = distanceOf(depth);
    float fade = 1.0 - smoothstep(radius * 60.0, radius * 110.0, dist);
    if (depth >= 1.0 || fade <= 0.0) {
      gl_FragColor = vec4(1.0, 0.0, min(dist, 60000.0), 1.0);
      return;
    }
    vec3 point = viewFrom(middle, dist);
    vec3 normal = normalAt(point);
    float grain = noise(gl_FragCoord.xy);
    float open = openSky(point + normal * dist * 0.001, normal, grain);
    float shadow = contactShadow(point, normal, fract(grain + 0.5));
    gl_FragColor = vec4(mix(1.0, open, fade), shadow * fade, dist, 1.0);
  }
`;

// Average neighbors at the same distance, to calm the noise.
const SMOOTH = `
  varying vec2 vUv;
  uniform sampler2D source;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    ivec2 last = textureSize(source, 0) - 1;
    vec4 middle = texelFetch(source, at, 0);
    vec2 sum = middle.xy;
    float total = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        vec4 near = texelFetch(source, clamp(at + ivec2(x, y), ivec2(0), last), 0);
        float same = max(0.0, 1.0 - abs(near.z - middle.z) / (middle.z * 0.03 + 0.02));
        sum += near.xy * same;
        total += same;
      }
    }
    gl_FragColor = vec4(sum / total, middle.z, 1.0);
  }
`;

const REFLECT = `
  ${VIEW_POSITION}
  ${NOISE}
  ${UNPACK_NORMAL}
  varying vec2 vUv;
  uniform sampler2D surface;
  uniform sampler2D light;
  uniform sampler2D scene;
  uniform vec2 size;
  uniform float reach;

  void main() {
    gl_FragColor = vec4(0.0);
    float depth = textureLod(sceneDepth, vUv, 0.0).r;
    float mirror = textureLod(light, vUv, 0.0).b;
    vec4 note = textureLod(surface, vUv, 0.0);
    float gloss = 1.0 - smoothstep(0.32, 0.6, note.b);
    if (depth >= 1.0 || mirror < 0.12 || gloss <= 0.0) return;

    vec3 point = viewFrom(vUv, distanceOf(depth));
    vec3 normal = unpackNormal(note.rg);
    vec3 ray = normalize(point);
    // Rough surfaces scatter the mirror direction. Nearby pixels and later
    // frames each try another one.
    float turn = noise(gl_FragCoord.xy) * 6.2831853;
    float spread = note.b * note.b * sqrt(noise(gl_FragCoord.yx + 41.0)) * 0.7;
    vec3 side = normalize(cross(abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), normal));
    vec3 facet = normalize(normal + spread * (side * cos(turn) + cross(normal, side) * sin(turn)));
    vec3 bounce = reflect(ray, facet);
    if (dot(bounce, normal) < 0.01) return;
    // A ray back to the camera would need the far side of things.
    float away = 1.0 - smoothstep(0.35, 0.75, bounce.z);
    if (away <= 0.0) return;

    float jitter = noise(gl_FragCoord.xy + 17.0);
    vec3 from = point + normal * (0.01 - point.z * 0.002);
    float far = min(reach, bounce.z > 0.0 ? 0.9 * -from.z / bounce.z : reach);
    float before = 0.0;
    float hit = -1.0;
    for (int i = 0; i < RAY_STEPS; i++) {
      float t = (float(i) + jitter) / float(RAY_STEPS);
      float along = far * t * t;
      vec3 at = from + bounce * along;
      vec4 clip = projection * vec4(at, 1.0);
      vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float behind = -at.z - distanceOf(textureLod(sceneDepth, uv, 0.0).r);
      float stride = along - before;
      if (behind > 0.0 && behind < stride * 1.2 + 0.15 - at.z * 0.01) {
        hit = along;
        break;
      }
      before = along;
    }
    if (hit < 0.0) return;
    for (int i = 0; i < 5; i++) {
      float middle = (before + hit) * 0.5;
      vec3 at = from + bounce * middle;
      vec4 clip = projection * vec4(at, 1.0);
      float behind = -at.z - distanceOf(textureLod(sceneDepth, clip.xy / clip.w * 0.5 + 0.5, 0.0).r);
      if (behind > 0.0) hit = middle;
      else before = middle;
    }
    vec4 clip = projection * vec4(from + bounce * hit, 1.0);
    vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
    if (textureLod(sceneDepth, uv, 0.0).r >= 1.0) return;
    vec2 border = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv);
    float seen = border.x * border.y * away * gloss * (1.0 - smoothstep(0.7, 1.0, hit / reach));
    vec3 color = min(textureLod(scene, uv, 0.0).rgb, vec3(24.0));
    gl_FragColor = vec4(color * seen, seen);
  }
`;

const COMBINE = `
  ${VIEW_POSITION}
  varying vec2 vUv;
  uniform sampler2D scene;
  uniform sampler2D surface;
  uniform sampler2D light;
  uniform sampler2D shade;
  uniform sampler2D reflection;
  uniform float ambientDepth;
  uniform float contactDepth;

  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    vec4 color = texelFetch(scene, at, 0);
    vec4 note = texelFetch(surface, at, 0);
    float depth = texelFetch(sceneDepth, at, 0).r;
    vec3 result = color.rgb;
    if (depth < 1.0) {
      vec4 shares = texelFetch(light, at, 0);
      float dist = distanceOf(depth);
      #ifdef USE_SHADE
        // The shading is half size. Favor the samples at this distance, so
        // the dark edge of a near thing never leaks onto a far one.
        vec2 halfSize = vec2(textureSize(shade, 0));
        vec2 corner = vUv * halfSize - 0.5;
        ivec2 base = ivec2(floor(corner));
        vec2 mixAt = fract(corner);
        vec2 sum = vec2(0.0);
        float total = 0.0;
        for (int i = 0; i < 4; i++) {
          ivec2 step_ = ivec2(i & 1, i >> 1);
          vec4 s = texelFetch(shade, clamp(base + step_, ivec2(0), ivec2(halfSize) - 1), 0);
          vec2 w = mix(1.0 - mixAt, mixAt, vec2(step_));
          float weight = (w.x * w.y + 0.02) / (0.02 + abs(s.z - dist) / dist);
          sum += s.xy * weight;
          total += weight;
        }
        vec2 found = sum / total;
        // Glows and smoke in front of a surface are not shaded with it.
        float bare = 1.0 - min(1.0, note.a * 2.0);
        // Light that bounces around in a corner fills in part of the dark.
        float open = max(found.x, ((found.x * 0.484 - 1.276) * found.x + 1.792) * found.x);
        float ambient = 1.0 - shares.g * (1.0 - open) * ambientDepth * bare;
        float direct = 1.0 - shares.r * found.y * contactDepth * bare;
        result *= max(0.0, ambient + direct - 1.0);
      #endif
      #ifdef USE_REFLECTION
        float mirror = shares.b * shares.b;
        if (mirror > 0.012) {
          float soft = 0.6 + note.b * 5.0;
          vec2 px = soft / vec2(textureSize(reflection, 0));
          vec4 seen = 0.25 * (texture(reflection, vUv + px * vec2(0.35, 0.9)) + texture(reflection, vUv + px * vec2(-0.9, 0.35))
            + texture(reflection, vUv + px * vec2(-0.35, -0.9)) + texture(reflection, vUv + px * vec2(0.9, -0.35)));
          // What the ray found replaces the light probe's guess.
          float guess = 1.0 - color.a;
          result = max(vec3(0.0), result - color.rgb * guess * seen.a) + seen.rgb * mirror;
        }
      #endif
    }
    gl_FragColor = vec4(result, smoothstep(0.5, 1.0, note.a));
  }
`;

// `notes` says the scene target also holds surface and light notes.
// Phones have none: they get coarser shading and no reflections.
export function screenLight({ notes, radius, reach, mirrorReach }) {
  const size = new THREE.Vector2(1, 1);
  const sun = new THREE.Vector3(0, 1, 0);
  const projection = new THREE.Matrix4();
  const shaded = lightTarget({ smooth: false });
  const smoothed = lightTarget({ smooth: true });
  const shade = screenPass({
    fragment: SHADE,
    inputs: { sceneDepth: null, projection, frame: 0, surface: null, size, sun, radius, reach },
    defines: notes ? { SURFACE_NOTES: 1, SLICES: 2, STEPS: 4, SHADOW_STEPS: 12 } : { SLICES: 1, STEPS: 3, SHADOW_STEPS: 7 },
  });
  const smooth = screenPass({ fragment: SMOOTH, inputs: { source: shaded.texture } });
  const mirrored = notes ? lightTarget() : null;
  const reflect = notes && screenPass({
    fragment: REFLECT,
    inputs: { sceneDepth: null, projection, frame: 0, surface: null, light: null, scene: null, size, reach: mirrorReach },
    defines: { RAY_STEPS: 26 },
  });
  const combined = notes ? lightTarget({ smooth: false }) : null;
  const combine = notes && screenPass({
    fragment: COMBINE,
    inputs: {
      sceneDepth: null, projection, scene: null, surface: null, light: null,
      shade: smoothed.texture, reflection: mirrored.texture, ambientDepth: 1, contactDepth: 0.85,
    },
    defines: { USE_SHADE: 1, USE_REFLECTION: 1 },
  });
  const everything = [shade, smooth, reflect, combine, shaded, smoothed, mirrored, combined].filter(Boolean);

  return {
    shade: smoothed.texture,
    shading: true,
    reflections: notes,

    setSize(width, height) {
      size.set(Math.max(1, Math.ceil(width / 2)), Math.max(1, Math.ceil(height / 2)));
      for (const target of [shaded, smoothed, mirrored]) target?.setSize(size.x, size.y);
      combined?.setSize(width, height);
    },

    setSun(direction, camera) {
      sun.copy(direction).transformDirection(camera.matrixWorldInverse);
    },

    // Works out half-size shading. `target` is the scene.
    renderShade(renderer, target, drawnWith, frame) {
      projection.copy(drawnWith);
      if (!this.shading) return;
      shade.set({ sceneDepth: target.depthTexture, frame });
      if (notes) shade.set({ surface: target.textures[1] });
      shade.render(renderer, shaded);
      smooth.render(renderer, smoothed);
    },

    // Lays shading and reflections over the scene.
    renderCombined(renderer, target, frame) {
      const [scene, surface, light] = target.textures;
      const sceneDepth = target.depthTexture;
      if (this.reflections) {
        reflect.set({ sceneDepth, scene, surface, light, frame });
        reflect.render(renderer, mirrored);
      }
      combine.define('USE_SHADE', this.shading);
      combine.define('USE_REFLECTION', this.reflections);
      combine.set({ sceneDepth, scene, surface, light });
      combine.render(renderer, combined);
      return combined.texture;
    },

    dispose() {
      everything.forEach((part) => part.dispose());
    },
  };
}
