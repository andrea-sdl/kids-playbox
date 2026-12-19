// Procedural Foley: quiet surface contact plus short, resonant impacts.
// One pair of filtered noise beds for wheels/skis and the rail, no downloads.
import { getAudioContext, getNoiseBuffer } from '../../shared/audio.js';

export const CONTACT = {
  pavement: { frequency: 820, sweep: 700, q: .68, gain: .030, grain: .12 },
  trail: { frequency: 540, sweep: 620, q: .58, gain: .036, grain: .34 },
  snow: { frequency: 2050, sweep: 1050, q: .56, gain: .021, grain: .13 },
  sand: { frequency: 900, sweep: 750, q: .60, gain: .029, grain: .38 },
  rail: { frequency: 1250, sweep: 620, q: 1.8, gain: .041, grain: .26 },
};

export function contactProfile(kind, scenario, mode) {
  if (mode === 'grind') return CONTACT.rail;
  if (kind === 'snow') return CONTACT.snow;
  if (kind === 'sand') return CONTACT.sand;
  return scenario === 'japan' ? CONTACT.pavement : CONTACT.trail;
}

const floor = .00001;

export function createSounds(getContext = getAudioContext) {
  let enabled = true;
  let roll = null;
  let scrape = null;
  let output = null;
  let surface = CONTACT.trail;
  let tickAt = 0;
  let trickAt = -1;
  let lastRide = -1;

  function ready() {
    if (!enabled) return null;
    const ctx = getContext();
    if (!ctx) return null;
    if (!output) {
      output = ctx.createGain();
      output.gain.value = .72;
      output.connect(ctx.destination);
    }
    return ctx;
  }

  function envelope(ctx, node, start, peak, duration, attack) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(floor, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(floor, start + duration);
    node.connect(gain).connect(output);
  }

  function resonator(ctx, start, hz, end, gain, duration, wave = 'sine', attack = .003) {
    const node = ctx.createOscillator();
    node.type = wave;
    node.frequency.setValueAtTime(hz, start);
    node.frequency.exponentialRampToValueAtTime(end, start + duration);
    envelope(ctx, node, start, gain, duration, attack);
    node.start(start);
    node.stop(start + duration + .01);
  }

  function texture(ctx, start, hz, end, gain, duration, q = .8, attack = .003) {
    const node = ctx.createBufferSource();
    node.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(hz, start);
    filter.frequency.exponentialRampToValueAtTime(end, start + duration);
    node.connect(filter);
    envelope(ctx, filter, start, gain, duration, attack);
    node.start(start, (start * 13.123 % 1) * .22);
    node.stop(start + duration + .01);
  }

  function loop(ctx) {
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const gain = ctx.createGain();
    gain.gain.value = floor;
    source.connect(filter).connect(gain).connect(output);
    source.start();
    return { ctx, source, filter, gain, profile: null };
  }

  function stopLoop(sound) {
    if (!sound) return;
    const now = sound.ctx.currentTime;
    sound.gain.gain.setTargetAtTime(floor, now, .025);
    sound.source.stop(now + .16);
  }

  function stopAll() {
    stopLoop(roll);
    stopLoop(scrape);
    roll = null;
    scrape = null;
    lastRide = -1;
    tickAt = 0;
    trickAt = -1;
  }

  function mix(bed, profile, speed, active, now) {
    if (bed.profile !== profile) {
      bed.filter.Q.setTargetAtTime(profile.q, now, .075);
      bed.profile = profile;
    }
    bed.filter.frequency.setTargetAtTime(profile.frequency + speed * profile.sweep, now, .1);
    bed.gain.gain.setTargetAtTime(active ? floor + profile.gain * speed ** .85 : floor, now, .045);
  }

  // Rounded mallet feedback stays distinct from the wood / wheels / snow.
  function chime(notes, spacing = .078, peak = .038) {
    const ctx = ready();
    if (!ctx) return;
    notes.forEach((hz, i) => {
      const t = ctx.currentTime + i * spacing;
      resonator(ctx, t, hz, hz, peak, .25, 'sine', .007);
      resonator(ctx, t, hz * 2.01, hz * 2, peak * .16, .082, 'sine', .006);
    });
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (!value) {
        stopAll();
        // One-shots already scheduled also go quiet; a fresh bus on unmute
        // does not revive unfinished chimes or impacts.
        if (output) {
          const old = output;
          old.gain.setTargetAtTime(floor, getContext().currentTime, .012);
          setTimeout(() => old.disconnect(), 90);
          output = null;
        }
      }
    },
    unlock() {
      getContext();
    },
    start() {
      if (roll) return;
      const ctx = ready();
      if (!ctx) return;
      roll = loop(ctx);
      scrape = loop(ctx);
    },
    stop: stopAll,
    ride(speed, kind, mode, scenario) {
      surface = contactProfile(kind, scenario, 'ground');
      if (!roll || !scrape) return;
      const now = roll.ctx.currentTime;
      if (now - lastRide < .032) return;
      lastRide = now;
      mix(roll, surface, speed, mode === 'ground', now);
      mix(scrape, CONTACT.rail, speed, mode === 'grind', now);
      // A restrained, irregular scatter above the constant bed: travel
      // changes interval, not just pitch and loudness.
      if ((mode === 'ground' || mode === 'grind') && speed > .16 && now >= tickAt) {
        const profile = mode === 'grind' ? CONTACT.rail : surface;
        const irregular = .5 + .5 * Math.sin(now * 37.17);
        const t = now + .006;
        texture(roll.ctx, t, profile.frequency * 2.2, profile.frequency * 1.4,
          (.008 + .04 * profile.grain) * speed * (.48 + irregular * .52), .046, .9);
        tickAt = now + (.24 - speed * .15) * (.8 + irregular * .5);
      }
    },
    pop() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime;
      const snow = surface === CONTACT.snow;
      texture(ctx, t, snow ? 2600 : 1750, snow ? 1210 : 900, snow ? .051 : .076, .075, .86);
      if (!snow) resonator(ctx, t, 239, 147, .047, .057);
    },
    land(strength) {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime;
      const snow = surface === CONTACT.snow;
      const weight = .53 + .47 * strength;
      resonator(ctx, t, snow ? 97 : 117, 55, .082 * weight, .135);
      texture(ctx, t, snow ? 2350 : 1460, snow ? 830 : 550, .11 * weight, .13);
      if (!snow) texture(ctx, t + .025, 2060, 1000, .057 * weight, .061, 1.25);
    },
    trick() {
      const ctx = ready();
      if (!ctx || ctx.currentTime - trickAt < .16) return;
      trickAt = ctx.currentTime;
      texture(ctx, trickAt, 860, 1430, .035, .21, .5, .033);
    },
    grind() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime;
      texture(ctx, t, 2350, 1150, .071, .082, 1.4);
      resonator(ctx, t, 972, 934, .023, .079);
      resonator(ctx, t, 1637, 1520, .010, .049);
    },
    bump() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime;
      resonator(ctx, t, 124, 65, .063, .105);
      texture(ctx, t, 1000, 376, .052, .093);
    },
    letter(index) {
      const base = 660 * 2 ** (index / 6);
      chime([base, base * 1.5], .062, .037);
    },
    allLetters() {
      chime([784, 988, 1175, 1568]);
    },
    combo(level) {
      chime([523, 659, 784, 1047, 1319].slice(0, 2 + level));
    },
    bail() {
      const ctx = ready();
      if (!ctx) return;
      const t = ctx.currentTime;
      resonator(ctx, t, 126, 48, .097, .18);
      texture(ctx, t, 1130, 400, .102, .29, .75);
      texture(ctx, t + .07, 1710, 530, .056, .16, .7, .019);
    },
    count(last) {
      chime(last ? [784, 1175] : [523], .044);
    },
    finish() {
      chime([784, 659, 784, 1047], .102);
    },
  };
}
