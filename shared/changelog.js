// Keep releases newest first. The latest version must match sw.js.
function illustratedRelease(version, type, games) {
  return {
    version,
    date: '2026-11-30',
    changes: games.map(target => ({ target, type, text: `changes.v${version}.${target}` })),
  };
}

function updates(version, date, games) {
  return { version, date, changes: games.map(target => ({ target, type: 'updated', text: `changes.v${version}.${target}` })) };
}

export const RELEASES = [
  updates(69, '2026-12-23', ['drive']),
  updates(68, '2026-12-23', ['skate', 'drive', 'app']),
  updates(67, '2026-12-23', ['moth']),
  updates(66, '2026-12-23', ['drive', 'skate', 'moth', 'moonboot', 'blocks']),
  ...[65, 64, 63, 62].map(version => ({
    version, date: '2026-12-19',
    changes: [{ target: 'app', type: 'updated', text: `changes.v${version}.app` }],
  })),
  updates(61, '2026-12-19', ['drive', 'skate']),
  updates(60, '2026-12-19', ['skate', 'drive', 'moth', 'moonboot', 'blocks', 'dice', 'app']),
  {
    version: 59,
    date: '2026-12-18',
    changes: [{ target: 'nback', type: 'new', text: 'changes.v59.nback' }],
  },
  updates(58, '2026-12-01', ['skate', 'drive']),
  {
    version: 57,
    date: '2026-12-01',
    changes: ['app', 'sock', 'moonboot'].map(target => ({ target, type: 'updated', text: 'changes.v57.' + target })),
  },
  {
    version: 56,
    date: '2026-12-01',
    changes: [{ target: 'app', type: 'updated', text: 'changes.v56.app' }],
  },
  {
    version: 55,
    date: '2026-12-01',
    changes: [
      { target: 'app', type: 'updated', text: 'changes.v55.app' },
      { target: 'moonboot', type: 'updated', text: 'changes.v55.moonboot' },
    ],
  },
  {
    version: 54,
    date: '2026-12-01',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v54.skate' },
      { target: 'drive', type: 'updated', text: 'changes.v54.drive' },
    ],
  },
  {
    version: 53,
    date: '2026-12-01',
    changes: [{ target: 'app', type: 'updated', text: 'changes.v53.app' }],
  },
  ...[52, 51].map(version => ({
    version,
    date: '2026-12-01',
    changes: [{ target: 'moth', type: 'updated', text: `changes.v${version}.moth` }],
  })),
  {
    version: 50,
    date: '2026-12-01',
    changes: [
      { target: 'moth', type: 'updated', text: 'changes.v50.moth' },
      { target: 'puddle', type: 'fixed', text: 'changes.v50.puddle' },
    ],
  },
  {
    version: 49,
    date: '2026-11-30',
    changes: [
      { target: 'moonboot', type: 'fixed', text: 'changes.v49.moonboot' },
      { target: 'app', type: 'updated', text: 'changes.v49.app' },
    ],
  },
  illustratedRelease(48, 'updated', ['sock', 'puddle', 'moonboot', 'moth']),
  illustratedRelease(47, 'updated', ['sock', 'moth', 'puddle', 'moonboot']),
  illustratedRelease(46, 'new', ['sock', 'moth', 'puddle', 'moonboot']),
  {
    version: 45,
    date: '2026-11-30',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v45.skate' },
      { target: 'drive', type: 'updated', text: 'changes.v45.drive' },
    ],
  },
  {
    version: 44,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'fixed', text: 'changes.v44.forest' }],
  },
  {
    version: 43,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'fixed', text: 'changes.v43.forest' }],
  },
  {
    version: 42,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v42.forest' }],
  },
  {
    version: 41,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'fixed', text: 'changes.v41.forest' }],
  },
  {
    version: 40,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'fixed', text: 'changes.v40.forest' }],
  },
  {
    version: 39,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v39.forest' }],
  },
  {
    version: 38,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v38.forest' }],
  },
  {
    version: 37,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v37.forest' }],
  },
  {
    version: 36,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v36.forest' }],
  },
  {
    version: 35,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v35.forest' }],
  },
  {
    version: 34,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'updated', text: 'changes.v34.forest' }],
  },
  {
    version: 33,
    date: '2026-11-18',
    changes: [{ target: 'forest', type: 'new', text: 'changes.v33.forest' }],
  },
  {
    version: 32,
    date: '2026-11-17',
    changes: [
      { target: 'drive', type: 'fixed', text: 'changes.v32.webgl' },
      { target: 'skate', type: 'fixed', text: 'changes.v32.webgl' },
    ],
  },
  {
    version: 31,
    date: '2026-11-16',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v31.rider' },
      { target: 'skate', type: 'fixed', text: 'changes.v31.toast' },
    ],
  },
  {
    version: 30,
    date: '2026-11-13',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v30.arrows' },
    ],
  },
  {
    version: 29,
    date: '2026-11-13',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v29.skate' },
      { target: 'drive', type: 'fixed', text: 'changes.v29.driveMap' },
    ],
  },
  {
    version: 28,
    date: '2026-11-13',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v28.drive' },
      { target: 'skate', type: 'updated', text: 'changes.v28.skate' },
    ],
  },
  {
    version: 27,
    date: '2026-11-13',
    changes: [
      { target: 'skate', type: 'updated', text: 'changes.v27.skate' },
    ],
  },
  {
    version: 26,
    date: '2026-11-11',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v26.drive' },
      { target: 'skate', type: 'updated', text: 'changes.v26.skate' },
      { target: 'blocks', type: 'updated', text: 'changes.v26.blocks' },
    ],
  },
  {
    version: 25,
    date: '2026-10-27',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v25.smoother' },
    ],
  },
  {
    version: 24,
    date: '2026-10-26',
    changes: [
      { target: 'skate', type: 'new', text: 'changes.v24.skate' },
    ],
  },
  {
    version: 23,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'new', text: 'changes.v23.looks' },
    ],
  },
  {
    version: 22,
    date: '2026-10-03',
    changes: [
      { target: 'app', type: 'updated', text: 'changes.v22.promise' },
    ],
  },
  {
    version: 21,
    date: '2026-10-03',
    changes: [
      { target: 'app', type: 'fixed', text: 'changes.v21.autoUpdate' },
      { target: 'app', type: 'updated', text: 'changes.v21.lighterStart' },
    ],
  },
  {
    version: 20,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'new', text: 'changes.v20.tilt' },
      { target: 'drive', type: 'new', text: 'changes.v20.customize' },
    ],
  },
  {
    version: 19,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v19.boostPads' },
    ],
  },
  {
    version: 18,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'new', text: 'changes.v18.trackBuilder' },
      { target: 'drive', type: 'fixed', text: 'changes.v18.barriers' },
    ],
  },
  {
    version: 17,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v17.steerYourself' },
      { target: 'app', type: 'fixed', text: 'changes.v17.rotate' },
    ],
  },
  {
    version: 16,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v16.driveMusic' },
      { target: 'app', type: 'fixed', text: 'changes.v16.fastUpdate' },
    ],
  },
  {
    version: 15,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'updated', text: 'changes.v15.driveLooks' },
    ],
  },
  {
    version: 14,
    date: '2026-10-03',
    changes: [
      { target: 'drive', type: 'new', text: 'changes.v14.drive' },
    ],
  },
  {
    version: 13,
    date: '2026-10-03',
    changes: [
      { target: 'molecules', type: 'new', text: 'changes.v13.molecules' },
    ],
  },
  {
    version: 12,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'fixed', text: 'changes.v12.installedTop' },
    ],
  },
  {
    version: 11,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'fixed', text: 'changes.v11.versionSpace' },
    ],
  },
  {
    version: 10,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'fixed', text: 'changes.v10.iosTop' },
      { target: 'app', type: 'fixed', text: 'changes.v10.footer' },
      { target: 'blocks', type: 'fixed', text: 'changes.v10.firefox' },
    ],
  },
  {
    version: 9,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'fixed', text: 'changes.v9.iosBlur' },
    ],
  },
  {
    version: 8,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'new', text: 'changes.v8.version' },
    ],
  },
  {
    version: 7,
    date: '2026-09-27',
    changes: [
      { target: 'app', type: 'updated', text: 'changes.v7.focus' },
      { target: 'blocks', type: 'updated', text: 'changes.v7.blocksPhones' },
    ],
  },
  {
    version: 6,
    date: '2026-09-26',
    changes: [
      { target: 'app', type: 'new', text: 'changes.v6.fullscreen' },
      { target: 'app', type: 'new', text: 'changes.v6.whatsNew' },
      { target: 'app', type: 'new', text: 'changes.v6.updateNotice' },
    ],
  },
  {
    version: 5,
    date: '2026-09-26',
    changes: [
      { target: 'app', type: 'new', text: 'changes.v5.languages' },
    ],
  },
  {
    version: 4,
    date: '2026-09-26',
    changes: [
      { target: 'memory', type: 'new', text: 'changes.v4.memory' },
      { target: 'blocks', type: 'new', text: 'changes.v4.blocks' },
      { target: 'app', type: 'updated', text: 'changes.v4.offline' },
      { target: 'dice', type: 'fixed', text: 'changes.v4.mageDice' },
    ],
  },
  {
    version: 3,
    date: '2026-09-26',
    changes: [
      { target: 'dice', type: 'updated', text: 'changes.v3.looks' },
      { target: 'dice', type: 'new', text: 'changes.v3.mage' },
    ],
  },
  {
    version: 2,
    date: '2026-09-26',
    changes: [
      { target: 'dice', type: 'updated', text: 'changes.v2.music' },
    ],
  },
  {
    version: 1,
    date: '2026-09-26',
    changes: [
      { target: 'dice', type: 'new', text: 'changes.v1.dice' },
    ],
  },
];

