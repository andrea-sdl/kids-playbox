// Fixed sunlight gives each crater a permanent place in the shadow map. Clear
// and redraw only the texels touched by a moving caster's old or new silhouette.
export function rangeShadows(T) {
  const scenery = new T.Group();
  const actors = [];
  const fixed = [];
  const center = new T.Vector3(), sphere = new T.Sphere(), box = new T.Box3();
  const bounds = new T.Vector4(), dirty = new T.Vector4();
  let sun, valid = false;
  function track(mesh) {
    // All poses of an articulated part fit its origin-centered sphere. The
    // slingshot's draw moves its arms by less than one additional world unit.
    box.setFromObject(mesh);
    const origin = mesh.getWorldPosition(center);
    const radius = Math.hypot(...['x', 'y', 'z'].map((axis) =>
      Math.max(Math.abs(box.min[axis] - origin[axis]), Math.abs(box.max[axis] - origin[axis]))));
    const casters = [];
    mesh.traverse((part) => { if (part.isMesh && part.castShadow) casters.push(part); });
    actors.push({ mesh, casters, enabled: true, radius: radius + 1, position: new T.Vector3(Infinity, 0, 0),
      rotation: new T.Quaternion(), visible: false });
  }
  function project(position, radius, out) {
    const matrix = sun.shadow.matrix, e = matrix.elements;
    center.copy(position).applyMatrix4(matrix);
    const dx = radius * Math.hypot(e[0], e[4], e[8]);
    const dy = radius * Math.hypot(e[1], e[5], e[9]);
    return out.set(center.x - dx, center.y - dy, center.x + dx, center.y + dy);
  }
  function include(position, radius) {
    project(position, radius, bounds);
    dirty.x = Math.min(dirty.x, bounds.x);
    dirty.y = Math.min(dirty.y, bounds.y);
    dirty.z = Math.max(dirty.z, bounds.z);
    dirty.w = Math.max(dirty.w, bounds.w);
  }
  function collectScenery() {
    scenery.traverse((part) => {
      if (!part.isMesh || !part.castShadow) return;
      const shape = part.isInstancedMesh ? part : part.geometry;
      if (!shape.boundingSphere) shape.computeBoundingSphere();
      sphere.copy(shape.boundingSphere).applyMatrix4(part.matrixWorld);
      fixed.push({ part, bounds: project(sphere.center, sphere.radius, new T.Vector4()) });
    });
    valid = true;
  }
  return {
    scenery, track,
    setSun(light) {
      for (const { part } of fixed) part.castShadow = true;
      fixed.length = 0;
      for (const actor of actors) {
        for (const part of actor.casters) part.castShadow = true;
        actor.enabled = true;
      }
      sun = light;
      valid = false;
    },
    update(movingRig) {
      const map = sun.shadow.map;
      if (map && !valid) collectScenery();
      dirty.set(1, 1, 0, 0);
      for (const actor of actors) {
        const { mesh, radius } = actor;
        const changed = mesh === movingRig || actor.visible !== mesh.visible ||
          !actor.rotation.equals(mesh.quaternion) || !actor.position.equals(mesh.position);
        if (!changed) continue;
        if (actor.visible && valid) include(actor.position, radius);
        if (mesh.visible && valid) include(mesh.position, radius);
        actor.position.copy(mesh.position);
        actor.rotation.copy(mesh.quaternion);
        actor.visible = mesh.visible;
      }
      if (!map || !valid) return true;
      const x = Math.max(0, Math.floor(dirty.x * map.width) - 2);
      const y = Math.max(0, Math.floor(dirty.y * map.height) - 2);
      const right = Math.min(map.width, Math.ceil(dirty.z * map.width) + 2);
      const top = Math.min(map.height, Math.ceil(dirty.w * map.height) + 2);
      if (right <= x || top <= y) return false;
      map.scissorTest = true;
      map.scissor.set(x, y, right - x, top - y);
      const overlaps = (b) => b.z * map.width >= x && b.x * map.width <= right &&
        b.w * map.height >= y && b.y * map.height <= top;
      for (const { part, bounds: b } of fixed) part.castShadow = overlaps(b);
      for (const actor of actors) {
        const keep = actor.visible && overlaps(project(actor.position, actor.radius, bounds));
        if (actor.enabled === keep) continue;
        for (const part of actor.casters) part.castShadow = keep;
        actor.enabled = keep;
      }
      return true;
    },
  };
}
