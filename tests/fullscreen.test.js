import test from 'node:test';
import assert from 'node:assert/strict';

test('unrelated native exit does not close fallback focus mode', async () => {
  const handlers = new Map(), buttonHandlers = new Map(), classes = new Set();
  const values = {};
  const root = { style: { setProperty() {} } };
  globalThis.window = { addEventListener() {} };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.document = {
    documentElement: root,
    body: { classList: {
      contains(name) { return classes.has(name); },
      toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
    } },
    addEventListener(name, fn) { handlers.set(name, fn); },
    querySelectorAll: () => [],
    fullscreenElement: null,
  };
  const button = {
    addEventListener(name, fn) { buttonHandlers.set(name, fn); },
    setAttribute(name, val) { values[name] = val; },
    querySelector() { return { toggleAttribute() {} }; },
  };
  const { setupFullscreen } = await import('../shared/chrome.js');
  const focus = setupFullscreen(button);
  buttonHandlers.get('click')();
  assert.equal(values['aria-pressed'], 'true');
  handlers.get('webkitfullscreenchange')();
  assert.equal(values['aria-pressed'], 'true');
  focus.leave();
  assert.equal(values['aria-pressed'], 'false');

  root.requestFullscreen = async () => {
    document.fullscreenElement = root;
    handlers.get('fullscreenchange')();
  };
  buttonHandlers.get('click')();
  assert.equal(values['aria-pressed'], 'true');
  document.fullscreenElement = null;
  handlers.get('fullscreenchange')();
  assert.equal(values['aria-pressed'], 'false');
});