export function latestVersion(releases = RELEASES) {
  return releases[0].version;
}

// seen: { release: number, games: { [gameId]: number } }
// A game gets a badge for changes newer than both the last release the
// player read about and the last version in which they opened that game.
// Returns { [gameId]: 'new' | 'updated' }.
export function badgesFor(seen, releases = RELEASES) {
  const badges = {};
  releases.forEach((release) => {
    release.changes.forEach((change) => {
      if (change.target === 'app' || change.type === 'fixed') {
        return;
      }
      const seenGame = seen.games[change.target] || 0;
      if (release.version <= Math.max(seen.release, seenGame)) {
        return;
      }
      if (change.type === 'new' || !badges[change.target]) {
        badges[change.target] = change.type;
      }
    });
  });
  return badges;
}

export function hasUnseenReleases(seen, releases = RELEASES) {
  return latestVersion(releases) > seen.release;
}

// A first-time player hasn't missed anything, so nothing is "new" yet.
export function normalizeSeen(raw, releases = RELEASES) {
  const latest = latestVersion(releases);
  if (!raw || typeof raw !== 'object' || !Number.isInteger(raw.release)) {
    return { release: latest, games: {} };
  }
  const games = {};
  if (raw.games && typeof raw.games === 'object') {
    Object.entries(raw.games).forEach(([id, version]) => {
      if (Number.isInteger(version)) {
        games[id] = version;
      }
    });
  }
  return { release: raw.release, games };
}
