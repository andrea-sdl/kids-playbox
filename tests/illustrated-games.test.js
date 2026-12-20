import test from 'node:test';
import assert from 'node:assert/strict';
import { starts, lightsFor, cityEdge } from '../games/moth/flight.js';
import { range, pathAt, shotVector } from '../games/moonboot/orbit.js';
import { buildTower, pace } from '../games/puddle/platforms.js';

test('all original lantern routes have a spawn and stay inside the playable quarter', () => {
  for (let chapter = 0; chapter < 3; chapter++) {
    for (let difficulty = 0; difficulty < 3; difficulty++) {
      const [x, z] = starts[chapter];
      let last = { x, z };
      for (const light of lightsFor(chapter, difficulty)) {
        assert.ok(Math.max(Math.abs(light.x), Math.abs(light.z)) < cityEdge);
        assert.ok(Math.hypot(last.x - light.x, last.z - light.z) > 5);
        assert.ok(Math.hypot(last.x - light.x, last.z - light.z) <= 48);
        last = light;
      }
    }
  }
});
test('all rescue ranges have a playable shot that picks up the explorer before a descending landing', () => {
  for (let chapter = 0; chapter < 3; chapter++)
    for (let d = 0; d < 3; d++) {
      const mission = range(chapter, d),
        v = shotVector(mission.angle, mission.power);
      let collected = false,
        landed = false;
      for (let i = 0; i < 600; i++) {
        const p = pathAt(v, i / 120, mission.wind);
        if (Math.hypot(p.x - mission.friend.x, p.y - mission.friend.y) < mission.reach) collected = true;
        if (p.y >= mission.gate.y) {
          landed = Math.abs(p.x - mission.gate.x) <= mission.padRadius;
          break;
        }
      }
      assert.ok(collected && landed);
    }
});
test('each castle gap is within single-jump range at its highest moving landing', () => {
  for (let chapter = 0; chapter < 3; chapter++)
    for (let d = 0; d < 3; d++) {
      const tower = buildTower(chapter, d);
      for (let i = 1; i < tower.length; i++) {
        const from = tower[i - 1],
          to = tower[i];
        const rise = from.y - to.y + (from.lift ? 9 : 0) + (to.lift ? 9 : 0);
        const airTime = (295 + Math.sqrt(295 ** 2 - 2 * 740 * rise)) / 740;
        assert.ok(to.x - from.x - from.width + 12 < airTime * pace);
      }
    }
});

test('the lunar camera follows the launched craft throughout its arc in portrait and landscape', async () => {
  const { PerspectiveCamera, Vector3 } = await import('../vendor/three/three.min.js');
  const { followCapsule, moonX, moonY } = await import('../games/moonboot/flight-camera.js');
  for (const aspect of [390 / 844, 16 / 9]) {
    const camera = new PerspectiveCamera(55, aspect, 0.08, 1400);
    const site = range(2, 2),
      shot = shotVector(site.angle, site.power);
    let atApex;
    for (const time of [0, 0.28, 0.7, 1.3, 1.9, 2.4]) {
      const p = pathAt(shot, time, site.wind);
      const subject = new Vector3(moonX(p.x), moonY(p.y), 0);
      followCapsule(
        camera,
        subject,
        { mode: time ? 'flight' : 'aim', flightTime: time, time, charge: 0, touchdown: 0 },
        aspect,
      );
      const pixel = subject.clone().project(camera);
      assert.ok(Math.abs(pixel.x) < 0.75 && Math.abs(pixel.y) < 0.65 && pixel.z > 0 && pixel.z < 1);
      if (time === 1.3) atApex = camera.position.clone();
      if (time === 2.4) {
        assert.ok(camera.position.x > atApex.x + 10);
        assert.ok(camera.position.y < atApex.y);
        assert.ok(camera.position.x < subject.x);
      }
    }
  }
});

test('the entire default and adjusted trajectory and the landing point fit the aiming view', async () => {
  const { PerspectiveCamera, Vector3 } = await import('../vendor/three/three.min.js');
  const { frameTrajectory, moonX, moonY } = await import('../games/moonboot/flight-camera.js');
  const { previewShot } = await import('../games/moonboot/orbit.js');
  for (const aspect of [390 / 844, 844 / 390, 3840 / 2160]) {
    const camera = new PerspectiveCamera(55, aspect, 0.08, 1400);
    for (let chapter = 0; chapter < 3; chapter++)
      for (let level = 0; level < 3; level++) {
        const site = range(chapter, level);
        for (const [angle, power] of [
          [site.angle - 5, site.power - 3],
          [12, 20],
          [76, 100],
          [45, 100],
          [70, 20],
        ]) {
          const arc = previewShot(angle, power, site);
          frameTrajectory(camera, site, arc, aspect);
          const end = arc.at(-1);
          assert.ok(Math.abs(end.y - 349) < 1e-5 || Math.abs(end.y - site.gate.y) < 1e-5);
          for (const p of [...arc, site.friend, site.gate]) {
            const v = new Vector3(moonX(p.x), moonY(p.y), 0).project(camera);
            assert.ok(Math.abs(v.x) <= 0.85 && v.y >= -0.61 && v.y <= 0.63 && v.z > 0 && v.z < 1);
          }
        }
      }
  }
});

test('touch aiming sends the pod through a reachable point, including crosswind', async () => {
  const { aimAt, anchor, gravity } = await import('../games/moonboot/orbit.js');
  const target = { x: anchor.x + 320, y: anchor.y - 65 };
  const time = Math.sqrt(2 * Math.hypot(320, 65) / gravity);
  for (const wind of [-9, 0, 5]) {
    const { angle, power } = aimAt(target, wind);
    const hit = pathAt(shotVector(angle, power), time, wind);
    assert.ok(Math.hypot(hit.x - target.x, hit.y - target.y) < 0.001);
  }
  assert.equal(aimAt({ x: 100000, y: 0 }, 0).power, 100);
});

test('resetting the lunar view restores the fully framed arc after zoom and orbit', async () => {
  const { PerspectiveCamera, Vector3 } = await import('../vendor/three/three.min.js');
  const { adjustOverview, frameTrajectory } = await import('../games/moonboot/flight-camera.js');
  const { previewShot } = await import('../games/moonboot/orbit.js');
  const site = range(0, 0);
  const fitted = new PerspectiveCamera(55, 1, 0.08, 1400);
  frameTrajectory(fitted, site, previewShot(39, 74, site), 393 / 695);
  const camera = fitted.clone();
  const pivot = fitted.getWorldDirection(new Vector3());
  pivot.multiplyScalar(-fitted.position.z / pivot.z).add(fitted.position);
  adjustOverview(camera, fitted, { zoom: 2, yaw: 0.3, tilt: 0.15 });
  assert.ok(Math.abs(camera.position.distanceTo(pivot) * 2 - fitted.position.distanceTo(pivot)) < 0.001);
  assert.ok(camera.quaternion.angleTo(fitted.quaternion) > 0.1);
  adjustOverview(camera, fitted, { zoom: 1, yaw: 0, tilt: 0 });
  assert.deepEqual(camera.matrixWorld.elements, fitted.matrixWorld.elements);
});
