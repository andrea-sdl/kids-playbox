import * as THREE from '../../vendor/three/three.min.js';

// Each lap has its own visibility and LOD state. Its trees, rocks and
// lamps occupy identical local positions, so they can use one GPU buffer.
export function copyScenery(source) {
  const copy = source.clone();
  function share(original, instance) {
    if (original.isInstancedMesh) {
      instance.instanceMatrix = original.instanceMatrix;
      instance.instanceColor = original.instanceColor;
    }
    instance.customDepthMaterial = original.customDepthMaterial;
    instance.customDistanceMaterial = original.customDistanceMaterial;
    original.children.forEach((child, i) => share(child, instance.children[i]));
  }
  share(source, copy);
  return copy;
}

// Only static scenery belongs here. The train, chairlift, rider and
// pickups remain independent. A lap moves as a unit at the course seam.
export class SceneryLap extends THREE.Group {
  constructor() {
    super();
    this.matrixAutoUpdate = false;
    this.lastParentMatrix = new THREE.Matrix4();
    this.matrixWorldNeedsUpdate = true;
  }

  updateMatrixWorld() {
    const parent = this.parent;
    if (!this.matrixWorldNeedsUpdate && parent && this.lastParentMatrix.equals(parent.matrixWorld)) return;
    if (parent) this.lastParentMatrix.copy(parent.matrixWorld);
    super.updateMatrixWorld(true);
  }
}

// Water is an opaque horizontal annulus. Every ray to a submerged box
// must cross its solid part, past the camera near plane, before we hide it.
export function belowWater(box, camera, center, waterY, radius) {
  if (box.max.y >= waterY || camera.position.y <= waterY) return false;
  const eye = camera.position;
  const projection = camera.projectionMatrix.elements;
  const nearRadius = camera.near * Math.hypot(1, 1 / projection[0], 1 / projection[5]);
  if (eye.y - waterY <= nearRadius) return false;
  // The entire eye-to-box footprint must fit in the ring's inscribed disk.
  const inside = radius * Math.cos(Math.PI / 72) - 0.1;
  const dx = Math.max(Math.abs(box.min.x - center.x), Math.abs(box.max.x - center.x));
  const dz = Math.max(Math.abs(box.min.z - center.z), Math.abs(box.max.z - center.z));
  if (dx * dx + dz * dz >= inside * inside || Math.hypot(eye.x - center.x, eye.z - center.z) >= inside) return false;
  // Projection to the water plane scales all offsets from the eye by a
  // positive factor. Test the smallest factor against the central 1 m hole.
  const t = (eye.y - waterY) / (eye.y - box.min.y);
  for (const axis of ['x', 'z']) {
    const low = box.min[axis] - eye[axis];
    const high = box.max[axis] - eye[axis];
    if (low >= 0 && eye[axis] + t * low > center[axis] + 1.1) return true;
    if (high <= 0 && eye[axis] + t * high < center[axis] - 1.1) return true;
  }
  return false;
}

