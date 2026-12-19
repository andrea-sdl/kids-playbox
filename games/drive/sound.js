// Driving sounds made with the Web Audio API (no audio files, works
// offline): an engine that rises with speed, pickups, nitro and bumps.

import { getAudioContext, getNoiseBuffer } from '../../shared/audio.js';

// Leave room for the soundtrack and keep the close-up vehicle from
// dominating small phone speakers. Applied after designing each envelope.
const EFFECTS_GAIN = 0.72;
const clamp = (n, max = 1) => Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0));

// A cammed engine climbs in each gear, then drops to roughly half throttle
// RPM for the next gear. Road sound follows wheel speed, not the tachometer.
export function engineVoicing(speed, nitro, slip) {
  const ratio = clamp(speed, 1.3);
  const road = clamp(ratio);
  const gears = [0, 0.19, 0.38, 0.59, 0.8, 1.3];
  const gear = Math.min(4, gears.findIndex((limit, index) => index > 0 && ratio <= limit) - 1);
  const rev = (ratio - gears[gear]) / (gears[gear + 1] - gears[gear]);
  const skid = clamp(Math.abs(slip) * 2.4) * Math.min(1, road * 2.5);
  return {
    pulseHz: (gear === 0 ? 34 + 70 * rev : 56 + 48 * rev) + (nitro ? 8 : 0),
    exhaustHz: 240 + 270 * rev + 100 * road,
    engineLevel: 0.021 + 0.012 * road + (nitro ? 0.004 : 0),
    tiresHz: 490 + 460 * road + 540 * skid,
    tiresLevel: road ** 1.42 * 0.025 + skid * 0.026 + (nitro ? 0.004 : 0),
  };
}

export function createSounds() {
  let enabled = true;
  let engine = null;

  function ready() {
    if (!enabled) {
      return null;
    }
    return getAudioContext();
  }

  function tone(frequency, at, length, wave = 'triangle', volume = 0.14, slideTo = null) {
    const ctx = ready();
    if (!ctx) {
      return;
    }
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * EFFECTS_GAIN, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  function whoosh(volume, from, to, length) {
    const ctx = ready();
    if (!ctx) {
      return;
    }
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * EFFECTS_GAIN, start + length * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start, (start * 0.381) % 0.5);
    source.stop(start + length + 0.05);
  }

  // Shaped exhaust pulses and short resonances instead of exposed saw/square waves.
  // Tires use a separate noise layer, so a gear shift never shifts the road.
  function startEngine() {
    const ctx = ready();
    if (!ctx || engine) return;
    const pulse = ctx.createOscillator();
    pulse.setPeriodicWave(ctx.createPeriodicWave(
      new Float32Array([0, 0.86, 0.42, 0.26, 0.11, 0.075, 0.04]),
      new Float32Array([0, 0, 0.24, -0.07, 0.05, 0.02, 0]),
    ));
    const rumble = ctx.createOscillator();
    rumble.type = 'sine';
    const body = ctx.createGain();
    body.gain.value = 0.29;
    const exhaust = ctx.createBiquadFilter();
    exhaust.type = 'lowpass';
    exhaust.Q.value = 0.36;
    const cabin = ctx.createGain();
    const engineGain = ctx.createGain();
    const tireGain = ctx.createGain();
    const tires = ctx.createBufferSource();
    const rubber = ctx.createBiquadFilter();
    rubber.type = 'bandpass';
    rubber.Q.value = 0.52;
    tires.buffer = getNoiseBuffer(ctx);
    tires.loop = true;
    const spec = engineVoicing(0, false, 0);
    pulse.frequency.value = spec.pulseHz;
    rumble.frequency.value = spec.pulseHz * 0.499;
    exhaust.frequency.value = spec.exhaustHz;
    rubber.frequency.value = spec.tiresHz;
    engineGain.gain.value = spec.engineLevel;
    tireGain.gain.value = 0;
    cabin.gain.setValueAtTime(0, ctx.currentTime);
    cabin.gain.setTargetAtTime(EFFECTS_GAIN, ctx.currentTime, 0.045);
    pulse.connect(exhaust);
    rumble.connect(body).connect(exhaust);
    exhaust.connect(engineGain).connect(cabin);
    tires.connect(rubber).connect(tireGain).connect(cabin);
    cabin.connect(ctx.destination);
    pulse.start();
    rumble.start();
    tires.start(ctx.currentTime, 0.13);
    engine = { ctx, pulse, rumble, exhaust, cabin, engineGain, tires, rubber, tireGain };
  }

  function stopEngine() {
    if (!engine) return;
    const { ctx, pulse, rumble, tires, cabin } = engine;
    const now = ctx.currentTime;
    cabin.gain.setTargetAtTime(0, now, 0.035);
    for (const source of [pulse, rumble, tires]) source.stop(now + 0.22);
    pulse.onended = () => cabin.disconnect();
    engine = null;
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (!value) stopEngine();
    },
    unlock() {
      getAudioContext();
    },
    startEngine,
    stopEngine,
    engine(speed, nitro, slip = 0) {
      if (!engine) return;
      const { ctx, pulse, rumble, exhaust, engineGain, rubber, tireGain } = engine;
      const now = ctx.currentTime;
      const spec = engineVoicing(speed, nitro, slip);
      pulse.frequency.setTargetAtTime(spec.pulseHz, now, 0.055);
      rumble.frequency.setTargetAtTime(spec.pulseHz * 0.499, now, 0.06);
      exhaust.frequency.setTargetAtTime(spec.exhaustHz, now, 0.09);
      engineGain.gain.setTargetAtTime(spec.engineLevel, now, 0.12);
      rubber.frequency.setTargetAtTime(spec.tiresHz, now, 0.09);
      tireGain.gain.setTargetAtTime(spec.tiresLevel, now, 0.08);
    },
    // Higher and higher pickups in a row.
    collect(streak) {
      const base = 660 * 2 ** (Math.min(streak, 8) / 12);
      tone(base, 0, 0.15, 'sine', 0.055);
      tone(base * 1.5, 0.055, 0.23, 'triangle', 0.052);
    },
    nitro() {
      whoosh(0.12, 340, 1750, 0.64);
    },
    bump() {
      tone(92, 0, 0.15, 'sine', 0.078, 48);
      whoosh(0.09, 730, 190, 0.20);
    },
    count(last) {
      if (last) {
        tone(880, 0, 0.26, 'triangle', 0.068);
        tone(1318, 0.04, 0.29, 'sine', 0.032);
        return;
      }
      tone(494, 0, 0.15, 'triangle', 0.056);
    },
    finish() {
      [523, 659, 784, 1047, 1319, 1568].forEach((frequency, i) => tone(frequency, i * 0.09, 0.35, 'triangle', 0.071));
    },
  };
}
