import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/arcade/';
const file = new Request(new URL('games/skate/module.js', scope));
const marker = './.playbox-client-versions';

test('a busy game keeps its original release through takeover and worker suspension', async () => {
  const stores = new Map();
  const url = (key) => key.url || new URL(key, scope).href;
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        put: async (key, response) => entries.set(url(key), response),
        match: async (key) => entries.get(url(key))?.clone(),
      };
    },
  };
  let pages = [{ id: 'busy-page', url: new URL('games/skate/', scope).href }];
  const self = {
    registration: { scope }, location: new URL(scope),
    clients: { matchAll: async () => pages, claim: async () => {} }, addEventListener() {},
  };
  const worker = () => runInNewContext(source + '\n;({ VERSION, takeOver, respond, releaseClosedPages })',
    { self, caches, Response, URL, Headers, DecompressionStream });
  let runtime = worker();
  const release = Number(runtime.VERSION.replace('playbox-v', ''));
  const previous = 'playbox-v' + (release - 2);
  const interrupted = 'playbox-v' + (release - 1);
  await (await caches.open(previous)).put(file, new Response('original'));
  await (await caches.open(interrupted)).put(marker, new Response('null'));
  const current = await caches.open(runtime.VERSION);
  await current.put(marker, new Response('null'));
  await current.put(file, new Response('current'));
  await runtime.takeOver();
  runtime = worker();
  const event = { clientId: 'busy-page', waitUntil() {} };
  assert.equal(await (await runtime.respond(event, file)).text(), 'original');
  assert.equal(await (await runtime.respond({ ...event, clientId: 'new-page' }, file)).text(), 'current');
  assert.ok(!stores.has(interrupted));
  assert.ok(stores.has(previous));

  // A different release may already be downloading while this page exits.
  const upcoming = 'playbox-v' + (release + 1);
  await caches.open(upcoming);
  pages = [{ id: 'new-page', url: scope }];
  await runtime.releaseClosedPages();
  assert.ok(!stores.has(previous));
  assert.ok(stores.has(upcoming));
});
