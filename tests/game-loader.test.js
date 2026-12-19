import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { GAMES } from '../shared/games.js';

test('each game ships a named progress bar and a reachable startup module in its initial HTML', () => {
  for (const game of GAMES) {
    const page = new URL('../' + game.path + 'index.html', import.meta.url);
    const html = readFileSync(page, 'utf8');
    const entry = html.match(/data-game-entry="([^"]+)"/)?.[1];
    assert.ok(entry && existsSync(new URL(entry, page)), game.id + ' startup module');
    const steps = html.match(/data-load-steps="([^"]*)"/)?.[1].split(' ') || [];
    const progress = html.match(/<progress\b[^>]*>/)?.[0];
    assert.ok(progress, game.id + ' first-load bar');
    assert.match(progress, /aria-labelledby="game-load-title game-load-status"/, game.id);
    // Page, loader, entry module and first frame, plus optional game work.
    assert.equal(Number(progress.match(/max="(\d+)"/)?.[1]), 4 + new Set(steps).size, game.id);
    assert.match(html, /<a class="game-load-retry" href=""/, game.id);
    assert.match(html, /<a class="game-load-home" href="\.\.\/\.\.\/"/, game.id);
  }
});

test('startup size measures only reported decoded same-origin response bodies', async () => {
  const { startupDataBytes } = await import('../shared/game-loader.js');
  const local = 'https://playbox.example';
  const timing = [
    { name: local + '/games/skate/', decodedBodySize: 4000, transferSize: 2200 },
    { name: local + '/cached.webp', decodedBodySize: 24576, transferSize: 0 },
    { name: local + '/pending.webp', decodedBodySize: 0, transferSize: 0 },
    { name: local + '/unexposed.webp', transferSize: 2000 },
    { name: 'https://outside.example/image', decodedBodySize: 5000 },
    { name: 'not a URL', decodedBodySize: 20000 },
  ];
  assert.equal(startupDataBytes(timing, local), 28576);
});

test('the startup and refresh copy is localized and bytes are not called network transfer', async () => {
  await import('../shared/game-loader.js');
  const { formatBytes, t } = await import('../shared/i18n.js');
  assert.equal(formatBytes(1024), '1 KiB');
  assert.equal(formatBytes(1.5 * 1024 ** 2), '1.5 MiB');
  assert.equal(t('load.steps', { done: 3, total: 4 }), '3 of 4 steps');
  assert.equal(t('load.data', { size: '4 KiB' }), '4 KiB of data opened');
  assert.equal(t('update.bytes', { done: '16 KiB', total: '24 KiB' }), '16 KiB of 24 KiB saved');
});
