// The first step is the HTML shell. Only count work that has finished.
// Games that build their first screen asynchronously export a ready promise.
import { addStrings, formatBytes, getLanguage, t } from './i18n.js';

addStrings({
  'en': {
    'load.renderer': 'Setting up the screen…',
    'load.scene': 'Loading the world…',
    'load.car': 'Loading the car…',
    'load.rider': 'Getting the skater ready…',
    'load.steps': '{done} of {total} steps',
    'load.data': '{size} of data opened',
    'load.pack': '{size} full offline pack',
    'update.refreshTitle': 'Refreshing Playbox',
    'update.applying': 'Opening the new version…',
    'update.downloading': 'Getting the update ready…',
    'update.files': '{done} of {total} files saved',
    'update.bytes': '{done} of {total} saved',
  },
  'it': {
    'load.renderer': 'Preparazione dello schermo…',
    'load.scene': 'Caricamento del mondo…',
    'load.car': 'Caricamento dell’auto…',
    'load.rider': 'Preparazione dello skater…',
    'load.steps': '{done} di {total} passaggi',
    'load.data': '{size} di dati aperti',
    'load.pack': '{size} pacchetto offline completo',
    'update.refreshTitle': 'Aggiornamento di Playbox',
    'update.applying': 'Apertura della nuova versione…',
    'update.downloading': 'Preparazione dell’aggiornamento…',
    'update.files': '{done} di {total} file salvati',
    'update.bytes': '{done} di {total} salvati',
  },
  'es': {
    'load.renderer': 'Preparando la pantalla…',
    'load.scene': 'Cargando el mundo…',
    'load.car': 'Cargando el coche…',
    'load.rider': 'Preparando al patinador…',
    'load.steps': '{done} de {total} pasos',
    'load.data': '{size} de datos abiertos',
    'load.pack': '{size} paquete sin conexión completo',
    'update.refreshTitle': 'Actualizando Playbox',
    'update.applying': 'Abriendo la nueva versión…',
    'update.downloading': 'Preparando la actualización…',
    'update.files': '{done} de {total} archivos guardados',
    'update.bytes': '{done} de {total} guardados',
  },
  'pt-BR': {
    'load.renderer': 'Preparando a tela…',
    'load.scene': 'Carregando o mundo…',
    'load.car': 'Carregando o carro…',
    'load.rider': 'Preparando o skatista…',
    'load.steps': '{done} de {total} etapas',
    'load.data': '{size} de dados abertos',
    'load.pack': '{size} pacote offline completo',
    'update.refreshTitle': 'Atualizando o Playbox',
    'update.applying': 'Abrindo a nova versão…',
    'update.downloading': 'Preparando a atualização…',
    'update.files': '{done} de {total} arquivos salvos',
    'update.bytes': '{done} de {total} salvos',
  },
  'de': {
    'load.renderer': 'Bildschirm wird eingerichtet…',
    'load.scene': 'Spielwelt wird geladen…',
    'load.car': 'Auto wird geladen…',
    'load.rider': 'Skater wird vorbereitet…',
    'load.steps': '{done} von {total} Schritten',
    'load.data': '{size} Daten geöffnet',
    'load.pack': '{size} komplettes Offline-Paket',
    'update.refreshTitle': 'Playbox wird aktualisiert',
    'update.applying': 'Neue Version wird geöffnet…',
    'update.downloading': 'Update wird vorbereitet…',
    'update.files': '{done} von {total} Dateien gespeichert',
    'update.bytes': '{done} von {total} gespeichert',
  },
});

const entry = globalThis.document?.querySelector('script[data-game-entry]');
const panel = globalThis.document?.getElementById('game-load');
const progress = panel?.querySelector('progress');
const status = panel?.querySelector('[role="status"]');
const expected = new Set((entry?.dataset.loadSteps || '').split(' ').filter(Boolean));
const completed = new Set();

const labels = {
  renderer: 'load.renderer',
  scene: 'load.scene',
  car: 'load.car',
  head: 'load.rider',
  hair: 'load.rider',
};
let moduleReady = false;
let detail;
let pack;

export function startupDataBytes(entries, origin) {
  // Resource Timing reports decoded body sizes, not network transfer or total
  // game size. Cached responses with a reported body still count. Ignore opaque,
  // missing, and cross-origin measurements.
  return entries.reduce((bytes, entry) => {
    if (!Number.isFinite(entry.decodedBodySize) || entry.decodedBodySize <= 0) return bytes;
    try {
      return new URL(entry.name).origin === origin ? bytes + entry.decodedBodySize : bytes;
    } catch {
      return bytes;
    }
  }, 0);
}

function showStage(key) {
  if (!status || !detail) return;
  const message = t(key || (!moduleReady ? 'load.opening'
    : labels[[...expected].find((item) => !completed.has(item))] || 'load.preparing'));
  if (status.textContent !== message) status.textContent = message;
  const stage = t('load.steps', { done: progress.value, total: progress.max });
  const bytes = startupDataBytes([
    ...performance.getEntriesByType('navigation'),
    ...performance.getEntriesByType('resource'),
  ], location.origin);
  const size = bytes > 0 ? t('load.data', { size: formatBytes(bytes) }) : '';
  detail.textContent = size ? `${stage} · ${size}` : stage;
}

