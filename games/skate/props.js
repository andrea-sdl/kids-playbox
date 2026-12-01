import * as THREE from '../../vendor/three/three.min.js';

// Many shapes merged into one mesh with a color per shape: one draw call.
export class Props {
  constructor() {
    this.parts = [];
    this.palette = new Map();
  }

  // `shade` darkens the underside of the shape (0 to 1). `tile` lays a
  // repeating picture over it, one copy every `tile` meters, whichever
  // way each face points (for walls and roofs).
  add(geometry, matrix, color, shade = 0, tile = 0) {
    // Cloning a Three.js primitive constructs its default mesh first.
    // Keep independent storage for the attributes the transform writes.
    const part = new THREE.BufferGeometry();
    part.type = geometry.type;
    part.setIndex(geometry.index);
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (name === 'color' || (name === 'uv' && tile > 0)) continue;
      const transformed = name === 'position' || name === 'normal' || name === 'tangent';
      part.setAttribute(name, transformed || attribute.isInterleavedBufferAttribute ? attribute.clone() : attribute);
    }
    const heights = geometry.attributes.position;
    part.applyMatrix4(matrix);
    let tint = color;
    if (!color?.isColor) {
      if (!this.palette.has(color)) this.palette.set(color, new THREE.Color(color));
      tint = this.palette.get(color);
    }
    const count = part.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const light = 1 - shade * (0.5 - heights.getY(i));
      colors[i * 3] = tint.r * light;
      colors[i * 3 + 1] = tint.g * light;
      colors[i * 3 + 2] = tint.b * light;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (tile > 0) {
      const at = part.attributes.position;
      const facing = part.attributes.normal;
      const uv = new Float32Array(count * 2);
      for (let i = 0; i < count; i += 1) {
        const nx = Math.abs(facing.getX(i));
        const ny = Math.abs(facing.getY(i));
        const nz = Math.abs(facing.getZ(i));
        let across = at.getX(i);
        let up = at.getY(i);
        if (ny > nx && ny > nz) {
          up = at.getZ(i);
        } else if (nx > nz) {
          across = at.getZ(i);
        }
        uv[i * 2] = across / tile;
        uv[i * 2 + 1] = up / tile;
      }
      part.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (!part.attributes.uv) {
      part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    this.parts.push(part);
  }

  mesh(material, { cast = true, receive = true } = {}) {
    if (this.parts.length === 0) {
      return null;
    }
    const geometry = mergeParts(this.parts);
    // The source pieces have only lived on the CPU. Several building
    // detail levels can read one piece before the batch drops its references.
    this.parts.length = 0;
    this.palette.clear();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}

// A batch contains static scenery with the same vertex layout. Allocate the
// final buffers once, including indices for authored triangle soups.
function mergeParts(parts) {
  let vertices = 0;
  let indices = 0;
  for (const part of parts) {
    vertices += part.attributes.position.count;
    indices += part.index?.count ?? part.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(parts[0].attributes)) {
    const values = new attribute.array.constructor(vertices * attribute.itemSize);
    let at = 0;
    for (const part of parts) {
      const source = part.attributes[name].array;
      values.set(source, at);
      at += source.length;
    }
    const result = new THREE.BufferAttribute(values, attribute.itemSize, attribute.normalized);
    result.gpuType = attribute.gpuType;
    merged.setAttribute(name, result);
  }
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  let at = 0;
  let base = 0;
  for (const part of parts) {
    const count = part.attributes.position.count;
    const source = part.index?.array;
    if (source) {
      for (let i = 0; i < source.length; i++) index[at++] = base + source[i];
    } else {
      for (let i = 0; i < count; i++) index[at++] = base + i;
    }
    base += count;
  }
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  return merged;
}
