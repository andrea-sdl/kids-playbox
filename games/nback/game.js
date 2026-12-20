import './strings.js';
import { registerServiceWorker, setupFavoriteButton, setupFullscreen, setupLanguage, STAR_SVG } from '../../shared/chrome.js';
import { t } from '../../shared/i18n.js';
import { getAudioContext } from '../../shared/audio.js';
import { recordPlay } from '../../shared/progress.js';
import { readJSON, writeJSON } from '../../shared/store.js';
import {
  CHANNELS,
  DIGIT_COUNT,
  LEVELS,
  MODES,
  SPEEDS,
  buildNumberRound,
  buildRound,
  emptyNumberTally,
  emptyTally,
  expectedNumber,
  isMatch,
  judge,
  judgeNumber,
  normalizeBest,
  normalizeSettings,
  numberScoreOf,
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
// The square or number shows for part of the turn, then it is hidden.
const LIT_SHARE = 0.5;
const LIT_MAX_MS = 1200;
// Wide gaps (fourths) so the notes are easy to tell apart.
const NOTE_FREQUENCIES = [220, 294, 392, 523, 698];
const NOTE_SECONDS = 0.5;
// Board cells, left to right and top to bottom, without the middle.
const SQUARE_CELLS = [0, 1, 2, 3, 5, 6, 7, 8];
const CENTER_CELL = 4;
const CHANNEL_KEYS = { a: 'square', l: 'note' };

registerServiceWorker(GAME_ID);
setupLanguage();

const $ = (selector) => document.querySelector(selector);
const els = {
  setup: $('.setup'),
  help: $('.help'),
  modeOptions: $('.mode-options'),
  levelOptions: $('.level-options'),
  speedOptions: $('.speed-options'),
  hintToggle: $('.hint-toggle'),
  hint: $('.hint-input'),
  start: $('.start-button'),
  bestLine: $('.best-line'),
  play: $('.play'),
  turnLine: $('.turn-line'),
  board: $('.board'),
  numberDisplay: $('.number-display'),
  announcer: $('.announcer'),
  answers: $('.answers'),
  channelButtons: { square: $('.answer[data-channel="square"]'), note: $('.answer[data-channel="note"]') },
  keypad: $('.keypad'),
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
const favorite = $('.favorite-button');
favorite.innerHTML = STAR_SVG;
setupFavoriteButton(favorite, GAME_ID, t('game.nback.title'));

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
  for (const mode of MODES) {
    addOption(els.modeOptions, 'mode', mode, t('nb.mode.' + mode));
  }
  for (const level of LEVELS) {
    addOption(els.levelOptions, 'level', String(level), String(level));
  }
  for (const speed of SPEEDS) {
    addOption(els.speedOptions, 'speed', speed.id, t('nb.speed.' + speed.id), t('nb.seconds', { n: speed.ms / 1000 }));
  }
}

function renderSetup() {
  els.setup.elements.mode.value = settings.mode;
  els.setup.elements.level.value = String(settings.level);
  els.setup.elements.speed.value = settings.speed;
  els.hint.checked = settings.hint;
  // The note hint only belongs to squares and notes.
  els.hintToggle.hidden = settings.mode !== 'dual';
  els.help.textContent = t('nb.help.' + settings.mode, { count: settings.level });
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
  settings.mode = els.setup.elements.mode.value;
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

// ---------- Board, keypad and sound ----------

const cells = [];
// Keypad buttons by their number.
const numberButtons = {};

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

function buildKeypad() {
  for (let number = 1; number <= DIGIT_COUNT; number += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chunky-button answer';
    button.textContent = String(number);
    button.setAttribute('aria-keyshortcuts', String(number));
    button.addEventListener('click', () => answerNumber(number));
    els.keypad.append(button);
    numberButtons[number] = button;
  }
}

function answerButtons() {
  return [...Object.values(els.channelButtons), ...Object.values(numberButtons)];
}

function clearStage() {
  for (const cell of cells) {
    cell.classList.remove('is-lit');
    cell.textContent = '';
  }
  els.numberDisplay.textContent = '';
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

function setFeedback(button, kind) {
  clearTimeout(game.feedbackTimers.get(button));
  if (kind) {
    button.dataset.feedback = kind;
    return;
  }
  delete button.dataset.feedback;
}

// A missed answer is pointed out for a moment at the start of the next turn.
function flashMiss(button) {
  setFeedback(button, 'miss');
  game.feedbackTimers.set(button, setTimeout(() => setFeedback(button, null), MISS_FEEDBACK_MS));
}

function resetAnswers(canAnswer) {
  for (const button of answerButtons()) {
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-disabled', String(!canAnswer));
  }
}

function startRound() {
  const { mode, level } = settings;
  game = {
    mode,
    level,
    turnMs: speedMs(settings.speed),
    index: -1,
    timers: [],
    feedbackTimers: new Map(),
  };
  if (mode === 'numbers') {
    game.round = buildNumberRound(level);
    game.tally = emptyNumberTally();
  } else {
    // Created from this tap, so the browser lets the notes play.
    getAudioContext();
    game.round = buildRound(level);
    game.tally = emptyTally();
  }

  const isNumbers = mode === 'numbers';
  els.board.hidden = isNumbers;
  els.answers.hidden = isNumbers;
  els.numberDisplay.hidden = !isNumbers;
  els.keypad.hidden = !isNumbers;

  clearStage();
  resetAnswers(false);
  for (const button of answerButtons()) {
    delete button.dataset.feedback;
  }
  els.turnLine.textContent = t('nb.ready');
  els.announcer.textContent = '';
  showScreen('play');
  if (isNumbers) {
    numberButtons[1].focus();
  } else {
    els.channelButtons.square.focus();
  }
  game.timers.push(setTimeout(startTurn, GET_READY_MS));
}

function showDualTurn(turn) {
  game.pressed = { square: false, note: false };
  const cell = cells[SQUARE_CELLS[turn.square]];
  cell.classList.add('is-lit');
  if (settings.hint) {
    cell.textContent = String(turn.note + 1);
  }
  playNote(turn.note);
  els.announcer.textContent = t('nb.announce', { cell: turn.square + 1, note: turn.note + 1 });
}

function showNumberTurn(number) {
  game.pressed = null;
  els.numberDisplay.textContent = String(number);
  els.announcer.textContent = String(number);
}

function startTurn() {
  game.index += 1;
  const { index, level, round, turnMs } = game;
  const canAnswer = index >= level;
  resetAnswers(canAnswer);

  let line = 'nb.turn';
  if (!canAnswer) {
    line = 'nb.watch';
  }
  els.turnLine.textContent = t(line, { turn: index + 1, total: round.length });

  if (game.mode === 'numbers') {
    showNumberTurn(round[index]);
  } else {
    showDualTurn(round[index]);
  }

  const litMs = Math.min(LIT_MAX_MS, turnMs * LIT_SHARE);
  game.timers = [setTimeout(clearStage, litMs), setTimeout(endTurn, turnMs)];
}

function scoreDualTurn() {
  const { index, level, round, tally } = game;
  for (const channel of CHANNELS) {
    const button = els.channelButtons[channel];
    const verdict = judge(isMatch(round, index, level, channel), game.pressed[channel]);
    tally[channel][verdict] += 1;
    setFeedback(button, null);
    if (verdict === 'miss') {
      flashMiss(button);
    }
  }
}

function scoreNumberTurn() {
  const expected = expectedNumber(game.round, game.index, game.level);
  for (const button of Object.values(numberButtons)) {
    setFeedback(button, null);
  }
  if (expected === null) {
    return;
  }
  const verdict = judgeNumber(expected, game.pressed);
  game.tally[verdict] += 1;
  if (verdict === 'miss') {
    flashMiss(numberButtons[expected]);
  }
}

function endTurn() {
  if (game.mode === 'numbers') {
    scoreNumberTurn();
  } else {
    scoreDualTurn();
  }
  if (game.index === game.round.length - 1) {
    finishRound();
    return;
  }
  startTurn();
}

function canAnswerNow(mode) {
  return game !== null && game.mode === mode && game.index >= game.level;
}

function answerChannel(channel) {
  if (!canAnswerNow('dual') || game.pressed[channel]) {
    return;
  }
  game.pressed[channel] = true;
  const button = els.channelButtons[channel];
  button.setAttribute('aria-pressed', 'true');
  const match = isMatch(game.round, game.index, game.level, channel);
  setFeedback(button, judge(match, true));
}

// One answer per turn: the first number pressed counts.
function answerNumber(number) {
  if (!canAnswerNow('numbers') || game.pressed !== null) {
    return;
  }
  game.pressed = number;
  const button = numberButtons[number];
  button.setAttribute('aria-pressed', 'true');
  const expected = expectedNumber(game.round, game.index, game.level);
  setFeedback(button, judgeNumber(expected, number));
}

function clearTimers() {
  for (const timer of game.timers) {
    clearTimeout(timer);
  }
  for (const timer of game.feedbackTimers.values()) {
    clearTimeout(timer);
  }
}

function stopRound() {
  if (!game) {
    return;
  }
  clearTimers();
  game = null;
  clearStage();
  renderSetup();
  showScreen('setup');
  els.start.focus();
}

function dualDetail(tally) {
  return t('nb.detail.dual', {
    squareHits: tally.square.hit,
    squareTotal: tally.square.hit + tally.square.miss,
    noteHits: tally.note.hit,
    noteTotal: tally.note.hit + tally.note.miss,
    wrong: tally.square.wrong + tally.note.wrong,
  });
}

function numbersDetail(tally) {
  return t('nb.detail.numbers', {
    hits: tally.hit,
    total: tally.hit + tally.wrong + tally.miss,
    wrong: tally.wrong,
    missed: tally.miss,
  });
}

function finishRound() {
  const { mode, level, tally } = game;
  clearTimers();
  game = null;
  clearStage();

  let score;
  let detail;
  if (mode === 'numbers') {
    score = numberScoreOf(tally);
    detail = numbersDetail(tally);
  } else {
    score = scoreOf(tally);
    detail = dualDetail(tally);
  }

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
  els.resultDetail.textContent = detail;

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
  els.channelButtons[channel].addEventListener('click', () => answerChannel(channel));
}

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const channel = CHANNEL_KEYS[event.key.toLowerCase()];
  if (channel) {
    answerChannel(channel);
    return;
  }
  if (numberButtons[event.key]) {
    answerNumber(Number(event.key));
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
buildKeypad();
renderSetup();
