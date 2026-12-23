// Specialize Three's existing physical lighting loop. Dark or back-facing
// lights contribute zero, so their BRDF and filtered shadow need no samples.
export function localLighting(THREE) {
  const direct = 'material, reflectedLight );';
  function guardLight(source, info, guard) {
    const start = source.indexOf(info);
    const call = source.indexOf(direct, start);
    if (start < 0 || call < 0) return source;
    const end = call + direct.length;
    return source.slice(0, start) + 'if (' + guard + ') {\n' + source.slice(start, end) + '\n}' + source.slice(end);
  }
  const inRange = `pointLight.color != vec3(0.) &&
    (pointLight.distance <= 0. || dot(pointLight.position - geometryPosition, pointLight.position - geometryPosition) < pointLight.distance * pointLight.distance) &&
    dot(geometryNormal, pointLight.position - geometryPosition) > 0.`;
  const local = guardLight(THREE.ShaderChunk.lights_fragment_begin,
    'getPointLightInfo( pointLight, geometryPosition, directLight );', inRange);
  const lighting = guardLight(local,
    'getDirectionalLightInfo( directionalLight, directLight );',
    'dot(geometryNormal, directionalLight.direction) > 0.');
  const patched = new WeakSet();
  return function prepare(root) {
    root.traverse(({ material }) => {
      if (!material?.isMeshStandardMaterial || material.clearcoat > 0 || patched.has(material)) return;
      patched.add(material);
      const original = material.onBeforeCompile;
      const cacheKey = material.customProgramCacheKey();
      material.customProgramCacheKey = () => cacheKey + '-finite-lights';
      material.onBeforeCompile = (shader, renderer) => {
        original.call(material, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lighting);
        if (!material.transparent) {
          shader.fragmentShader = shader.fragmentShader.replace('#include <alphahash_fragment>', `#include <alphahash_fragment>
            #if defined(USE_FOG) && !defined(FOG_EXP2)
            if (vFogDepth >= fogFar) {
              gl_FragColor = vec4(fogColor, 1.);
              #include <fog_fragment>
              return;
            }
            #endif`);
        }
      };
    });
  };
}
