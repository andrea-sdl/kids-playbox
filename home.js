import { GAMES } from './shared/games.js';
import { getFavorites } from './shared/favorites.js';
import { getProgress } from './shared/progress.js';
import { readJSON, writeJSON } from './shared/store.js';
import { readSeen, registerServiceWorker, setupFavoriteButton, setupLanguage, STAR_SVG, writeSeen } from './shared/chrome.js';
import { addStrings, formatBytes, getLanguage, t } from './shared/i18n.js';
import { RELEASES, badgesFor, hasUnseenReleases, latestVersion } from './shared/changelog.js';
import { offlineStatus, onUnmeteredConnection, saveForOffline } from './shared/offline.js';

addStrings({
  en: {
    'home.updatePreparing': 'Preparing a Playbox update…',
    'home.saveActivity': 'Saving {game}',
    'home.saveFileCount': '{done}/{total} files',
    'home.saveDataSize': '{done} of {total} file data',
  },
  it: {
    'home.updatePreparing': 'Preparazione dell’aggiornamento di Playbox…',
    'home.saveActivity': 'Salvataggio: {game}',
    'home.saveFileCount': '{done}/{total} file',
    'home.saveDataSize': '{done} di {total} di dati',
  },
  es: {
    'home.updatePreparing': 'Preparando la actualización de Playbox…',
    'home.saveActivity': 'Guardando: {game}',
    'home.saveFileCount': '{done}/{total} archivos',
    'home.saveDataSize': '{done} de {total} de datos',
  },
  'pt-BR': {
    'home.updatePreparing': 'Preparando a atualização do Playbox…',
    'home.saveActivity': 'Salvando: {game}',
    'home.saveFileCount': '{done}/{total} arquivos',
    'home.saveDataSize': '{done} de {total} de dados',
  },
  de: {
    'home.updatePreparing': 'Playbox-Update wird vorbereitet…',
    'home.saveActivity': '{game} wird gespeichert',
    'home.saveFileCount': '{done}/{total} Dateien',
    'home.saveDataSize': '{done} von {total} Dateidaten',
  },
});

registerServiceWorker();
setupLanguage();

const grid = document.querySelector('.game-grid');
const offlineBar = document.querySelector('.offline-bar');
const offlineSummary = document.querySelector('.offline-summary');
const saveOfflineButton = document.querySelector('.save-offline');
// Which games are saved for offline use, from the service worker.
let savedGames = {};
const emptyFavorites = document.querySelector('.empty-favorites');
const filterButtons = document.querySelectorAll('.filter');

let filter = readJSON('home-filter', 'all');
if (filter !== 'favorites') {
  filter = 'all';
}

function progressText(gameId) {
  const progress = getProgress(gameId);
  if (progress.plays === 0) {
    return t('home.notPlayed');
  }
  let text = t('home.played', { count: progress.plays });
  // Older saves stored plain English text; newer ones a translatable summary.
  if (typeof progress.last === 'string' && progress.last) {
    text += ` · ${progress.last}`;
  }
  if (typeof progress.last === 'object') {
    text += ` · ${t(progress.last.key, progress.last.vars)}`;
  }
  return text;
}

// Favorites first, then the original order.
function sortedGames() {
  const favorites = getFavorites();
  const favoriteGames = GAMES.filter((game) => favorites.includes(game.id));
  const otherGames = GAMES.filter((game) => !favorites.includes(game.id));
  if (filter === 'favorites') {
    return favoriteGames;
  }
  return [...favoriteGames, ...otherGames];
}

function createCard(game) {
  const item = document.createElement('li');
  item.className = 'game-card';
  item.style.setProperty('--card-color', game.color);

  const link = document.createElement('a');
  link.className = 'game-link';
  link.href = game.path;
  link.innerHTML = `
    <span class="game-art">${game.icon}<span class="game-badge" hidden></span></span>
    <span class="game-title"></span>
    <span class="game-blurb"></span>
    <span class="game-progress"></span>
    <span class="game-offline" hidden></span>`;
  const title = t(`game.${game.id}.title`);
  link.querySelector('.game-title').textContent = title;
  link.querySelector('.game-blurb').textContent = t(`game.${game.id}.blurb`);
  link.querySelector('.game-offline').textContent = t('home.worksOffline');
  const badge = badgesFor(readSeen())[game.id];
  if (badge) {
    const badgeElement = link.querySelector('.game-badge');
    badgeElement.hidden = false;
    badgeElement.textContent = t(`badge.${badge}`);
    badgeElement.classList.add(`is-${badge}`);
  }
  link.querySelector('.game-progress').textContent = progressText(game.id);
  item.dataset.id = game.id;

  const star = document.createElement('button');
  star.type = 'button';
  star.className = 'chunky-button icon-button star-button';
  star.innerHTML = STAR_SVG;
  setupFavoriteButton(star, game.id, title, () => {
    // In the favorites view, removing a star should remove the card.
    if (filter === 'favorites') {
      render();
    }
  });

  item.append(link, star);
  return item;
}

