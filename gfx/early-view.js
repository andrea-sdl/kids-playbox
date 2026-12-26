// Lets a 3D game build its picture behind the cover, in short pieces, so that
// Play opens on a finished one. The pieces are the steps of a generator:
// between two of them the page can answer a tap. When Play comes early, the
// rest is done at once.

import * as THREE from '../vendor/three/three.min.js';

// A canvas can own only one context type, and a lost context spoils it. New
// layers go above it, and it keeps the input and the keyboard focus.
export function layerOver(canvas, className) {
  const layer = document.createElement('canvas');
  layer.className = 'view ' + className;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.pointerEvents = 'none';
  canvas.after(layer);
  return layer;
}

// `renderer(surface)` starts WebGL, `build(renderer)` is a generator that
// returns the view, and `backup(surface)` returns one that needs no WebGL,
// drawn above that surface.
export function earlyView(canvas, { renderer: start, build, backup }) {
  let surface = canvas;
  let renderer = null;
  let pieces = null;
  let view = null;
  let shown = false;
  let simple = false;

  function useBackup() {
    if (simple) return;
    simple = true;
    view = backup(surface);
  }

  function lost(event) {
    event.preventDefault();
    if (shown) {
      useBackup();
      return;
    }
    // Nobody has seen this one yet: Play starts over on a fresh canvas.
    renderer?.dispose();
    renderer = pieces = view = null;
    if (surface !== canvas) surface.remove();
    surface = layerOver(canvas, 'fresh');
  }

  function* make() {
    try {
      surface.addEventListener('webglcontextlost', lost, { once: true });
      renderer = start(surface);
      yield;
      view = yield* build(renderer);
    } catch (error) {
      console.warn('This game is drawn without WebGL.', error);
      useBackup();
    }
  }

  return {
    // The work that can be done ahead of Play. Whatever it yields is worth
    // waiting for. `state` is what the first frame shows.
    *prepare(state) {
      const mine = surface;
      pieces ??= make();
      while (!view) {
        pieces.next();
        yield;
        if (surface !== mine) return;
      }
      if (!view.prepare) return;
      for (const wait of view.prepare(state)) {
        yield wait;
        if (surface !== mine) return;
      }
    },

    // The view, finished now if it was not yet.
    show() {
      if (!view) {
        pieces ??= make();
        while (!pieces.next().done);
      }
      if (!shown) view.show?.();
      shown = true;
      return view;
    },

    get view() { return view; },
  };
}

function linked(renderer) {
  return new Promise((resolve) => {
    let checks = 0;
    (function check() {
      checks++;
      if (checks > 300 || renderer.info.programs.every((program) => program.isReady())) resolve();
      else setTimeout(check, 10);
    })();
  });
}

function loadedTextures(scene) {
  const textures = new Set();
  scene.traverse(({ material }) => {
    const inputs = Object.values(material?.uniforms ?? {}).map((uniform) => uniform.value);
    for (const value of [...Object.values(material ?? {}), ...inputs]) {
      if (value?.isTexture && !value.isRenderTargetTexture && value.image?.width) textures.add(value);
    }
  });
  return textures;
}

// Compiles everything `draw` would draw with, without drawing it. Each draw
// call becomes a compile call for the same target, so the programs match.
function rehearse(renderer, draw) {
  const { render } = renderer;
  function compile(scene, camera) {
    // Three draws while it compiles, to prepare a picture that lights things.
    renderer.render = render;
    scene.updateMatrixWorld();
    renderer.compile(scene, camera);
    renderer.render = compile;
  }
  renderer.render = compile;
  try {
    draw();
  } finally {
    renderer.render = render;
  }
}

// The first frame, ahead of time. `relight` takes a picture of the place to
// light it with (see `surroundings.js`) whenever all textures have arrived.
// Behind the cover it waits for its turn.
export function firstFrame(renderer, scene, { pipeline, relight }) {
  const manager = THREE.DefaultLoadingManager;
  let covered = true;
  let compiled = false;
  let loading = false;
  let due = false;
  let arrived = null;
  manager.onStart = () => { loading = true; };
  manager.onLoad = () => {
    loading = false;
    due = true;
    if (covered) arrived?.();
    else light();
  };

  function light() {
    if (!due) return;
    due = false;
    relight();
  }

  function* upload() {
    let since = performance.now();
    for (const texture of loadedTextures(scene)) {
      renderer.initTexture(texture);
      if (performance.now() - since < 8) continue;
      yield;
      since = performance.now();
    }
  }

  // Starts all shaders together, once everything is in its place. A frame
  // would otherwise wait for each one in turn.
  function compile() {
    if (compiled) return;
    compiled = true;
    rehearse(renderer, () => pipeline.render());
    // The rehearsal left nothing to blend the first frame with.
    pipeline.cut();
  }

  return {
    compile,
    *prepare(draw) {
      compiled = false;
      compile();
      // Shaders link away from this thread, unless a frame asks for them.
      yield linked(renderer);
      yield* upload();
      // Good enough to play while textures are still on their way.
      draw();
      yield;
      while (loading) yield new Promise((resolve) => { arrived = resolve; });
      yield* upload();
      light();
      yield;
      pipeline.cut();
      draw();
    },
    show() {
      covered = false;
      if (due) setTimeout(light);
    },
  };
}
