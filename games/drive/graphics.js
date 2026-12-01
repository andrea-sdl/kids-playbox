import * as THREE from '../../vendor/three/three.min.js';
import { phoneRenderProfile, retinaPixelRatio } from '../../gfx/frame-quality.js';

// Device capabilities set the ceiling. Frame timing chooses a level within it.
export const DRIVE_LEVELS = [
  {
    name: 'full',
    scale: 1,
    samples: 4,
    detailedLens: true,
    bloom: true,
    shadowInterval: 1,
    lod: 1,
    distance: Infinity,
    flakes: 2400,
  },
  {
    name: 'balanced',
    scale: 0.86,
    samples: 2,
    detailedLens: true,
    bloom: true,
    shadowInterval: 2,
    lod: 0.83,
    distance: 620,
    flakes: 1600,
  },
  {
    name: 'reduced',
    scale: 0.72,
    samples: 0,
    detailedLens: false,
    bloom: false,
    shadowInterval: 2,
    lod: 0.64,
    distance: 460,
    flakes: 900,
  },
  {
    name: 'minimum',
    scale: 0.6,
    samples: 0,
    detailedLens: false,
    bloom: false,
    shadowInterval: 0,
    lod: 0.45,
    distance: 325,
    flakes: 480,
  },
];

export function driveDevice({ dpr, shortSide, coarse, cores, memory }) {
  const constrained = (cores > 0 && cores <= 2) || (memory > 0 && memory <= 2);
  const low =
    constrained || shortSide < 700 || coarse || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4);
  if (!low) {
    return {
      name: 'high',
      maxRatio: Math.min(dpr, 2),
      pixels: 5_000_000,
      initial: 0,
      bestLevel: 0,
      msaa: 4,
      shadowSize: 2048,
      sceneryShadows: true,
    };
  }
  return {
    name: 'low',
    ...phoneRenderProfile(dpr, constrained),
    msaa: 0,
    shadowSize: constrained ? 512 : 1024,
    sceneryShadows: false,
  };
}

export function drivePixelRatio(device, level, width, height) {
  if (device.retina) return retinaPixelRatio(device, level, width, height);
  const native = Math.min(device.maxRatio, Math.sqrt(device.pixels / Math.max(1, width * height)));
  return Math.round(native * DRIVE_LEVELS[level].scale * 1000) / 1000;
}

// The first rendered frame after a load or pause establishes a timestamp.
// The overlay and the controller receive the same subsequent intervals.
export function driveFrameClock(controller, applyBudget) {
  let previous = null;
  return {
    reset() {
      previous = null;
      controller.reset();
    },
    measure(now) {
      const elapsed = previous === null ? 0 : now - previous;
      previous = now;
      if (elapsed > 0 && controller.sample(elapsed)) applyBudget();
      return elapsed;
    },
  };
}

// These lists contain scenery only. Road geometry, the car,
// pickups, and the distant panorama continue to draw at every level.
export function driveScenery(world) {
  const chunks = [],
    lods = [];
  world.updateMatrixWorld(true);
  world.traverse((part) => {
    if (part.isLOD) {
      // The collection runs again when the art arrives. Keep the original
      // switch distances so repeated tier changes remain reversible.
      part.userData.fullDistances ??= part.levels.map((level) => level.distance);
      lods.push(part);
    }
    if (part.userData.sceneryChunk) {
      const sphere = part.boundingSphere || part.geometry.boundingSphere;
      chunks.push({
        sphere: sphere.clone().applyMatrix4(part.matrixWorld),
        display: part.userData.shopDisplay,
        setVisible: (visible) => { part.visible = visible; },
      });
    } else if (part.userData.sceneryDistricts) {
      for (let id = 0; id < part.instanceCount; id += 1) {
        const sphere = part.getBoundingSphereAt(part.getGeometryIdAt(id), new THREE.Sphere()).applyMatrix4(part.matrixWorld);
        chunks.push({
          sphere,
          display: part.userData.shopDisplays?.has(id),
          setVisible: (visible) => part.setVisibleAt(id, visible),
        });
      }
    }
  });
  let range = Infinity,
    displayRange = Infinity,
    oldX = Infinity,
    oldZ = Infinity;
  return {
    use(level) {
      const settings = DRIVE_LEVELS[level];
      for (const lod of lods) {
        lod.levels.forEach((entry, i) => {
          // Keep the coarse canopy on the horizon beyond the detailed leaves.
          const scale = i === lod.levels.length - 1 ? Math.max(0.72, settings.lod) : settings.lod;
          entry.distance = lod.userData.fullDistances[i] * scale;
        });
      }
      range = settings.distance;
      // Shelves, bike spokes and coffee cups occupy only a few pixels down the street.
      displayRange = range;
      if (level >= 2) displayRange = 90 * settings.lod;
      oldX = Infinity;
      if (!Number.isFinite(range)) for (const chunk of chunks) chunk.setVisible(true);
    },
    follow(x, z) {
      if (!Number.isFinite(range) || (x - oldX) ** 2 + (z - oldZ) ** 2 < 64) return;
      oldX = x;
      oldZ = z;
      for (const { setVisible, display, sphere } of chunks) {
        const far = (display ? displayRange : range) + sphere.radius;
        setVisible((x - sphere.center.x) ** 2 + (z - sphere.center.z) ** 2 < far * far);
      }
    },
  };
}
