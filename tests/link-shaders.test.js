import test from 'node:test';
import assert from 'node:assert/strict';
import { linkShaders } from '../gfx/link-shaders.js';
import { screenPass } from '../gfx/screen-pass.js';

const FRAGMENT = 'void main() { gl_FragColor = vec4(1.0); }';

// Stands in for Three's renderer: each compile adds a program that is ready
// once `ready` says so.
function fakeRenderer({ ready = () => true, lost = () => false } = {}) {
  let target = 'screen';
  const renderer = {
    compiled: [],
    info: { programs: [] },
    getContext: () => ({ isContextLost: lost }),
    getRenderTarget: () => target,
    setRenderTarget(next) { target = next; },
    compile(scene) {
      renderer.compiled.push({ scene, target });
      renderer.info.programs.push({ isReady: ready });
    },
  };
  return renderer;
}

test('shaders are started for the picture they are drawn into, and the wait ends when all are ready', async () => {
  let ready = false;
  const renderer = fakeRenderer({ ready: () => ready });
  let done = false;
  const linking = linkShaders(renderer, 'picture', 'world', null).then(() => { done = true; });
  assert.deepEqual(renderer.compiled.at(-1), { scene: 'world', target: 'picture' });
  // A frame can be drawn while this waits, so the target is back already.
  assert.equal(renderer.getRenderTarget(), 'screen');
  await new Promise((resolve) => { setTimeout(resolve, 40); });
  assert.equal(done, false);
  ready = true;
  await linking;
  assert.equal(done, true);
});

test('a driver that never reports back holds up the loading once, not at every change of hill', async () => {
  const renderer = fakeRenderer({ ready: () => false });
  await linkShaders(renderer, 'picture', 'world', null, 30);
  const start = performance.now();
  await linkShaders(renderer, 'picture', 'world', null, 60000);
  assert.ok(performance.now() - start < 1000);
  assert.equal(renderer.compiled.filter(({ scene }) => scene === 'world').length, 2);
});

test('every shader is asked each time, since an answer can take until the next time to arrive', async () => {
  // Like Chrome: the first question only sends for the answer.
  const renderer = fakeRenderer();
  renderer.compile = () => {
    for (let i = 0; i < 40; i += 1) {
      let asked = 0;
      renderer.info.programs.push({ isReady: () => { asked += 1; return asked > 1; } });
    }
  };
  let turns = 0;
  const counter = setInterval(() => { turns += 1; }, 10);
  await linkShaders(renderer, 'picture', 'world', null);
  clearInterval(counter);
  assert.ok(turns < 20, `took ${turns} turns`);
});

test('losing the graphics context ends the wait', async () => {
  let lost = false;
  const renderer = fakeRenderer({ ready: () => false, lost: () => lost });
  setTimeout(() => { lost = true; }, 20);
  await linkShaders(renderer, 'picture', 'world', null, 60000);
  assert.ok(lost);
});

test('a scene that cannot be compiled leaves the render target as it was', async () => {
  const renderer = fakeRenderer();
  renderer.compile = () => { throw new Error('no such chunk'); };
  await assert.rejects(linkShaders(renderer, 'picture', 'world', null), /no such chunk/);
  assert.equal(renderer.getRenderTarget(), 'screen');
});

test('screen passes are linked for where they draw, until they are thrown away', async () => {
  const middle = screenPass({ fragment: FRAGMENT });
  const last = screenPass({ fragment: FRAGMENT, last: true });
  const renderer = fakeRenderer();
  await linkShaders(renderer, 'picture', 'world', null);
  assert.deepEqual(renderer.compiled.map(({ target }) => target), ['picture', null, 'picture']);
  middle.dispose();
  last.dispose();
  const later = fakeRenderer();
  await linkShaders(later, 'picture', 'world', null);
  assert.equal(later.compiled.length, 1);
});