// Each angular cell covers a vertical slice of the terrain from the eye.
// Its horizon is the lowest ridge height across that whole slice. A box
// is hidden only when every sight ray crosses the solid mesh beyond the
// near plane and before the box. Work is bounded once per moving frame.
export function terrainOcclusion(vertices, columns, spacing, drop) {
  const rows = vertices.length / (3 * columns);
  const length = (rows - 1) * spacing;
  let left = -Infinity, right = Infinity;
  for (let r = 0; r < rows; r++) {
    left = Math.max(left, vertices[3 * r * columns]);
    right = Math.min(right, vertices[3 * ((r + 1) * columns - 1)]);
  }
  const cells = 64, angularStep = .0625, stride = 8;
  const guard = new Float64Array(cells);
  const horizon = new Float64Array(cells * (1 + Math.ceil(rows / stride)));
  const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  let startRow, layers, firstZ, nearRadius = -1;

  function update(camera, radius) {
    const eye = camera.position;
    last.copy(eye);
    nearRadius = radius;
    const lap = Math.floor(eye.z / length);
    startRow = Math.ceil((eye.z - lap * length + radius + .05) / spacing);
    firstZ = lap * length + startRow * spacing;
    layers = 0;
    for (let row = startRow; row < rows; row += stride) {
      const dz = lap * length + row * spacing - eye.z;
      const start = 3 * row * columns, end = start + 3 * (columns - 1);
      const verticalOrigin = eye.y + lap * drop;
      const cellWidth = angularStep * dz;
      let i = start;
      for (let c = 0; c < cells; c++) {
        const x0 = eye.x + (c - cells / 2) * cellWidth, x1 = x0 + cellWidth;
        const id = layers * cells + c;
        horizon[id] = layers === 0 ? -Infinity : horizon[id - cells];
        if (layers === 0) guard[c] = Infinity;
        // The entire eye-to-row segment must stay over the authored land.
        if (x0 < left || x1 > right) continue;
        while (i < end - 3 && vertices[i + 3] < x0) i += 3;
        let low = Infinity, high = -Infinity;
        for (let j = i; j < end && vertices[j] <= x1; j += 3) {
          const slope = (vertices[j + 4] - vertices[j + 1]) / (vertices[j + 3] - vertices[j]);
          const a = vertices[j + 1] + (Math.max(x0, vertices[j]) - vertices[j]) * slope;
          const b = vertices[j + 1] + (Math.min(x1, vertices[j + 3]) - vertices[j]) * slope;
          low = Math.min(low, a, b);
          high = Math.max(high, a, b);
        }
        if (layers === 0) guard[c] = (high - verticalOrigin + .08) / dz;
        else horizon[id] = Math.max(horizon[id], (low - verticalOrigin - .08) / dz);
      }
      layers++;
    }
  }

  return (box, camera) => {
    const eye = camera.position, z0 = box.min.z - eye.z;
    if (eye.x < left || eye.x > right || z0 < 20) return false;
    const p = camera.projectionMatrix.elements;
    const radius = camera.near * Math.sqrt(1 + 1 / (p[0] * p[0]) + 1 / (p[5] * p[5]));
    if (!last.equals(eye) || radius !== nearRadius) update(camera, radius);
    const layer = Math.min(layers - 1, Math.floor((box.min.z - firstZ - .1) / (spacing * stride)));
    if (layer < 1) return false;
    const z1 = box.max.z - eye.z, x0 = box.min.x - eye.x, x1 = box.max.x - eye.x;
    const c0 = Math.floor(Math.min(x0 / z0, x0 / z1) / angularStep + cells / 2);
    const c1 = Math.floor(Math.max(x1 / z0, x1 / z1) / angularStep + cells / 2);
    if (c0 < 0 || c1 >= cells) return false;
    const y0 = box.min.y - eye.y, y1 = box.max.y - eye.y;
    const bottom = Math.min(y0 / z0, y0 / z1), top = Math.max(y1 / z0, y1 / z1);
    for (let c = c0; c <= c1; c++) {
      if (bottom <= guard[c] || top >= horizon[layer * cells + c]) return false;
    }
    return true;
  };
}

const position = new THREE.Vector3();
const clip = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const partitions = new WeakMap();

// Bounds cover whole consecutive triangles. The submitted index stream is
// always a contiguous subrange of the authored geometry, in its original order.
function indexBands(geometry) {
  if (partitions.has(geometry)) return partitions.get(geometry);
  const bands = [];
  partitions.set(geometry, bands);
  const index = geometry.index;
  if (!index || index.count < 6000 || geometry.drawRange.start || geometry.drawRange.count !== Infinity) return bands;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (geometry.boundingBox.max.z - geometry.boundingBox.min.z < 75) return bands;
  const source = geometry.attributes.position;
  let start = 0, box = new THREE.Box3();
  let anchorX = 0, anchorZ = 0;
  for (let i = 0; i < index.count; i += 3) {
    position.fromBufferAttribute(source, index.getX(i));
    // Keep an entire prop together when possible. A jump to a new street
    // block starts a band even if the previous shop had only one triangle.
    if (i > start && (Math.abs(position.x - anchorX) > 58 || Math.abs(position.z - anchorZ) > 58 || i - start >= 1536)) {
      bands.push({ start, end: i, box: box.expandByScalar(.04) });
      start = i;
      box = new THREE.Box3();
    }
    if (i === start) { anchorX = position.x; anchorZ = position.z; }
    box.expandByPoint(position);
    box.expandByPoint(position.fromBufferAttribute(source, index.getX(i + 1)));
    box.expandByPoint(position.fromBufferAttribute(source, index.getX(i + 2)));
  }
  bands.push({ start, end: index.count, box: box.expandByScalar(.04) });
  return bands;
}

