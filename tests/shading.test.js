import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { installShading, standsStill } from '../gfx/shading.js';

const { ShaderChunk } = THREE;

test('shared shading fits this version of Three.js, on computers and on phones', () => {
  // Throws if Three.js changed any shader code it builds on.
  installShading({ notes: true });
  assert.match(ShaderChunk.logdepthbuf_pars_fragment, /surfaceOut/);
  assert.match(ShaderChunk.map_fragment, /litFrame/);
  installShading({ notes: false });
  assert.doesNotMatch(ShaderChunk.logdepthbuf_pars_fragment, /surfaceOut/);
  assert.match(ShaderChunk.map_fragment, /litFrame/);
});

test('a hand-written shader fills every picture the scene is drawn into', () => {
  const fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }';
  installShading({ notes: true });
  const material = new THREE.ShaderMaterial({ fragmentShader });
  const shader = { uniforms: {}, fragmentShader };
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /drawnMain\(\);[^]*surfaceOut =[^]*lightOut =/);
  assert.match(shader.fragmentShader, /#define LOOSE_PARTICLES/);
});

test('things that stand still are not taken for loose particles', () => {
  installShading({ notes: false });
  const stars = standsStill(new THREE.PointsMaterial({ transparent: true }));
  const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.points.fragmentShader };
  stars.onBeforeCompile(shader);
  assert.doesNotMatch(shader.fragmentShader, /#define LOOSE_PARTICLES/);
  // Their alpha must leave the picture's own alpha alone.
  assert.equal(stars.blendSrcAlpha, THREE.ZeroFactor);
  assert.equal(stars.blendDstAlpha, THREE.OneFactor);
});
