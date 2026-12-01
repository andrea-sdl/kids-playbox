// Publish the committed version of the app (HEAD) to Spacefast.
// Only files listed in offline.json are shipped, plus sw.js and offline.json.
// Uncommitted changes are never published.
//
// Usage: npm run deploy    (needs the Spacefast CLI `sf`, logged in)

import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SPACE = 'spc_75a2377177614267bec4010b4bfbe8ea';
const REPOSITORY = 'andrea-sdl/kids-playbox';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

const commit = git('rev-parse', 'HEAD');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const message = git('log', '-1', '--format=%s');
if (git('status', '--porcelain')) {
  console.log('Note: you have uncommitted changes. They will not be published.');
}

const work = mkdtempSync(join(tmpdir(), 'playbox-publish-'));
const source = join(work, 'source');
const site = join(work, 'site');
mkdirSync(source);
mkdirSync(site);

try {
  execSync(`git archive HEAD | tar -x -C "${source}"`, { cwd: root });
  const builder = join(source, 'scripts', 'build-site.mjs');
  let manifest;
  if (existsSync(builder)) {
    // Both app and build logic come from HEAD. The compiler is the existing
    // local dev dependency; nothing is installed in the temporary checkout.
    const { buildSite } = await import(pathToFileURL(builder).href);
    manifest = await buildSite(source, site, undefined, await import('esbuild'));
  } else {
    // Older commits predate the static build and contain the deployable files.
    manifest = JSON.parse(readFileSync(join(source, 'offline.json'), 'utf8'));
  }
  const files = [...manifest.shell, ...Object.values(manifest.games).flat(), ...manifest.notes, ...(manifest.legacyArt || [])]
    .filter((file) => !file.endsWith('/'))
    .concat(['./sw.js', './offline.json']);
  if (!existsSync(builder)) {
    new Set(files).forEach((file) => {
      const target = join(site, file);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(join(source, file), target);
    });
  }
  console.log(`Publishing ${commit.slice(0, 7)} (${new Set(files).size} files): ${message}`);
  execFileSync('sf', [
    'publish', site,
    '--space', SPACE,
    '-m', message,
    '--git-repository', REPOSITORY,
    '--git-branch', branch,
    '--wait', '-y',
  ], { stdio: 'inherit', env: { ...process.env, SPACEFAST_GIT_COMMIT: commit } });
} finally {
  rmSync(work, { recursive: true, force: true });
}
