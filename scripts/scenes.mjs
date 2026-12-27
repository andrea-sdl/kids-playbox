// Pictures and frame times of the 3D games, from a headless browser.
//
//   npm run scenes -- --device phone --scenes drive-city,moth --out shots
//   npm run scenes -- --root ../older-checkout --out shots-old
//   npm run scenes -- --timing 80 --scenes skate-meadow
//
// The page clock stands still while a game loads, then moves 1/60 s per drawn
// frame. Timers follow it too (the race countdown uses one), and Math.random
// is seeded. A picture shows the same moment however
// fast the frames are drawn, so the browser can skip its 60 a second limit.
//
// For a one-off check, import withScenes() and openScene() instead of
// writing a new browser script.

import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repository = fileURLToPath(new URL('..', import.meta.url));

export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1.5 },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

// save: what the game finds in its saved data. frames: how far to play.
export const SCENES = {
  'drive-city': { game: 'drive', save: { scenario: 'city' }, frames: 330 },
  'drive-jungle': { game: 'drive', save: { scenario: 'jungle', car: 'rover' }, frames: 330 },
  'drive-wasteland': { game: 'drive', save: { scenario: 'wasteland', car: 'racer' }, frames: 330 },
  'skate-meadow': { game: 'skate', save: { scenario: 'meadow' }, frames: 330 },
  'skate-japan': { game: 'skate', save: { scenario: 'japan' }, frames: 330 },
  'skate-mountain': { game: 'skate', save: { scenario: 'mountain', board: 'snow' }, frames: 330 },
  'skate-desert': { game: 'skate', save: { scenario: 'desert', board: 'bike' }, frames: 330 },
  'moth': { game: 'moth', frames: 240 },
  'moonboot': { game: 'moonboot', frames: 120 },
  'blocks-noon': { game: 'blocks', hour: 13.2, frames: 60 },
  'blocks-sunset': { game: 'blocks', hour: 19.1, frames: 60 },
  'blocks-night': { game: 'blocks', hour: 23, frames: 60 },
};

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
};

async function serve(root) {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = join(root, normalize(path.endsWith('/') ? `${path}index.html` : path));
    try {
      const body = readFileSync(file);
      response.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  return server;
}

// Runs in the page before the game. Timers set while loading stay real.
function steadyClock() {
  const firstSeed = 12345;
  let seed = firstSeed;
  Math.random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const nextFrame = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  let now = 1000;
  let id = 0;
  let queue = [];
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => {
    queue.push([++id, callback]);
    return id;
  };
  window.cancelAnimationFrame = (cancelled) => {
    queue = queue.filter(([queued]) => queued !== cancelled);
  };
  const real = {
    setTimeout: window.setTimeout.bind(window),
    setInterval: window.setInterval.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    clearInterval: window.clearInterval.bind(window),
  };
  const timers = new Map();
  let timerId = 1e9;
  const follow = (start, repeats) => (callback, delay = 0, ...values) => {
    if (!clock.playing) return start(callback, delay, ...values);
    timers.set(++timerId, { due: now + delay, every: repeats ? Math.max(1, delay) : 0, run: () => callback(...values) });
    return timerId;
  };
  const forget = (clear) => (timer) => {
    if (!timers.delete(timer)) clear(timer);
  };
  window.setTimeout = follow(real.setTimeout, false);
  window.setInterval = follow(real.setInterval, true);
  window.clearTimeout = forget(real.clearTimeout);
  window.clearInterval = forget(real.clearInterval);

  function runTimers() {
    [...timers].sort(([, a], [, b]) => a.due - b.due).forEach(([key, timer]) => {
      if (timer.due > now || !timers.has(key)) return;
      if (timer.every) timer.due += timer.every;
      else timers.delete(key);
      timer.run();
    });
  }

  const clock = {
    real,
    frames: 0,
    limit: Infinity,
    playing: false,
    realNow,
    start() {
      seed = firstSeed;
      clock.playing = true;
      clock.limit = clock.frames;
    },
    step() {
      clock.frames++;
      if (clock.playing) {
        now += 1000 / 60;
        runTimers();
      }
      const due = queue;
      queue = [];
      due.forEach(([, callback]) => {
        try {
          callback(now);
        } catch (error) {
          console.error(error.stack);
        }
      });
    },
  };
  window.sceneClock = clock;
  let lastDrawn = 0;
  (function tick() {
    nextFrame(tick);
    if (clock.frames >= clock.limit) return;
    // Menus keep a normal pace, so they don't slow the scenes being played.
    if (!clock.playing && realNow() - lastDrawn < 16) return;
    lastDrawn = realNow();
    clock.step();
  })();
}

// Opens the browser and a server for the files in root, and closes both after.
export async function withScenes(root, work) {
  const { chromium } = await import('playwright-core');
  const server = await serve(resolve(root));
  try {
    const browser = await chromium.launch({
      channel: 'chromium',
      args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
    });
    try {
      return await work({ browser, base: `http://localhost:${server.address().port}` });
    } finally {
      await browser.close();
    }
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

// Opens a scene and starts the game. play(n) draws n more frames, then stops.
export async function openScene({ browser, base }, name, device) {
  const scene = SCENES[name];
  const context = await browser.newContext({ ...DEVICES[device], serviceWorkers: 'block' });
  context.setDefaultTimeout(60_000);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => {
    const text = message.text();
    if (['error', 'warning'].includes(message.type()) && !text.includes('Service Worker')) problems.push(text);
  });
  page.on('pageerror', (error) => problems.push(error.stack));
  await page.addInitScript(steadyClock);
  if (scene.save) {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value),
      [`playbox:game:${scene.game}`, JSON.stringify(scene.save)]);
  }
  await page.goto(`${base}/games/${scene.game}/`);
  await startGame(page, scene);

  async function play(frames) {
    await page.evaluate((count) => new Promise((done) => {
      const clock = window.sceneClock;
      clock.limit = clock.frames + count;
      const timer = clock.real.setInterval(() => {
        if (clock.frames < clock.limit) return;
        clock.real.clearInterval(timer);
        done();
      }, 10);
    }), frames);
  }
  return { scene, page, problems, play, close: () => context.close() };
}

