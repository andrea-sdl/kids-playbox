import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engineVoicing } from '../games/drive/sound.js';
import { arrangement, SONGS } from '../games/drive/music.js';

test('continuous car mix stays quiet and responds to speed, gear shifts and sideways slip', () => {
  const idle = engineVoicing(0, false, 0);
  assert.equal(idle.tiresLevel, 0);
  const approach = engineVoicing(0.375, false, 0);
  const shift = engineVoicing(0.385, false, 0);
  assert.ok(shift.pulseHz < approach.pulseHz, 'rev drop at the shift');
  assert.ok(shift.tiresLevel > approach.tiresLevel, 'tires follow road speed across the shift');
  const drift = engineVoicing(0.385, false, 0.3);
  assert.ok(drift.tiresLevel > shift.tiresLevel);
  assert.ok(drift.tiresHz > shift.tiresHz);
  assert.equal(drift.pulseHz, shift.pulseHz);
  for (const speed of [-1, 0, 0.1, 0.6, 1, 1.3, 10, NaN]) {
    const mix = engineVoicing(speed, true, 3);
    assert.ok(Object.values(mix).every(Number.isFinite));
    assert.ok(mix.engineLevel <= 0.038 && mix.tiresLevel <= 0.055 + Number.EPSILON);
  }
});

test('each arrangement has a complete hook, a break, a fill and a clean loop', () => {
  for (const song of Object.values(SONGS)) {
    const bars = song.chords.length;
    const steps = bars * 16;
    const phrase = Array.from({ length: steps }, (_, tick) => arrangement(song, tick));
    assert.equal(bars, 16);
    assert.ok(phrase.slice(16, 32).some(s => s.lead), 'hook starts early');
    assert.ok(phrase.slice(128, 192).every(s => s.sparse && !s.lead), 'intentional space in bridge');
    assert.ok(phrase.slice(192).some(s => s.fill && s.bigFinish));
    assert.ok(phrase.slice(192).some(s => s.lead));
    assert.ok(phrase.some(s => s.swing > 0));
    assert.deepEqual(arrangement(song, steps), phrase[0]);
    for (const motifs of song.hooks) {
      for (const [step, pitch, length] of motifs) {
        assert.ok(Number.isInteger(step) && step >= 0 && step < 16);
        assert.ok(pitch >= 55 && pitch <= 88);
        assert.ok(length > 0 && step + length <= 16);
      }
    }
  }
});
