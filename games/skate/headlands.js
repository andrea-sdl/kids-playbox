// Terraces at the foot of the course cliffs. The outer edge runs under the
// water. Hills, gullies and stone shelves repeat continuously between laps.
import * as THREE from '../../vendor/three/three.min.js';
import { DROP, LAP } from './world.js';

const LENGTH = 1600;
const PALETTES = {
  meadow: ['#b0a78a', '#8e8874', '#67714e'],
  japan: ['#c5bea7', '#8e8a73', '#588051'],
  sea: ['#c2bdaa', '#8f8a76', '#5c6d52'],
  mountain: ['#929fa4', '#646b69', '#c3cdd0'],
  desert: ['#d4b089', '#95684a', '#ba9168'],
};

export function headlands(scenario, side, rand, map, haze) {
  const positions = [], colors = [], uvs = [], indices = [];
  const palette = PALETTES[scenario].map((tint) => new THREE.Color(tint));
  const tint = new THREE.Color();
  const phase = rand() * Math.PI * 2;
  const rows = 240;
  const across = 20;
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows * Math.PI * 2;
    const z = row / rows * LENGTH;
    const inlet = 0.54 + 0.27 * Math.sin(3 * t + phase) + 0.18 * Math.cos(7 * t + 1.2);
    const shore = 118 + inlet * 120 + 13 * Math.cos(t * 15 + phase) + 4 * Math.sin(t * 42);
    for (let col = 0; col <= across; col += 1) {
      const u = col / across;
      const x = side * (18 + u * (shore - 18));
      const gully = Math.abs(Math.sin(t * 8 + Math.cos(t * 5) + u * 2.4));
      const relief = (1 - u) ** 1.25 * (74 + inlet * 78) * (0.67 + gully * 0.33);
      const strata = Math.sin(u * 30 + Math.cos(t * 6) * 2);
      const y = relief - 5 + strata * 3.5 * Math.sin(Math.PI * u);
      positions.push(x, y, z);
      uvs.push((x + y * 0.8) / 15, z / 15);
      tint.copy(palette[0]).lerp(palette[1], THREE.MathUtils.smoothstep(y + strata * 5, 0, 21));
      const growth = THREE.MathUtils.smoothstep(y + gully * 8 + strata * 12, 18, 45);
      tint.lerp(palette[2], growth).multiplyScalar(0.88 + 0.12 * gully);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < across; col += 1) {
      const a = row * (across + 1) + col, b = a + across + 1;
      if (side > 0) indices.push(a, b, a + 1, a + 1, b, b + 1);
      else indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, envMapIntensity: 0.65, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float along = (modelMatrix * vec4(position, 1.)).z - cameraPosition.z;
      transformed.y -= clamp(along * ${DROP / LAP}, -100., 800.);
    `);
    shader.uniforms.marineHaze = { value: new THREE.Color(haze) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 marineHaze;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        float grain = dot(texture2D(map, vMapUv).rgb, vec3(.2126,.7152,.0722));
        diffuseColor.rgb *= .67 + .63 * sqrt(grain);
        #endif`)
      .replace('#include <opaque_fragment>', `float haze = 1. - exp(-pow(length(vViewPosition) * 0.00043, 2.));
        outgoingLight = mix(outgoingLight, marineHaze, haze);
        #include <opaque_fragment>`);
  };
  const group = new THREE.Group();
  for (const offset of [-1, 0, 1]) {
    const shelf = new THREE.Mesh(geometry, material);
    shelf.position.z = offset * LENGTH;
    group.add(shelf);
  }
  return { group, period: LENGTH };
}
