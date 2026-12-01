import * as THREE from '../../vendor/three/three.min.js';
import { loadModel } from '../../assets/scenery/packed-model.js';
import { decalTexture } from './textures.js';

const templates = new Map();

const requests = new Map();

export function loadVehicleModel(design) {
  if (!requests.has(design)) {
    const url = new URL(`./models/${design}.glb`, import.meta.url);
    const request = loadModel(url).then(({ scene }) => {
      templates.set(design, scene);
    }).catch((error) => {
      requests.delete(design);
      throw error;
    });
    requests.set(design, request);
  }
  return requests.get(design);
}

// The Racer uses the Comet's wheels. The Rover uses the Racer's driver.
export function loadModelsForCar(design) {
  if (design === 'comet') return loadVehicleModel('comet');
  if (design === 'rover') return loadVehicleModel('racer');
  return Promise.all([loadVehicleModel('comet'), loadVehicleModel('racer')]);
}

function instance(template, name) {
  const part = template.getObjectByName(name).clone();
  part.traverse((mesh) => {
    if (!mesh.isMesh) return;
    mesh.userData.sharedGeometry = true;
    mesh.userData.sharedMaterial = true;
    mesh.castShadow = !mesh.material.transparent;
    mesh.receiveShadow = true;
  });
  return part;
}

export function roverDriver() {
  const template = templates.get('racer');
  if (!template?.getObjectByName('SeatedDriver')) return null;
  const driver = instance(template, 'SeatedDriver');
  driver.position.set(-0.61, 0.65, -0.32);
  driver.scale.setScalar(0.87);
  return driver;
}

export function coupeBody(design, paint, custom) {
  const template = templates.get(design);
  if (!template) return null;
  const shell = instance(template, 'Shell');
  paint.vertexColors = false;
  if (design === 'racer') paint.side = THREE.FrontSide;
  if (paint.map && design === 'comet') paint.map.channel = 2;
  if (custom.decal !== 'none') {
    // Project the garage graphic onto the door panels. A normal mask
    // leaves the bonnet and roof clear, including where they curve.
    const wrap = decalTexture(custom.decal, custom.decalColor);
    paint.userData.decal = wrap;
    paint.onBeforeCompile = (shader) => {
      shader.uniforms.doorArt = { value: wrap };
      shader.vertexShader = 'varying vec3 panelPoint; varying float panelSide;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n panelPoint = position; panelSide = abs(normal.x);');
      shader.fragmentShader = 'uniform sampler2D doorArt; varying vec3 panelPoint; varying float panelSide;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec4 ink = texture2D(doorArt, vec2(panelPoint.z / 4.65 + 0.5, (panelPoint.y - 0.12) / 0.92));
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a * smoothstep(0.35, 0.76, panelSide));
      `);
    };
  }
  let headlamps, tailLamps;
  shell.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.material.name.startsWith('Paint ')) {
      mesh.material = paint;
    } else if (mesh.material.name === 'Brakelight') {
      tailLamps = mesh.material.clone();
      mesh.material = tailLamps;
    } else if (mesh.material.name === 'Headlight') {
      headlamps = mesh.material.clone();
      mesh.material = headlamps;
    } else {
      return;
    }
    mesh.userData.sharedMaterial = false;
  });
  function lightState(night, braking) {
    if (headlamps) headlamps.emissiveIntensity = night ? 4.5 : 1.1;
    if (tailLamps) tailLamps.emissiveIntensity = braking ? 6.0 : night ? 2.8 : 1.1;
  }
  const bounds = new THREE.Box3().setFromObject(shell);
  const ray = new THREE.Raycaster();
  function deck(z) {
    ray.set(new THREE.Vector3(0, 3, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(shell, true)[0]?.point.y ?? 0.65;
  }
  return { shell, front: bounds.max.z, back: bounds.min.z, deck, lightState };
}

export function roadWheel(radius, width, side, rim) {
  const template = templates.get('comet');
  if (!template) return null;
  const spin = instance(template, 'Wheel');
  const brake = instance(template, 'Brake');
  for (const part of [spin, brake]) part.scale.set(-side * width / 0.32, radius / 0.349, radius / 0.349);
  spin.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.name.startsWith('Rim')) return;
    mesh.material = rim;
    mesh.userData.sharedMaterial = false;
  });
  return { spin, brake };
}