const worldBox = new THREE.Box3();
function trimDraw(mesh, camera, bands, occluded, ranges) {
  clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
  frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
  if (!ranges.split) {
    let first = 0, last = bands.length - 1;
    const visible = (band) => frustum.intersectsBox(band.box)
      && (!occluded || !occluded(placeBound(band.box, mesh), camera));
    while (first <= last && !visible(bands[first])) first++;
    while (last > first && !visible(bands[last])) last--;
    const start = bands[first]?.start || 0;
    mesh.geometry.setDrawRange(start, first <= last ? bands[last].end - start : 0);
    return;
  }
  const gap = Math.max(240, mesh.geometry.index.count / 180);
  ranges.length = 0;
  let start = -1, end = 0;
  for (const band of bands) {
    if (!frustum.intersectsBox(band.box)) continue;
    if (occluded && occluded(placeBound(band.box, mesh), camera)) continue;
    if (start < 0) start = band.start;
    else if (!mesh.material.transparent && band.start - end > gap) {
      ranges.push(start, end - start);
      start = band.start;
    }
    end = band.end;
  }
  if (start >= 0) ranges.push(start, end - start);
  mesh.geometry.setDrawRange(ranges[0] ?? 0, ranges[1] ?? 0);
}

function finishRanges(renderer, scene, camera, mesh, material, group, ranges) {
  const geo = mesh.geometry;
  try {
    for (let i = 2; i < ranges.length; i += 2) {
      geo.setDrawRange(ranges[i], ranges[i + 1]);
      renderer.renderBufferDirect(camera, scene, geo, material, mesh, group);
    }
  } finally {
    geo.setDrawRange(0, Infinity);
    ranges.length = 0;
  }
}

function fixedVertices(mesh) {
  const mat = mesh.material;
  return mesh.isMesh && !mesh.isSkinnedMesh && !mesh.morphTargetInfluences && !Array.isArray(mat)
    && !mat.displacementMap && !mat.isShaderMaterial
    && (mesh.userData.fixedScenery || mat.userData.windMargin || mat.userData.worldSink || mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile);
}

function boundsFor(mesh) {
  const source = mesh.isInstancedMesh ? mesh : mesh.geometry;
  if (!source.boundingBox) source.computeBoundingBox();
  let margin = .04;
  if (mesh.material.userData.windMargin && mesh.isInstancedMesh) {
    let scale = 0;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      scale = Math.max(scale, matrix.getMaxScaleOnAxis());
    }
    margin += scale * mesh.material.userData.windMargin;
  }
  return source.boundingBox.clone().expandByScalar(margin);
}

// Hardware handles a contiguous draw efficiently. With a software rasterizer,
// skipping individual instances and gaps repays the extra submission work.
export function softwareRasterizer(renderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(name);
}

export function sceneryCamera(camera, sun, detailed = false, mobile = false) {
  const main = new THREE.Frustum(), shadow = new THREE.Frustum();
  const lightCamera = sun.shadow.camera.clone();
  let active = false;
  return {
    camera,
    detailed,
    // Trim smaller road and building batches where mobile vertex throughput is limited.
    rangeThreshold: mobile ? 9000 : 60000,
    frame: 0,
    update() {
      active = true;
      this.frame++;
      camera.updateMatrixWorld();
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      main.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
      if (!detailed) return;
      lightCamera.position.copy(sun.position);
      lightCamera.lookAt(sun.target.position);
      lightCamera.updateMatrixWorld();
      clip.multiplyMatrices(sun.shadow.camera.projectionMatrix, lightCamera.matrixWorldInverse);
      shadow.setFromProjectionMatrix(clip, sun.shadow.camera.coordinateSystem, sun.shadow.camera.reversedDepth);
    },
    close() { active = false; },
    matches(other) { return active && other.planes?.every((plane, i) => plane.equals(main.planes[i])); },
    lightPass(other) { return active && other === sun.shadow.getFrustum(); },
    inLight(box) { return sun.castShadow && shadow.intersectsBox(box); },
    inView(box) { return main.intersectsBox(box); },
  };
}

function placeBound(local, mesh) {
  const m = mesh.matrixWorld.elements;
  if (m[0] === 1 && m[5] === 1 && m[10] === 1 && !(m[1] || m[2] || m[4] || m[6] || m[8] || m[9])) {
    worldBox.min.set(local.min.x + m[12], local.min.y + m[13], local.min.z + m[14]);
    worldBox.max.set(local.max.x + m[12], local.max.y + m[13], local.max.z + m[14]);
  } else {
    worldBox.copy(local).applyMatrix4(mesh.matrixWorld);
  }
  // The far shore shader lowers its meshes with viewing distance.
  worldBox.min.y -= mesh.material.userData.worldSink || 0;
  return worldBox;
}