function createComingSoon() {
  const item = document.createElement('li');
  item.className = 'coming-soon';
  item.textContent = t('home.comingSoon');
  return item;
}

function render() {
  const games = sortedGames();
  grid.replaceChildren(...games.map(createCard));
  if (filter === 'all') {
    grid.append(createComingSoon());
  }
  emptyFavorites.hidden = !(filter === 'favorites' && games.length === 0);
  renderOffline();
  filterButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  });
}

grid.addEventListener('click', event => {
  const link = event.target.closest('.game-link');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  document.querySelector('.game-opening')?.remove();
  const status = document.createElement('span');
  status.className = 'game-opening';
  status.setAttribute('role', 'status');
  status.textContent = t('load.title');
  link.querySelector('.game-art').append(status);
});
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') document.querySelector('.game-opening')?.remove();
});

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    writeJSON('home-filter', filter);
    render();
  });
});

// Coming back with the browser's back button can restore a cached page.
window.addEventListener('pageshow', (event) => {
  document.querySelector('.game-opening')?.remove();
  if (event.persisted) {
    render();
  }
});

render();

/* ---------- Offline ---------- */


function renderOffline() {
  document.querySelectorAll('.game-card').forEach((card) => {
    card.querySelector('.game-offline').hidden = !savedGames[card.dataset.id];
  });
  const total = GAMES.length;
  const saved = GAMES.filter((game) => savedGames[game.id]).length;
  if (saved === total) {
    offlineSummary.textContent = t('home.allOffline');
    saveOfflineButton.hidden = true;
    return;
  }
  offlineSummary.textContent = t('home.someOffline', { saved, total });
  saveOfflineButton.hidden = false;
}

async function refreshOffline() {
  const status = await offlineStatus();
  if (!status) {
    return;
  }
  savedGames = status.games;
  offlineBar.hidden = false;
  renderOffline();
}

const offlineWork = document.querySelector('.offline-work');
const offlineProgress = document.querySelector('.offline-progress');
const offlineDetail = document.querySelector('.offline-detail');
let savingAll = false;

function showSaveProgress(progress, updating = false) {
  const filesKnown = Number.isSafeInteger(progress.filesTotal) && progress.filesTotal > 0;
  if (filesKnown) {
    offlineProgress.max = progress.filesTotal;
    offlineProgress.value = Math.max(0, Math.min(progress.filesDone, progress.filesTotal));
  }
  const game = GAMES.find(entry => entry.id === progress.currentGame);
  const title = game ? t('home.saveActivity', { game: t(`game.${game.id}.title`) }) : t(updating ? 'home.updatePreparing' : 'home.saving');
  const files = filesKnown ? t('home.saveFileCount', { done: progress.filesDone, total: progress.filesTotal }) : '';
  const size = Number.isSafeInteger(progress.bytesTotal) && progress.bytesTotal > 0 &&
    Number.isSafeInteger(progress.bytesDone) ?
    t('home.saveDataSize', { done: formatBytes(progress.bytesDone), total: formatBytes(progress.bytesTotal) }) : '';
  offlineDetail.textContent = [title, files, size].filter(Boolean).join(' · ');
}

async function saveAll() {
  if (savingAll) return;
  savingAll = true;
  saveOfflineButton.disabled = true;
  saveOfflineButton.textContent = t('home.saving');
  offlineProgress.removeAttribute('value');
  offlineDetail.textContent = t('home.saving');
  offlineWork.hidden = false;
  const status = await saveForOffline(GAMES.map((game) => game.id), showSaveProgress);
  savingAll = false;
  offlineWork.hidden = true;
  saveOfflineButton.disabled = false;
  saveOfflineButton.textContent = t('home.saveAll');
  if (!status) {
    offlineSummary.textContent = t('home.saveFailed');
    return;
  }
  savedGames = status.games;
  renderOffline();
  if (status.failed && status.failed.length > 0) {
    offlineSummary.textContent += ` ${t('home.someFailed')}`;
  }
}

