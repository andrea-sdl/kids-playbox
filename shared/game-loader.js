// The first step is the HTML shell. Only count work that has finished.
// Games that build their first screen asynchronously export a ready promise.
import { getLanguage, t } from './i18n.js';

const entry = document.querySelector('script[data-game-entry]');
const panel = document.getElementById('game-load');
const progress = panel?.querySelector('progress');
const status = panel?.querySelector('[role="status"]');
const expected = new Set((entry?.dataset.loadSteps || '').split(' ').filter(Boolean));
const completed = new Set();

export function loadedStep(key) {
  if (!progress?.isConnected || !expected.has(key) || completed.has(key)) return;
  completed.add(key);
  progress.value += 1;
  status.textContent = t('load.preparing');
}

export async function trackLoad(key, work) {
  const result = await work;
  loadedStep(key);
  return result;
}

// Errors thrown inside a frame callback must reach the same recovery UI
// as failed module imports and scene/model initialization.
export function firstGameFrame(render) {
  return new Promise((resolve, reject) => {
    requestAnimationFrame((time) => {
      try {
        render?.(time);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function start() {
  const root = document.documentElement;
  const title = panel.querySelector('#game-load-title');
  const retry = panel.querySelector('.game-load-retry');
  const home = panel.querySelector('.game-load-home');
  const errorNote = panel.querySelector('[role="alert"]');
  const game = new URL('.', document.baseURI).pathname.split('/').filter(Boolean).at(-1);
  root.lang = getLanguage();
  const gameTitle = t('game.' + game + '.title');
  title.textContent = gameTitle.startsWith('game.') ? t('load.title') : gameTitle;
  status.textContent = t('load.opening');
  retry.textContent = t('load.retry');
  home.textContent = t('common.allGames');
  progress.value += 1;
  // Suspend input without changing the layout used to size canvases.
  const background = document.querySelectorAll('[data-game-content]');
  try {
    // A module in the page head starts the game graph in parallel with
    // this controller. Joining it here also handles startup/import errors.
    const gameModule = await import(new URL(entry.dataset.gameEntry, document.baseURI).href);
    progress.value += 1;
    status.textContent = t('load.preparing');
    // Synchronous entries have laid out their menus and bound their
    // controls. Renderers return their real first-frame promise.
    await gameModule.ready;
    progress.value = progress.max;
    for (const el of background) el.inert = false;
    // Keep the existing live region in the page for the final announcement.
    status.classList.add('game-load-announcement');
    document.body.append(status);
    panel.remove();
    requestAnimationFrame(() => { status.textContent = t('load.ready'); });
    root.dataset.gameReady = 'true';
    document.dispatchEvent(new Event('playbox:game-ready'));
  } catch (error) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    let message = 'load.failed';
    if (!navigator.onLine) message = 'load.offline';
    if (error?.code === 'NO_WEBGL') message = 'common.needsWebgl';
    errorNote.textContent = t(message);
    root.dataset.gameReady = 'error';
    retry.focus({ preventScroll: true });
    console.error('Game startup failed', error);
  }
}

if (entry && panel) start();
