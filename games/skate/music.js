// Background music for each hill, played live with Web Audio synths (no
// audio files, works offline). Each hill has an eight-bar arrangement with a
// lead phrase, a response, and a short turnaround. A look-ahead
// scheduler queues notes slightly early so the beat stays steady.

import { getAudioContext, getNoiseBuffer } from '../../shared/audio.js';

const MUSIC_VOLUME = 0.165;
const LOOKAHEAD_SECONDS = 0.15;
const TICK_MS = 30;
const FADE_SECONDS = 0.8;

// Patterns are 16 steps (sixteenth notes) per bar. Drums: x = hit.
// Bass: hex digits are semitones above the chord root (c = an octave),
// '.' is a rest.
// Arpeggio: numbers pick chord notes (0 = root, 1 = third, 2 = fifth,
// 3 = octave), '.' is a rest. Chords: [root, 'minor' | 'major'], one per bar.
export const SONGS = {
  // Skate punk for the meadow: fast drums and chunky power chords.
  meadow: {
    bpm: 136,
    chords: [[52, 'major'], [57, 'major'], [50, 'major'], [55, 'major']],
    kick: 'x...x.x.x...x.x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    bass: '0.0.0.0.0.0.7.5.',
    arp: '0..0..0.0..0..0.',
    arpSound: 'power',
    pad: false,
  },
  // Chilled beats for the snow run.
  mountain: {
    bpm: 92,
    chords: [[57, 'minor'], [53, 'major'], [60, 'major'], [55, 'major']],
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.xx',
    bass: '0.......7...5...',
    arp: '0.1.2.3.2.1.0...',
    arpSound: 'bell',
    pad: true,
  },
  // A desert groove with hand drums and a twangy pluck.
  desert: {
    bpm: 100,
    chords: [[50, 'minor'], [50, 'minor'], [51, 'major'], [50, 'minor']],
    kick: 'x..x..x...x..x..',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    tom: '.......x.....x.x',
    bass: '0..0..3.0..0..5.',
    arp: '0.1.2.1.0.2.3.2.',
    arpSound: 'twang',
    pad: false,
  },
  // A syncopated wooden-key melody for the spring shopping street.
  japan: {
    bpm: 118,
    chords: [[62, 'major'], [59, 'minor'], [67, 'major'], [69, 'major']],
    kick: 'x.....x.x....x..',
    snare: '....x.......x...',
    hat: '..x...x...x.x.x.',
    tom: '.........x....x.',
    bass: '0...7..c0..7....',
    arp: '2.30..2.0..132..',
    arpSound: 'marimba',
    pad: true,
  },
};

// Four rhythmic motifs per setting, reused in an A/A'/B/turnaround form.
const PHRASES = {
  meadow: { swing: .08, melody: ['4..2..1.02..1...', '....1.2...3.2...', '2.4..2..1..0..1.', '2...1..0......2.'], bass: '0..0.7..0.9.7.5.', kick: 'x..x..x.x..x..x.', end: '....x......x.xx.' },
  mountain: { swing: .20, melody: ['2...1....0..1...', '....0..1..2.....', '3.....2..1...0..', '1....2....0.....'], bass: '0......7...9..7.', kick: 'x.....x....x..x.', end: '....x......x.x..' },
  desert: { swing: .12, melody: ['0..1..2..1..0...', '..2..1.0...4..2.', '0.2..3..2..1..0.', '2......1..0...1.'], bass: '0..0..7.3..0..b.', kick: 'x..x...x..x.x...', end: '....x.....x.x.x.' },
  japan: { swing: .13, melody: ['2..3.4..3..2.0..', '..0..1..2...3...', '4...3..2...1..2.', '2..1..0.......2.'], bass: '0...7.9.0.7...b.', kick: 'x..x..x.x....x..', end: '....x.....x.xx..' },
};

export function arrangementStep(id, index) {
  const song = SONGS[id];
  const phrase = PHRASES[id];
  const bar = Math.floor(index / 16) % 8;
  const beat = index % 16;
  const response = bar >= 4;
  const turnaround = bar === 7;
  const [root, quality] = song.chords[bar % song.chords.length];
  const motif = [0, 1, 0, 3, 2, 1, 2, 3][bar];
  const degree = phrase.melody[motif][beat];
  const variantBass = (response ? phrase.bass : song.bass)[beat];
  const harmony = [0, THIRDS[quality], 7, 12, 14];
  return {
    bar, beat, root, quality,
    delay: beat % 2 ? phrase.swing * 60 / song.bpm / 4 : 0,
    kick: (response ? phrase.kick : song.kick)[beat] === 'x' && !(turnaround && beat >= 13),
    snare: (turnaround ? phrase.end : song.snare)[beat] === 'x',
    hat: (song.hat[beat] === 'x' && !(bar === 3 && beat > 11)) || (response && beat === 15),
    tom: song.tom?.[beat] === 'x' || (turnaround && beat === 14),
    bass: variantBass === '.' ? null : root - 24 + Number.parseInt(variantBass, 16),
    lead: degree === '.' ? null : root + harmony[Number(degree)],
    comp: song.arp[beat] !== '.' && !(turnaround && beat > 11)
      && (song.arpSound === 'power' || ((beat + bar) % 4 < 2)),
  };
}

const THIRDS = { minor: 3, major: 4 };

// Semitones above the root for an arpeggio digit.
export function chordNote(quality, digit) {
  return [0, THIRDS[quality], 7, 12][digit];
}

function frequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function createMusic(getContext = getAudioContext, timers = globalThis) {
  let enabled = true;
  let current = null;
  let timer = null;
  let output = null;
  let nextTime = 0;
  let step = 0;

  function tone(ctx, { midi, time, length, wave, volume, attack = 0.005, filter = null, detune = 0 }) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = frequency(midi);
    osc.detune.value = detune;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    let last = gain;
    osc.connect(gain);
    if (filter) {
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(filter, time);
      lowpass.frequency.exponentialRampToValueAtTime(Math.max(200, filter * 0.25), time + length);
      gain.connect(lowpass);
      last = lowpass;
    }
    last.connect(output);
    osc.start(time);
    osc.stop(time + length + 0.05);
  }

  function noise(ctx, { time, length, volume, type, frequency: cutoff }) {
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    source.connect(filter).connect(gain).connect(output);
    source.start(time, (time * 7.3 % 1) * 0.3);
    source.stop(time + length + 0.02);
  }

  function kick(ctx, time, high = false) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const start = high ? 143 : 95;
    osc.frequency.setValueAtTime(start, time);
    osc.frequency.exponentialRampToValueAtTime(high ? 81 : 44, time + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(high ? .26 : .50, time + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, time + (high ? .20 : .24));
    osc.connect(gain).connect(output);
    osc.start(time);
    osc.stop(time + 0.35);
  }

  function playStep(ctx, song, time) {
    const note = arrangementStep(current, step);
    time += note.delay;
    const stepLength = 60 / song.bpm / 4;
    const accent = note.beat % 4 === 0;
    if (note.kick) kick(ctx, time);
    if (note.tom) kick(ctx, time, true);
    if (note.snare) {
      noise(ctx, { time, length: accent ? .16 : .085, volume: accent ? .23 : .12, type: 'bandpass', frequency: 1860 });
      tone(ctx, { midi: 51, time, length: .078, wave: 'triangle', volume: .064 });
    }
    if (note.hat) {
      noise(ctx, { time, length: accent ? .048 : .073, volume: accent ? .055 : .034, type: 'highpass', frequency: 5800 });
    }
    if (note.bass !== null) {
      tone(ctx, { midi: note.bass, time, length: stepLength * (accent ? 2.45 : 1.65), wave: 'triangle', volume: accent ? .32 : .24 });
    }
    if (note.lead !== null) {
      const bell = song.arpSound === 'bell';
      const wooden = song.arpSound === 'marimba';
      const strings = song.arpSound === 'twang' || song.arpSound === 'power';
      const register = song.arpSound === 'power' ? 12 : 0;
      const length = bell ? .52 : (wooden ? .32 : .24);
      tone(ctx, { midi: note.lead + register, time, length, wave: strings ? 'triangle' : 'sine', volume: accent ? .23 : .18, attack: strings ? .012 : .005 });
      // Short overtone above the mallet/string body; absence on quiet
      // bell echoes leaves room for the soft held harmony.
      tone(ctx, { midi: note.lead + register + (wooden ? 24 : 12), time, length: wooden ? .09 : .12, wave: 'sine', volume: bell ? .023 : .058 });
      if ((bell || wooden) && note.beat % 4 === 0) {
        tone(ctx, { midi: note.lead, time: time + stepLength * 1.5, length: .28, wave: 'sine', volume: .044, attack: .02 });
      }
    }
    if (note.comp) {
      const low = note.root - 12;
      const power = song.arpSound === 'power';
      [0, power ? 7 : THIRDS[note.quality]].forEach((offset) => {
        tone(ctx, { midi: low + offset, time, length: stepLength * (accent ? 2.35 : 1.35), wave: power ? 'sawtooth' : 'triangle', volume: power ? .074 : .048, filter: power ? 1700 : 1250, detune: offset ? 3 : -3 });
      });
    }
    if (song.pad && note.beat === 0) {
      [0, THIRDS[note.quality], 7].forEach((offset) => {
        tone(ctx, { midi: note.root - 12 + offset, time, length: stepLength * 16, wave: 'triangle', volume: .047, attack: .30, filter: 980 });
      });
    }
  }

  function schedule() {
    const ctx = getContext();
    if (!ctx || !current) {
      return;
    }
    const song = SONGS[current];
    const stepLength = 60 / song.bpm / 4;
    // A throttled tab should resume on the beat, not render a pile of
    // expired notes in a single frame when it becomes active again.
    if (nextTime < ctx.currentTime - stepLength) {
      const skipped = Math.ceil((ctx.currentTime - nextTime) / stepLength);
      step += skipped;
      nextTime += skipped * stepLength;
    }
    while (nextTime < ctx.currentTime + LOOKAHEAD_SECONDS) {
      playStep(ctx, song, nextTime);
      nextTime += stepLength;
      step += 1;
    }
  }

  function stop() {
    timers.clearInterval(timer);
    timer = null;
    current = null;
    if (!output) {
      return;
    }
    const ctx = getContext();
    const old = output;
    old.gain.cancelScheduledValues(ctx.currentTime);
    old.gain.setTargetAtTime(0.0001, ctx.currentTime, FADE_SECONDS / 4);
    timers.setTimeout(() => old.disconnect(), FADE_SECONDS * 1000 + 200);
    output = null;
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (!value) {
        stop();
      }
    },
    // Start (or switch to) a hill's song. Needs a tap first (browsers
    // only allow sound after one).
    play(id) {
      if (!enabled || current === id || !Object.hasOwn(SONGS, id)) {
        return;
      }
      stop();
      const ctx = getContext();
      if (!ctx) {
        return;
      }
      output = ctx.createGain();
      output.gain.setValueAtTime(0.0001, ctx.currentTime);
      output.gain.exponentialRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + FADE_SECONDS);
      output.connect(ctx.destination);
      current = id;
      step = 0;
      nextTime = ctx.currentTime + 0.05;
      schedule();
      timer = timers.setInterval(schedule, TICK_MS);
    },
    stop,
  };
}
