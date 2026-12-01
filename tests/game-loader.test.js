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
