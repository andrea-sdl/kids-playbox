import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT, contactProfile, createSounds } from '../games/skate/sound.js';
import { arrangementStep, createMusic, SONGS } from '../games/skate/music.js';

test('rolling distinguishes pavement, dirt, soft powder, loose sand and metal', () => {
  assert.equal(contactProfile('dust', 'japan', 'ground'), CONTACT.pavement);
  assert.equal(contactProfile('dust', 'meadow', 'ground'), CONTACT.trail);
  assert.equal(contactProfile('snow', 'mountain', 'ground'), CONTACT.snow);
  assert.equal(contactProfile('sand', 'desert', 'ground'), CONTACT.sand);
  assert.equal(contactProfile('snow', 'mountain', 'grind'), CONTACT.rail);
  assert.equal(new Set(Object.values(CONTACT).map((profile) => profile.frequency)).size, 5);
  for (const profile of Object.values(CONTACT)) assert.ok(profile.gain < .05);
});

test('each hill plays a varied, finite eight-bar arrangement with a turnaround', () => {
  const motifs = new Set();
  for (const id of Object.keys(SONGS)) {
    const notes = Array.from({ length: 128 }, (_, step) => arrangementStep(id, step));
    const rhythm = (bar, part) => notes.slice(bar * 16, bar * 16 + 16).map((note) => note[part]);
    assert.notDeepEqual(rhythm(0, 'lead'), rhythm(4, 'lead'));
    assert.notDeepEqual(rhythm(0, 'kick'), rhythm(4, 'kick'));
    assert.notDeepEqual(rhythm(3, 'snare'), rhythm(7, 'snare'));
    assert.equal(notes[0].delay, 0);
    assert.ok(notes[1].delay > 0);
    for (const note of notes) {
      for (const pitch of [note.lead, note.bass]) {
        assert.ok(pitch === null || (Number.isFinite(pitch) && pitch >= 24 && pitch <= 96));
      }
    }
    assert.ok(notes.slice(64).some((note) => note.lead !== null));
    assert.deepEqual(arrangementStep(id, 128), notes[0]);
    motifs.add(JSON.stringify(rhythm(0, 'lead')));
  }
  assert.equal(motifs.size, 4);
});

test('without Web Audio, ride and music are safe no-ops', () => {
  const sfx = createSounds(() => null);
  const music = createMusic(() => null);
  sfx.start();
  sfx.ride(.8, 'sand', 'ground', 'desert');
  sfx.land(.8);
  sfx.setEnabled(false);
  sfx.stop();
  music.play('meadow');
  music.play('not-a-hill');
  music.stop();
});

test('a late music tick skips expired notes instead of catching up in a burst', () => {
  const starts = [];
  let tick;
  const param = () => ({
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {},
  });
  const node = () => ({
    frequency: param(), detune: param(), gain: param(),
    connect(next) { return next; }, disconnect() {}, start(at) { starts.push(at); }, stop() {},
  });
  const ctx = {
    currentTime: 0, sampleRate: 32, destination: node(),
    createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node,
    createBuffer() { return { getChannelData: () => new Float32Array(16) }; },
  };
  const timers = {
    setInterval(run) { tick = run; return 1; }, clearInterval() {}, setTimeout() {},
  };
  const music = createMusic(() => ctx, timers);
  music.play('meadow');
  assert.ok(starts.length > 0);
  starts.length = 0;
  ctx.currentTime = 27.123;
  tick();
  assert.ok(starts.length > 0 && starts.length < 25);
  assert.ok(starts.every((at) => at >= ctx.currentTime));
  music.stop();
});
