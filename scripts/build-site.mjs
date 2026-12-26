// Build a standalone static site. Public entry URLs stay stable; generated
// chunks and their dependencies replace the source modules in offline.json.
import { readFileSync } from 'node:fs';
import { cp, mkdir, readFile, readdir, realpath, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productionThree } from './production-three.mjs';
import { manifestHashes, manifestSizes } from './offline-manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const urlPath = (path) => path.split(sep).join('/');
const listed = (file) => './' + file;

function attr(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))?.[2];
}

function pageScripts(html, page, source, attributes = ['src', 'data-game-entry']) {
  const entries = [];
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    if (attr(tag, 'type') !== 'module') continue;
    for (const name of attributes) {
      const path = attr(tag, name);
      if (path) entries.push(urlPath(relative(source, resolve(source, dirname(page), path))));
    }
  }
  return entries;
}

// esbuild can move a module into a shared chunk. Preserve page-independent
// asset URLs, including dynamically selected GLBs and artwork on a subpath.
const moduleRoot = '__playboxProductionRoot';
function preserveModuleUrls(source, esbuild, three) {
  return {
    name: 'module-asset-urls',
    setup(build) {
      build.onLoad({ filter: /\.js$/ }, async ({ path }) => {
        const contents = await readFile(path, 'utf8');
        three.verify(path, contents);
        if (!contents.includes('import.meta.url')) return { contents, loader: 'js' };
        const name = urlPath(relative(source, path));
        const transformed = await esbuild.transform(contents, {
          define: { 'import.meta.url': '__playboxSourceUrl' },
          banner: `const __playboxSourceUrl = new URL(${JSON.stringify(name)}, ${moduleRoot}).href;`,
        });
        return { contents: transformed.code, loader: 'js' };
      });
    },
  };
}

function dependencies(entries, outputs, includeDynamic) {
  const visited = new Set();
  function visit(path) {
    if (visited.has(path)) return;
    const output = outputs.get(path);
    if (!output) throw new Error(`Missing production module ${path}`);
    visited.add(path);
    for (const dependency of output.imports) {
      if (includeDynamic || dependency.kind !== 'dynamic-import') visit(dependency.path);
    }
  }
  entries.forEach(visit);
  return [...visited].sort().map(listed);
}

function preloadTarget(input, outputs) {
  if (outputs.has(input)) return input;
  // A directly included source (such as Three) can move to a shared chunk.
  let target;
  let mostBytes = 0;
  for (const [path, output] of outputs) {
    const bytes = output.inputs[input]?.bytesInOutput || 0;
    if (bytes > mostBytes) {
      target = path;
      mostBytes = bytes;
    }
  }
  return target;
}

export function updatePreloads(html, page, source, outputs) {
  const links = new Set();
  const hrefFor = (path) => urlPath(relative(dirname(page), path));
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (attr(tag, 'rel') !== 'modulepreload') return tag;
    const href = attr(tag, 'href');
    const input = urlPath(relative(source, resolve(source, dirname(page), href)));
    const target = preloadTarget(input, outputs);
    if (!target || links.has(target)) return '';
    links.add(target);
    return tag.replace(href, hrefFor(target));
  });
  if (!page.startsWith('games/')) return html;

  // Make static imports of scripts the page already requests discoverable
  // in the first HTML response. Optional imports remain under game control.
  const eager = new Set([...pageScripts(html, page, source, ['src']), ...links]);
  const hints = dependencies([...eager], outputs, false).map((path) => path.slice(2))
    .filter((path) => !eager.has(path))
    .map((path) => `<link rel="modulepreload" href="${hrefFor(path)}">`);
  if (!hints.length) return html;
  return html.replace(/<script\b[^>]*>/i, (tag) => hints.join('\n  ') + '\n  ' + tag);
}

