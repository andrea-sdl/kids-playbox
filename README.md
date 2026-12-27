# Playbox

Games and little tools for kids. A fast, installable web app (PWA) that works fully offline. Play it at <https://playbox.view.fast/>.

Plain HTML, CSS and JavaScript. No build step, and nothing to install to run it.

**No ads. No tracking. Open source.** See [Privacy](#privacy) and [License](#license).

## Games

| Game | What it does |
|---|---|
| **The Lost Sock Bureau** (`games/sock/`) | Explore a hand-inked comic village and inspect illustrated clues to solve three lost-property cases. |
| **Moth to the Moon** (`games/moth/`) | Gather drifting lights in a moonlit city where windows and lanterns shimmer on the wet streets. |
| **Puddle Jump Band** (`games/puddle/`) | Leap through three gothic comic scenes, collect notes and ring the castle bells. |
| **Moonboot Rescue** (`games/moonboot/`) | Launch a rescue craft over a 3D lunar range and follow it all the way to touchdown. |
| **The Forest Remembers** (`games/forest/`) | Walk or run as a giant forest robot along a continuous road through twelve connected sunrise paintings. The camera follows the guardian’s drawn footsteps. Discoveries open on an animated object card. Follow the stone road through the reeds and stay on the deck of the viaduct. Step through the farmhouse door for tea. Find a hidden map, wake a spacecraft, and recover 22 animated memories to pass through the waterfall. Hold a direction to walk. An original piano and flute waltz plays along the way. |
| **Dice Thrower** (`games/dice/`) | Pick a buddy and watch them throw 1 to 6 animated 3D dice. Five buddies, each with two looks and their own scene: Princess or Prince, Cowboy or Cowgirl, Explorer or Adventurer, Pixel Boy or Pixel Girl, Witch or Wizard. Every buddy has its own background music (can be turned off). Keeps your last rolls, your best total, and how often each number came up. |
| **Memory** (`games/memory/`) | Flip cards to find pairs on a 4×4 to 7×7 table (odd sizes get one free star card in the middle). Card sets: animals, planets and moons, country flags (each match shows a fun fact), or your own photos, which stay on the device. Four card backs, zoom, best moves and times. |
| **Dual N-Back** (`games/nback/`) | A memory workout. Each turn a square lights up and a note plays; press a button when the square or the note is the same as a chosen number of turns ago (1 to 6). A second mode shows only numbers: press the number that was shown that many turns ago. Three speeds, an optional note-number hint, keyboard keys (A and L, or 1 to 9), a score after every round and a suggested next level. |
| **Blocks** (`games/blocks/`) | Build anything with 3D toy blocks: nine shapes, any color, plain plastic or textures (brick, stone, wood and more). Turn, paint, remove, undo. The sky follows the time of day, including sunset and a starry night, or your real clock. |
| **Molecules** (`games/molecules/`) | Join atoms into real molecules, from hydrogen gas to benzene. Each atom shows its free "hands" (bonds). Easy mode shows the molecule; hard mode only its name. Every molecule has a fun fact. |
| **Turbo Drive** (`games/drive/`) | A 3D driving game in a neon city, a jungle and a snowy wasteland that turns into desert. Collect points around the circuit (harder levels put them at the edges), hit boost pads for nitro, steer with buttons or by tilting the phone, customize your car, and build and share your own tracks. Each track has its own music. Roads, ground, building fronts, plants, ruins and the painted far views are pictures made with ChatGPT image generation (`games/drive/art/`, about 3.6 MB); the Comet and Racer use optimized glTF models. The circuits and the Rover are built in code. |
| **Skate Star** (`games/skate/`) | Ride a skateboard, a snowboard or a bicycle down a steep hill that never ends, with the sea far below. Four courses include a meadow viaduct, a ski run above a fjord, a sandstone canyon at sunset and Sakura Hill, a Japanese shopping street lined with cherry blossoms. Ramps, rails, ledges and tables are there to trick on: jump, flip, grab and grind for combos. Everything is one tap (tap to jump, tap again in the air to flip, hold to grab); steer with arrows or by tilting the phone. Find the letters in two-minute sessions, or ride freely. Dress your rider and style your board or bike. Each hill has its own music. Nearby buildings have recessed windows, porches and pitched roofs. Trees and cacti have 3D branches, trains cross the meadow viaduct and Sakura Lake railway, and chairs move along the ski lift. Sakura Hill has terraced homes, open-front shops and tea gardens. Generated surface textures and distant panoramas complement the modeled scenery, skinned rider and curved boards. |

Kids can star games to keep favorites at the top of the home page.

## Run it locally

```bash
npm start
```

Then open <http://localhost:8080>. Any static file server works. The service worker needs `http://localhost` or HTTPS, so opening `index.html` as a file won't enable offline mode.

## Test

```bash
npm ci
npm test
```

The production build checks use the existing esbuild dev dependency. Tests use Node's built-in runner (Node 20+). The tests cover the dice logic, saved data, favorites, and a check that every shipped file is in the offline cache.

## How it's built

- `index.html`, `home.js`, `home.css`: the home page with the game list and favorites.
- `shared/`: code every page uses. `store.js` wraps `localStorage` safely, `favorites.js` and `progress.js` hold per-game data, `games.js` lists the games.
- `games/<id>/`: each game is its own folder and page.
- `vendor/three/`: a trimmed, minified build of [Three.js](https://threejs.org) (MIT), used by Blocks, Turbo Drive, Skate Star, Moth to the Moon and Moonboot Rescue.
- `gfx/`: the look the 3D games share. `post.js` takes every frame from the 3D scene to the screen and lists the steps in its header. `shading.js` extends every material: haze, fine surface grain, and the notes the later steps read. `screen-light.js` adds ambient shading, contact shadows and reflections; `motion.js` finds out what moved and blurs it; `temporal.js` smooths edges with past frames, which also lets phones draw fewer pixels and still fill the screen; `bloom.js` makes bright things glow. Phones skip reflections and motion blur, and `frame-quality.js` steps the quality down when a device can't keep up. `surroundings.js` lights a scene with a picture of itself. `sky.js` is the sky for Turbo Drive and Skate Star. `sea.js` is the sea below Skate Star's hills: waves, reflections, sun glitter and surf. `surface.js` works out bumps and polish from pictures, so nothing extra is downloaded.
- `sw.js` and `offline.json`: offline support (see below).

All saved data lives in the browser's `localStorage` under keys starting with `playbox:` (Memory's own photos are in IndexedDB).

## Languages

English, Italian, Spanish, Brazilian Portuguese and German. The app picks the device language the first time and remembers the choice from the language menu (home page and every page footer).

- Shared texts live in `shared/i18n.js`; each game has its own `strings.js` (Memory's also holds every card name and fun fact).
- In HTML, `data-i18n="key"` sets text, `data-i18n-attr="aria-label:key"` sets attributes. In code, use `t('key', { vars })`. Texts with `{ one, other }` pick the right plural.
- Tests fail if a language misses a text or a `{placeholder}`, or if a game, shape, card or buddy has no name.

## Updates, What's new and full screen

- **Updates:** a new version downloads in the background and takes over. If nobody has tapped since the page was shown, it reloads straight away; otherwise a banner offers a refresh, and the reload happens when the app goes to the background, so a game in progress is safe. The app checks for updates whenever it comes back on screen.
- **What's new:** the home page lists every release (`shared/changelog.js`) and puts a "New" or "Updated" badge on games changed since you last looked. Every release needs an entry: a test fails if `VERSION` in `sw.js` has no matching release. The notes themselves are in `notes/release-notes.js`, outside the first download: they load on Wi-Fi in the background, or when What's new is opened.
- **Full screen:** every game has a full-screen button. It hides the top bar and footer and moves the full-screen, sound and music buttons into the game (each page gives them a `.focus-slot`). Where the browser allows it, the page also goes truly full screen. On iPhone, focus mode uses the visible webpage; Safari’s own bars may still show. Use Safari’s Add to Home Screen and launch Playbox from its icon to play without the Safari toolbar.

## Offline and download size

Everything works offline, but the app doesn't download every game up front:

1. The first visit saves only the small shell (home page, shared code, icons). A test keeps it under 150 KB.
2. Opening a game saves all of that game's files.
3. On an unmetered connection the home page quietly saves the other games too. Elsewhere (for example on phone data, or in Safari, which doesn't say), people can press **Save all games for offline**. Each game card shows when it works offline.
4. An installed release serves its cached files immediately. The next release prepares saved games before it takes over: files that did not change are copied from the older release (checked against the hashes in `offline.json`), the rest is downloaded. If the connection drops during the update, the previous release still works offline.

The file lists live in `offline.json`, generated by `npm run offline`. A test fails if it's out of date. Browsers with gzip stream support compress cached text and restore the original bytes when a game opens.

## Add a new game

1. Create `games/<id>/` with its own `index.html` (set `<html data-root="../../">`), CSS and JS. Call `registerServiceWorker('<id>')` so it's saved for offline use when opened.
2. Add an entry to `shared/games.js`.
3. Run `npm run offline`, bump `VERSION` in `sw.js`, add a release to `shared/changelog.js`, and its notes (in all five languages) to `notes/release-notes.js`.

## Dev scripts

- `npm start`: local server that always sends fresh files.
- `npm test`: tests.
- `npm run offline`: rebuild `offline.json`.
- `npm run scenes`: play twelve scenes of the 3D games in a headless browser and save a picture of each in `dist/scenes/`. It starts its own server and shares one browser. Add `-- --device phone --scenes drive-city,moth` to pick some, `--root <folder>` to draw another checkout for a before and after, or `--timing 80` to measure frame times instead. For a one-off check, import `withScenes()` and `openScene()` from `scripts/scenes.mjs` rather than writing a new browser script. Needs the browser from `npx playwright-core install chromium`.
- `node scripts/build-site.mjs <empty-directory>` builds a static production copy from the current source. Install the existing dev dependencies first. The regular local server runs the source directly.
- `node scripts/measure-site.mjs <before> <after> [identity|br|gzip]` compares each complete game, including its shared files. The default estimates Brotli transfer bytes.
- After saving games on the local server, run `console.table(await (await import('/scripts/measure-cache.mjs')).measureSavedGames())` in the browser console to see each game’s actual cached response-body bytes and missing URLs.
- `npm run deploy` builds and publishes the committed version to Spacefast.
- `npm run vendor`: rebuild `vendor/three/three.min.js` from the `three` package.
- `scripts/cut-memory-sheets.py`: cut the Memory card sheets in `art-src/` into single cards.

## Art

Most dice buddies are hand-made SVGs, and the country flags are drawn in code. The Witch and Wizard, the scene backgrounds, the table and block textures, and the animal and space cards were generated with Codex image generation. The prompts are in `docs/art-prompts*.md`.

## Music

Each buddy's tune is written as a MIDI-style score in `games/dice/songs.js` and played with small Web Audio synths in `music.js`. There are no audio files, so it works offline. Music starts after the first tap (browsers block sound before that) and pauses when the page is hidden.

## Privacy

Playbox is made for kids, so it keeps nothing about them:

- **No tracking.** No analytics, no cookies, no fingerprinting, no third-party scripts. The app's own code never sends anything anywhere.
- **No ads.** None, and no plans for any.
- **Your data stays on your device.** Favorites, scores, best times, built tracks and Memory photos are kept in the browser (`localStorage` and IndexedDB). Clearing the site's data removes them.
- **Network use** is only for downloading the app and its games, so they work offline. Shared tracks travel as files or codes you pass along yourself.

The site is hosted on Spacefast. Like any web host, its servers keep standard request logs. Spacefast also adds a small script to every page that only does anything inside Spacefast's own review tool; for visitors it makes no requests and stores nothing.

## Contributing

Thanks for your interest! Pull requests aren't open yet. Issues with ideas and bug reports are welcome.

## License

The full Moon in Moth to the Moon uses artwork by NASA’s Scientific Visualization Studio. [Moon Phase and Libration, 2020](https://svs.gsfc.nasa.gov/4768/)

Playbox is open source under the [GNU General Public License v2.0](LICENSE). The bundled Three.js build keeps its own [MIT license](vendor/three/LICENSE). Skate Star includes optimized versions of Poly Haven’s [Boulder 01](https://polyhaven.com/a/boulder_01), [Rock Face 02](https://polyhaven.com/a/rock_face_02), [Island Tree 01](https://polyhaven.com/a/island_tree_01), [Grass Ground](https://polyhaven.com/a/grass_ground), [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01), Amal Kumar’s [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall), Rob Tuytel’s [Plywood](https://polyhaven.com/a/plywood) and James Ray Cock’s [Modular Urban Apartments Facade](https://polyhaven.com/a/modular_urban_apartments_facade) under [CC0](https://polyhaven.com/license). The rider’s head, arms, hands and eyes are adapted from the [MakeHuman base mesh](https://github.com/makehumancommunity/makehuman) with a freckled skin by Margaret Toigo from [Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html), and facial animation targets by Mika Suominen from [Faceunits 01](https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html), all [CC0](https://www.makehumancommunity.org/about/license.html). The seated drivers in the Racer and Rover use the same base mesh and clothing assets. Their clothes, the skater’s fitted T-shirt, hoodie, jacket, jeans and sneakers, and the short, long, curly and ponytail hairstyles come from the CC0 [MakeHuman System Assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The parked coupe, the Comet and the road wheels in Turbo Drive adapt [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). These versions reduce geometry and texture resolution and simplify the glass. Turbo Drive separates the wheels, brakes and configurable paint. Khronos and 3D Commerce logos belong to the Khronos Group.

---

Brought to you by Andrea Grassi, [Givemethechills](https://givemethechills.com).

The Turbo Drive Racer adapts [Ferrari 458 Italia by vicent091036](https://threejs.org/examples/webgl_materials_car.html). The [Three.js asset license record](https://github.com/mrdoob/three.js/issues/23089) lists it under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game simplifies the mesh, adjusts the materials and proportions, and adds configurable paint, wheels and bodywork.
