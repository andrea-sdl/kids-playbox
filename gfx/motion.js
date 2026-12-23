// Where every pixel was one frame ago. The camera's own movement follows
// from the depth picture; things that move by themselves (`track`) are drawn
// a second time to leave their exact movement, bones included. The next
// steps use it to line up past frames and to streak what moves fast.

import * as THREE from '../vendor/three/three.min.js';
import { lightTarget, NOISE, screenPass } from './screen-pass.js';

const CAMERA_MOTION = `
  varying vec2 vUv;
  uniform sampler2D sceneDepth;
  uniform mat4 projection;
  uniform mat4 toBefore;   // from this frame's screen to the last one's
  uniform mat4 skyToBefore;
  uniform vec2 jitter;     // how far this frame is shifted, in screen widths
  void main() {
    float depth = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).r;
    // The sky follows the camera, so only turning moves it.
    vec4 here = vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 before = depth < 1.0 ? toBefore * here : skyToBefore * here;
    vec2 moved = vUv - jitter - (before.xy / before.w * 0.5 + 0.5);
    float dist = projection[3][2] / (depth * 2.0 - 1.0 + projection[2][2]);
    gl_FragColor = vec4(moved, min(dist, 60000.0), 1.0);
  }
`;

const OBJECT_VERTEX = `
  #include <common>
  #include <skinning_pars_vertex>
  uniform mat4 before;       // this object's place one frame ago
  uniform mat4 cameraNow;
  uniform mat4 cameraBefore;
  varying vec4 vNow;
  varying vec4 vBefore;
  varying float vDistance;
  #ifdef USE_SKINNING
    uniform sampler2D bonesBefore;
    uniform mat4 bindBefore;
    mat4 boneBefore(float i) {
      int size = textureSize(bonesBefore, 0).x;
      int j = int(i) * 4;
      ivec2 at = ivec2(j % size, j / size);
      return mat4(texelFetch(bonesBefore, at, 0), texelFetch(bonesBefore, at + ivec2(1, 0), 0),
        texelFetch(bonesBefore, at + ivec2(2, 0), 0), texelFetch(bonesBefore, at + ivec2(3, 0), 0));
    }
  #endif
  void main() {
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 place = vec4(transformed, 1.0);
    vec4 placeBefore = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      place = instanceMatrix * place;
      placeBefore = instanceMatrix * placeBefore;
    #endif
    #ifdef USE_SKINNING
      vec4 bound = bindMatrix * vec4(position, 1.0);
      placeBefore = boneBefore(skinIndex.x) * bound * skinWeight.x + boneBefore(skinIndex.y) * bound * skinWeight.y
        + boneBefore(skinIndex.z) * bound * skinWeight.z + boneBefore(skinIndex.w) * bound * skinWeight.w;
      placeBefore = bindBefore * placeBefore;
    #endif
    vec4 world = modelMatrix * place;
    vNow = cameraNow * world;
    vBefore = cameraBefore * before * placeBefore;
    vec4 seen = viewMatrix * world;
    vDistance = -seen.z;
    gl_Position = projectionMatrix * seen;
  }
`;

const OBJECT_FRAGMENT = `
  uniform sampler2D sceneDepth;
  uniform mat4 projection;
  varying vec4 vNow;
  varying vec4 vBefore;
  varying float vDistance;
  void main() {
    float depth = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).r;
    float visible = projection[3][2] / (depth * 2.0 - 1.0 + projection[2][2]);
    if (vDistance > visible * 1.01 + 0.02) discard;
    gl_FragColor = vec4((vNow.xy / vNow.w - vBefore.xy / vBefore.w) * 0.5, visible, 1.0);
  }
`;

