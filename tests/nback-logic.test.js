import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHANNELS,
  DIGIT_COUNT,
  LEVELS,
  MATCHES_PER_CHANNEL,
  NOTE_COUNT,
  SPEEDS,
  SQUARE_COUNT,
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
} from '../games/nback/logic.js';

// A repeatable stand-in for Math.random.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test('a round has the warm-up turns plus twenty to answer', () => {
  assert.deepEqual(LEVELS.map(turnCount), [21, 22, 23, 24, 25, 26]);
  LEVELS.forEach((level) => {
    assert.equal(buildRound(level, seededRandom(level)).length, turnCount(level));
  });
});

test('every round has the same number of matches for squares and for notes', () => {
  LEVELS.forEach((level) => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const round = buildRound(level, seededRandom(seed));
      CHANNELS.forEach((channel) => {
        const matches = round.filter((_, index) => isMatch(round, index, level, channel));
        assert.equal(matches.length, MATCHES_PER_CHANNEL, `level ${level}, seed ${seed}, ${channel}`);
      });
    }
  });
});

test('squares and notes stay inside the board and the scale', () => {
  const round = buildRound(3, seededRandom(7));
  round.forEach((turn) => {
    assert.ok(Number.isInteger(turn.square) && turn.square >= 0 && turn.square < SQUARE_COUNT);
    assert.ok(Number.isInteger(turn.note) && turn.note >= 0 && turn.note < NOTE_COUNT);
  });
});

test('the warm-up turns never count as a match', () => {
  const round = [{ square: 1, note: 1 }, { square: 1, note: 1 }, { square: 1, note: 2 }];
  assert.equal(isMatch(round, 0, 2, 'square'), false);
  assert.equal(isMatch(round, 1, 2, 'square'), false);
  assert.equal(isMatch(round, 2, 2, 'square'), true);
  assert.equal(isMatch(round, 2, 2, 'note'), false);
});

test('an answer is a hit, a miss, a wrong press or a pass', () => {
  assert.equal(judge(true, true), 'hit');
  assert.equal(judge(true, false), 'miss');
  assert.equal(judge(false, true), 'wrong');
  assert.equal(judge(false, false), 'pass');
});

test('the score counts found matches against misses and wrong presses', () => {
  const tally = emptyTally();
  assert.equal(scoreOf(tally), 0);
  tally.square.hit = 6;
  tally.note.hit = 6;
  tally.note.pass = 14;
  assert.equal(scoreOf(tally), 100);
  tally.note.hit = 3;
  tally.note.miss = 3;
  tally.square.wrong = 3;
  assert.equal(scoreOf(tally), 60);
});

test('a strong round suggests one more turn back, a weak one suggests one less', () => {
  assert.equal(suggestedLevel(2, 80), 3);
  assert.equal(suggestedLevel(2, 79), 2);
  assert.equal(suggestedLevel(2, 50), 2);
  assert.equal(suggestedLevel(2, 49), 1);
  assert.equal(suggestedLevel(1, 0), 1);
  assert.equal(suggestedLevel(6, 100), 6);
});

test('faster speeds give less time per turn', () => {
  const times = SPEEDS.map((speed) => speedMs(speed.id));
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  assert.equal(new Set(times).size, SPEEDS.length);
});

test('saved settings are checked and fall back to defaults', () => {
  const defaults = { mode: 'dual', level: 2, speed: 'normal', hint: true };
  assert.deepEqual(normalizeSettings(null), defaults);
  assert.deepEqual(normalizeSettings({ mode: 'triple', level: 9, speed: 'warp', hint: 'yes' }), defaults);
  const chosen = { mode: 'numbers', level: 4, speed: 'fast', hint: false };
  assert.deepEqual(normalizeSettings(chosen), chosen);
});

test('best scores are kept per level, speed and hint, and bad ones are dropped', () => {
  assert.equal(recordKey({ level: 3, speed: 'fast', hint: false }), '3-fast');
  assert.equal(recordKey({ level: 3, speed: 'fast', hint: true }), '3-fast-hint');
  assert.equal(recordKey({ mode: 'numbers', level: 3, speed: 'fast', hint: true }), 'numbers-3-fast');
  assert.deepEqual(normalizeBest({ '2-normal': 75, '3-fast': 140, '1-slow': 'high' }), { '2-normal': 75 });
  assert.deepEqual(normalizeBest('nope'), {});
});

test('a numbers round shows 1 to 9 and never the same number twice in a row', () => {
  LEVELS.forEach((level) => {
    const round = buildNumberRound(level, seededRandom(level + 40));
    assert.equal(round.length, turnCount(level));
    round.forEach((number, index) => {
      assert.ok(Number.isInteger(number) && number >= 1 && number <= DIGIT_COUNT);
      assert.notEqual(number, round[index - 1]);
    });
  });
});

test('the number to press is the one shown that many turns ago', () => {
  const round = [3, 7, 1, 9];
  assert.equal(expectedNumber(round, 0, 2), null);
  assert.equal(expectedNumber(round, 1, 2), null);
  assert.equal(expectedNumber(round, 2, 2), 3);
  assert.equal(expectedNumber(round, 3, 2), 7);
  assert.equal(expectedNumber(round, 3, 1), 1);
});

test('a number answer is a hit, a wrong press or a miss, and the score is the share of hits', () => {
  assert.equal(judgeNumber(3, 3), 'hit');
  assert.equal(judgeNumber(3, 4), 'wrong');
  assert.equal(judgeNumber(3, null), 'miss');
  const tally = emptyNumberTally();
  assert.equal(numberScoreOf(tally), 0);
  tally.hit = 15;
  tally.wrong = 3;
  tally.miss = 2;
  assert.equal(numberScoreOf(tally), 75);
});
