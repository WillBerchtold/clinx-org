// Do generated pages still show the same figures after their layout changed? For every page that two builds share
// under one address, it takes each old table row and looks for the same facts on the new page:
//   1. a value that names its cell in the source file ("2,990 BE73") must stand beside that cell address. Several sheets
//      on one page can each have a cell C3, so every value beside an address must be there, as often as before;
//   2. any other row must have a new row or line with all the same figures. Where a table was turned or cut in two,
//      each figure must stand in a new row that carries its old column's name or its old row's name.
// It prints what it cannot find. A person then reads those, and the template.
//   node reviews/tools/same-figures.mjs --before <dist> --after <dist> --under health-centers/records/ [--show 20]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pageUnits } from '../../scripts/check-text-changes.mjs';

const opt = (n, f) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : f; };
const before = opt('--before'), after = opt('--after'), under = opt('--under'), show = Number(opt('--show', '20'));
const pages = (dir) => readdirSync(join(before, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []));
const REF = '(?:Table\\w+ )?[A-Z]{1,3}\\d+', CELL = new RegExp(`^(.*?)(?:^| )(${REF})$`), CELLS = new RegExp(`(?:^| )(?:· )?((?:Table\\w+ )?)([A-Z]{1,3}\\d+(?:, [A-Z]{1,3}\\d+)*)$`);
const value = (part) => part.replace(/^.*: /, '').trim(), squash = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const figures = (row) => [...new Set((row.replace(/&#\d+;/g, ' ').replace(/\((?:[^()]|\([^()]*\))*\b(?:page|line)s? \d[^()]*\)/gi, ' ').match(/[^\s|]*\d[^\s|]*/g) ?? []).map((f) => f.replace(/^[$(]+|[.,;:)]+$/g, '')))];

/** The page's rows, its named cells, and where each figure stands. A note inside a row's first cell splits the row in
 *  two units, so the short units just before a row count as its first cell. */
function read(file) {
  const cells = [], rows = [], at = new Map();
  let first = [];
  for (const text of pageUnits(readFileSync(file, 'utf8'))) {
    const parts = text.split(' | ');
    if (parts.length < 2) first = [...first, text].slice(-3);
    const all = [parts[0], ...(parts.length > 1 ? [...first].reverse() : [])].map((t) => t.replace(/\.$/, '').match(CELLS)).find(Boolean);
    const refs = all ? all[2].split(', ').map((r) => all[1] + r) : [], own = parts.slice(1).map(value).filter((v) => v !== 'No such cell');
    let named = 0;
    for (const m of text.matchAll(new RegExp(`\\((${REF})\\): ([^|]+?)(?= \\||$)`, 'g'))) cells.push([m[1], m[2]]);
    if (own.length && refs.length === own.length && !own.some((v) => CELL.test(v))) refs.forEach((r, i) => { named++; cells.push([r, own[i]]); });
    else if (own.length) for (const v of text.startsWith('(') ? [value(parts[0]), ...own] : own) { const one = v.match(CELL); if (one) { named++; cells.push([one[2], one[1].trim()]); } }
    const set = new Set(figures([parts[0], ...parts.slice(1).map((p) => p.replace(/^[^:]*: /, ''))].join(' ')));
    const near = new Set(figures([...(parts.length > 1 ? first : []), text].join(' ')));
    const i = rows.push({ text, parts, named, set, near, plain: squash([...(parts.length > 1 ? first : []), text].join(' ')) }) - 1;
    for (const f of near) at.get(f)?.push(i) ?? at.set(f, [i]);
    if (parts.length > 1) first = [];
  }
  return { cells, rows, at };
}

/** Compare some of the pages: the counts, and what was not found by kind. */
function check(files) {
  let both = 0, same = 0, whole = 0, turned = 0;
  const odd = new Map(), note = (kind, line) => { const o = odd.get(kind); if (o) o.n++; else odd.set(kind, { n: 1, line }); }, shape = (s) => s.replace(/\d[\d,.]*/g, '#').slice(0, 70);
  for (const file of files) {
    if (!existsSync(join(after, file))) { note('page gone', file); continue; }
    both++;
    const a = read(join(before, file)), b = read(join(after, file));
    const now = new Map(); for (const [ref, v] of b.cells) now.get(ref)?.push(v) ?? now.set(ref, [v]);
    for (const [ref, was] of a.cells) {
      if (!was) continue;
      const there = now.get(ref) ?? [], i = there.findIndex((v) => squash(v) === squash(was));
      if (i >= 0) { same++; there.splice(i, 1); } else note(`cell ${shape(was)}, now ${there.length ? shape(there[0]) : 'gone'}`, `${file} ${ref}: "${was}", now ${there.map((v) => `"${v}"`).join(' or ') || 'gone'}`);
    }
    for (const { text, parts, named, set } of a.rows) {
      if (named || parts.length < 2 || !set.size) continue;
      const has = (f) => b.at.get(f) ?? [], want = [...set], rarest = want.map(has).sort((x, y) => x.length - y.length)[0];
      if (rarest.some((i) => want.every((f) => b.rows[i].near.has(f)))) { whole++; continue; }
      const lost = parts.slice(1).filter((p) => { const names = [squash(p.match(/^([^:]*): /)?.[1] ?? parts[0]), squash(parts[0])]; return !figures(p.replace(/^[^:]*: /, '')).every((f) => has(f).some((i) => names.some((n) => b.rows[i].plain.includes(n)))); });
      if (!lost.length) turned++; else note(`row ${shape(text)}`, `${file}: ${lost[0].slice(0, 160)}`);
    }
  }
  return { both, same, whole, turned, odd };
}

if (!isMainThread) parentPort.postMessage(check(workerData));
else {
  // Every fifth page to each of five threads, so 7,000 pages take about a minute.
  const files = pages(under), odd = new Map(), THREADS = 5;
  let both = 0, same = 0, whole = 0, turned = 0;
  const parts = await Promise.all(Array.from({ length: THREADS }, (_, n) => new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: files.filter((_, i) => i % THREADS === n), argv: process.argv.slice(2) }).on('message', done).on('error', fail))));
  for (const part of parts) {
    both += part.both; same += part.same; whole += part.whole; turned += part.turned;
    for (const [kind, o] of part.odd) { const had = odd.get(kind); if (had) had.n += o.n; else odd.set(kind, o); }
  }
  const list = [...odd.entries()].sort((x, y) => y[1].n - x[1].n);
  console.log(`${both} of ${files.length} pages under ${under} are in both builds. ${same} named cells show the same value. ${whole} other rows have all their figures in one new row; ${turned} have each figure beside its column's or its row's name. ${list.reduce((n, [, o]) => n + o.n, 0)} to look at, of ${list.length} kinds.`);
  for (const [kind, o] of list.slice(0, show)) console.log(`${o.n} x ${kind}, such as ${o.line}`);
}