const instanceBounds = new WeakMap();
function boxesForInstances(mesh) {
  const matrices = mesh.instanceMatrix;
  let cache = instanceBounds.get(matrices);
  if (!cache) { cache = new Map(); instanceBounds.set(matrices, cache); }
  const margin = mesh.material.userData.windMargin || 0;
  let entry = cache.get(mesh.geometry);
  if (entry?.margin === margin && entry.boxes.length === mesh.count) return entry.boxes;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const padded = mesh.geometry.boundingBox.clone().expandByScalar(margin + .002);
  const at = new THREE.Matrix4(), boxes = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, at);
    boxes.push(padded.clone().applyMatrix4(at));
  }
  cache.set(mesh.geometry, { boxes, margin });
  return boxes;
}

function instanceList(mesh) {
  const matrices = mesh.instanceMatrix;
  const colors = mesh.instanceColor;
  const count = mesh.count;
  let selected, boxes;
  function apply(filter) {
    if (!selected) {
      if (!filter) return;
      selected = Int32Array.from({ length: count }, (_, i) => i);
      boxes = boxesForInstances(mesh);
    }
    let n = 0, changed = false;
    for (let i = 0; i < count; i++) {
      if (filter && !filter(placeBound(boxes[i], mesh))) continue;
      if (selected[n] !== i) changed = true;
      selected[n++] = i;
    }
    if (n === mesh.count && !changed) return;
    mesh.count = n;
    if (!n) return;
    if (mesh.instanceMatrix === matrices) {
      mesh.instanceMatrix = matrices.clone().setUsage(THREE.DynamicDrawUsage);
      if (colors) mesh.instanceColor = colors.clone().setUsage(THREE.DynamicDrawUsage);
    }
    for (let j = 0; j < n; j++) {
      const i = selected[j];
      mesh.instanceMatrix.array.set(matrices.array.subarray(i * 16, i * 16 + 16), j * 16);
      if (colors) mesh.instanceColor.array.set(colors.array.subarray(i * 3, i * 3 + 3), j * 3);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
  }
  return apply;
}

// Cull color and shadow separately. The renderer asks for each pass's
// frustum before it uploads instance attributes and sorts its draw list.
export function prepareScenery(group, view, occluded) {
  group.traverse((mesh) => {
    if (!fixedVertices(mesh)) return;
    const geometry = mesh.geometry;
    if (geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    const count = (geometry.index?.count ?? geometry.attributes.position.count) * (mesh.count ?? 1);
    if (count < 900) return;
    const box = boundsFor(mesh);
    const staticInstances = mesh.isInstancedMesh && !mesh.morphTexture && !geometry.isInstancedBufferGeometry
      && !Object.values(geometry.attributes).some((attribute) => attribute.isInstancedBufferAttribute);
    const compact = view.detailed && staticInstances && mesh.count > 1 && count > 9000 ? instanceList(mesh) : null;
    const intersects = mesh.intersectsFrustum;
    let packedFrame = -1;
    mesh.intersectsFrustum = function (volume) {
      if (!intersects.call(mesh, volume)) return false;
      const main = view.matches(volume);
      if (!main && !view.lightPass(volume)) {
        if (compact) compact(null);
        packedFrame = -1;
        return true;
      }
      if (main && occluded(placeBound(box, mesh), view.camera)) return false;
      if (compact && packedFrame !== view.frame) {
        compact((b) => (mesh.castShadow && view.inLight(b)) || (view.inView(b) && !occluded(b, view.camera)));
        packedFrame = view.frame;
      }
      return !mesh.isInstancedMesh || mesh.count > 0;
    };
    if (!view.detailed && count < view.rangeThreshold) return;
    const bands = mesh.isInstancedMesh || mesh.material.userData.windMargin || mesh.material.userData.worldSink ? [] : indexBands(geometry);
    if (bands.length < 2) return;
    const ranges = [];
    ranges.split = view.detailed;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      trimDraw(mesh, camera, bands, camera === view.camera ? occluded : null, ranges);
    };
    mesh.onAfterRender = (renderer, scene, camera, geo, mat, group) => finishRanges(renderer, scene, camera, mesh, mat, group, ranges);
    mesh.onBeforeShadow = (renderer, object, camera, lightCamera) => trimDraw(mesh, lightCamera, bands, null, ranges);
    mesh.onAfterShadow = (renderer, object, camera, lightCamera, geo, mat, group) => finishRanges(renderer, null, lightCamera, mesh, mat, group, ranges);
  });
}