async function startGame(page, scene) {
  const buttons = { drive: '.go-button:visible', skate: '.go-button:visible', blocks: '.canvas-holder canvas' };
  const go = page.locator(buttons[scene.game] || '.round-preview button:visible, button:has-text("Play"):visible').first();
  // The page sets this after its first full frame, or when it cannot start.
  await page.waitForFunction(() => document.documentElement.dataset.gameReady, null, { polling: 20 });
  if (await page.locator('html').getAttribute('data-game-ready') === 'error') {
    throw new Error('The game could not start.');
  }
  await page.waitForLoadState('networkidle');
  if (scene.game !== 'blocks') {
    // Start the clock with the click, before the game handles it.
    await go.evaluate((button) => button.addEventListener('click', () => window.sceneClock.start(), { capture: true, once: true }));
    await go.click();
    return;
  }
  await page.evaluate((hour) => {
    const clock = document.querySelector('.clock-input');
    if (clock?.checked) clock.click();
    const slider = document.querySelector('.time-slider');
    slider.value = hour;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    slider.dispatchEvent(new Event('change', { bubbles: true }));
    window.sceneClock.start();
  }, scene.hour);
}

async function savePicture(session, name, device, out) {
  const { scene, page, problems, play, close } = await openScene(session, name, device);
  await play(scene.frames);
  await page.locator('canvas:visible').first().screenshot({ path: join(out, `${name}-${device}.png`) });
  await close();
  return problems.join('\n  ') || 'ok';
}

// Median time of a frame: script alone, then until the GPU has finished.
async function timeFrames(session, name, device, count) {
  const { page, play, close } = await openScene(session, name, device);
  await play(150);
  const result = await page.evaluate(async (total) => {
    const canvas = [...document.querySelectorAll('canvas')]
      .filter((candidate) => candidate.offsetParent)
      .sort((a, b) => b.width * b.height - a.width * a.height)
      .find((candidate) => candidate.getContext('webgl2'));
    const gl = canvas.getContext('webgl2');
    const pixel = new Uint8Array(4);
    const clock = window.sceneClock;
    const script = [];
    const complete = [];
    for (let i = 0; i < total; i++) {
      // Blocks only draws after a change, so nudge its camera.
      document.querySelector('.canvas-holder canvas')?.dispatchEvent(
        new WheelEvent('wheel', { deltaY: Math.sin(i) * 4, bubbles: true, cancelable: true }));
      const from = clock.realNow();
      clock.step();
      const scripted = clock.realNow();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      script.push(scripted - from);
      complete.push(clock.realNow() - from);
      if (i % 20 === 19) await new Promise((next) => clock.real.setTimeout(next));
    }
    const at = (list, part) => {
      const settled = list.slice(10).sort((a, b) => a - b);
      return settled[Math.floor(settled.length * part)].toFixed(1);
    };
    return `script ${at(script, 0.5)} ms, with GPU ${at(complete, 0.5)} ms (p95 ${at(complete, 0.95)}) ${canvas.width}x${canvas.height}`;
  }, count);
  await close();
  return result;
}

async function main() {
  const { values } = parseArgs({
    options: {
      device: { type: 'string', default: 'desktop,phone' },
      scenes: { type: 'string', default: Object.keys(SCENES).join(',') },
      root: { type: 'string', default: repository },
      out: { type: 'string', default: 'dist/scenes' },
      timing: { type: 'string' },
    },
  });
  const devices = values.device.split(',');
  const names = values.scenes.split(',');
  const unknown = [...devices.filter((device) => !DEVICES[device]), ...names.filter((name) => !SCENES[name])];
  if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Scenes: ${Object.keys(SCENES).join(', ')}. Devices: ${Object.keys(DEVICES).join(', ')}.`);
  const frames = Number(values.timing);
  if (values.timing && !(frames >= 20)) throw new Error('--timing needs a number of frames, 20 or more.');
  if (!values.timing) mkdirSync(values.out, { recursive: true });

  const queue = devices.flatMap((device) => names.map((name) => ({ name, device })));
  // Frame times are only comparable when nothing else is drawing.
  const workers = values.timing ? 1 : Math.min(4, availableParallelism());
  await withScenes(values.root, (session) => Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) {
      const { name, device } = queue.shift();
      try {
        const result = values.timing
          ? await timeFrames(session, name, device, frames)
          : await savePicture(session, name, device, values.out);
        console.log(name, device, result);
      } catch (error) {
        console.error(name, device, 'FAILED', error.message);
        process.exitCode = 1;
      }
    }
  })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
