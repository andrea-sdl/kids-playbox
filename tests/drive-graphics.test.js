import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.min.js';
import { displayBehindWall, nearbyBuildings } from '../games/drive/storefront-culling.js';
import { DRIVE_LEVELS, driveDevice, driveFrameClock, driveScenery } from '../games/drive/graphics.js';
import { pictureRatio, shadingScale } from '../gfx/frame-quality.js';

const desktop = { dpr: 2, shortSide: 1080, coarse: false, cores: 8, memory: 8 };

test('Drive starts within the display and hardware budget before it has frame samples', () => {
  const high = driveDevice(desktop);
  // Standard iPhone 15 in Safari, including its unavailable memory hint.
  const phone = driveDevice({ dpr: 3, shortSide: 393, coarse: true, memory: undefined });
  const constrained = driveDevice({ ...desktop, cores: 2, memory: 2 });
  assert.equal(high.initial, 0);
  assert.equal(phone.initial, 0);
  assert.equal(constrained.initial, 3);
  assert.equal(driveDevice({ ...desktop, cores: undefined, memory: undefined }).name, 'high');
  assert.equal(pictureRatio(phone, phone.initial, 393, 852), 3);
  assert.equal(pictureRatio(phone, 1, 393, 852), 3);
  assert.ok(pictureRatio(phone, 2, 393, 852) < 3);
  assert.ok(pictureRatio(constrained, 3, 393, 852) <= 1.15);
  assert.equal(pictureRatio(high, 0, 1000, 700), 2);
  const drawn = (level) => {
    const ratio = pictureRatio(high, level, 3840, 2160);
    return ratio * shadingScale(false, ratio, 3840 * 2160 * ratio ** 2, level);
  };
  assert(3840 * 2160 * pictureRatio(high, 0, 3840, 2160) ** 2 <= high.pixels * 1.002);
  assert(drawn(3) < drawn(0) * 0.65);
});

test('scenery levels recover original ranges after pictures arrive and preserve road objects', () => {
  const scene = new THREE.Group();
  const lod = new THREE.LOD();
  for (const distance of [0, 90, 460]) lod.addLevel(new THREE.Group(), distance);
  const chunk = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20));
  chunk.position.x = 800;
  chunk.geometry.computeBoundingSphere();
  chunk.userData.sceneryChunk = true;
  const road = new THREE.Mesh(chunk.geometry);
  road.position.x = 800;
  scene.add(lod, chunk, road);
  let scenery = driveScenery(scene);
  scenery.use(3);
  scenery.follow(0, 0);
  assert.equal(chunk.visible, false);
  assert.equal(road.visible, true);
  assert.equal(lod.levels[1].distance, 90 * DRIVE_LEVELS[3].lod);
  assert(lod.levels.at(-1).distance >= 330);
  scenery.follow(510, 0);
  assert.equal(chunk.visible, true);
  scenery = driveScenery(scene);
  scenery.use(3);
  scenery.follow(0, 0);
  assert.equal(chunk.visible, false);
  scenery.use(0);
  assert.equal(chunk.visible, true);
  assert.deepEqual(
    lod.levels.map(({ distance }) => distance),
    [0, 90, 460],
  );
});


test('batched districts can leave and return independently as Drive changes its viewing distance', () => {
  const block = new THREE.BoxGeometry(15, 20, 15);
  const remoteBlock = block.clone().translate(800, 0, 0);
  const districts = new THREE.BatchedMesh(2, 48, 72, new THREE.MeshStandardMaterial());
  const near = districts.addInstance(districts.addGeometry(block));
  const remote = districts.addInstance(districts.addGeometry(remoteBlock));
  districts.userData.sceneryDistricts = true;
  const scenery = driveScenery(districts);
  scenery.use(3);
  scenery.follow(0, 0);
  assert.equal(districts.getVisibleAt(near), true);
  assert.equal(districts.getVisibleAt(remote), false);
  scenery.follow(800, 0);
  assert.equal(districts.getVisibleAt(near), false);
  assert.equal(districts.getVisibleAt(remote), true);
  scenery.use(0);
  assert.equal(districts.getVisibleAt(near), true);
  assert.equal(districts.getVisibleAt(remote), true);
});