// The shutter stays open for part of a frame, so whatever moves leaves a
// streak. Pixels only pick up streaks that could really cross them: the car
// ahead stays sharp while the road rushes by.
const STREAK = `
  varying vec2 vUv;
  uniform sampler2D scene;
  uniform sampler2D motion;
  uniform vec2 size;
  uniform float exposure;  // open time, in frames
  uniform float longest;   // longest streak, in screen heights
  ${NOISE}

  void main() {
    vec4 here = textureLod(scene, vUv, 0.0);
    vec3 move = textureLod(motion, vUv, 0.0).xyz;
    // Look a little around, so streaks reach past the edge of what moves.
    vec2 around = 6.0 / size;
    for (int i = 0; i < 4; i++) {
      vec2 corner = vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0;
      vec3 near = textureLod(motion, vUv + corner * around, 0.0).xyz;
      if (near.z < move.z && dot(near.xy, near.xy) > dot(move.xy, move.xy)) move.xy = near.xy;
    }
    vec2 streak = move.xy * exposure;
    float pixels = length(streak * size);
    float limit = longest * size.y;
    if (pixels < 1.0) {
      gl_FragColor = here;
      return;
    }
    if (pixels > limit) streak *= limit / pixels;
    pixels = min(pixels, limit);
    float middle = textureLod(motion, vUv, 0.0).z;
    vec3 sum = here.rgb;
    float total = 1.0;
    float grain = noise(gl_FragCoord.xy);
    for (int i = 0; i < STREAK_STEPS; i++) {
      float along = (float(i) + grain) / float(STREAK_STEPS) - 0.5;
      vec2 at = vUv + streak * along;
      vec3 other = textureLod(motion, at, 0.0).xyz;
      float behind = clamp(1.0 - (middle - other.z) / (0.08 * middle), 0.0, 1.0);
      float moves = clamp(length(other.xy * exposure * size) - abs(along) * pixels + 1.0, 0.0, 1.0);
      float weight = max(behind * 0.35, moves);
      sum += textureLod(scene, at, 0.0).rgb * weight;
      total += weight;
    }
    gl_FragColor = vec4(sum / total, here.a);
  }
`;

const nowhere = new THREE.Matrix4();

