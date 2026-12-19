// Dual N-Back rules, with no page code, so they can be tested.
// 'dual' mode: each turn shows one square and plays one note. A channel
// "matches" when its value equals the value from `level` turns earlier.
// 'numbers' mode: each turn shows one number, and the answer is the number
// from `level` turns earlier.

export const MODES = ['dual', 'numbers'];

export const LEVELS = [1, 2, 3, 4, 5, 6];
export const SPEEDS = [
  { id: 'slow', ms: 4000 },
  { id: 'normal', ms: 3000 },
  { id: 'fast', ms: 2000 },
];
export const CHANNELS = ['square', 'note'];
export const SQUARE_COUNT = 8;
export const NOTE_COUNT = 5;
// Numbers mode shows 1 to DIGIT_COUNT.
export const DIGIT_COUNT = 9;
// Turns that can be answered. The first `level` turns only fill the memory.
export const SCORED_TURNS = 20;
export const MATCHES_PER_CHANNEL = 6;

const DEFAULT_SETTINGS = { mode: 'dual', level: 2, speed: 'normal', hint: true };
const LEVEL_UP_SCORE = 80;
const LEVEL_DOWN_SCORE = 50;

const VALUE_COUNTS = { square: SQUARE_COUNT, note: NOTE_COUNT };

export function turnCount(level) {
  return level + SCORED_TURNS;
}

export function speedMs(speedId) {
  return SPEEDS.find((speed) => speed.id === speedId).ms;
}

function randomInt(count, random) {
  return Math.floor(random() * count);
}

// Which scored turns repeat the value from `level` turns earlier.
function pickMatchTurns(level, random) {
  const turns = Array.from({ length: SCORED_TURNS }, (_, i) => level + i);
  for (let i = turns.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, random);
    [turns[i], turns[j]] = [turns[j], turns[i]];
  }
  return new Set(turns.slice(0, MATCHES_PER_CHANNEL));
}

function differentValue(count, avoid, random) {
  const value = randomInt(count - 1, random);
  if (value >= avoid) {
    return value + 1;
  }
  return value;
}

// A full round: [{ square, note }, ...]. Every channel has exactly
// MATCHES_PER_CHANNEL matches; every other scored turn is a real change.
export function buildRound(level, random = Math.random) {
  const round = Array.from({ length: turnCount(level) }, () => ({}));
  for (const channel of CHANNELS) {
    const count = VALUE_COUNTS[channel];
    const matchTurns = pickMatchTurns(level, random);
    round.forEach((turn, index) => {
      if (index < level) {
        turn[channel] = randomInt(count, random);
        return;
      }
      const earlier = round[index - level][channel];
      if (matchTurns.has(index)) {
        turn[channel] = earlier;
        return;
      }
      turn[channel] = differentValue(count, earlier, random);
    });
  }
  return round;
}

// A numbers round: [3, 7, 1, ...]. A number is never shown twice in a row,
// so every turn looks new.
export function buildNumberRound(level, random = Math.random) {
  const round = [];
  for (let index = 0; index < turnCount(level); index += 1) {
    if (index === 0) {
      round.push(randomInt(DIGIT_COUNT, random) + 1);
      continue;
    }
    const previous = round[index - 1] - 1;
    round.push(differentValue(DIGIT_COUNT, previous, random) + 1);
  }
  return round;
}

// The number to press on this turn, or null during the warm-up turns.
export function expectedNumber(round, index, level) {
  if (index < level) {
    return null;
  }
  return round[index - level];
}

// 'hit': the right number. 'wrong': another number. 'miss': no answer in time.
export function judgeNumber(expected, pressed) {
  if (pressed === null) {
    return 'miss';
  }
  if (pressed === expected) {
    return 'hit';
  }
  return 'wrong';
}

export function emptyNumberTally() {
  return { hit: 0, wrong: 0, miss: 0 };
}

// Percent of the scored turns answered with the right number.
export function numberScoreOf(tally) {
  const total = tally.hit + tally.wrong + tally.miss;
  if (total === 0) {
    return 0;
  }
  return Math.round((tally.hit / total) * 100);
}

export function isMatch(round, index, level, channel) {
  if (index < level) {
    return false;
  }
  return round[index][channel] === round[index - level][channel];
}

// 'hit': pressed on a match. 'miss': a match went by. 'wrong': pressed
// without a match. 'pass': correctly left alone.
export function judge(match, pressed) {
  if (match && pressed) {
    return 'hit';
  }
  if (match) {
    return 'miss';
  }
  if (pressed) {
    return 'wrong';
  }
  return 'pass';
}

export function emptyTally() {
  return {
    square: { hit: 0, miss: 0, wrong: 0, pass: 0 },
    note: { hit: 0, miss: 0, wrong: 0, pass: 0 },
  };
}

// Percent of right answers among the turns where something had to be
// decided: matches found, out of all matches plus wrong presses.
export function scoreOf(tally) {
  let hits = 0;
  let mistakes = 0;
  for (const channel of CHANNELS) {
    hits += tally[channel].hit;
    mistakes += tally[channel].miss + tally[channel].wrong;
  }
  if (hits + mistakes === 0) {
    return 0;
  }
  return Math.round((hits / (hits + mistakes)) * 100);
}

// The level to suggest for the next round.
export function suggestedLevel(level, score) {
  if (score >= LEVEL_UP_SCORE && level < LEVELS.at(-1)) {
    return level + 1;
  }
  if (score < LEVEL_DOWN_SCORE && level > LEVELS[0]) {
    return level - 1;
  }
  return level;
}

export function normalizeSettings(raw) {
  const settings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') {
    return settings;
  }
  if (MODES.includes(raw.mode)) {
    settings.mode = raw.mode;
  }
  if (LEVELS.includes(raw.level)) {
    settings.level = raw.level;
  }
  if (SPEEDS.some((speed) => speed.id === raw.speed)) {
    settings.speed = raw.speed;
  }
  if (typeof raw.hint === 'boolean') {
    settings.hint = raw.hint;
  }
  return settings;
}

// Dual keys have no mode in front: they were saved before Numbers existed.
export function recordKey(settings) {
  if (settings.mode === 'numbers') {
    return `numbers-${settings.level}-${settings.speed}`;
  }
  let key = `${settings.level}-${settings.speed}`;
  if (settings.hint) {
    key += '-hint';
  }
  return key;
}

// Best scores by recordKey. Anything that isn't a whole percent is dropped.
export function normalizeBest(raw) {
  const best = {};
  if (!raw || typeof raw !== 'object') {
    return best;
  }
  for (const [key, score] of Object.entries(raw)) {
    if (Number.isInteger(score) && score >= 0 && score <= 100) {
      best[key] = score;
    }
  }
  return best;
}
