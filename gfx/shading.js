// What every material in the 3D games has in common. Three.js builds its
// shaders from named chunks; this file extends those chunks once, before
// anything is compiled, so every object gets the same treatment without
// touching its material:
//   - air: distant things fade into haze that glows toward the sun and
//     thins out with height;
//   - grain: surfaces drawn in one plain color get fine bumps and uneven
//     polish, and normal maps carry their own roughness detail;
//   - notes for the later passes: how much of a pixel is sunlight, ambient
//     light or reflection, and which way the surface faces (computers only).

import * as THREE from '../vendor/three/three.min.js';

// Three copies uniforms for every material. These hand out themselves, so
// changing one value here changes it everywhere.
function sharedByAll(value) {
  value.clone = () => value;
  return value;
}

const frame = sharedByAll(new THREE.Vector4());
const airSun = sharedByAll(new THREE.Vector4());
const airGlow = sharedByAll(new THREE.Vector4());

const GRAIN_SIZE = 256;

// A tile of fine, random relief. Red and green hold its slopes, blue holds
// how polished each spot is.
function grainTexture() {
  const cells = GRAIN_SIZE * GRAIN_SIZE;
  const heights = new Float32Array(cells);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Smooth noise over smooth noise, each finer and fainter than the last.
  for (const [cellsAcross, amount] of [[8, 0.32], [21, 0.3], [64, 0.24], [128, 0.14]]) {
    const lattice = Float32Array.from({ length: cellsAcross * cellsAcross }, random);
    const at = (x, y) => lattice[(y % cellsAcross) * cellsAcross + (x % cellsAcross)];
    const ease = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < GRAIN_SIZE; y++) {
      const v = (y / GRAIN_SIZE) * cellsAcross;
      const row = Math.floor(v);
      const down = ease(v - row);
      for (let x = 0; x < GRAIN_SIZE; x++) {
        const u = (x / GRAIN_SIZE) * cellsAcross;
        const column = Math.floor(u);
        const across = ease(u - column);
        const top = at(column, row) * (1 - across) + at(column + 1, row) * across;
        const bottom = at(column, row + 1) * (1 - across) + at(column + 1, row + 1) * across;
        heights[y * GRAIN_SIZE + x] += (top * (1 - down) + bottom * down) * amount;
      }
    }
  }
  const data = new Uint8Array(cells * 4);
  const wrap = (value) => (value + GRAIN_SIZE) % GRAIN_SIZE;
  for (let y = 0; y < GRAIN_SIZE; y++) {
    for (let x = 0; x < GRAIN_SIZE; x++) {
      const height = heights[y * GRAIN_SIZE + x];
      const slopeX = heights[y * GRAIN_SIZE + wrap(x + 1)] - heights[y * GRAIN_SIZE + wrap(x - 1)];
      const slopeY = heights[wrap(y + 1) * GRAIN_SIZE + x] - heights[wrap(y - 1) * GRAIN_SIZE + x];
      const level = (value) => Math.max(0, Math.min(255, Math.round(value * 255)));
      data.set([level(0.5 + slopeX * 2), level(0.5 + slopeY * 2), level(1.5 - height * 2), 255], (y * GRAIN_SIZE + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, GRAIN_SIZE, GRAIN_SIZE);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return sharedByAll(texture);
}

const SHARED_UNIFORMS = `
uniform vec4 litFrame;  // x: texture sharpness, y: noise offset
uniform vec4 airSun;    // xyz: toward the sun, w: strength of its glow
uniform vec4 airGlow;   // rgb: color of the glow, w: how fast haze thins with height
`;

// Bumps smaller than a pixel can't be seen but still spread highlights.
// Averaged normals get shorter the more they differed, which says how much.
const NORMAL_TEXEL = `
	vec4 litRelief = texture( normalMap, vNormalMapUv, litFrame.x );
	vec3 mapN = litRelief.xyz * 2.0 - 1.0;

	#ifdef STANDARD
		roughnessFactor *= litRelief.a;
		float litSpread = max( 0.0, 0.98 - length( mapN ) ) * dot( normalScale, normalScale );
		roughnessFactor = pow( min( 1.0, pow( roughnessFactor, 4.0 ) + min( litSpread * 0.3, 0.1 ) ), 0.25 );
	#endif
`;

const GRAIN_CONDITION = 'defined( STANDARD ) && ! defined( USE_NORMALMAP ) && ! defined( USE_BUMPMAP ) && ! defined( USE_CLEARCOAT )';

const GRAIN_NORMAL = `
#if ${GRAIN_CONDITION} && defined( OPAQUE )

	// Project the grain along the axis this surface faces most.
	vec3 litGrainFacing = abs( cross( dFdx( vGrain ), dFdy( vGrain ) ) );
	vec2 litGrainAt = litGrainFacing.x > max( litGrainFacing.y, litGrainFacing.z ) ? vGrain.yz : litGrainFacing.y > litGrainFacing.z ? vGrain.xz : vGrain.xy;
	vec4 litGrain = texture( surfaceGrain, litGrainAt * 1.7, litFrame.x );
	float litGrainAmount = smoothstep( 0.18, 0.62, roughnessFactor );
	vec2 litGrainSlope = ( litGrain.rg - 0.5 ) * 0.42 * litGrainAmount;
	vec3 litGrainEast = dFdx( - vViewPosition );
	vec3 litGrainNorth = dFdy( - vViewPosition );
	vec3 litGrainA = cross( litGrainNorth, normal );
	vec3 litGrainB = cross( normal, litGrainEast );
	float litGrainArea = dot( litGrainEast, litGrainA ) * faceDirection;
	vec3 litGrainBend = dot( litGrainSlope, dFdx( litGrainAt ) ) * litGrainA + dot( litGrainSlope, dFdy( litGrainAt ) ) * litGrainB;
	vec3 litGrainNormal = abs( litGrainArea ) * normal - sign( litGrainArea ) * litGrainBend;
	float litGrainLength = dot( litGrainNormal, litGrainNormal );
	// Seen exactly from the side a surface has no area to bend.
	if ( litGrainLength > 0.0 ) normal = litGrainNormal * inversesqrt( litGrainLength );
	roughnessFactor *= mix( 1.0, 0.72 + 0.36 * litGrain.b, litGrainAmount );

#endif
`;

const AIR = `
#ifdef USE_FOG

	vec3 airTone = fogColor;
	float airAmount = 1.0;

	if ( airSun.w > 0.0 ) {

		// Haze scatters sunlight mostly forward, so it is brightest around the sun.
		float airToward = max( dot( normalize( vAirRay ), airSun.xyz ), 0.0 );
		airTone += airGlow.rgb * airSun.w * ( 0.55 * pow( airToward, 5.0 ) + 0.45 * pow( airToward, 28.0 ) );

	}

	if ( airGlow.w > 0.0 ) {

		// The average density between the camera and this point.
		float airClimb = clamp( vAirRay.y * airGlow.w, - 2.0, 20.0 );
		airAmount = abs( airClimb ) < 0.001 ? 1.0 : ( 1.0 - exp( - airClimb ) ) / airClimb;

	}

	#ifdef FOG_EXP2

		float airDepth = fogDensity * vFogDepth * airAmount;
		float fogFactor = 1.0 - exp( - airDepth * airDepth );

	#else

		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth * airAmount );

	#endif

	gl_FragColor.rgb = mix( gl_FragColor.rgb, airTone, fogFactor );

#endif
`;

// Where the light on this pixel came from.
const LIGHT_NOTES = `
#ifdef RE_Direct

	litSun = reflectedLight.directDiffuse + reflectedLight.directSpecular - litLocal;
	litAmbient = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
	litNormal = normal;

	#ifdef STANDARD

		litRoughness = material.roughness;
		litProbe = reflectedLight.indirectSpecular;
		vec3 litFresnel = material.specularColorBlended * material.dfg.x + material.specularF90 * material.dfg.y;
		litReflectance = max( litFresnel.r, max( litFresnel.g, litFresnel.b ) );

		#ifdef USE_CLEARCOAT

			if ( material.clearcoat > 0.3 ) {

				// Varnish sits on top, so its mirror image is the one you see.
				float litVarnish = material.clearcoat * F_Schlick( 0.04, 1.0, saturate( dot( clearcoatNormal, normalize( vViewPosition ) ) ) );
				litRoughness = material.clearcoatRoughness;
				litNormal = clearcoatNormal;
				litProbe = clearcoatSpecularIndirect * material.clearcoat;
				litReflectance = litVarnish;

			}

		#endif

	#endif

#endif
`;

const NOTE_OUTPUTS = `
layout( location = 1 ) out highp vec4 surfaceOut; // rg: normal, b: roughness, a: what floats in front
layout( location = 2 ) out highp vec4 lightOut;   // r: sunlight, g: ambient, b: mirror strength
`;

const NOTES_PARS = `
#define SCREEN_NOTES
vec3 litSun = vec3( 0.0 );
vec3 litLocal = vec3( 0.0 );
vec3 litAmbient = vec3( 0.0 );
vec3 litProbe = vec3( 0.0 );
vec3 litNormal = vec3( 0.0, 0.0, 1.0 );
float litRoughness = 1.0;
float litReflectance = 0.0;

float litNoise( vec2 at ) {
	return fract( 52.9829189 * fract( dot( at + litFrame.y, vec2( 0.06711056, 0.00583715 ) ) ) );
}

// Folds the sphere of directions onto a square.
vec2 packNormal( vec3 n ) {
	n /= abs( n.x ) + abs( n.y ) + abs( n.z );
	vec2 folded = n.z >= 0.0 ? n.xy : ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : - 1.0, n.y >= 0.0 ? 1.0 : - 1.0 );
	return folded * 0.5 + 0.5;
}
`;

const NOTES_START = `
surfaceOut = vec4( 0.5, 0.5, 1.0, 0.0 );
lightOut = vec4( 0.0, 0.0, 0.0, 1.0 );
`;

// How strongly see-through things show up. Smoke, snow and sparks count in
// full, since past frames can't tell where they were. Steady glows count for
// half: enough to keep ambient shading from dimming them.
const VISIBLE = 'gl_FragColor.a * min( 1.0, 4.0 * max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ) )';
const FLOATING = `
	#if defined( LOOSE_PARTICLES )
		surfaceOut = vec4( 0.5, 0.5, 1.0, ${VISIBLE} );
	#elif defined( ADDED_LIGHT )
		surfaceOut = vec4( 0.0, 0.0, 0.0, 0.5 * ${VISIBLE} );
	#else
		surfaceOut = vec4( 0.0 );
	#endif
`;

const NOTES_END = `
#ifdef USE_FOG
	float litClear = 1.0 - fogFactor;
#else
	float litClear = 1.0;
#endif
float litTotal = max( luminance( gl_FragColor.rgb ), 0.0001 );
vec3 litShares = clamp( litClear * vec3( luminance( litSun ), luminance( litAmbient ), luminance( litProbe ) ) / litTotal, 0.0, 1.0 );
#ifdef OPAQUE
	// Eight bits are coarse for a mirror. Noise hides the steps, and the
	// frames averaged later remove the noise.
	surfaceOut = vec4( packNormal( litNormal ) + ( litNoise( gl_FragCoord.xy ) - 0.5 ) / 255.0, litRoughness, 0.0 );
	lightOut = vec4( litShares.xy, sqrt( litReflectance ), 1.0 );
	gl_FragColor.a = 1.0 - litShares.z;
#else
${FLOATING}	lightOut = vec4( litShares.xy, 0.0, gl_FragColor.a );
#endif
`;

// Phones draw a single picture. Its alpha says where loose particles are.
const PHONE_END = `
#ifdef OPAQUE
	gl_FragColor.a = 0.0;
#endif
`;

function swap(source, from, to) {
  if (!source.includes(from)) throw new Error(`Three.js changed the shader code around "${from}".`);
  return source.replace(from, to);
}

// Painted backdrops, stars and halos are see-through, but they stand still.
// Blending them this way keeps them from being taken for loose particles.
export function standsStill(material) {
  material.standsStill = true;
  if (material.blending === THREE.AdditiveBlending) return material;
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.SrcAlphaFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
  return material;
}

let originals = null;
let detailed = false;

function extendedChunks(chunks, notes) {
  const extended = {
    common: `${chunks.common}\n${SHARED_UNIFORMS}`,
    fog_pars_vertex: `${chunks.fog_pars_vertex}
#ifdef USE_FOG
	varying vec3 vAirRay;
#endif
#if ${GRAIN_CONDITION}
	varying vec3 vGrain;
#endif`,
    fog_vertex: `${chunks.fog_vertex}
#ifdef USE_FOG
	vAirRay = mvPosition.xyz * mat3( viewMatrix );
#endif
#if ${GRAIN_CONDITION}
	vGrain = position * vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
	#ifdef USE_INSTANCING
		vGrain *= length( instanceMatrix[ 0 ].xyz );
	#endif
#endif`,
    fog_pars_fragment: `${chunks.fog_pars_fragment}
#ifdef USE_FOG
	varying vec3 vAirRay;
#endif
#if ${GRAIN_CONDITION}
	varying vec3 vGrain;
	uniform sampler2D surfaceGrain;
#endif`,
    fog_fragment: AIR + (notes ? NOTES_END : PHONE_END),
    map_fragment: swap(chunks.map_fragment, 'texture2D( map, vMapUv )', 'texture( map, vMapUv, litFrame.x )'),
    normal_fragment_maps: swap(chunks.normal_fragment_maps,
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', NORMAL_TEXEL) + GRAIN_NORMAL,
    // Shift the shadow filter's noise every frame, so it averages out.
    shadowmap_pars_fragment: swap(chunks.shadowmap_pars_fragment,
      'dot( position, vec2( 0.06711056', 'dot( position + litFrame.y, vec2( 0.06711056'),
  };
  if (!notes) return extended;
  return {
    ...extended,
    logdepthbuf_pars_fragment: chunks.logdepthbuf_pars_fragment + NOTE_OUTPUTS + NOTES_PARS,
    logdepthbuf_fragment: chunks.logdepthbuf_fragment + NOTES_START,
    lights_fragment_begin: swap(chunks.lights_fragment_begin, '#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )', `
#ifdef RE_Direct
	litLocal = reflectedLight.directDiffuse + reflectedLight.directSpecular;
#endif

#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )`),
    aomap_fragment: chunks.aomap_fragment + LIGHT_NOTES,
  };
}

// Shaders written by hand (sky, sea, sparks) need the same extra outputs.
// One that fills in `surfaceOut` itself is left as it is.
function extendCustomShader(shader) {
  if (this.isRawShaderMaterial || this.isScreenPass) return;
  Object.assign(shader.uniforms, {
    litFrame: { value: frame },
    airSun: { value: airSun },
    airGlow: { value: airGlow },
  });
  const source = shader.fragmentShader;
  if (!/void\s+main\s*\(/.test(source)) return;
  const ownNotes = source.includes('surfaceOut');
  const body = source.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void drawnMain()');
  const outputs = detailed && !source.includes('<logdepthbuf_pars_fragment>') ? NOTE_OUTPUTS : '';
  let ending = PHONE_END;
  if (detailed) {
    ending = ownNotes ? '' : `
#ifdef OPAQUE
	surfaceOut = vec4( 0.5, 0.5, 1.0, 0.0 );
	lightOut = vec4( 0.0, 0.0, 0.0, 1.0 );
	gl_FragColor.a = 1.0;
#else
${FLOATING}
	lightOut = vec4( 0.0, 0.0, 0.0, gl_FragColor.a );
#endif`;
  }
  const kind = this.standsStill ? 'ADDED_LIGHT' : 'LOOSE_PARTICLES';
  shader.fragmentShader = `#define ${kind}\n${outputs}${body}\nvoid main() {\ndrawnMain();\n${ending}\n}`;
}

function extendStockShader(shader) {
  if (this.standsStill) shader.fragmentShader = shader.fragmentShader.replace('#define LOOSE_PARTICLES', '');
  if (this.blending !== THREE.AdditiveBlending) return;
  shader.fragmentShader = `#define ADDED_LIGHT\n${shader.fragmentShader}`;
}

// Three reuses a compiled shader when this key matches.
function shaderKey() {
  return `${this.onBeforeCompile}${this.blending === THREE.AdditiveBlending}${Boolean(this.standsStill)}`;
}

// Call before any material is compiled. `notes` writes the extra pictures
// that ambient shading and reflections are worked out from.
export function installShading({ notes }) {
  const chunks = THREE.ShaderChunk;
  if (!originals) {
    originals = { ...chunks };
    const grain = grainTexture();
    for (const shader of Object.values(THREE.ShaderLib)) {
      Object.assign(shader.uniforms, {
        litFrame: { value: frame },
        airSun: { value: airSun },
        airGlow: { value: airGlow },
        surfaceGrain: { value: grain },
      });
    }
    const { points } = THREE.ShaderLib;
    points.fragmentShader = `#define LOOSE_PARTICLES\n${points.fragmentShader}`;
    THREE.Material.prototype.onBeforeCompile = extendStockShader;
    THREE.Material.prototype.customProgramCacheKey = shaderKey;
    THREE.ShaderMaterial.prototype.onBeforeCompile = extendCustomShader;
  }
  detailed = notes;
  Object.assign(chunks, originals, extendedChunks(originals, notes));
}

// `sharpness` picks finer texture detail when the scene is drawn small and
// enlarged later. `noise` shifts the pattern used to hide steps.
export function setShadingFrame(sharpness, noise) {
  frame.set(sharpness, noise, 0, 0);
}

// Haze: `sun` is its direction, `glow` the color it adds toward the sun and
// `strength` how much of it. Climbing `height` meters leaves about a third
// of the haze behind; 0 keeps it even.
export function setAir({ sun, glow, strength, height }) {
  airSun.set(sun.x, sun.y, sun.z, strength);
  airGlow.set(glow.r, glow.g, glow.b, height > 0 ? 1 / height : 0);
}
