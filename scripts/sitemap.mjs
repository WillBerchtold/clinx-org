// Writes the site map after the build: dist/sitemap.xml, an index, and the two maps it names
// (scripts/sitemap-files.mjs). There is one entry for every built page that a search engine may list. It reads
// the pages themselves, so the list can never name a page that was not built or leave one out. A page that asks
// not to be listed (the private preview, "not found", the contact form's answer pages) is skipped; if no page
// may be listed, no file is written. The entries have no dates yet: a build does not know when a page last
// changed. scripts/sitemap-dates.mjs puts them in when the site is published.
//
//   node scripts/sitemap.mjs [<built site>]    default: dist
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEX, PAGES, RECORDS, indexText, isRecord, mapText, markOf } from './sitemap-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));

function pagesIn(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pagesIn(full));
    else if (name.endsWith('.html')) out.push(full);
  }
  return out;
}

// The standalone copy of Schedule Designer is a download, never a page of the site (scripts/standalone.mjs).
const STANDALONE = join(dist, 'tools', 'schedule-designer', 'clinx-schedule-designer.html');

const entries = [];
for (const file of pagesIn(dist)) {
  if (file === STANDALONE) continue;
  const html = readFileSync(file, 'utf8');
  if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
  if (!canonical) throw new Error(`${relative(dist, file).split(sep).join('/')}: no canonical address`);
  // Kept as its own short text. A piece cut out of a page would keep the whole page in memory, and
  // with thousands of large pages that is more than the program is allowed.
  entries.push({ address: Buffer.from(canonical[1]).toString(), mark: markOf(html) });
}
entries.sort((a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0));

for (const name of [INDEX, PAGES, RECORDS]) if (existsSync(join(dist, name))) rmSync(join(dist, name));
if (entries.length === 0) console.log('sitemap: no page may be listed (private preview), so no sitemap.xml was written.');
else {
  const maps = [
    [PAGES, entries.filter((e) => !isRecord(e.address))],
    [RECORDS, entries.filter((e) => isRecord(e.address))],
  ].filter(([, list]) => list.length > 0);
  for (const [name, list] of maps) writeFileSync(join(dist, name), mapText(list));
  writeFileSync(join(dist, INDEX), indexText(maps.map(([name]) => name)));
  console.log(`sitemap: ${entries.length} pages listed (${maps.map(([name, list]) => `${list.length} in ${name}`).join(', ')}).`);
}
