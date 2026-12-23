import test from 'node:test';
import assert from 'node:assert/strict';
import { FARTHEST, flightMotion, HIGHEST, lightsFor, LOWEST, slide, soar, starts } from '../games/moth/flight.js';
import { city, roofAt, SHORE } from '../games/moth/plan.js';

const DT = 1 / 60;

function mothAt(x, z, y = 4.2, target = { x: 0, y: 4.2, z: 500 }) {
  return { x, z, y, yaw: 0, climb: 0, speed: 0, bank: 0, glide: 0, target };
}

// The same steps as the game loop, without wind.
function fly(moth, { forward = 1, turn = 0, lift = 0 }, dt = DT) {
  const motion = flightMotion(moth, { forward, turn, gliding: false, difficulty: 0 }, dt);
  Object.assign(moth, { speed: motion.speed, bank: motion.bank, glide: motion.glide });
  moth.yaw += motion.yawDelta;
  const stopped = slide(moth, Math.sin(moth.yaw) * moth.speed * dt, -Math.cos(moth.yaw) * moth.speed * dt);
  soar(moth, { lift, wallAhead: stopped && forward > 0 }, dt);
}

test('flying straight at a house carries the moth over its roof', () => {
  const moth = mothAt(0, 40);
  moth.yaw = Math.PI / 2;
  let highest = 0;
  for (let i = 0; i < 60 * 12; i++) {
    fly(moth, {});
    highest = Math.max(highest, moth.y);
  }
  assert.ok(moth.x > SHORE, `got no farther than ${moth.x}`);
  assert.ok(highest > 7 && highest < 16, `rose to ${highest}`);
});

test('brushing a wall slides the moth along the street without lifting it', () => {
  const moth = mothAt(3, 42);
  moth.yaw = 0.35;
  for (let i = 0; i < 60 * 1.5; i++) fly(moth, {});
  assert.ok(moth.z < 33, `slid only to ${moth.z}`);
  assert.ok(Math.abs(moth.y - 4.2) < 0.01, `rose to ${moth.y}`);
});

test('no flight ends up inside a building, at any frame rate', () => {
  for (const dt of [1 / 120, 1 / 60, 0.065]) {
    const moth = mothAt(0, 42);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let wish = {};
    for (let i = 0; i < 40000; i++) {
      if (i % 40 === 0) {
        wish = { forward: Math.sign(random() - 0.15), turn: random() * 2 - 1, lift: Math.round(random() * 2.6 - 1.3) };
      }
      fly(moth, wish, dt);
      assert.ok(moth.y >= roofAt(moth.x, moth.z, 0.9) + 0.25, `inside a building at ${moth.x}, ${moth.y}, ${moth.z}`);
      assert.ok(moth.y >= LOWEST && moth.y <= HIGHEST);
      assert.ok(Math.abs(moth.x) <= FARTHEST && Math.abs(moth.z) <= FARTHEST);
    }
  }
});

test('the moth keeps the height the player chose, and settles by a light', () => {
  const moth = mothAt(0, 0);
  for (let i = 0; i < 180; i++) fly(moth, { forward: 0, lift: 1 });
  const chosen = moth.y;
  assert.ok(chosen > 20);
  for (let i = 0; i < 300; i++) fly(moth, { forward: 0 });
  assert.ok(Math.abs(moth.y - chosen) < 2);

  const near = mothAt(0, 30, 14, { x: 0, y: 4.2, z: 24 });
  for (let i = 0; i < 240; i++) fly(near, { forward: 0 });
  assert.ok(Math.abs(near.y - 4.2) < 0.3);
  for (let i = 0; i < 120; i++) fly(near, { forward: 0, lift: 1 });
  assert.ok(near.y > 12, 'the player can still leave');
});

test('every light can be reached in a straight line over the rooftops', () => {
  for (let chapter = 0; chapter < 3; chapter++) {
    const moth = mothAt(...starts[chapter]);
    for (const light of lightsFor(chapter, 2)) {
      moth.target = light;
      let reached = false;
      for (let i = 0; i < 60 * 30 && !reached; i++) {
        const bearing = Math.atan2(light.x - moth.x, moth.z - light.z) - moth.yaw;
        const off = Math.atan2(Math.sin(bearing), Math.cos(bearing));
        const forward = Math.abs(off) < 0.6 ? 1 : 0;
        fly(moth, { forward, turn: Math.max(-1, Math.min(1, off * 3)) });
        reached = Math.hypot(moth.x - light.x, moth.z - light.z, (moth.y - light.y) * 0.65) < 1.85;
      }
      assert.ok(reached, `missed the light at ${light.x}, ${light.z}`);
    }
  }
});

test('houses leave the streets open and stand where the plan says', () => {
  assert.equal(city.houses.length + city.courtyards.length, 144);
  for (const home of city.houses) {
    assert.ok(Math.abs(roofAt(home.x, home.z) - home.eaves - home.pitch) < 0.01);
    assert.equal(roofAt(24 * Math.round(home.x / 24), home.z, 3), 0);
  }
});
