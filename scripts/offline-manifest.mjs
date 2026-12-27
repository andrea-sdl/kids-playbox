// Builds offline.json: which files the service worker saves for offline use.
//   shell  – home page, shared code and icons, saved on the first visit
//   games  – current game files inside games/<id>/, plus any extra files a game
//            needs from elsewhere (a vendored library, the gfx/ code the
//            3D games share), saved when the game is opened
//   notes  – the release notes for What's new, saved when first read
//   legacyArt – retired illustrations still published at their original URLs
//
// Run `npm run offline` after adding, renaming or removing files.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// Earlier courses used these images. Keep their published URLs available
// while leaving them out of complete games that no longer draw them.
const legacyArt = new Set([
  ...['cut-cactus', 'cut-deadtree', 'cut-drybush', 'cut-fern', 'cut-jungletree',
    'cut-palm', 'cut-wreck', 'ground-jungle'].map((name) => `./games/drive/art/${name}.webp`),
  './games/skate/art/tile-planks.webp',
  ...['pano-coast', 'cut-cherry', 'cut-pine'].map((name) => `./games/skate/art/${name}.webp`),
  './games/skate/models/street-houses.glb.pack',
  './assets/scenery/coastal-tree.glb.pack',
]);

// Files outside games/<id>/ that a game needs.
const arcade = ['games/dice/music.js', 'games/dice/songs.js', 'play/studio.css', 'play/studio.js', 'play/warm-up.js', 'play/words.js', 'gfx/frame-quality.js'];
const controls = ['shared/game-controls.css', 'shared/thumbstick.js', 'shared/tilt.js'];
const rendering = ['vendor/three', ...['post', 'screen-pass', 'screen-light', 'shading', 'motion', 'temporal', 'bloom', 'surface', 'frame-quality'].map(name => `gfx/${name}.js`)];
const flight = [...arcade, ...rendering, 'gfx/surface-budget.js', 'gfx/local-lighting.js', 'gfx/surroundings.js', 'gfx/early-view.js'];
const GAME_EXTRAS = {
  forest: ['gfx/frame-quality.js', 'gfx/surface-budget.js'],
  sock: [...arcade, 'play/comic.css'],
  moth: [...flight, ...controls],
  puddle: [...arcade, 'play/comic.css', 'play/panorama.js'],
  moonboot: [...flight, 'shared/game-controls.css'],
  blocks: [...rendering, 'gfx/surface-budget.js', 'shared/webgl.js'],
  drive: [...controls, ...rendering, 'gfx/link-shaders.js', 'gfx/sky.js',
    'assets/scenery/packed-model.js', 'assets/scenery/models.js', 'assets/scenery/succulents.js',
    'assets/scenery/coupe.glb.pack', 'assets/scenery/boulder.glb.pack', 'shared/webgl.js'],
  skate: [...controls, ...rendering, 'gfx/link-shaders.js', 'gfx/sky.js', 'gfx/sea.js',
    'assets/scenery/packed-model.js', 'assets/scenery/models.js', 'assets/scenery/succulents.js',
    'assets/scenery/boulder.glb.pack', 'shared/webgl.js'],
};

// These modules are loaded by games and can wait until the first play.
const GAME_COMMON = ['./shared/audio.js', './shared/game-loader.js', './shared/game-loader.css'];
const GAME_ONLY = new Set([...GAME_COMMON, ...controls.map(path => './' + path), './shared/webgl.js']);

function listFiles(path) {
  const full = join(root, path);
  if (statSync(full).isFile()) {
    return [`./${path}`];
  }
  return readdirSync(full)
    .filter((name) => !name.startsWith('.'))
    .sort()
    .flatMap((name) => listFiles(relative(root, join(full, name))));
}

// Directory URLs serve their matching index.html.
const canonical = (file) => file.endsWith('/') ? file + 'index.html' : file;
const listedFiles = (manifest) => new Set([...manifest.shell, ...Object.values(manifest.games).flat(), ...manifest.notes]);

// Original asset sizes, not CDN transfer bytes. Deduplication matches
// what the worker stores.
export function manifestSizes(manifest, sizeOf) {
  const files = listedFiles(manifest);
  const sizes = new Map([...files].map(file => [file, sizeOf(canonical(file))]));
  const gameBytes = Object.fromEntries(Object.entries(manifest.games).map(([id, list]) => [
    id, [...new Map(list.map(file => [canonical(file), sizes.get(file)])).values()]
      .reduce((sum, size) => sum + size, 0),
  ]));
  // Parallel to first appearances in shell, games (manifest order), notes.
  // This avoids putting every asset path on the startup wire twice.
  return { fileBytes: [...sizes.values()], gameBytes };
}

// Lets an update recognize files that an older release already saved. In the
// same order as fileBytes. 48 bits of SHA-256 keep offline.json small.
export function manifestHashes(manifest, read) {
  const fileHashes = [...listedFiles(manifest)].map((file) => (
    createHash('sha256').update(read(canonical(file))).digest('base64').slice(0, 8)
  ));
  return { fileHashes };
}

export function buildManifest() {
  const shell = [
    './',
    ...['index.html', 'home.css', 'home.js', 'manifest.webmanifest'].flatMap(listFiles),
    ...listFiles('icons'),
    ...listFiles('shared').filter((file) => !GAME_ONLY.has(file)),
  ];
  const games = {};
  readdirSync(join(root, 'games'))
    .filter((id) => statSync(join(root, 'games', id)).isDirectory())
    .sort()
    .forEach((id) => {
      const extras = (GAME_EXTRAS[id] || []).flatMap(listFiles);
      const current = listFiles(`games/${id}`).filter((file) => !legacyArt.has(file));
      games[id] = [`./games/${id}/`, ...current, ...GAME_COMMON, ...extras];
    });
  const manifest = { shell, games, notes: listFiles('notes'), legacyArt: [...legacyArt] };
  return {
    ...manifest,
    ...manifestSizes(manifest, (file) => statSync(join(root, file)).size),
    ...manifestHashes(manifest, (file) => readFileSync(join(root, file))),
  };
}

export function manifestText() {
  return `${JSON.stringify(buildManifest(), null, 2)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(root, 'offline.json'), manifestText());
  console.log('offline.json updated');
}
