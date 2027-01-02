// Which part of the site a change can reach, for the fast lane (scripts/deploy/lane.mjs).
//
//   node scripts/deploy/record-pages.mjs --take-out <checkout>       takes the record templates out of a checkout
//   node scripts/deploy/record-pages.mjs --join <last site> <dist>   puts the last publish's record pages in a build
//
// In plain words: nine pages in ten show one health center's record. They come from a few templates and the
// data tables, and most changes cannot touch them. This file names those templates, follows every import from
// them, and so can say for a changed file whether a record page could look different because of it.
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The templates of the record pages and of the files beside them, and the folder of the built site each one fills. */
export const RECORD_TEMPLATES = [
  ['src/pages/health-centers/records/[key]', 'health-centers/records/'],
  ['src/pages/health-centers/peers/[key]', 'health-centers/peers/'],
  ['src/pages/health-centers/picture/[key].astro', 'health-centers/picture/'],
  ['src/pages/health-centers/picture/[file].js.ts', 'health-centers/picture/'],
  ['src/pages/data/health-centers/records/centers/[key].json.ts', 'data/health-centers/records/centers/'],
];

/** The folders of the built site that hold what those templates make. */
export const RECORD_FOLDERS = [...new Set(RECORD_TEMPLATES.map(([, folder]) => folder))];

/** What the record pages read from disk without an import: src/lib/hc-records.ts and src/lib/clinic-picture-cut.ts. */
const READERS = ['src/lib/hc-records.ts', 'src/lib/clinic-picture-cut.ts'];
const READ_FROM = ['src/data/health-centers'];

const posixPath = (path) => path.split(sep).join('/');
const filesUnder = (root, path) => {
  const full = join(root, path);
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => posixPath(relative(root, join(e.parentPath, e.name))));
};

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?\s*)(['"])([^'"\n]+)\1/g;
const GLOB = /import\.meta\.glob(?:<[^>]*>)?\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g;
const ENDINGS = ['', '.ts', '.mjs', '.js', '.astro', '.json', '/index.ts'];

/**
 * Every file the record pages are made from, following imports, and the folders they read by pattern.
 * An import of a file that cannot be found stops it: a guess here could leave a record page out of date.
 */
export function reached(root) {
  const files = new Set();
  const folders = new Set(READ_FROM);
  const waiting = RECORD_TEMPLATES.flatMap(([path]) => {
    if (!existsSync(join(root, path))) throw new Error(`the record template ${path} is gone: change RECORD_TEMPLATES in scripts/deploy/record-pages.mjs`);
    return filesUnder(root, path);
  });
  while (waiting.length > 0) {
    const file = waiting.pop();
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.(astro|ts|mjs|js|css)$/.test(file)) continue;
    const text = readFileSync(join(root, file), 'utf8');
    if (/\b(?:readFileSync|readdirSync|createReadStream)\(/.test(text) && !READERS.includes(file)) throw new Error(`${file} reads files from disk: say which in scripts/deploy/record-pages.mjs`);
    const full = (name) => posixPath(relative(root, name.startsWith('/') ? join(root, name) : resolve(root, dirname(file), name)));
    for (const [, , name] of text.matchAll(IMPORT)) {
      // A package: the lock file says which, and lane.mjs never lets a changed lock file through.
      if (!/^[./]/.test(name) || name.includes('node_modules/')) continue;
      const base = full(name.replace(/\?.*$/, ''));
      const found = ENDINGS.map((end) => base + end).find((path) => existsSync(join(root, path)) && statSync(join(root, path)).isFile());
      if (!found) throw new Error(`${file} imports ${name}, which is not there`);
      waiting.push(found);
    }
    for (const [, patterns] of text.matchAll(GLOB))
      for (const [, , pattern] of patterns.matchAll(/(['"])([^'"]+)\1/g)) if (!pattern.startsWith('!')) folders.add(posix.dirname(`${full(pattern.split('*')[0])}/x`));
  }
  return { files, folders };
}

/** The styles, scripts and fonts under _astro/ that the files name, and the ones those name in turn. */
function astroFilesOf(site, files) {
  const found = new Set();
  const read = (file, pattern) => {
    for (const [, name] of readFileSync(join(site, file), 'latin1').matchAll(pattern)) {
      if (found.has(name)) continue;
      if (!existsSync(join(site, '_astro', name))) throw new Error(`${file} names _astro/${name}, which the last publish does not have`);
      found.add(name);
      if (/\.(js|css)$/.test(name)) read(`_astro/${name}`, /(?:\/_astro\/|["'`(]\.\/)([\w.-]+\.[a-z0-9]+)/g);
    }
  };
  for (const file of files) if (/\.(html|js|css)$/.test(file)) read(file, /\/_astro\/([\w.-]+\.[a-z0-9]+)/g);
  return [...found].map((name) => `_astro/${name}`);
}

/**
 * Puts into a build of the main pages what the record templates would have made: the files of the last publish in
 * their folders, and the styles and scripts those files use (an unused one would be checked as part of the site).
 * A file the build made itself always stays.
 */
export function joinRecords(kept, dist) {
  const records = RECORD_FOLDERS.flatMap((folder) => {
    if (!existsSync(join(kept, folder))) throw new Error(`the last publish has no ${folder}`);
    return filesUnder(kept, folder).filter((file) => !existsSync(join(dist, file)));
  });
  const files = [...records, ...astroFilesOf(kept, records).filter((file) => !existsSync(join(dist, file)))];
  for (const file of files) {
    const to = join(dist, file);
    mkdirSync(dirname(to), { recursive: true });
    try { linkSync(join(kept, file), to); } catch { copyFileSync(join(kept, file), to); }
  }
  return files.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, a, b] = process.argv.slice(2);
  if (what === '--take-out' && a) for (const [path] of RECORD_TEMPLATES) rmSync(join(a, path), { recursive: true });
  else if (what === '--join' && a && b) console.error(`record-pages: ${joinRecords(resolve(a), resolve(b))} files taken from the last publish`);
  else throw new Error('usage: record-pages.mjs --take-out <checkout> | --join <last site> <dist>');
}
