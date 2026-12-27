import {
  registerServiceWorker,
  setupLanguage,
  setupFavoriteButton,
  setupFullscreen,
  STAR_SVG,
} from '../shared/chrome.js';
import { createMusic } from '../games/dice/music.js';
import { t } from '../shared/i18n.js';
import { readJSON, writeJSON } from '../shared/store.js';
import { getAudioContext } from '../shared/audio.js';
import { recordPlay } from '../shared/progress.js';
import { words } from './words.js';
import { frameQuality } from '../gfx/frame-quality.js';
import { warmUp } from './warm-up.js';

words('arcade', {
  play: ['Play', 'Gioca', 'Jugar', 'Jogar', 'Spielen'],
  difficulty: ['Difficulty', 'Difficoltà', 'Dificultad', 'Dificuldade', 'Schwierigkeit'],
  easy: ['Easy', 'Facile', 'Fácil', 'Fácil', 'Leicht'],
  medium: ['Medium', 'Media', 'Media', 'Média', 'Mittel'],
  hard: ['Hard', 'Difficile', 'Difícil', 'Difícil', 'Schwer'],
  music: ['Music', 'Musica', 'Música', 'Música', 'Musik'],
  close: ['Continue', 'Continua', 'Continuar', 'Continuar', 'Weiter'],
});
const common = (key) => t('arcade.' + key);
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

function choice(parent, label, action, primary = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.classList.toggle('primary', primary);
  button.onclick = action;
  parent.append(button);
  return button;
}

