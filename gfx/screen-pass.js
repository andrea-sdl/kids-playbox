// A picture worked out from other pictures: one big triangle that covers the
// screen, drawn into a target. Every step after the scene itself is one.

import * as THREE from '../vendor/three/three.min.js';

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Every pass in use, for linking their shaders ahead (see link-shaders.js).
const passes = new Set();

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function screenTriangle() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return geometry;
}

// `inputs` are plain values; read and change them through `pass.set`.
// `last` is for the one drawn on the screen itself.
export function screenPass({ fragment, vertex = VERTEX, inputs = {}, defines = {}, last = false }) {
  const uniforms = Object.fromEntries(Object.entries(inputs).map(([name, value]) => [name, { value }]));
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    defines,
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  material.isScreenPass = true;
  const mesh = new THREE.Mesh(screenTriangle(), material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  scene.add(mesh);
  const pass = { scene, last };
  passes.add(pass);
  return {
    uniforms,
    set(values) {
      for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
    },
    define(name, enabled) {
      if (Boolean(material.defines[name]) === enabled) return;
      if (enabled) material.defines[name] = 1;
      else delete material.defines[name];
      material.needsUpdate = true;
    },
    render(renderer, target) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    },
    dispose() {
      passes.delete(pass);
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}

// Starts linking every pass, without waiting. Changes the render target.
export function compilePasses(renderer, target) {
  for (const { scene, last } of passes) {
    renderer.setRenderTarget(last ? null : target);
    renderer.compile(scene, camera);
  }
}

// A target that holds light brighter than white. Smooth ones can be read
// between pixels.
export function lightTarget({ smooth = true, compact = false, count = 1, depth = false } = {}) {
  const filter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  const options = {
    type: THREE.HalfFloatType, minFilter: filter, magFilter: filter, depthBuffer: depth, count, samples: 0,
  };
  // Three colors in four bytes, for pictures without transparency.
  if (compact) Object.assign(options, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type });
  return new THREE.WebGLRenderTarget(1, 1, options);
}

// Turns a depth picture back into positions in front of the camera. Pass the
// projection the scene was drawn with.
export const VIEW_POSITION = `
  uniform sampler2D sceneDepth;
  uniform mat4 projection;

  float distanceOf(float depth) {
    return projection[3][2] / (depth * 2.0 - 1.0 + projection[2][2]);
  }

  vec3 viewFrom(vec2 uv, float dist) {
    vec2 slope = (uv * 2.0 - 1.0 + projection[2].xy) / vec2(projection[0][0], projection[1][1]);
    return vec3(slope * dist, -dist);
  }

  // A depth belongs to the middle of its pixel. On ground seen at a flat
  // angle, even half a pixel off is a long way.
  vec2 pixelMiddle(vec2 uv) {
    vec2 size = vec2(textureSize(sceneDepth, 0));
    return (floor(uv * size) + 0.5) / size;
  }

  vec3 viewAt(vec2 uv) {
    vec2 middle = pixelMiddle(uv);
    return viewFrom(middle, distanceOf(textureLod(sceneDepth, middle, 0.0).r));
  }
`;

// Even, fine-grained noise that moves on every frame.
export const NOISE = `
  uniform float frame;
  float noise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel + frame * 5.588238, vec2(0.06711056, 0.00583715))));
  }
`;
