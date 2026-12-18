import './strings.js';
import { registerServiceWorker, setupFavoriteButton, setupFullscreen, setupLanguage } from '../../shared/chrome.js';
import { t } from '../../shared/i18n.js';
import { getAudioContext } from '../../shared/audio.js';
import { recordPlay } from '../../shared/progress.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import {
  CHANNELS,
  LEVELS,
  SPEEDS,
  buildRound,
  emptyTally,
  isMatch,
  judge,
  normalizeBest,
  normalizeSettings,
  recordKey,
  scoreOf,
  speedMs,
  suggestedLevel,
  turnCount,
} from './logic.js';

const GAME_ID = 'nback';
const STORE_KEY = 'game:nback';
const GET_READY_MS = 1200;
const MISS_FEEDBACK_MS = 700;
// The square stays lit for part of the turn, then the board is empty.
const LIT_SHARE = 0.5;
const LIT_MAX_MS = 1200;
// Wide gaps (fourths) so the notes are easy to tell apart.
const NOTE_FREQUENCIES = [220, 294, 392, 523, 698];
const NOTE_SECONDS = 0.5;
// Board cells, left to right and top to bottom, without the middle.
const SQUARE_CELLS = [0, 1, 2, 3, 5, 6, 7, 8];
const CENTER_CELL = 4;
const KEYS = { a: 'square', l: 'note' };

registerServiceWorker(GAME_ID);
setupLanguage();

const $ = (selector) => document.querySelector(selector);
const els = {
  setup: $('.setup'),
  help: $('.help'),
  levelOptions: $('.level-options'),
  speedOptions: $('.speed-options'),
  hint: $('.hint-input'),
  start: $('.start-button'),
  bestLine: $('.best-line'),
  play: $('.play'),
  turnLine: $('.turn-line'),
  board: $('.board'),
  announcer: $('.announcer'),
  answers: { square: $('.answer[data-channel="square"]'), note: $('.answer[data-channel="note"]') },
  stop: $('.stop-button'),
  result: $('.result'),
  resultTitle: $('#result-title'),
  resultScore: $('.result-score'),
  resultDetail: $('.result-detail'),
  resultAdvice: $('.result-advice'),
  next: $('.next-button'),
  change: $('.change-button'),
};

setupFullscreen($('.fullscreen-button'), { slot: $('.focus-slot') });
setupFavoriteButton($('.favorite-button'), GAME_ID, t('game.nback.title'));

const saved = readJSON(STORE_KEY, {});
const settings = normalizeSettings(saved.settings);
const best = normalizeBest(saved.best);

// The round being played, or null on the setup and result screens.
let game = null;
let nextLevel = settings.level;

function save() {
  writeJSON(STORE_KEY, { settings, best });
}

// ---------- Setup screen ----------

function addOption(container, name, value, label, detail) {
  const option = document.createElement('label');
  option.className = 'option';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  const text = document.createElement('span');
  text.textContent = label;
  option.append(input, text);
  if (detail) {
    const small = document.createElement('small');
    small.textContent = detail;
    option.append(small);
  }
  container.append(option);
}

function buildSetup() {
  for (const level of LEVELS) {
    addOption(els.levelOptions, 'level', String(level), String(level));
  }
  for (const speed of SPEEDS) {
    addOption(els.speedOptions, 'speed', speed.id, t('nb.speed.' + speed.id), t('nb.seconds', { n: speed.ms / 1000 }));
  }
}

function renderSetup() {
  els.setup.elements.level.value = String(settings.level);
  els.setup.elements.speed.value = settings.speed;
  els.hint.checked = settings.hint;
  els.help.textContent = t('nb.help', { count: settings.level });
  const score = best[recordKey(settings)];
  els.bestLine.textContent = '';
  if (score !== undefined) {
    els.bestLine.textContent = t('nb.best', { score });
  }
}

function showScreen(screen) {
  els.setup.hidden = screen !== 'setup';
  els.play.hidden = screen !== 'play';
  els.result.hidden = screen !== 'result';
}

els.setup.addEventListener('change', () => {
  settings.level = Number(els.setup.elements.level.value);
  settings.speed = els.setup.elements.speed.value;
  settings.hint = els.hint.checked;
  save();
  renderSetup();
});

els.setup.addEventListener('submit', (event) => {
  event.preventDefault();
  startRound();
});

// ---------- Board and sound ----------

const cells = [];

function buildBoard() {
  for (let index = 0; index < 9; index += 1) {
    const cell = document.createElement('span');
    cell.className = 'cell';
    if (index === CENTER_CELL) {
      cell.classList.add('is-center');
    }
    els.board.append(cell);
    cells.push(cell);
  }
}

function clearBoard() {
  for (const cell of cells) {
    cell.classList.remove('is-lit');
    cell.textContent = '';
  }
}

function playNote(note) {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  const start = ctx.currentTime;
  const tone = ctx.createOscillator();
  tone.type = 'triangle';
  tone.frequency.value = NOTE_FREQUENCIES[note];
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_SECONDS);
  tone.connect(gain).connect(ctx.destination);
  tone.start(start);
  tone.stop(start + NOTE_SECONDS + 0.02);
}

// ---------- Playing a round ----------

