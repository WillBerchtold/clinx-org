// Says which way a change goes to the live site: "small" or "full" (docs/publishing.md, "The two lanes").
//
//   node scripts/deploy/lane.mjs <commit last published>     prints one word; the reason goes to the log
//
// Small: nothing that changed since the last publish can reach a record page, so those pages are taken from the
// last publish and only the main pages are built. Anything this cannot be sure of is full.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORD_FOLDERS, reached } from './record-pages.mjs';

/** A change to any of these can change every page, or how this choice is made. */
const ALWAYS_FULL = /^(package(-lock)?\.json|astro\.config\.mjs|tsconfig\.json|\.nvmrc|\.github\/|scripts\/deploy\/)/;
const CARDS = 'scripts/brand/share-cards.json';

/** What the share card list says to a record page: the card of its section, as src/lib/share-cards.ts picks it. */
const cardsOfRecords = (text) => {
  const list = JSON.parse(text);
  return JSON.stringify(RECORD_FOLDERS.map((folder) => {
    const card = list.cards.find((c) => c.paths.some((p) => p !== '/' && `/${folder}`.startsWith(p))) ?? list.cards.find((c) => c.id === 'home');
    return [list.width, list.height, card.id, card.alt];
  }));
};

/** Why the change needs the full lane, or an empty string. `changes` is [status, path] pairs; `read(path, old)` gives a file's text. */
export function whyFull(changes, { files, folders }, read) {
  for (const [status, path] of changes) {
    if (ALWAYS_FULL.test(path)) return `${path} changed`;
    if (status !== 'M' && status !== 'A' && /^(public|src\/pages)\//.test(path)) return `${path} was taken away`;
    if (path === CARDS) {
      if (cardsOfRecords(read(path, true)) !== cardsOfRecords(read(path, false))) return `the share card of the record pages changed`;
    } else if (files.has(path) || [...folders].some((f) => path === f || path.startsWith(`${f}/`))) return `the record pages are made from ${path}`;
  }
  return '';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const was = process.argv[2];
  let why;
  try {
    const changes = git('diff', '--no-renames', '--name-status', '-z', was, 'HEAD').split('\0').filter(Boolean);
    const pairs = changes.flatMap((x, i) => (i % 2 === 0 ? [[x, changes[i + 1]]] : []));
    why = whyFull(pairs, reached(root), (path, old) => (old ? git('show', `${was}:${path}`) : readFileSync(resolve(root, path), 'utf8')));
  } catch (error) {
    why = `this could not be worked out: ${error.message}`;
  }
  console.error(why ? `lane: full, because ${why}` : 'lane: small, because no record page can change');
  console.log(why ? 'full' : 'small');
}
