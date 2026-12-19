// Background music for each track, played live with Web Audio synths (no
// audio files, works offline). Each track has a 16-bar arrangement with
// a hook, a break and a return. A look-ahead scheduler queues notes early.

import { getAudioContext, getNoiseBuffer } from '../../shared/audio.js';

const MUSIC_VOLUME = 0.145;
const LOOKAHEAD_SECONDS = 0.15;
const TICK_MS = 30;
const FADE_SECONDS = 0.8;

// Patterns are 16 steps (sixteenth notes) per bar. Drums: x = hit.
// Bass: hex digits are semitones above the chord root (c = an octave),
// '.' is a rest.
// Arpeggio: numbers pick chord notes (0 = root, 1 = third, 2 = fifth,
// 3 = octave), '.' is a rest. Chords: [root, 'minor' | 'major'], one per bar.
export const SONGS = {
  // Neon synthwave: four-on-the-floor, octave bass, bright arpeggios.
  city: {
    bpm: 118,
    chords: [[57, 'minor'], [53, 'major'], [48, 'major'], [55, 'major'],
      [57, 'minor'], [53, 'major'], [48, 'major'], [55, 'major'],
      [50, 'minor'], [53, 'major'], [57, 'minor'], [55, 'major'],
      [57, 'minor'], [53, 'major'], [48, 'major'], [55, 'major']],
    // Step, absolute pitch, duration in sixteenths.
    hooks: [
      [[0, 76, 2.4], [3, 79, 1.1], [6, 81, 3.2], [12, 72, 2.5]],
      [[2, 77, 2.2], [6, 76, 2.2], [10, 72, 1.3], [13, 69, 2.2]],
      [[0, 76, 2.3], [5, 74, 1.1], [8, 72, 3.5], [14, 76, 1.3]],
      [[2, 74, 2.8], [7, 71, 1.3], [10, 67, 2.1], [13, 74, 2.8]],
    ],
    swing: 0.055,
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    bass: '0.c.0.c.0.c.0.c.',
    arp: '..2...1...3...1.',
    arpSound: 'saw',
    pad: true,
  },
  // Jungle drums and a wooden marimba.
  jungle: {
    bpm: 108,
    chords: [[62, 'minor'], [60, 'major'], [58, 'major'], [60, 'major'],
      [62, 'minor'], [60, 'major'], [58, 'major'], [60, 'major'],
      [55, 'minor'], [58, 'major'], [62, 'minor'], [60, 'major'],
      [62, 'minor'], [60, 'major'], [58, 'major'], [60, 'major']],
    hooks: [
      [[1, 74, 1.2], [4, 77, 1], [7, 81, 1.8], [12, 76, 1.5]],
      [[2, 76, 1], [5, 79, 1.4], [9, 72, 1.9], [14, 76, 1.3]],
      [[0, 77, 1.6], [3, 74, 1.2], [7, 70, 2.4], [13, 72, 1.1]],
      [[2, 72, 1], [5, 76, 1.4], [8, 74, 1.2], [11, 72, 2]],
    ],
    swing: 0.16,
    kick: 'x..x..x...x..x..',
    snare: '......x.......x.',
    hat: 'xxxxxxxxxxxxxxxx',
    tom: '..........x.x.x.',
    bass: '0..0..7...0..5..',
    arp: '0..2..1...0...2.',
    arpSound: 'marimba',
    pad: false,
  },
  // A dusty desert groove with a twangy pluck.
  wasteland: {
    bpm: 96,
    chords: [[52, 'minor'], [52, 'minor'], [48, 'major'], [50, 'major'],
      [52, 'minor'], [55, 'major'], [48, 'major'], [50, 'major'],
      [57, 'minor'], [48, 'major'], [52, 'minor'], [50, 'major'],
      [52, 'minor'], [52, 'minor'], [48, 'major'], [50, 'major']],
    hooks: [
      [[0, 64, 4], [7, 67, 1.5], [10, 71, 2.2], [14, 67, 1.7]],
      [[2, 64, 2.4], [6, 62, 1.1], [9, 59, 2.1], [13, 64, 2]],
      [[0, 67, 2.7], [5, 64, 1.6], [9, 60, 3.3]],
      [[2, 62, 1.7], [6, 66, 1.4], [10, 69, 1.7], [13, 62, 2.8]],
    ],
    swing: 0.12,
    kick: 'x.......x..x....',
    snare: '....x.......x...',
    hat: '..x...x...x...xx',
    bass: '0...0.7.5...7.5.',
    arp: '0..2..1.3..2..1.',
    arpSound: 'twang',
    pad: true,
  },
};

const THIRDS = { minor: 3, major: 4 };

// Semitones above the root for an arpeggio digit.
export function chordNote(quality, digit) {
  return [0, THIRDS[quality], 7, 12][digit];
}

// The same hook returns after the contrast section, with a cadence and
// extra percussion on the turnarounds; no random note soup.
export function arrangement(song, tick) {
  const inBar = tick % 16;
  const bar = Math.floor(tick / 16) % song.chords.length;
  const section = Math.floor(bar / 4);
  const sparse = section === 2;
  const bigFinish = section === 3 && bar % 4 === 3;
  const [root, quality] = song.chords[bar];
  return {
    bar, inBar, root, quality,
    swing: inBar % 2 ? song.swing : 0,
    kick: sparse ? inBar === 0 || (inBar === 10 && bar % 2 === 0) : song.kick[inBar] === 'x',
    snare: sparse ? inBar === 8 : song.snare[inBar] === 'x',
    hat: sparse ? inBar === 6 || (inBar === 14 && bar % 2 === 1) : song.hat[inBar] === 'x',
    fill: (bar % 4 === 3 && (inBar === 14 || (bigFinish && inBar === 15))) || (!sparse && song.tom?.[inBar] === 'x'),
    bass: sparse ? (inBar === 0 ? '0' : '.') : song.bass[inBar],
    arp: sparse ? (inBar === 6 || inBar === 12 ? String(bar % 3) : '.') : song.arp[inBar],
    lead: !sparse && (section > 0 || bar % 2 === 1)
      ? song.hooks[bar % 4].find(([when]) => when === inBar) : null,
    sparse, bigFinish,
  };
}

function frequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function createMusic() {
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
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    source.connect(filter).connect(gain).connect(output);
    source.start(time, Math.random() * 0.3);
    source.stop(time + length + 0.02);
  }

  function kick(ctx, time, high = false) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const start = high ? 180 : 120;
    osc.frequency.setValueAtTime(start, time);
    osc.frequency.exponentialRampToValueAtTime(high ? 90 : 42, time + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(high ? 0.5 : 0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (high ? 0.25 : 0.3));
    osc.connect(gain).connect(output);
    osc.start(time);
    osc.stop(time + 0.35);
  }

  function playStep(ctx, song, time) {
    const stepLength = 60 / song.bpm / 4;
    const part = arrangement(song, step);
    const { inBar, root, quality, sparse } = part;
    time += part.swing * stepLength;
    if (part.kick) kick(ctx, time);
    if (part.fill) kick(ctx, time, true);
    if (part.snare) {
      noise(ctx, { time, length: sparse ? 0.21 : 0.15, volume: sparse ? 0.19 : 0.28, type: 'bandpass', frequency: 1650 });
      tone(ctx, { midi: 48, time, length: 0.13, wave: 'triangle', volume: 0.11 });
    }
    if (part.hat) {
      noise(ctx, { time, length: inBar === 14 ? 0.09 : 0.05, volume: inBar % 4 === 2 ? 0.082 : 0.039, type: 'highpass', frequency: 6000 });
    }
    if (part.bass !== '.') {
      const midi = root - 24 + Number.parseInt(part.bass, 16);
      tone(ctx, { midi, time, length: stepLength * (sparse ? 7 : 1.85), wave: 'triangle', volume: 0.32, filter: 820 });
    }
    if (part.lead) {
      const [, midi, duration] = part.lead;
      const length = duration * stepLength;
      const soft = song.arpSound === 'marimba';
      tone(ctx, { midi, time, length, wave: soft ? 'sine' : 'triangle', volume: soft ? 0.245 : 0.19, filter: soft ? null : 2600 });
      tone(ctx, { midi: midi + (soft ? 24 : 12), time, length: Math.min(0.13, length * 0.65), wave: 'sine', volume: 0.048 });
      if (!soft && (inBar < 4 || part.bigFinish)) {
        tone(ctx, { midi, time: time + stepLength * 1.5, length: length * 0.86, wave: 'sine', volume: 0.035 });
      }
    }
    const arp = part.arp;
    if (arp !== '.') {
      const midi = root + chordNote(quality, Number(arp));
      if (song.arpSound === 'marimba') {
        tone(ctx, { midi, time, length: 0.45, wave: 'sine', volume: 0.2 });
        tone(ctx, { midi: midi + 24, time, length: 0.12, wave: 'sine', volume: 0.04 });
      } else if (song.arpSound === 'twang') {
        tone(ctx, { midi: midi - 12, time, length: 0.5, wave: 'triangle', volume: 0.17, filter: 2800 });
      } else {
        tone(ctx, { midi, time, length: stepLength * 0.9, wave: 'triangle', volume: 0.105, filter: 3100, detune: 6 });
        tone(ctx, { midi, time, length: stepLength * 0.9, wave: 'sine', volume: 0.05, filter: 3000, detune: -6 });
      }
    }
    // A soft chord held for the whole bar.
    if ((song.pad || sparse) && inBar === 0) {
      const barLength = stepLength * 16;
      [0, THIRDS[quality], 7, sparse ? 14 : 12].forEach((offset) => {
        tone(ctx, { midi: root - 12 + offset, time, length: barLength, wave: 'triangle', volume: sparse ? 0.044 : 0.032, attack: 0.35, filter: 1200, detune: 8 });
      });
    }
  }

  function schedule() {
    const ctx = getAudioContext();
    if (!ctx || !current) {
      return;
    }
    const song = SONGS[current];
    const stepLength = 60 / song.bpm / 4;
    // A throttled tab must not enqueue every beat it missed at once.
    if (nextTime < ctx.currentTime - stepLength) {
      const skipped = Math.ceil((ctx.currentTime - nextTime) / stepLength);
      step += skipped;
      nextTime += stepLength * skipped;
    }
    while (nextTime < ctx.currentTime + LOOKAHEAD_SECONDS) {
      playStep(ctx, song, nextTime);
      nextTime += stepLength;
      step += 1;
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    current = null;
    if (!output) {
      return;
    }
    const ctx = getAudioContext();
    const old = output;
    old.gain.setTargetAtTime(0.0001, ctx.currentTime, FADE_SECONDS / 4);
    setTimeout(() => old.disconnect(), FADE_SECONDS * 1000 + 200);
    output = null;
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (!value) {
        stop();
      }
    },
    // Start (or switch to) a track's song. Needs a tap first (browsers
    // only allow sound after one).
    play(id) {
      if (!enabled || !SONGS[id] || current === id) {
        return;
      }
      stop();
      const ctx = getAudioContext();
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
      timer = setInterval(schedule, TICK_MS);
    },
    stop,
  };
}
