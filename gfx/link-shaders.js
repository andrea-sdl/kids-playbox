import { compilePasses } from './screen-pass.js';

// Three links each shader at its first draw, and the page stands still until
// the driver is done with it. A world needs more than sixty, one after the
// other. Started together, the driver links them side by side, and the page
// keeps running meanwhile.

// Long enough for a slow phone. After that, some driver isn't telling when it
// is done, so don't wait for it again: the first draw does, as usual.
const PATIENCE = 10000;
const silent = new WeakSet();

function linking(renderer) {
  // A lost context finishes nothing. Three links again once it is back.
  if (renderer.getContext().isContextLost()) return false;
  // Where the browser can't tell, every program says it is ready. Ask all of
  // them each time: the answer to one can take until the next time to arrive.
  return renderer.info.programs.filter((program) => !program.isReady()).length > 0;
}

// Resolves once `scene` can be drawn into `target`, and finished by the screen
// passes, without waiting for shaders. Don't draw it before that: the draw would wait for them instead.
export async function linkShaders(renderer, target, scene, camera, patience = PATIENCE) {
  // The target decides which version of a shader is needed. Put the old one
  // back before a frame can come in between.
  const previous = renderer.getRenderTarget();
  try {
    compilePasses(renderer, target);
    renderer.setRenderTarget(target);
    renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
  }
  const giveUp = performance.now() + patience;
  while (!silent.has(renderer) && linking(renderer)) {
    if (performance.now() > giveUp) silent.add(renderer);
    await new Promise((resolve) => { setTimeout(resolve, 10); });
  }
}
