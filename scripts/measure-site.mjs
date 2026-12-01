// Compare like with like: source and built text use the same transfer codec.
// A cold game package includes its shell, all offline game files, and the SW.
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const text = /\.(?:js|css|html|json|webmanifest|svg|txt)$/i;
const code = /\.(?:js|css|html|json|webmanifest)$/i;
const brotli = { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } };

export async function measureSite(directory, encoding = 'br', suppliedManifest) {
  const manifest = suppliedManifest ?? JSON.parse(await readFile(resolve(directory, 'offline.json'), 'utf8'));
  if (!['br', 'gzip', 'identity'].includes(encoding)) throw new Error('Choose br, gzip or identity');
  const cache = new Map();
  async function bytes(file) {
    if (!cache.has(file)) {
      const path = resolve(directory, file);
      let size;
      if (encoding === 'identity' || !text.test(file)) size = (await stat(path)).size;
      else {
        const source = await readFile(path);
        size = encoding === 'br' ? brotliCompressSync(source, brotli).length : gzipSync(source, { level: 6 }).length;
      }
      cache.set(file, size);
    }
    return cache.get(file);
  }
  async function total(files) {
    const result = { code: 0, complete: 0 };
    for (const file of new Set(files.map((file) => file.endsWith('/') ? file + 'index.html' : file))) {
      const n = await bytes(file);
      result.complete += n;
      if (code.test(file)) result.code += n;
    }
    return result;
  }
  const shell = [...manifest.shell, './sw.js', './offline.json'];
  const summary = {};
  for (const [id, files] of Object.entries(manifest.games)) summary[id] = await total([...shell, ...files]);
  summary['Whole site'] = await total([...shell, ...Object.values(manifest.games).flat(), ...manifest.notes, ...(manifest.legacyArt || [])]);
  return summary;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , before, after, encoding = 'br'] = process.argv;
  if (!before || !after) throw new Error('Usage: node scripts/measure-site.mjs <before> <after> [br|gzip|identity]');
  const [a, b] = await Promise.all([measureSite(before, encoding), measureSite(after, encoding)]);
  const saved = (old, next) => (100 * (1 - next / old)).toFixed(1) + '%';
  console.log(encoding === 'identity' ? 'Uncompressed bytes' : `Estimated transfer bytes using ${encoding} quality/level 6 for text`);
  console.log('Code includes JS, CSS, HTML and manifests. Complete includes all art, models and the shared shell.');
  console.table(Object.fromEntries(Object.keys(a).map((id) => [id, {
    'code before': a[id].code, 'code after': b[id].code, 'code saved': saved(a[id].code, b[id].code),
    'complete before': a[id].complete, 'complete after': b[id].complete, 'complete saved': saved(a[id].complete, b[id].complete),
  }])));
}
