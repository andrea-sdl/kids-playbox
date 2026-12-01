// From a local game page's developer console after saving games for offline:
// console.table(await (await import('/scripts/measure-cache.mjs')).measureSavedGames())
async function installedCache(scope) {
  const manifestUrl = new URL('offline.json', scope).href;
  const names = (await caches.keys()).filter((name) => /^playbox-v\d+$/.test(name))
    .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)));
  for (const name of names) {
    const cache = await caches.open(name);
    let response = await cache.match(manifestUrl);
    if (!response) continue;
    if (response.headers.get('X-Playbox-Cache-Format') === 'gzip') {
      response = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
    }
    return { cache, manifest: await response.json() };
  }
  throw new Error('No installed Playbox cache was found for this page.');
}

export async function measureSavedGames() {
  const { scope } = await navigator.serviceWorker.ready;
  const { cache, manifest } = await installedCache(scope);
  const shell = [...manifest.shell, './offline.json'];
  const ownership = './.playbox-client-versions';
  if (await cache.match(new URL(ownership, scope))) shell.push(ownership);
  const sizes = new Map();
  for (const file of new Set([...shell, ...Object.values(manifest.games).flat()])) {
    const response = await cache.match(new URL(file, scope));
    if (response) sizes.set(file, (await response.blob()).size);
  }
  const result = {};
  for (const [id, files] of Object.entries(manifest.games)) {
    let bytes = 0, textBytes = 0, missing = 0;
    // Directory and explicit index URLs are separate entries in Cache Storage.
    for (const file of new Set([...shell, ...files])) {
      if (!sizes.has(file)) {
        missing++;
        continue;
      }
      bytes += sizes.get(file);
      if (file.endsWith('/') || /\.(js|css|html|json|webmanifest)$/.test(file)) textBytes += sizes.get(file);
    }
    result[id] = { 'cached bytes': bytes, 'code & manifest bytes': textBytes, 'missing URLs': missing };
  }
  return result;
}
