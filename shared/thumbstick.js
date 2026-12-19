import { getLanguage } from './i18n.js';

const labels = {
  en: ['Joystick', 'Buttons', 'Tilt', 'Tilt steering direction', 'Steering joystick', 'Controls', 'Tilt is unavailable. Use buttons or the joystick.'],
  it: ['Joystick', 'Pulsanti', 'Inclinazione', 'Direzione di sterzata', 'Joystick di guida', 'Comandi', 'Inclinazione non disponibile. Usa i pulsanti o il joystick.'],
  es: ['Joystick', 'Botones', 'Inclinación', 'Dirección del giro', 'Joystick de dirección', 'Controles', 'Inclinación no disponible. Usa los botones o el joystick.'],
  'pt-BR': ['Joystick', 'Botões', 'Inclinação', 'Direção da curva', 'Joystick de direção', 'Controles', 'Inclinação indisponível. Use os botões ou o joystick.'],
  de: ['Joystick', 'Tasten', 'Neigen', 'Lenkrichtung', 'Lenkjoystick', 'Steuerung', 'Neigen nicht verfügbar. Verwende die Tasten oder den Joystick.'],
};
const keys = ['joystick', 'buttons', 'tilt', 'indicator', 'stick', 'controls', 'denied'];

export function controlText(key) {
  return (labels[getLanguage()] || labels.en)[keys.indexOf(key)] || key;
}

export function touchControlsAvailable() {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}

// A fixed center with a small radial dead zone and a circular limit.
// Positive y is up. No more than full input, even well outside the pad.
export function thumbstickAxes(dx, dy, radius) {
  if (![dx, dy, radius].every(Number.isFinite) || radius <= 0) return { x: 0, y: 0 };
  const range = Math.hypot(dx, dy) / radius;
  const dead = 0.13;
  if (range <= dead) return { x: 0, y: 0 };
  const factor = Math.min(1, (range - dead) / (1 - dead)) / (range * radius);
  return { x: dx * factor, y: -dy * factor };
}

// A bigger touch target should not make small steering moves less responsive.
const sizeScale = 1.3;

export function createThumbstick(label) {
  const element = document.createElement('div');
  element.className = 'play-thumbstick';
  element.style.setProperty('--thumbstick-scale', sizeScale);
  element.hidden = true;
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', label);
  element.innerHTML = '<span class="stick-knob" aria-hidden="true"></span>';
  let id = null;
  let frame = null;
  let x = 0, y = 0;

  function set(nextX, nextY, distance) {
    x = nextX;
    y = nextY;
    element.style.setProperty('--stick-x', (x * distance) + 'px');
    element.style.setProperty('--stick-y', (-y * distance) + 'px');
  }
  function move(e) {
    if (e.pointerId !== id) return;
    if (e.cancelable) e.preventDefault();
    const next = thumbstickAxes(e.clientX - frame.x, e.clientY - frame.y, frame.radius);
    set(next.x, next.y, frame.travel);
  }
  function reset() {
    const active = id;
    id = null;
    frame = null;
    if (active !== null && element.hasPointerCapture?.(active)) element.releasePointerCapture(active);
    element.classList.remove('stick-active');
    set(0, 0, 0);
  }
  element.addEventListener('pointerdown', e => {
    if (element.hidden || id !== null || e.button !== 0) return;
    if (e.cancelable) e.preventDefault();
    const box = element.getBoundingClientRect();
    const radius = Math.min(box.width, box.height) * 0.44;
    if (radius <= 0) return;
    // The stick owns exactly one pointer. A second thumb can still press Jump,
    // Drift or Glide, even if it is not the browser's primary pointer.
    try { element.setPointerCapture(e.pointerId); } catch { return; }
    frame = { x: box.left + box.width / 2, y: box.top + box.height / 2, radius: radius / sizeScale, travel: radius * 0.64 };
    id = e.pointerId;
    element.classList.add('stick-active');
    move(e);
  });
  element.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    element.addEventListener(type, e => { if (e.pointerId === id) reset(); });
  }
  element.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  window.addEventListener('resize', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });

  return { element, get x() { return x; }, get y() { return y; }, reset };
}

export function createTiltIndicator(label) {
  const element = document.createElement('div');
  element.className = 'play-tilt-indicator';
  element.hidden = true;
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', label);
  element.innerHTML = '<svg aria-hidden="true" viewBox="0 0 42 42" class="tilt-wheel"><circle cx="21" cy="21" r="15"/><path d="M7 16h28m-21 1 7 7 7-7m-7 7v11"/><circle cx="21" cy="21" r="2" fill="currentColor" stroke="none"/></svg>';
  let last;
  return { element, set(value) {
    const degrees = Math.round(Math.max(-1, Math.min(1, value || 0)) * 36);
    if (degrees === last) return;
    last = degrees;
    element.style.setProperty('--tilt-degrees', degrees + 'deg');
  } };
}