export function loadedStep(key) {
  if (!progress?.isConnected || !expected.has(key) || completed.has(key)) return;
  completed.add(key);
  progress.value += 1;
  showStage();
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
  detail = document.createElement('p');
  detail.className = 'game-load-detail';
  progress.after(detail);
  // Supplementary information; fetching it never blocks the game, and a
  // missing manifest (for example during an offline launch) is okay.
  pack = document.createElement('p');
  pack.className = 'game-load-pack';
  pack.hidden = true;
  detail.after(pack);
  const lookup = new AbortController();
  const packTimer = setTimeout(() => {
    fetch(new URL('../offline.json', import.meta.url), { signal: lookup.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((manifest) => {
        const bytes = manifest?.gameBytes?.[game];
        if (!pack.isConnected || !Number.isSafeInteger(bytes) || bytes <= 0) return;
        pack.textContent = t('load.pack', { size: formatBytes(bytes) });
        pack.hidden = false;
      })
      .catch(() => {});
  }, 300);
  retry.textContent = t('load.retry');
  home.textContent = t('common.allGames');
  progress.value += 1;
  showStage();
  // Suspend input without changing the layout used to size canvases.
  const background = document.querySelectorAll('[data-game-content]');
  try {
    // A module in the page head starts the game graph in parallel with
    // this controller. Joining it here also handles startup/import errors.
    const gameModule = await import(new URL(entry.dataset.gameEntry, document.baseURI).href);
    progress.value += 1;
    moduleReady = true;
    showStage();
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
  } finally {
    clearTimeout(packTimer);
    lookup.abort();
  }
}

// The update is already installed. This step is a navigation, not a byte
// download; leave its indicator indeterminate until the new page starts.
function showRefreshAndReload() {
  const panel = document.createElement('aside');
  panel.className = 'game-refresh-panel';
  panel.setAttribute('aria-labelledby', 'game-refresh-title');
  panel.innerHTML = '<div class="game-load-card"><strong id="game-refresh-title"></strong><p id="game-refresh-status" role="status"></p><progress class="game-refresh-bar" aria-labelledby="game-refresh-status"></progress></div>';
  panel.querySelector('strong').textContent = t('update.refreshTitle');
  panel.querySelector('[role="status"]').textContent = t('update.applying');
  const banner = document.querySelector('.update-banner');
  if (banner) banner.inert = true;
  document.body.append(panel);
  const content = document.querySelectorAll('[data-game-content]');
  for (const element of content) element.inert = true;
  panel.tabIndex = -1;
  panel.focus({ preventScroll: true });
  let started = false;
  const reload = () => {
    if (started) return;
    started = true;
    location.reload();
  };
  // Give the browser a paint opportunity; don't rely on animation frames
  // being delivered when Safari backgrounds the page.
  requestAnimationFrame(() => requestAnimationFrame(reload));
  setTimeout(reload, 140);
}

function watchUpdateProgress() {
  let banner, detail, bar, version;
  let timer = 0;
  function clear() {
    clearTimeout(timer);
    banner?.remove();
    banner = null;
  }
  navigator.serviceWorker.addEventListener('controllerchange', clear);
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data?.type !== 'playbox:update-progress') return;
    const { phase, filesDone, filesTotal, bytesDone, bytesTotal, currentGame } = data.progress || {};
    if (phase === 'saved' || phase === 'failed') {
      if (data.version === version) clear();
      return;
    }
    if (phase !== 'download' || document.querySelector('.update-banner:not(.update-download)')) return;
    if (!banner) {
      banner = document.createElement('aside');
      banner.className = 'update-banner update-download';
      banner.innerHTML = '<strong role="status"></strong><progress class="game-refresh-bar"></progress><p></p>';
      banner.querySelector('strong').textContent = t('update.downloading');
      bar = banner.querySelector('progress');
      bar.setAttribute('aria-label', t('update.downloading'));
      detail = banner.querySelector('p');
      document.body.append(banner);
    }
    version = data.version;
    const valid = (done, total) => Number.isSafeInteger(done) && Number.isSafeInteger(total)
      && done >= 0 && total > 0 && done <= total;
    const hasFiles = valid(filesDone, filesTotal);
    const hasBytes = valid(bytesDone, bytesTotal);
    if (hasBytes || hasFiles) {
      bar.max = hasBytes ? bytesTotal : filesTotal;
      bar.value = hasBytes ? bytesDone : filesDone;
    } else {
      bar.removeAttribute('value');
    }
    const parts = [];
    const key = 'game.' + currentGame + '.title';
    const title = currentGame ? t(key) : '';
    if (title && title !== key) parts.push(title);
    if (hasFiles) parts.push(t('update.files', { done: filesDone, total: filesTotal }));
    if (hasBytes) parts.push(t('update.bytes', { done: formatBytes(bytesDone), total: formatBytes(bytesTotal) }));
    detail.textContent = parts.join(' · ');
    clearTimeout(timer);
    // A worker can be terminated mid-install without sending a last message.
    timer = setTimeout(clear, 90_000);
  });
}

if (entry && panel) {
  document.addEventListener('playbox:refresh', (event) => {
    event.preventDefault();
    showRefreshAndReload();
  });
  if (navigator.serviceWorker) watchUpdateProgress();
  start();
}