let updateTimer;
function endUpdateWork() {
  clearTimeout(updateTimer);
  if (!savingAll) offlineWork.hidden = true;
}
navigator.serviceWorker?.addEventListener('controllerchange', endUpdateWork);
navigator.serviceWorker?.addEventListener('message', ({ data }) => {
  if (savingAll || data?.type !== 'playbox:update-progress') return;
  if (data.progress?.phase !== 'download') { endUpdateWork(); return; }
  offlineBar.hidden = false;
  offlineWork.hidden = false;
  showSaveProgress(data.progress, true);
  clearTimeout(updateTimer);
  updateTimer = setTimeout(endUpdateWork, 90_000);
});

saveOfflineButton.addEventListener('click', saveAll);

window.addEventListener('load', async () => {
  await refreshOffline();
  // On Wi-Fi or a fast unmetered line, quietly save everything.
  const missing = GAMES.some((game) => !savedGames[game.id]);
  if (missing && onUnmeteredConnection()) {
    setTimeout(saveAll, 3000);
  }
});

/* ---------- What's new ---------- */

const whatsNewButton = document.querySelector('.whats-new-button');
const whatsNewDot = document.querySelector('.whats-new-dot');
const whatsNewDialog = document.querySelector('.whats-new');
const releaseList = document.querySelector('.release-list');

// The release notes aren't part of the first download: they load in the
// background on Wi-Fi, or when What's new is opened. Once fetched, the
// service worker keeps a copy for offline use.
let notes = null;
let notesState = 'waiting';

function loadNotes() {
  if (!notes) {
    notesState = 'loading';
    notes = import('./notes/release-notes.js').then(
      () => {
        notesState = 'ready';
      },
      () => {
        notesState = 'failed';
        notes = null;
      },
    );
  }
  return notes;
}

if (onUnmeteredConnection()) {
  loadNotes();
}

function renderReleases() {
  const dateFormat = new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'long' });
  const items = RELEASES.map((release) => {
    const item = document.createElement('li');
    const heading = document.createElement('h3');
    // Noon avoids the date shifting a day in some time zones.
    const date = dateFormat.format(new Date(`${release.date}T12:00:00`));
    heading.textContent = `${t('whatsNew.version', { version: release.version })} · ${date}`;
    const changes = document.createElement('ul');
    release.changes.forEach((change) => {
      const row = document.createElement('li');
      row.innerHTML = '<span class="change-type"></span> <strong></strong><span class="change-text"></span>';
      const type = row.querySelector('.change-type');
      type.textContent = t(`whatsNew.type.${change.type}`);
      type.classList.add(`is-${change.type}`);
      // Game changes say which game; app-wide changes speak for themselves.
      if (change.target !== 'app') {
        row.querySelector('strong').textContent = `${t(`game.${change.target}.title`)}: `;
      }
      if (notesState === 'ready') {
        row.querySelector('.change-text').textContent = t(change.text);
      }
      changes.append(row);
    });
    item.append(heading, changes);
    return item;
  });
  if (notesState !== 'ready') {
    const note = document.createElement('li');
    note.className = 'release-note';
    note.textContent = t('whatsNew.loading');
    if (notesState === 'failed') {
      note.textContent = t('whatsNew.offline');
    }
    items.unshift(note);
  }
  releaseList.replaceChildren(...items);
}

function renderWhatsNewDot() {
  whatsNewDot.hidden = !hasUnseenReleases(readSeen());
}

whatsNewButton.addEventListener('click', () => {
  const loading = loadNotes();
  renderReleases();
  whatsNewDialog.showModal();
  loading.then(() => renderReleases());
  const seen = readSeen();
  seen.release = latestVersion();
  writeSeen(seen);
  renderWhatsNewDot();
  render();
});

document.querySelector('.whats-new-close').addEventListener('click', () => whatsNewDialog.close());
whatsNewDialog.addEventListener('click', (event) => {
  // A tap on the dimmed background closes it too.
  if (event.target === whatsNewDialog) {
    whatsNewDialog.close();
  }
});

renderWhatsNewDot();
