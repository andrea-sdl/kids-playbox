// Merchandise sits in front of a solid facade. Project the whole display
// onto that facade from the camera or from the directional light. If the
// projection fits inside the wall, the merchandise cannot contribute.
export function nearbyBuildings(walls, buildings) {
  for (const wall of walls) {
    // A circular footprint fits inside the rotated box for every heading.
    wall.neighbors = buildings
      .map((building) => ({ building, distance: Math.hypot(building.x - wall.x, building.z - wall.z) }))
      .filter(({ building, distance }) => distance > building.extent + wall.depth / 2 + 2)
      .sort((a, b) => a.distance - b.distance).slice(0, 20).map(({ building }) => building);
  }
}

// At a fraction of the distance from the eye to the display, the whole
// display projects to a smaller cylinder. It must fit inside solid masonry
// across both its footprint and its full vertical range to hide the display.
function hiddenByNeighbor(wall, camera, minY, maxY, radius) {
  if (!wall.neighbors || camera.isOrthographicCamera) return false;
  const m = camera.matrixWorld.elements, eyeX = m[12], eyeY = m[13], eyeZ = m[14];
  const vx = wall.x - eyeX, vz = wall.z - eyeZ;
  const lengthSq = vx * vx + vz * vz;
  if (lengthSq < 1) return false;
  for (const building of wall.neighbors) {
    const rx = building.x - eyeX, rz = building.z - eyeZ;
    const t = (vx * rx + vz * rz) / lengthSq;
    if (t <= 0 || t >= 1) continue;
    const room = building.radius - t * radius;
    const ex = t * vx - rx, ez = t * vz - rz;
    if (room <= 0 || ex * ex + ez * ez >= room * room) continue;
    if (eyeY + t * (minY - eyeY) <= building.base || eyeY + t * (maxY - eyeY) >= building.top) continue;
    const halfHeight = (building.top - building.base) / 2;
    const nearDepth = -rx * m[8] - (building.base + halfHeight - eyeY) * m[9] - rz * m[10]
      - Math.hypot(m[8], m[10]) * building.extent - Math.abs(m[9]) * halfHeight;
    if (nearDepth > camera.near) return true;
  }
  return false;
}

export function displayBehindWall(wall, positions) {
  const { x, y, z, nx, nz, dx, dz, depth, width, height } = wall;
  let reach = 0, minAlong = Infinity, maxAlong = -Infinity, low = Infinity, high = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const relX = positions[i] - x, relZ = positions[i + 2] - z;
    const along = dx * relX + dz * relZ;
    reach = Math.max(reach, nx * relX + nz * relZ);
    minAlong = Math.min(minAlong, along);
    maxAlong = Math.max(maxAlong, along);
    low = Math.min(low, positions[i + 1] - y);
    high = Math.max(high, positions[i + 1] - y);
  }
  const edge = depth / 2 - 0.02;
  if (minAlong < -edge || maxAlong > edge || low < 0.02 || high > height - 0.02) return null;
  const displayRadius = 0.02 + Math.hypot(reach, Math.max(-minAlong, maxAlong));
  return (camera) => {
    if (hiddenByNeighbor(wall, camera, y + low, y + high, displayRadius)) return true;
    const m = camera.matrixWorld.elements;
    if (camera.isOrthographicCamera) {
      // The positive Z axis points from the display toward the sun.
      const outward = nx * m[8] + nz * m[10];
      if (outward >= -0.001) return false;
      const frontDistance = (m[12] - x) * m[8] + (m[13] - y) * m[9] + (m[14] - z) * m[10];
      if (frontDistance < camera.near + width + depth + height) return false;
      const distance = reach / -outward;
      const shift = distance * (dx * m[8] + dz * m[10]);
      const lift = distance * m[9];
      return minAlong + shift > -edge && maxAlong + shift < edge && low + lift > 0.02 && high + lift < height - 0.02;
    }
    const relX = m[12] - x, relZ = m[14] - z;
    const outward = relX * nx + relZ * nz;
    if (outward >= -0.02) return false;
    const along = relX * dx + relZ * dz;
    const cameraY = m[13] - y;
    // Keep drawing when the camera or its near plane could be inside the wall.
    const clearance = camera.near * (2 + camera.aspect * Math.tan(camera.fov * Math.PI / 360));
    if (outward >= -width - clearance && Math.abs(along) < depth / 2 + clearance &&
        cameraY >= -clearance && cameraY <= height + clearance) return false;
    const mix = reach / (reach - outward);
    return minAlong + (along - minAlong) * mix > -edge && maxAlong + (along - maxAlong) * mix < edge &&
      low + (cameraY - low) * mix > 0.02 && high + (cameraY - high) * mix < height - 0.02;
  };
}