export function arcade(id) {
  const stage = document.querySelector('.stage');
  const canvas = stage.querySelector('canvas');
  const dialog = stage.querySelector('dialog');
  const preview = stage.querySelector('.round-preview');
  const play = preview.querySelector('button');
  const choices = stage.querySelector('.choices');
  const notice = stage.querySelector('.notice');
  const title = t('game.' + id + '.title');
  const text = (key, vars) => t(id + '.' + key, vars);
  const bar = document.querySelector('.topbar');
  const favorite = bar.querySelector('.favorite-button');
  const music = createMusic();
  const songs = { moth: 'princess', sock: 'explorer', moonboot: 'pixel', puddle: 'mage' };
  const held = new Map();
  const touchUntil = new Map();
  const edges = new Set();
  const bindings = new Map();
  const buttons = new Map();
  const difficulty = document.createElement('select');
  for (const level of ['easy', 'medium', 'hard']) difficulty.add(new Option(common(level), level));
  const savedLevel = readJSON(id + ':difficulty', 0);
  if ([0, 1, 2].includes(savedLevel)) difficulty.selectedIndex = savedLevel;
  const difficultyLabel = document.createElement('label');
  difficultyLabel.append(common('difficulty'), difficulty);
  play.before(difficultyLabel);
  let lifecycle;
  let lastTime = 0;
  let elapsedNotice = 0;
  let started = false;
  let starting = false;
  let audioAllowed = false;
  let frame = 0;
  let dismiss = null;

  document.title = title + ' · Playbox';
  canvas.setAttribute('aria-label', title);
  favorite.innerHTML = STAR_SVG;
  setupFavoriteButton(favorite, id, title);
  setupFullscreen(bar.querySelector('.fullscreen-button'), { slot: document.querySelector('.focus-slot') });
  setupLanguage();
  registerServiceWorker(id);

  function audioButton(kind, onChange) {
    const button = bar.querySelector('.' + kind + '-button');
    const storageKey = id + ':' + kind;
    function render(on) {
      button.setAttribute('aria-pressed', String(on));
      const state = on ? 'On' : 'Off';
      const label = t('common.' + kind + state);
      button.setAttribute('aria-label', label);
      button.title = label;
      button.querySelector('.' + kind + '-on').toggleAttribute('hidden', !on);
      button.querySelector('.' + kind + '-off').toggleAttribute('hidden', on);
    }
    render(readJSON(storageKey, true) === true);
    button.onclick = () => {
      const on = button.getAttribute('aria-pressed') !== 'true';
      writeJSON(storageKey, on);
      render(on);
      onChange?.(on);
    };
    return button;
  }
  const sound = audioButton('sound', () => tone(480, 0.06));
  const musicButton = audioButton('music', syncMusic);

  function syncMusic() {
    if (audioAllowed && !document.hidden && musicButton.getAttribute('aria-pressed') === 'true') {
      music.play(songs[id]);
    } else {
      music.stop();
    }
  }
  function allowAudio() {
    if (audioAllowed) return;
    audioAllowed = true;
    syncMusic();
  }
  document.addEventListener('click', allowAudio, { once: true });
  document.addEventListener('keydown', allowAudio, { once: true });

  function tone(hz, duration = 0.18, wave = 'sine', volume = 0.075) {
    if (sound.getAttribute('aria-pressed') === 'false' || document.hidden) return;
    const context = getAudioContext();
    if (!context) return;
    const osc = context.createOscillator();
    const env = context.createGain();
    const now = context.currentTime;
    osc.type = wave;
    osc.frequency.value = hz;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(volume, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env).connect(context.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
  function clearInput() {
    held.clear();
    edges.clear();
    touchUntil.clear();
    for (const button of buttons.values()) button.classList.remove('active');
    lifecycle?.cancel?.();
  }
  function open(screen, heading, body) {
    clearInput();
    cancelAnimationFrame(frame);
    frame = 0;
    dialog.dataset.screen = screen;
    stage.querySelector('#dialog-title').textContent = heading;
    stage.querySelector('.description').textContent = body;
    dialog.querySelector('.dialog-art')?.remove();
    choices.replaceChildren();
    canvas.inert = true;
    dismiss = null;
    if (!dialog.open) dialog.show();
  }
  function tick(now) {
    frame = 0;
    if (dialog.open || document.hidden) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.065) : 0;
    lastTime = now;
    lifecycle.step(dt);
    edges.clear();
    lifecycle.draw(dt);
    if (elapsedNotice > 0) {
      elapsedNotice -= dt;
      if (elapsedNotice <= 0) notice.textContent = '';
    }
    if (!dialog.open) frame = requestAnimationFrame(tick);
  }
  function resume() {
    if (starting) return;
    if (dialog.open) dialog.close();
    canvas.inert = false;
    dismiss = null;
    clearInput();
    canvas.focus({ preventScroll: true });
    lastTime = 0;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  async function startRound() {
    if (starting || started) return;
    starting = true;
    preview.hidden = true;
    open('loading', title, t('load.preparing'));
    dialog.querySelector('.description').setAttribute('role', 'status');
    const cover = preview.querySelector('img');
    if (!cover.complete) cover.removeAttribute('src');
    notice.textContent = '';
    try {
      // Give the browser a paint before synchronous scene and shader construction.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await lifecycle.prepare?.();
      writeJSON(id + ':difficulty', difficulty.selectedIndex);
      lifecycle.begin(difficulty.selectedIndex);
      lifecycle.draw();
      started = true;
    } catch (error) {
      open('error', title, t('load.failed'));
      choice(choices, t('load.retry'), startRound, true).focus();
      console.error('Game round failed to start', error);
      return;
    } finally {
      starting = false;
      dialog.querySelector('.description').removeAttribute('role');
    }
    resume();
  }
  play.addEventListener('click', startRound);
  document.addEventListener('visibilitychange', () => {
    syncMusic();
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      clearInput();
    } else if (started && !dialog.open) {
      lastTime = 0;
      if (!frame) frame = requestAnimationFrame(tick);
    }
  });
  window.addEventListener('blur', clearInput);
  window.addEventListener('pagehide', () => {
    clearInput();
    music.stop();
  });

  function press(key, source) {
    if (dialog.open || held.has(source)) return;
    if (![...held.values()].includes(key)) edges.add(key);
    held.set(source, key);
    if (typeof source === 'number') touchUntil.set(key, performance.now() + 95);
    buttons.get(key)?.classList.add('active');
  }
  function release(source) {
    const key = held.get(source);
    held.delete(source);
    if (![...held.values()].includes(key)) buttons.get(key)?.classList.remove('active');
  }
  window.addEventListener('keydown', (event) => {
    if (!stage.contains(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Escape' && dialog.open && dismiss) {
      event.preventDefault();
      dismiss();
      return;
    }
    if (!started || dialog.open || event.target.closest('.focus-slot')) return;
    const key = bindings.get(event.code);
    if (!key) return;
    if (['Enter', 'Space'].includes(event.code) && event.target.closest?.('button,a,select')) return;
    event.preventDefault();
    if (!event.repeat) press(key, event.code);
  });
  window.addEventListener('keyup', (e) => release(e.code));

  return {
    canvas,
    stage,
    text,
    tone,
    resume,
    get active() {
      return started && !dialog.open && !document.hidden;
    },
    held(key) {
      return (
        (touchUntil.get(key) || 0) > performance.now() || edges.has(key) || [...held.values()].includes(key)
      );
    },
    tap(key) {
      return edges.delete(key);
    },
    control(side, key, glyph, label, codes) {
      const pad = stage.querySelector('.pad.' + side);
      const button = choice(pad, glyph, () => {});
      button.dataset.key = key;
      if (['←', '→', '↑', '↓'].includes(glyph)) button.dataset.arrow = '';
      button.setAttribute('aria-label', label);
      buttons.set(key, button);
      for (const code of codes) bindings.set(code, key);
      button.onpointerdown = (e) => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        press(key, e.pointerId);
      };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = (e) => release(e.pointerId);
      button.onclick = (e) => {
        if (!e.detail && !dialog.open) edges.add(key);
      };
      return button;
    },
    hud(heading, summary) {
      const a = stage.querySelector('.hud strong');
      const b = stage.querySelector('.hud span');
      if (a.textContent !== heading) a.textContent = heading;
      if (b.textContent !== summary) b.textContent = summary;
    },
    say(message, seconds = 3) {
      notice.textContent = message;
      elapsedNotice = seconds;
    },
    record(n) {
      recordPlay(id, { key: 'progress.' + id, vars: { n } });
    },
    panel(heading, body, actions = [], onDismiss) {
      open('panel', heading, body);
      dismiss = onDismiss || resume;
      const options = actions.length ? actions : [[common('close'), resume]];
      options.forEach(([label, action], i) => choice(choices, label, action, i === 0));
      choices.firstElementChild.focus();
    },
    run(callbacks) {
      lifecycle = callbacks;
      if (!lifecycle.warm) return;
      const start = warmUp(() => !started && !starting);
      const warm = () => start(lifecycle.warm(difficulty.selectedIndex));
      document.addEventListener('playbox:game-ready', async () => {
        // On a slow connection the cover comes before the art of the round.
        const cover = preview.querySelector('img');
        if (!cover.complete) await new Promise((resolve) => { cover.onload = cover.onerror = resolve; });
        warm();
      }, { once: true });
      difficulty.addEventListener('change', warm);
    },
  };
}

// A fixed vertical field of view preserves game distances when a phone rotates.
export function viewport(canvas, logicalHeight, minimumWidth = 0, artworkScale = 1) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const limited = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const quality = frameQuality(2, limited ? 1 : 0);
  const samples = [1, 0.75, 0.54];
  const pixelBudgets = [8294400, 2457600, 1382400];
  let bounds;
  const observer = new ResizeObserver(() => { bounds = null; });
  observer.observe(canvas);
  return (frameSeconds = 0) => {
    if (frameSeconds > 0) quality.sample(frameSeconds * 1000);
    else quality.reset();
    bounds ??= canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, bounds.width), cssHeight = Math.max(1, bounds.height);
    const height = Math.max(logicalHeight, minimumWidth * cssHeight / cssWidth);
    const width = height * cssWidth / cssHeight;
    const level = quality.level;
    const density = Math.min(4, Math.max(window.devicePixelRatio || 1, artworkScale * height / cssHeight));
    const ratio = Math.min(density * samples[level], Math.sqrt(pixelBudgets[level] / (cssWidth * cssHeight)));
    const pixelWidth = Math.max(1, Math.round(cssWidth * ratio));
    const pixelHeight = Math.max(1, Math.round(cssHeight * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    return { ctx, width, height };
  };
}
