import test from 'node:test';
import assert from 'node:assert/strict';
import { earlyView } from '../gfx/early-view.js';
import { warmUp } from '../play/warm-up.js';

// Just enough of a canvas to stack layers and lose a WebGL context.
function fakeCanvas() {
  const canvas = new EventTarget();
  canvas.style = {};
  canvas.layers = [];
  canvas.setAttribute = () => {};
  canvas.after = (layer) => canvas.layers.push(layer);
  canvas.remove = () => { canvas.removed = true; };
  return canvas;
}

function setUp({ broken = false } = {}) {
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, createElement: fakeCanvas });
  const canvas = fakeCanvas();
  const log = [];
  const early = earlyView(canvas, {
    renderer(surface) {
      if (broken) throw new Error('no WebGL');
      log.push('renderer');
      return { surface, dispose: () => log.push('dispose') };
    },
    *build(renderer) {
      log.push('city');
      yield;
      log.push('moth');
      return { surface: renderer.surface, *prepare() { log.push('compile'); yield; log.push('draw'); } };
    },
    backup(surface) {
      log.push('backup');
      return { surface, simple: true };
    },
  });
  return { canvas, early, log };
}

test.afterEach(() => { delete globalThis.document; });

test('the scene is built one piece at a time, and Play reuses it', () => {
  const { canvas, early, log } = setUp();
  const steps = early.prepare();
  steps.next();
  assert.deepEqual(log, ['renderer']);
  steps.next();
  assert.deepEqual(log, ['renderer', 'city']);
  while (!steps.next().done);
  assert.equal(early.show().surface, canvas);
  early.show();
  assert.deepEqual(log, ['renderer', 'city', 'moth', 'compile', 'draw']);
});

test('Play finishes a scene that is half built, without starting over', () => {
  const { early, log } = setUp();
  const steps = early.prepare();
  steps.next();
  steps.next();
  early.show();
  assert.deepEqual(log, ['renderer', 'city', 'moth']);
});

test('a second warm-up, after a change of level, keeps the scene', () => {
  const { early, log } = setUp();
  early.prepare().next();
  while (!early.prepare().next().done && log.length < 5);
  assert.equal(log.filter((entry) => entry === 'renderer').length, 1);
  assert.equal(log.filter((entry) => entry === 'city').length, 1);
});

test('a context lost behind the cover still gives Play the full 3D scene', () => {
  for (const pieces of [1, 2, 3, 4]) {
    const { canvas, early, log } = setUp();
    const steps = early.prepare();
    for (let i = 0; i < pieces; i++) steps.next();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    assert.equal(log.at(-1), 'dispose');
    assert.equal(steps.next().done, true, 'the warm-up stops');
    const view = early.show();
    assert.equal(view.simple, undefined);
    assert.equal(view.surface, canvas.layers[0], 'a lost canvas cannot be used again');
  }
});

test('a context lost during play switches to the backup, above the lost canvas', () => {
  const { canvas, early } = setUp();
  early.show();
  canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(early.show().simple, true);
  assert.equal(early.show().surface, canvas);
});

test('without WebGL both the warm-up and Play end on one backup', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const { early, log } = setUp({ broken: true });
    while (!early.prepare().next().done);
    assert.equal(early.show().simple, true);
    assert.deepEqual(log, ['backup']);
  } finally {
    console.warn = warn;
  }
});

function idlePage(hidden = false) {
  const waiting = [];
  globalThis.document = Object.assign(new EventTarget(), { hidden });
  globalThis.requestIdleCallback = (step) => waiting.push(step);
  return {
    waiting,
    async idle() {
      waiting.shift()?.();
      await new Promise((resolve) => setImmediate(resolve));
    },
    show(visible) {
      document.hidden = !visible;
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

test('steps wait for idle time and stop while the page is hidden', async (t) => {
  t.after(() => { delete globalThis.requestIdleCallback; });
  const page = idlePage(true);
  const done = [];
  warmUp(() => true)((function* () { done.push(1); yield; done.push(2); yield; done.push(3); })());
  assert.equal(page.waiting.length, 0);
  page.show(true);
  await page.idle();
  assert.deepEqual(done, [1]);
  page.show(false);
  await page.idle();
  assert.deepEqual(done, [1]);
  assert.equal(page.waiting.length, 0);
  page.show(true);
  await page.idle();
  await page.idle();
  assert.deepEqual(done, [1, 2, 3]);
  assert.equal(page.waiting.length, 0, 'nothing runs once the round is ready');
});

test('Play and a change of level both end the steps under way', async (t) => {
  t.after(() => { delete globalThis.requestIdleCallback; });
  const page = idlePage();
  let covered = true;
  const done = [];
  const steps = function* (name) { for (;;) { done.push(name); yield; } };
  const start = warmUp(() => covered);
  start(steps('easy'));
  await page.idle();
  start(steps('hard'));
  await page.idle();
  covered = false;
  await page.idle();
  start(steps('late'));
  assert.deepEqual(done, ['easy', 'hard']);
  assert.equal(page.waiting.length, 0);
});

test('a failed step is left to Play', async (t) => {
  const warn = console.warn;
  console.warn = () => {};
  t.after(() => { console.warn = warn; delete globalThis.requestIdleCallback; });
  const page = idlePage();
  warmUp(() => true)((function* () { throw new Error('out of memory'); })());
  await page.idle();
  assert.equal(page.waiting.length, 0);
});