function setFeedback(channel, kind) {
  const button = els.answers[channel];
  clearTimeout(game.feedbackTimers[channel]);
  if (kind) {
    button.dataset.feedback = kind;
    return;
  }
  delete button.dataset.feedback;
}

function resetAnswers() {
  for (const channel of CHANNELS) {
    const button = els.answers[channel];
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-disabled', 'true');
    delete button.dataset.feedback;
  }
}

function startRound() {
  // Created from this tap, so the browser lets the notes play.
  getAudioContext();
  const level = settings.level;
  game = {
    level,
    round: buildRound(level),
    turnMs: speedMs(settings.speed),
    index: -1,
    pressed: { square: false, note: false },
    tally: emptyTally(),
    timers: [],
    feedbackTimers: {},
  };
  clearBoard();
  resetAnswers();
  els.turnLine.textContent = t('nb.ready');
  els.announcer.textContent = '';
  showScreen('play');
  els.answers.square.focus();
  game.timers.push(setTimeout(startTurn, GET_READY_MS));
}

function startTurn() {
  game.index += 1;
  const { index, level, round, turnMs } = game;
  const turn = round[index];
  const canAnswer = index >= level;
  game.pressed = { square: false, note: false };
  for (const channel of CHANNELS) {
    els.answers[channel].setAttribute('aria-pressed', 'false');
    els.answers[channel].setAttribute('aria-disabled', String(!canAnswer));
  }

  let line = 'nb.turn';
  if (!canAnswer) {
    line = 'nb.watch';
  }
  els.turnLine.textContent = t(line, { turn: index + 1, total: round.length });

  const cell = cells[SQUARE_CELLS[turn.square]];
  cell.classList.add('is-lit');
  if (settings.hint) {
    cell.textContent = String(turn.note + 1);
  }
  playNote(turn.note);
  els.announcer.textContent = t('nb.announce', { cell: turn.square + 1, note: turn.note + 1 });

  const litMs = Math.min(LIT_MAX_MS, turnMs * LIT_SHARE);
  game.timers = [setTimeout(clearBoard, litMs), setTimeout(endTurn, turnMs)];
}

function endTurn() {
  const { index, level, round, tally } = game;
  for (const channel of CHANNELS) {
    const verdict = judge(isMatch(round, index, level, channel), game.pressed[channel]);
    tally[channel][verdict] += 1;
    setFeedback(channel, null);
    if (verdict === 'miss') {
      setFeedback(channel, 'miss');
      game.feedbackTimers[channel] = setTimeout(() => setFeedback(channel, null), MISS_FEEDBACK_MS);
    }
  }
  if (index === round.length - 1) {
    finishRound();
    return;
  }
  startTurn();
}

function answer(channel) {
  if (!game || game.index < game.level || game.pressed[channel]) {
    return;
  }
  game.pressed[channel] = true;
  els.answers[channel].setAttribute('aria-pressed', 'true');
  const match = isMatch(game.round, game.index, game.level, channel);
  setFeedback(channel, judge(match, true));
}

function clearTimers() {
  for (const timer of game.timers) {
    clearTimeout(timer);
  }
  for (const timer of Object.values(game.feedbackTimers)) {
    clearTimeout(timer);
  }
}

function stopRound() {
  if (!game) {
    return;
  }
  clearTimers();
  game = null;
  clearBoard();
  renderSetup();
  showScreen('setup');
  els.start.focus();
}

function finishRound() {
  const { level, tally } = game;
  clearTimers();
  game = null;
  clearBoard();

  const score = scoreOf(tally);
  const key = recordKey(settings);
  const isNewBest = best[key] === undefined || score > best[key];
  if (isNewBest) {
    best[key] = score;
    save();
  }
  recordPlay(GAME_ID, { key: 'progress.nback', vars: { level, score } });

  let scoreLine = t('nb.score', { score });
  if (isNewBest) {
    scoreLine = t('nb.newBest', { score });
  }
  els.resultScore.textContent = scoreLine;
  els.resultDetail.textContent = t('nb.detail', {
    squareHits: tally.square.hit,
    squareTotal: tally.square.hit + tally.square.miss,
    noteHits: tally.note.hit,
    noteTotal: tally.note.hit + tally.note.miss,
    wrong: tally.square.wrong + tally.note.wrong,
  });

  nextLevel = suggestedLevel(level, score);
  let advice = 'nb.advice.stay';
  if (nextLevel > level) {
    advice = 'nb.advice.up';
  }
  if (nextLevel < level) {
    advice = 'nb.advice.down';
  }
  els.resultAdvice.textContent = t(advice, { n: nextLevel });
  els.next.textContent = t('nb.playLevel', { n: nextLevel });

  showScreen('result');
  els.resultTitle.focus();
}

for (const channel of CHANNELS) {
  els.answers[channel].addEventListener('click', () => answer(channel));
}

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const channel = KEYS[event.key.toLowerCase()];
  if (channel) {
    answer(channel);
  }
});

els.stop.addEventListener('click', stopRound);

// A round can't be followed with the page in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopRound();
  }
});

els.next.addEventListener('click', () => {
  settings.level = nextLevel;
  save();
  renderSetup();
  startRound();
});

els.change.addEventListener('click', () => {
  renderSetup();
  showScreen('setup');
  els.start.focus();
});

buildSetup();
buildBoard();
renderSetup();
