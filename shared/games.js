// The list of games on the home page. Each game lives in its own folder
// under games/<id>/ and is fully self-contained. Titles and blurbs are
// translated: see game.<id>.title / game.<id>.blurb in shared/i18n.js.

export const GAMES = [
  {
    id: 'nback',
    path: 'games/nback/',
    color: '#80ddcd',
    icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="7" y="7" width="50" height="50" rx="10" fill="#24354c"/><path d="M24 10v44m16-44v44M10 24h44M10 40h44" stroke="#698498" stroke-width="2"/><rect x="26" y="26" width="12" height="12" rx="3" fill="#ffe183"/></svg>',
  },
  {
    id: 'dice',
    path: 'games/dice/',
    color: '#ff7a59',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="8" y="14" width="34" height="34" rx="8" fill="#fff" stroke="#2b2140" stroke-width="3" transform="rotate(-12 25 31)"/>
        <g fill="#e0457b" transform="rotate(-12 25 31)">
          <circle cx="17" cy="23" r="3.4"/><circle cx="25" cy="31" r="3.4"/><circle cx="33" cy="39" r="3.4"/>
        </g>
        <rect x="30" y="24" width="26" height="26" rx="6" fill="#ffd23f" stroke="#2b2140" stroke-width="3" transform="rotate(14 43 37)"/>
        <g fill="#2b2140" transform="rotate(14 43 37)">
          <circle cx="37" cy="31" r="2.8"/><circle cx="49" cy="43" r="2.8"/>
        </g>
      </svg>`,
  },
  {
    id: 'memory',
    path: 'games/memory/',
    color: '#3fa06a',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="8" y="12" width="28" height="38" rx="5" fill="#b3202f" stroke="#2b2140" stroke-width="3" transform="rotate(-10 22 31)"/>
        <path d="M22 24l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z" fill="#fff" transform="rotate(-10 22 31)"/>
        <rect x="28" y="14" width="28" height="38" rx="5" fill="#fffef9" stroke="#2b2140" stroke-width="3" transform="rotate(8 42 33)"/>
        <circle cx="42" cy="31" r="7" fill="#ffd23f" stroke="#2b2140" stroke-width="2.5" transform="rotate(8 42 33)"/>
      </svg>`,
  },
  {
    id: 'blocks',
    path: 'games/blocks/',
    color: '#3490dc',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true" stroke="#2b2140" stroke-width="3" stroke-linejoin="round">
        <rect x="8" y="34" width="30" height="18" rx="2" fill="#e3342f"/>
        <rect x="12" y="28" width="8" height="6" rx="1" fill="#e3342f"/>
        <rect x="26" y="28" width="8" height="6" rx="1" fill="#e3342f"/>
        <rect x="26" y="16" width="30" height="18" rx="2" fill="#ffd23f"/>
        <rect x="30" y="10" width="8" height="6" rx="1" fill="#ffd23f"/>
        <rect x="44" y="10" width="8" height="6" rx="1" fill="#ffd23f"/>
        <rect x="38" y="34" width="18" height="18" rx="2" fill="#38c172"/>
      </svg>`,
  },
  {
    id: 'drive',
    path: 'games/drive/',
    color: '#2a1758',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true" stroke="#2b2140" stroke-width="2.5" stroke-linejoin="round">
        <path d="M4 40l4-9 14-3 8-7h14l9 8 6 2v9z" fill="#35f2ff"/>
        <path d="M24 28l7-6h12l6 6z" fill="#1c2233"/>
        <path d="M58 33l3 1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="17" cy="42" r="6.5" fill="#1b1b22"/>
        <circle cx="17" cy="42" r="2.6" fill="#d8dde6" stroke="none"/>
        <circle cx="49" cy="42" r="6.5" fill="#1b1b22"/>
        <circle cx="49" cy="42" r="2.6" fill="#d8dde6" stroke="none"/>
        <path d="M2 50h14M24 52h22M50 50h12" stroke="#ff3fa4" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
  },
  {
    id: 'skate',
    path: 'games/skate/',
    color: '#1f8fd6',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true" stroke="#2b2140" stroke-width="2.5" stroke-linejoin="round">
        <path d="M8 44c0-4 4-4 6-2l4 3h28l4-3c2-2 6-2 6 2l-5 3H13z" fill="#ff3fa4"/>
        <circle cx="19" cy="52" r="4.5" fill="#ffd23f"/>
        <circle cx="45" cy="52" r="4.5" fill="#ffd23f"/>
        <path d="M24 12l8-6 8 6-3 2 2 14h-14l2-14z" fill="#35c8ff"/>
        <circle cx="32" cy="10" r="6" fill="#f6d3b3"/>
        <path d="M25.5 9a6.5 6.5 0 0 1 13 0z" fill="#e3242b"/>
        <path d="M27 28l-4 14M37 28l4 14" stroke="#2440a8" stroke-width="5" stroke-linecap="round"/>
      </svg>`,
  },
  {
    id: 'molecules',
    path: 'games/molecules/',
    color: '#6c4fd1',
    icon: `
      <svg viewBox="0 0 64 64" aria-hidden="true" stroke="#2b2140" stroke-width="3">
        <path d="M28.5 34V12M35.5 34V12M32 36L13 49M32 36l19 13" stroke-width="4" stroke-linecap="round"/>
        <circle cx="32" cy="12" r="9" fill="#e5453c"/>
        <circle cx="13" cy="49" r="8" fill="#f4f1ea"/>
        <circle cx="51" cy="49" r="8" fill="#f4f1ea"/>
        <circle cx="32" cy="36" r="11" fill="#3d3a4b"/>
        <circle cx="28" cy="32" r="3" fill="#fff" stroke="none" opacity="0.5"/>
      </svg>`,
  },
  {
    id: 'sock', path: 'games/sock/', color: '#8d3936',
    icon: '<span class="painted-cover" aria-hidden="true">🧦<img loading="lazy" decoding="async" src="games/sock/cover.webp" alt=""></span>',
  },
  {
    id: 'moth', path: 'games/moth/', color: '#525399',
    icon: '<span class="painted-cover" aria-hidden="true">🌙<img loading="lazy" decoding="async" src="games/moth/cover.webp" alt=""></span>',
  },
  {
    id: 'puddle', path: 'games/puddle/', color: '#a43832',
    icon: '<span class="painted-cover" aria-hidden="true">🥁<img loading="lazy" decoding="async" src="games/puddle/cover.webp" alt=""></span>',
  },
  {
    id: 'moonboot', path: 'games/moonboot/', color: '#345b8b',
    icon: '<span class="painted-cover" aria-hidden="true">🚀<img loading="lazy" decoding="async" src="games/moonboot/cover.webp" alt=""></span>',
  },
  {
    id: 'forest',
    path: 'games/forest/',
    color: '#374d38',
    icon: '<img class="forest-card-art" src="icons/forest.webp" alt="">',
  },
];
