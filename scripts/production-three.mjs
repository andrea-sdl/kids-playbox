// Some renderers pass the Three namespace to helpers. Keep its browser
// surface explicit so those helpers can use it without shipping every export.
import { resolve } from 'node:path';

const vendor = 'vendor/three/three.min.js';
const exportsUsed = new Set(`
  ACESFilmicToneMapping AdditiveBlending Audio AudioContext BackSide BasicShadowMap BatchedMesh Bone Box2 Box3
  BoxGeometry BufferAttribute BufferGeometry Camera CanvasTexture CatmullRomCurve3 CircleGeometry
  ClampToEdgeWrapping Color ConeGeometry Controls Curve CustomBlending CylinderGeometry DataTexture DefaultLoadingManager DepthTexture
  DirectionalLight DodecahedronGeometry DoubleSide DynamicDrawUsage
  EquirectangularReflectionMapping Euler ExtrudeGeometry Float32BufferAttribute FloatType Fog FogExp2
  FrontSide Frustum GLTFLoader Group HalfFloatType HemisphereLight IcosahedronGeometry InstancedBufferAttribute
  InstancedBufferGeometry InstancedMesh LOD LatheGeometry Light Line LineBasicMaterial LineSegments
  LinearFilter LinearMipmapLinearFilter Material MathUtils Matrix3 Matrix4 Mesh MeshBasicMaterial
  MeshDepthMaterial MeshLambertMaterial MeshPhysicalMaterial MeshStandardMaterial MirroredRepeatWrapping
  NearestFilter NeutralToneMapping NoBlending NoColorSpace NormalBlending Object3D OneFactor OneMinusSrcAlphaFactor OrbitControls OrthographicCamera PCFShadowMap
  PCFSoftShadowMap PMREMGenerator Path PerspectiveCamera PlaneGeometry PointLight Points PointsMaterial
  Quaternion RGBADepthPacking RGBAFormat RGBFormat Raycaster RepeatWrapping RingGeometry
  RoundedBoxGeometry SRGBColorSpace Scene ShaderChunk ShaderLib ShaderMaterial Shape Skeleton SkinnedMesh Sky
  Source Sphere SphereGeometry SpotLight Sprite SpriteMaterial SrcAlphaFactor Texture TextureLoader TorusGeometry
  TubeGeometry Uint16BufferAttribute UnsignedByteType UnsignedInt101111Type Vector2 Vector3 Vector4
  WebGLRenderTarget WebGLRenderer ZeroFactor error log mergeGeometries warn
`.trim().split(/\s+/));

export async function productionThree(source, compiler) {
  const renderer = resolve(source, vendor);
  const library = await compiler.build({
    entryPoints: [renderer], format: 'esm', metafile: true, write: false,
  });
  const upstream = new Set(Object.values(library.metafile.outputs)[0].exports);
  const facade = `export { ${[...exportsUsed].join(', ')} } from "playbox-three-library";`;
  return {
    plugin: {
      name: 'production-three',
      setup(build) {
        build.onResolve({ filter: /\/vendor\/three\/three\.min\.js$/ }, () => ({
          path: vendor, namespace: 'playbox-three',
        }));
        build.onLoad({ filter: /.*/, namespace: 'playbox-three' }, () => ({ contents: facade, loader: 'js' }));
        build.onResolve({ filter: /^playbox-three-library$/, namespace: 'playbox-three' }, () => ({ path: renderer }));
      },
    },
    // Check identifiers before minification. This also covers destructuring,
    // aliases passed to functions, and literal property access. Include every
    // named match conservatively so a helper cannot silently receive undefined.
    verify(path, contents) {
      if (path === renderer) return;
      for (const [member] of contents.matchAll(/[$\w]+/g)) {
        if (upstream.has(member) && !exportsUsed.has(member)) {
          throw new Error(`Review Three export "${member}" in ${path} and add it to scripts/production-three.mjs.`);
        }
      }
      for (const [, key] of contents.matchAll(/\b(?:THREE|T)(?:\?\.)?\s*\[([^\]]*)\]/g)) {
        if (!/^(['"])[\w$]+\1$/.test(key.trim())) {
          throw new Error(`Use a named Three export in ${path} so the production bundle can verify it.`);
        }
      }
    },
  };
}
