// The hair meshes use layered strips with individual strands in their alpha maps.
// Each shares the rider's head pose. The ends move with the existing sway bone.
import * as THREE from '../../vendor/three/three.min.js';
import { loadModel } from '../../assets/scenery/packed-model.js';

let template;
let request;
export function loadHair() {
  if (!request) {
    const url = new URL('./models/rider-hair.glb', import.meta.url);
    request = loadModel(url).then(({ scene }) => {
      template = scene;
    }).catch((error) => {
      console.warn('Skate could not load its rider hairstyles.', error);
      request = null;
    });
  }
  return request;
}

export function hairstyle(look) {
  // A hat covers the crest but leaves the cropped temples visible.
  if (look.hair === 'mohawk' && look.hat !== 'none') return template?.getObjectByName('buzz');
  return template?.getObjectByName(look.hair);
}

// Compress the crown under the hat. Strands below the rim keep their volume.
function tuck(x, y, z, hat) {
  const around = Math.abs(Math.atan2(z, x + 0.006));
  let rim = -0.013;
  if (hat === 'cap' || hat === 'backCap') rim = 0.024;
  if (hat === 'helmet') rim = 0.048 - 0.083 * THREE.MathUtils.smoothstep(around, 0.5, 2.4);
  const fit = THREE.MathUtils.smoothstep(y, rim - 0.038, rim + 0.004);
  if (!fit) return [x, y, z];
  const crown = Math.min(0.116, y);
  const ring = Math.hypot((x + 0.006) / 0.105, z / 0.092);
  const clearance = Math.sqrt(Math.max(0, 1 - (crown / 0.119) ** 2));
  const compression = THREE.MathUtils.lerp(1, Math.min(1, clearance / Math.max(0.001, ring)), fit);
  return [(x + 0.006) * compression - 0.006, THREE.MathUtils.lerp(y, crown, fit), z * compression];
}

export function fitHairstyle(sculpt, geometry, look, headHeight, bone, skin) {
  const { position, uv } = geometry.attributes;
  const dye = new THREE.Color(look.hairColor);
  const shade = new THREE.Color();
  const cropped = look.hair === 'buzz' || look.hair === 'mohawk';
  for (let i = 0; i < position.count; i += 1) {
    let x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (look.hat !== 'none') [x, y, z] = tuck(x, y, z, look.hat);
    // Hair near the roots receives less light than the exposed top layer.
    const radius = Math.hypot((x + 0.006) / 0.106, y / 0.12, z / 0.093);
    const light = THREE.MathUtils.smoothstep(radius, 0.91, 1.12);
    shade.copy(dye).multiplyScalar(0.76 + 0.55 * light);
    // The left half of the cropped styles' atlas covers the scalp. At game
    // distance the clipped fibers and the skin beneath share the same pixel.
    if (cropped && uv.getX(i) < 0.5) {
      const fade = THREE.MathUtils.smoothstep(uv.getY(i), 0.34, 0.96);
      shade.lerp(skin, 0.53 + 0.44 * fade);
    }
    sculpt.vertex(x, headHeight + y, z, shade, uv.getX(i), uv.getY(i), bone);
  }
  for (let i = 0; i < geometry.index.count; i += 1) sculpt.index.push(geometry.index.getX(i));
}