test('distant shop merchandise is culled independently of its building with and without multi-draw', () => {
  const block = new THREE.BoxGeometry(4, 3, 2);
  block.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial();
  const building = new THREE.Mesh(block, material);
  building.userData.sceneryChunk = true;
  const display = building.clone();
  display.userData.shopDisplay = true;
  const batched = new THREE.BatchedMesh(2, 24, 36, material);
  const geometryId = batched.addGeometry(block);
  const facadeId = batched.addInstance(geometryId);
  const shelfId = batched.addInstance(geometryId);
  batched.userData.sceneryDistricts = true;
  batched.userData.shopDisplays = new Set([shelfId]);
  const street = new THREE.Group().add(building, display, batched);
  const scenery = driveScenery(street);

  scenery.use(2);
  scenery.follow(120, 0);
  assert.equal(building.visible, true);
  assert.equal(batched.getVisibleAt(facadeId), true);
  assert.equal(display.visible, false);
  assert.equal(batched.getVisibleAt(shelfId), false);
  scenery.follow(20, 0);
  assert.equal(display.visible, true);
  assert.equal(batched.getVisibleAt(shelfId), true);
});

test('loading and time spent paused never become Drive frame samples', () => {
  const samples = [];
  let changes = 0;
  const controller = {
    reset() {},
    sample(ms) { samples.push(ms); return ms > 24; },
  };
  const clock = driveFrameClock(controller, () => { changes += 1; });
  assert.equal(clock.measure(3167), 0);
  assert.equal(clock.measure(3184), 17);
  clock.reset();
  assert.equal(clock.measure(9300), 0);
  assert.equal(clock.measure(9332), 32);
  assert.deepEqual(samples, [17, 32]);
  assert.equal(changes, 1);
});

test('a Drive display disappears only when its whole projection is blocked by its wall', () => {
  const wall = { x: 0, y: 0, z: 0, nx: 1, nz: 0, dx: 0, dz: 1, depth: 10, width: 14, height: 20 };
  const corners = [];
  for (const x of [0.3, 1]) for (const y of [0.6, 3]) for (const z of [-4, 4]) corners.push(new THREE.Vector3(x, y, z));
  const hidden = displayBehindWall(wall, corners.flatMap((p) => p.toArray()));
  const wallBox = new THREE.Box3(new THREE.Vector3(-14, 0, -5), new THREE.Vector3(0, 20, 5));
  const camera = new THREE.PerspectiveCamera(65, 1.77, 0.3, 1100);
  const sun = new THREE.OrthographicCamera(-45, 45, 45, -45, 1, 400);
  const check = (view, x, y, z, expected) => {
    view.position.set(x, y, z);
    view.lookAt(0, 0, 0);
    view.updateMatrixWorld(true);
    assert.equal(hidden(view), expected);
    if (!expected) return;
    for (const corner of corners) {
      const direction = view.isOrthographicCamera ? view.getWorldDirection(new THREE.Vector3()).negate()
        : view.position.clone().sub(corner).normalize();
      assert(new THREE.Ray(corner, direction).intersectsBox(wallBox));
    }
  };
  check(camera, 20, 2, 0, false);
  check(camera, -4, 2, 0, false);
  check(camera, -20, 2, 0, true);
  check(camera, -20, 2, 200, false);
  check(sun, -120, 45, 10, true);
  check(sun, -10, 90, 110, false);

  const building = { x: 30, z: 0, base: 0, top: 20, radius: 5, extent: 8 };
  nearbyBuildings([wall], [building]);
  camera.position.set(65, 2, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  assert.equal(hidden(camera), true);
  camera.position.z = 25;
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  assert.equal(hidden(camera), false);
});