export async function buildSite(source, destination, manifest, compiler) {
  source = await realpath(source);
  destination = resolve(destination);
  if (source === destination) throw new Error('Choose a separate output directory.');
  await mkdir(destination, { recursive: true });
  destination = await realpath(destination);
  if ((await readdir(destination)).length) throw new Error(`Output directory must be empty: ${destination}`);
  const esbuild = compiler ?? await import('esbuild');
  manifest ??= JSON.parse(await readFile(resolve(source, 'offline.json'), 'utf8'));
  const pages = new Map();
  for (const page of ['index.html', ...Object.keys(manifest.games).map((id) => `games/${id}/index.html`)]) {
    const html = await readFile(resolve(source, page), 'utf8');
    pages.set(page, { html, entries: pageScripts(html, page, source) });
  }
  const noteEntries = manifest.notes.filter((path) => path.endsWith('.js')).map((path) => path.slice(2));
  const entryPoints = [...new Set([...pages.values()].flatMap((page) => page.entries).concat(noteEntries))];
  const three = await productionThree(source, esbuild);
  const build = await esbuild.build({
    absWorkingDir: source, entryPoints, outdir: destination, outbase: source,
    entryNames: '[dir]/[name]', chunkNames: 'chunks/[name]-[hash]',
    bundle: true, splitting: true, format: 'esm', platform: 'browser', charset: 'utf8',
    minify: true, metafile: true, write: false, legalComments: 'eof',
    plugins: [three.plugin, preserveModuleUrls(source, esbuild, three)],
  });
  const sitePath = (path) => urlPath(relative(destination, resolve(source, path)));
  const outputs = new Map();
  for (const [path, output] of Object.entries(build.metafile.outputs)) {
    outputs.set(sitePath(path), { ...output, imports: output.imports.filter((entry) => !entry.external)
      .map((entry) => ({ ...entry, path: sitePath(entry.path) })) });
  }
  for (const asset of build.outputFiles) {
    await mkdir(dirname(asset.path), { recursive: true });
    let text = asset.text;
    if (text.includes(moduleRoot)) {
      const base = (urlPath(relative(dirname(asset.path), destination)) || '.') + '/';
      text = `const ${moduleRoot}=new URL(${JSON.stringify(base)},import.meta.url);\n` + text;
    }
    await writeFile(asset.path, text);
  }
  const resources = (files) => files.filter((path) => !path.endsWith('.js'));
  const publicModules = (entries, dynamic = true) => dependencies(entries, outputs, dynamic);
  const shellEntries = pages.get('index.html').entries;
  const packed = {
    shell: [...resources(manifest.shell), ...publicModules(shellEntries, false)], games: {},
    notes: [...resources(manifest.notes), ...publicModules(noteEntries)],
  };
  for (const [id, files] of Object.entries(manifest.games)) {
    packed.games[id] = [...resources(files), ...publicModules(pages.get(`games/${id}/index.html`).entries)];
  }
  if (manifest.legacyArt) packed.legacyArt = manifest.legacyArt;
  const files = new Set([...packed.shell, ...Object.values(packed.games).flat(), ...packed.notes, ...(packed.legacyArt || []), './sw.js']);
  for (const file of files) {
    if (file.endsWith('/') || outputs.has(file.slice(2))) continue;
    const path = resolve(source, file);
    const target = resolve(destination, file);
    await mkdir(dirname(target), { recursive: true });
    if (pages.has(file.slice(2))) {
      await writeFile(target, updatePreloads(pages.get(file.slice(2)).html, file.slice(2), source, outputs));
    } else if (['.css', '.js'].includes(extname(file))) {
      const result = await esbuild.transform(await readFile(path, 'utf8'), {
        loader: extname(file).slice(1), minify: true, charset: 'utf8', legalComments: 'eof',
      });
      await writeFile(target, result.code);
    } else if (extname(file) === '.webmanifest') {
      await writeFile(target, JSON.stringify(JSON.parse(await readFile(path, 'utf8'))));
    } else {
      await cp(path, target);
    }
  }
  const paths = new Set([...packed.shell, ...Object.values(packed.games).flat(), ...packed.notes]
    .map(file => file.endsWith('/') ? file + 'index.html' : file));
  const bytes = new Map(await Promise.all([...paths].map(async file => [
    file, (await stat(resolve(destination, file))).size,
  ])));
  Object.assign(packed, manifestSizes(packed, (file) => bytes.get(file)));
  // Hash what is published: minified code, not its source.
  Object.assign(packed, manifestHashes(packed, (file) => readFileSync(resolve(destination, file))));
  await writeFile(resolve(destination, 'offline.json'), JSON.stringify(packed));
  return packed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/build-site.mjs <empty-output-directory>');
  await buildSite(root, process.argv[2]);
  console.log(`Static site built in ${resolve(process.argv[2])}`);
}