function isShown(object, scene) {
  for (let node = object; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

export function motionPicture(scene, camera) {
  const target = lightTarget({ smooth: false });
  const jitter = new THREE.Vector2();
  const toBefore = new THREE.Matrix4();
  const projection = new THREE.Matrix4();
  const cameraNow = new THREE.Matrix4();
  const cameraBefore = new THREE.Matrix4();
  const skyToBefore = new THREE.Matrix4();
  const turned = new THREE.Matrix4();
  const skyBefore = new THREE.Matrix4();
  let started = false;
  const background = screenPass({ fragment: CAMERA_MOTION, inputs: { sceneDepth: null, projection, toBefore, skyToBefore, jitter } });

  const material = new THREE.ShaderMaterial({
    vertexShader: OBJECT_VERTEX,
    fragmentShader: OBJECT_FRAGMENT,
    uniforms: {
      sceneDepth: { value: null },
      projection: { value: projection },
      before: { value: nowhere },
      cameraNow: { value: cameraNow },
      cameraBefore: { value: cameraBefore },
      bonesBefore: { value: null },
      bindBefore: { value: nowhere },
    },
    blending: THREE.NoBlending,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  material.isScreenPass = true;

  const roots = new Set();
  const twins = new Map();
  const stage = new THREE.Scene();
  stage.matrixWorldAutoUpdate = false;

  // A stand-in that shares the shape and bones of a mesh in the scene.
  function twinOf(mesh) {
    let twin = twins.get(mesh);
    if (twin && twin.object.geometry === mesh.geometry) return twin;
    if (twin) stage.remove(twin.object);
    let object;
    if (mesh.isSkinnedMesh) {
      object = new THREE.SkinnedMesh(mesh.geometry, material);
      object.bindMode = mesh.bindMode;
      object.bind(mesh.skeleton, mesh.bindMatrix);
    } else if (mesh.isInstancedMesh) {
      object = new THREE.InstancedMesh(mesh.geometry, material, 0);
      object.instanceMatrix = mesh.instanceMatrix;
    } else {
      object = new THREE.Mesh(mesh.geometry, material);
    }
    object.matrixAutoUpdate = false;
    object.matrixWorldAutoUpdate = false;
    object.frustumCulled = false;
    twin = { object, before: new THREE.Matrix4(), bindBefore: new THREE.Matrix4(), bones: null, seen: -1, frame: -1 };
    object.onBeforeRender = () => {
      material.uniforms.before.value = twin.before;
      material.uniforms.bindBefore.value = twin.bindBefore;
      material.uniforms.bonesBefore.value = twin.bones;
      material.uniformsNeedUpdate = true;
    };
    twins.set(mesh, twin);
    stage.add(object);
    return twin;
  }

  function rememberBones(twin, mesh) {
    const { boneTexture } = mesh.skeleton;
    if (!boneTexture) return;
    if (!twin.bones || twin.bones.image.width !== boneTexture.image.width) {
      twin.bones?.dispose();
      const { width, height } = boneTexture.image;
      twin.bones = new THREE.DataTexture(new Float32Array(width * height * 4), width, height, THREE.RGBAFormat, THREE.FloatType);
    }
    twin.bones.image.data.set(boneTexture.image.data);
    twin.bones.needsUpdate = true;
  }

  function remember(twin, mesh) {
    twin.before.copy(mesh.matrixWorld);
    if (!mesh.isSkinnedMesh) return;
    twin.bindBefore.copy(mesh.bindMatrixInverse);
    rememberBones(twin, mesh);
  }

  let frame = 0;
  const shown = [];
  function gather() {
    frame += 1;
    shown.length = 0;
    for (const twin of twins.values()) twin.object.visible = false;
    for (const root of roots) {
      if (!isShown(root, scene)) continue;
      root.traverseVisible((mesh) => {
        if (!mesh.isMesh || mesh.isBatchedMesh || !mesh.material) return;
        const main = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (main.transparent && !main.depthWrite) return;
        const twin = twinOf(mesh);
        shown.push([mesh, twin]);
        // Something that just appeared has no past to compare with.
        const known = twin.frame === frame - 1;
        twin.frame = frame;
        if (!known) return;
        if (!mesh.isSkinnedMesh && twin.before.equals(mesh.matrixWorld)) return;
        if (mesh.isSkinnedMesh && !twin.bones) return;
        const { object } = twin;
        object.matrixWorld.copy(mesh.matrixWorld);
        if (mesh.isSkinnedMesh) object.bindMatrixInverse.copy(mesh.bindMatrixInverse);
        if (mesh.isInstancedMesh) object.count = mesh.count;
        object.visible = true;
      });
    }
  }

  return {
    texture: target.texture,

    // Follow an object that moves by itself, with everything inside it.
    track(object) {
      roots.add(object);
      return object;
    },
    forget(object) {
      roots.delete(object);
      object.traverse((mesh) => {
        const twin = twins.get(mesh);
        if (!twin) return;
        stage.remove(twin.object);
        twin.bones?.dispose();
        twins.delete(mesh);
      });
    },

    setSize(width, height) {
      target.setSize(width, height);
    },

    // The camera still holds the shifted projection the scene was drawn
    // with; `steady` is the one without the shift.
    render(renderer, sceneTarget, steady, shift) {
      projection.copy(camera.projectionMatrix);
      cameraNow.multiplyMatrices(steady, camera.matrixWorldInverse);
      turned.extractRotation(camera.matrixWorldInverse);
      if (!started) {
        cameraBefore.copy(cameraNow);
        skyBefore.multiplyMatrices(steady, turned);
      }
      toBefore.multiplyMatrices(projection, camera.matrixWorldInverse).invert().premultiply(cameraBefore);
      skyToBefore.multiplyMatrices(projection, turned).invert().premultiply(skyBefore);
      jitter.copy(shift);
      background.set({ sceneDepth: sceneTarget.depthTexture });
      background.render(renderer, target);
      gather();
      material.uniforms.sceneDepth.value = sceneTarget.depthTexture;
      if (stage.children.some((object) => object.visible)) renderer.render(stage, camera);
      for (const [mesh, twin] of shown) remember(twin, mesh);
      cameraBefore.copy(cameraNow);
      skyBefore.multiplyMatrices(steady, turned);
      started = true;
    },

    // Forget the past, after a jump to another place.
    cut() {
      started = false;
    },

    dispose() {
      target.dispose();
      background.dispose();
      material.dispose();
      for (const twin of twins.values()) twin.bones?.dispose();
      twins.clear();
      roots.clear();
    },
  };
}

export function motionStreaks(motion) {
  const target = lightTarget({ compact: true });
  const size = new THREE.Vector2(1, 1);
  const pass = screenPass({
    fragment: STREAK,
    inputs: { scene: null, motion, size, exposure: 0, longest: 0.05, frame: 0 },
    defines: { STREAK_STEPS: 10 },
  });
  return {
    setSize(width, height) {
      size.set(width, height);
      target.setSize(width, height);
    },
    render(renderer, texture, exposure, frame) {
      pass.set({ scene: texture, exposure, frame });
      pass.render(renderer, target);
      return target.texture;
    },
    dispose() {
      target.dispose();
      pass.dispose();
    },
  };
}
