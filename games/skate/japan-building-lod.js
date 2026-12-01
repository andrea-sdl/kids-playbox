// The same authored facade supplies each distance level. Roof edges,
// recessed windows, cloth signs and the pagoda's finial retain their
// coordinates as the smaller details disappear.
import * as THREE from '../../vendor/three/three.min.js';

function plan(lot) {
  if (lot.temple) return 'temple';
  if (lot.tenant) return lot.tenant;
  if (lot.house) return 'house-' + lot.variant;
  return 'shop-' + lot.variant;
}

function partition(items, key) {
  const groups = new Map();
  for (const item of items) {
    const id = key(item);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
}

function cellBounds(array, start) {
  let lo = Infinity, hi = -1;
  for (let i = start; i < start + 6; i += 1) {
    lo = Math.min(lo, array[i]);
    hi = Math.max(hi, array[i]);
  }
  return [lo, hi];
}

// Roof faces, lanterns and curtains use regular rows of quads. Retain the
// perimeter of every face, including separate faces on hipped roofs.
// Irregular meshes keep their existing topology.
function gridPatch(triangles, offset, base) {
  const [lo, hi] = cellBounds(triangles, offset);
  const stride = hi - lo - 1, cols = stride - 1;
  if (lo !== base || cols < 2) return null;
  const rowSize = cols * 6;
  let rows = 0;
  while (offset + (rows + 1) * rowSize <= triangles.length) {
    const expected = base + rows * stride;
    const [l, r] = cellBounds(triangles, offset + rows * rowSize);
    if (l !== expected || r !== expected + stride + 1) break;
    const [last, end] = cellBounds(triangles, offset + (rows + 1) * rowSize - 6);
    if (last !== expected + cols - 1 || end !== expected + 2 * stride - 1) break;
    rows += 1;
  }
  if (!rows) return null;
  const [a, b, c] = Array.from(triangles.slice(offset, offset + 3), (i) => i - base);
  const du = (i) => i % stride, dv = (i) => Math.floor(i / stride);
  const winding = (du(b) - du(a)) * (dv(c) - dv(a)) - (dv(b) - dv(a)) * (du(c) - du(a));
  return { rows, cols, stride, winding };
}

function reducedGrid(shape, far) {
  const count = shape.attributes.position.count;
  if (count < 80 || !shape.index || shape.index.count % 6) return shape;
  const triangles = shape.index.array;
  const ids = [], used = new Map(), vertices = [];
  function corner(id) {
    if (!used.has(id)) {
      used.set(id, vertices.length);
      vertices.push(id);
    }
    return used.get(id);
  }
  let offset = 0, base = 0;
  while (offset < triangles.length) {
    const patch = gridPatch(triangles, offset, base);
    if (!patch) return shape;
    const { rows, cols, stride, winding } = patch;
    if (base + (rows + 1) * stride > count) return shape;
    const across = Math.ceil(cols / (far ? 6 : 16));
    const down = Math.ceil(rows / (far ? 3 : 6));
    for (let v = 0; v < rows; v += down) {
      const next = Math.min(rows, v + down);
      for (let u = 0; u < cols; u += across) {
        const right = Math.min(cols, u + across);
        const tl = corner(base + v * stride + u), tr = corner(base + v * stride + right);
        const bl = corner(base + next * stride + u), br = corner(base + next * stride + right);
        if (winding > 0) ids.push(tl, tr, bl, tr, br, bl);
        else ids.push(tl, bl, tr, tr, bl, br);
      }
    }
    base += (rows + 1) * stride;
    offset += rows * cols * 6;
  }
  const geo = new THREE.BufferGeometry();
  for (const [key, src] of Object.entries(shape.attributes)) {
    const values = new Float32Array(vertices.length * src.itemSize);
    vertices.forEach((v, i) => {
      for (let k = 0; k < src.itemSize; k += 1) values[i * src.itemSize + k] = src.getComponent(v, k);
    });
    geo.setAttribute(key, new THREE.BufferAttribute(values, src.itemSize));
  }
  geo.setIndex(ids);
  geo.computeVertexNormals();
  return geo;
}

function stillVisible(shape, part, far) {
  if (part === 'small' || part === 'shopLights') return false;
  if (!shape.boundingBox) shape.computeBoundingBox();
  const size = shape.boundingBox.getSize(new THREE.Vector3());
  const [length, breadth] = [size.x, size.y, size.z].sort((a, b) => b - a);
  // Long narrow posts still break the skyline; fine mullions merge into
  // the glass at a distance. Structural masonry always stays continuous.
  if (part === 'plaster' || part === 'walls' || part === 'tiles') return true;
  if (far) {
    // At 245 m a 30 cm bracket is about one screen pixel. The canopy,
    // doors, window panels and shop curtains are still clearly resolved.
    if (shape.boundingBox.min.y > 15) return true;
    return breadth > 0.42 && length > 0.82;
  }
  return (length > 0.26 && breadth > 0.063) || length > 1.6;
}

// At long range the separate pieces around each window jamb can be drawn
// as one recessed volume per storey. The actual glazing and sash panels
// still sit in front, and the original gables close the ends of the roof.
function houseShell(batch, source) {
  const storeys = [new THREE.Box3(), new THREE.Box3()];
  for (const shape of source) {
    if (shape.type !== 'BoxGeometry') {
      batch.parts.push(shape);
      continue;
    }
    if (!shape.boundingBox) shape.computeBoundingBox();
    const bounds = shape.boundingBox;
    const upper = bounds.min.y >= 3.37;
    storeys[Number(upper)].union(bounds);
  }
  const tint = new THREE.Color().fromBufferAttribute(source[0].attributes.color, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const bounds of storeys) {
    if (bounds.isEmpty()) continue;
    const size = bounds.getSize(new THREE.Vector3());
    // The rear of a window is 25 cm behind the building line.
    const inset = 0.53;
    const matrix = new THREE.Matrix4().makeScale(size.x - inset, size.y, size.z - inset);
    matrix.setPosition(bounds.getCenter(new THREE.Vector3()));
    batch.add(box, matrix, tint, 0, 2.1);
  }
  box.dispose();
}

function compileBuilding(lot, Props, materials, build) {
  const batches = Object.fromEntries(Object.keys(materials).map((part) => [part, new Props()]));
  build(lot, batches);
  const levels = { full: [], street: [], distant: [] };
  for (const [part, batch] of Object.entries(batches)) {
    if (!batch.parts.length) continue;
    for (const depth of ['street', 'distant']) {
      const simplified = new Props();
      const far = depth === 'distant';
      if (far && lot.house && part === 'plaster') {
        houseShell(simplified, batch.parts);
      } else {
        for (const shape of batch.parts) {
          if (stillVisible(shape, part, far)) simplified.parts.push(reducedGrid(shape, far));
        }
      }
      if (simplified.parts.length) levels[depth].push([part, simplified.mesh(materials[part]).geometry]);
    }
    levels.full.push([part, batch.mesh(materials[part]).geometry]);
  }
  return levels;
}

function centerOf(lots) {
  const bounds = new THREE.Box3();
  for (const lot of lots) bounds.expandByPoint(new THREE.Vector3(lot.x, lot.floor + 3, lot.z));
  return bounds.getCenter(new THREE.Vector3());
}

function localMatrix(lot, center) {
  const matrix = new THREE.Matrix4().makeRotationY(lot.yaw ?? -lot.side * Math.PI / 2);
  return matrix.setPosition(lot.x - center.x, lot.floor - center.y, lot.z - center.z);
}

function shadows(mesh, part) {
  mesh.castShadow = part !== 'windows' && part !== 'shopLights';
  mesh.receiveShadow = true;
  return mesh;
}

// Full-resolution geometry is shared across storefronts and lap copies.
function closeBlock(lots, templates, center, materials) {
  const block = new THREE.Group();
  for (const [key, locations] of partition(lots, plan)) {
    const placements = locations.map((lot) => localMatrix(lot, center));
    for (const [part, geo] of templates.get(key).full) {
      let mesh;
      if (placements.length === 1) {
        mesh = new THREE.Mesh(geo, materials[part]);
        mesh.applyMatrix4(placements[0]);
      } else {
        mesh = new THREE.InstancedMesh(geo, materials[part], placements.length);
        placements.forEach((at, i) => mesh.setMatrixAt(i, at));
        mesh.computeBoundingSphere();
      }
      block.add(shadows(mesh, part));
    }
  }
  return block;
}

// Merge the simpler exterior meshes by material within this neighborhood.
// A distant row then takes the same draw calls as one of its buildings.
function exteriorBlock(lots, templates, depth, center, Props, materials) {
  const block = new THREE.Group();
  const batches = new Map();
  for (const lot of lots) {
    const at = localMatrix(lot, center);
    for (const [part, geo] of templates.get(plan(lot))[depth]) {
      if (!batches.has(part)) batches.set(part, new Props());
      batches.get(part).parts.push(geo.clone().applyMatrix4(at));
    }
  }
  for (const [part, batch] of batches) block.add(shadows(batch.mesh(materials[part]), part));
  return block;
}

export function buildingNeighborhoods(sites, Props, materials, build) {
  const templates = new Map();
  for (const [key, lots] of partition(sites, plan)) {
    templates.set(key, compileBuilding(lots[0], Props, materials, build));
  }
  const village = new THREE.Group();
  for (const district of partition(sites, (lot) => Math.floor(lot.z / 160)).values()) {
    const districtCenter = centerOf(district);
    const street = new THREE.Group();
    for (const lots of partition(district, (lot) => Math.floor(lot.z / 40)).values()) {
      const center = centerOf(lots);
      const lod = new THREE.LOD();
      lod.position.copy(center).sub(districtCenter);
      lod.addLevel(closeBlock(lots, templates, center, materials), 0);
      lod.addLevel(exteriorBlock(lots, templates, 'street', center, Props, materials), 72, 0.12);
      street.add(lod);
    }
    const lod = new THREE.LOD();
    lod.position.copy(districtCenter);
    lod.addLevel(street, 0);
    lod.addLevel(exteriorBlock(district, templates, 'distant', districtCenter, Props, materials), 245, 0.12);
    village.add(lod);
  }
  // Neighborhoods now own the merged exterior copies. The full-resolution
  // templates are still referenced by live meshes and follow world disposal.
  for (const { street, distant } of templates.values()) {
    for (const [, geometry] of [...street, ...distant]) geometry.dispose();
  }
  return village;
}
