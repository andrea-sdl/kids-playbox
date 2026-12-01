// A collapsible bamboo spiral supports the paper shell. Lacquered collars,
// the wire bail and the small hook above share its suspension point.
import * as THREE from '../../vendor/three/three.min.js';

function lampGeometry(close) {
  const pieces = [];
  const segments = close ? 20 : 10;
  function surface(geometry, tint, paper = false) {
    const count = geometry.attributes.position.count;
    const color = new THREE.Color(tint);
    const colors = new Float32Array(count * 3);
    const flags = new Float32Array(count);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < count; i++) {
      color.toArray(colors, i * 3);
      if (paper) {
        flags[i] = 1;
        // The bottom strip of the ink atlas is plain for the hardware.
        uv.setY(i, 1 - (0.5 + (1 - uv.getY(i)) * 471) / 512);
      } else {
        uv.setXY(i, 0.5, 0.03);
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('lampPaper', new THREE.BufferAttribute(flags, 1));
    pieces.push(geometry);
  }
  function turned(profile, color) {
    surface(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), color);
  }
  function wire(points, radius, sections, color) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    surface(new THREE.TubeGeometry(curve, sections, radius, close ? 5 : 3, false), color);
  }

  const folds = close ? 40 : 10;
  const profile = [];
  for (let row = 0; row <= folds; row++) {
    const t = row / folds;
    const shoulder = Math.sin(Math.PI * t) ** 0.58;
    const bamboo = close && row % 2 ? 0.009 * shoulder : 0;
    profile.push(new THREE.Vector2(0.166 + 0.167 * shoulder + bamboo, -1.11 + 0.82 * t));
  }
  surface(new THREE.LatheGeometry(profile, segments), '#fffaf2', true);
  turned([[0, -1.138], [0.152, -1.138], [0.194, -1.129], [0.202, -1.113], [0.194, -1.083], [0.165, -1.078]], '#483735');
  turned([[0.159, -0.317], [0.192, -0.313], [0.202, -0.300], [0.199, -0.281], [0.171, -0.262], [0, -0.262]], '#4e3a34');
  if (close) {
    turned([[0.193, -1.109], [0.202, -1.108], [0.202, -1.101], [0.194, -1.100]], '#b0986e');
    turned([[0.197, -0.294], [0.204, -0.292], [0.204, -0.284], [0.197, -0.284]], '#b8a47c');
  }
  wire([[-0.147, -0.273, 0], [-0.141, -0.170, 0], [-0.070, -0.106, 0], [0, -0.086, 0],
    [0.078, -0.108, 0], [0.142, -0.172, 0], [0.147, -0.273, 0]], 0.009, close ? 12 : 6, '#514f47');
  wire([[0, -0.075, 0.022], [0, -0.097, 0], [0, -0.073, -0.017], [0, -0.022, -0.017],
    [0, 0.019, 0], [0, 0.007, 0.024], [0, -0.016, 0.023]], 0.008, close ? 9 : 5, '#817867');
  const shape = THREE.mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  shape.computeBoundingSphere();
  return shape;
}

// InstancedMesh.copy omits customDepthMaterial. Lap copies must rotate the
// visible lamp and its shadow by the same angle around the cable.
class HangingLamps extends THREE.InstancedMesh {
  copy(source, recursive) {
    super.copy(source, recursive);
    this.customDepthMaterial = source.customDepthMaterial;
    return this;
  }
}

function pendulum(shader, time, motion) {
  shader.uniforms.lampTime = time;
  shader.uniforms.lampMotion = motion;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
    uniform float lampTime;
    uniform float lampMotion;
    mat3 swingLantern() {
      vec2 location = instanceMatrix[3].xz;
      float phase = dot(location, vec2(.15, .12));
      float gust = sin(lampTime * 1.24 + phase) + .36 * sin(lampTime * 2.06 - phase * .71);
      float a = lampMotion * (.038 * gust);
      float b = lampMotion * (.018 * sin(lampTime * 1.43 + phase * .92));
      float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
      return mat3(ca, sa, 0., -sa * cb, ca * cb, sb, sa * sb, -ca * sb, cb);
    }`)
    .replace('void main() {', 'void main() {\n mat3 lampSwing = swingLantern();')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = lampSwing * objectNormal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = lampSwing * transformed;');
}

function lampMaterials(map, time) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.86 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const motion = { value: preference?.matches ? 0 : 1 };
  const change = () => { motion.value = preference.matches ? 0 : 1; };
  preference?.addEventListener('change', change);
  material.addEventListener('dispose', () => preference?.removeEventListener('change', change));
  depth.onBeforeCompile = (shader) => pendulum(shader, time, motion);
  material.onBeforeCompile = (shader) => {
    pendulum(shader, time, motion);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n attribute float lampPaper; varying float paperWeight;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        paperWeight = lampPaper;
        vColor.rgb = color * mix(vec3(1.), instanceColor.rgb, lampPaper);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n varying float paperWeight;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.39, .87, paperWeight);')
      // Daylight filters through the far side of the paper. Ink and bamboo
      // absorb it, and the lacquered ends continue to shade as opaque solids.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float throughPaper = max(0., -dot(normal, directionalLights[0].direction));
          reflectedLight.indirectDiffuse += paperWeight * diffuseColor.rgb * vec3(1., .86, .72) * (.09 + .34 * throughPaper);
        #endif`);
  };
  return { material, depth };
}

export function hangingLanterns(rows, time, map) {
  const group = new THREE.Group();
  group.name = 'Festival paper lanterns';
  const { material, depth } = lampMaterials(map, time);
  const shapes = [lampGeometry(true), lampGeometry(false)];
  const vermilion = ['#fa5842', '#ff6947', '#ee5140', '#fb5f4a'];
  const ivory = ['#ffedbc', '#ffe4aa', '#fff1cb'];
  const pose = new THREE.Object3D();
  const blocks = [];
  for (const row of rows) {
    const last = blocks.at(-1);
    if (!last || row[0].z - last.at(-1).z > 35) blocks.push([...row]);
    else last.push(...row);
  }
  for (const block of blocks) {
    const center = block.reduce((p, lamp) => p.add(lamp), new THREE.Vector3()).divideScalar(block.length);
    const lod = new THREE.LOD();
    lod.position.copy(center);
    for (const [level, shape] of shapes.entries()) {
      const lamps = new HangingLamps(shape, material, block.length);
      lamps.name = 'Suspended chōchin';
      for (const [i, pivot] of block.entries()) {
        const phase = pivot.x * 2.4 + pivot.z * 0.86;
        const width = 1.0 + 0.035 * Math.sin(phase);
        pose.position.copy(pivot).sub(center);
        pose.scale.set(width, 1.01 + 0.065 * Math.cos(phase), width);
        pose.rotation.y = Math.PI * (i % 2) + 0.34 * Math.sin(phase * 2.1);
        pose.updateMatrix();
        lamps.setMatrixAt(i, pose.matrix);
        const pigments = i % 3 === 2 ? ivory : vermilion;
        lamps.setColorAt(i, new THREE.Color(pigments[(i + Math.floor(pivot.z)) % pigments.length]));
      }
      lamps.castShadow = true;
      lamps.receiveShadow = true;
      lamps.customDepthMaterial = depth;
      lamps.computeBoundingSphere();
      lamps.boundingSphere.radius += 0.085;
      lod.addLevel(lamps, level ? 67 : 0, 0.12);
    }
    group.add(lod);
  }
  return group;
}
