// Reads the built drug pages in dist/ and checks what a browser would be given before any script runs.
// For every drug page: the number of rows matches line_items.csv; the filter box is hidden in the HTML until its
// script runs; no inline script or style; and no cell or sort value carries a claim count of 1 to 5.
// For the largest and the smallest page it also checks the row count by name, so a change that dropped rows is seen.
// Usage: node scripts/check-drug-pages.mjs [dist-folder]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCsv } from './dataset-shape.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const problems = [];
const fail = (where, message) => problems.push(`${where}: ${message}`);

const [header, ...csvRows] = readCsv(readFileSync(join(root, 'src', 'data', 'dataset', 'line_items.csv'), 'utf8'));
const col = (name) => header.indexOf(name);
const schedG = csvRows.filter((r) => r[col('schedule')] === 'G');
const expected = new Map(); // filing id -> number of detail rows
for (const r of schedG) if (r[col('row_kind')] === 'detail') expected.set(r[col('filing_id')], (expected.get(r[col('filing_id')]) ?? 0) + 1);
if (expected.size === 0) fail('line_items.csv', 'no Schedule G rows to check against');

const riDir = join(dist, 'scorecard', 'ri');
const pages = existsSync(riDir)
  ? readdirSync(riDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(riDir, d.name, 'drugs', 'index.html')))
      .map((d) => ({ slug: d.name, file: join(riDir, d.name, 'drugs', 'index.html') }))
  : [];
if (pages.length !== expected.size) fail('dist', `${pages.length} drug pages built, ${expected.size} filings have drug rows`);

/** The words of a piece of HTML, without its tags. */
const words = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** The rows of a table by its id: each row's name cell, and its other cells by heading with the value they sort by. */
const tableRows = (html, id) => {
  const body = new RegExp(`<tbody id="${id}-rows"[^>]*>([\\s\\S]*?)<\\/tbody>`).exec(html)?.[1];
  if (body === undefined) return null;
  return [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(([, inner]) => ({
    name: /<th\b[^>]*>([\s\S]*?)<\/th>/.exec(inner)?.[1] ?? '',
    cells: new Map([...inner.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)].map(([, attrs, cell]) => [/\bdata-label="([^"]*)"/.exec(attrs)?.[1] ?? '', { html: cell, text: words(cell), sort: /\bdata-k-v="([^"]*)"/.exec(attrs)?.[1] }])),
  }));
};
/** What the browser is given before any script runs: the filter box hidden, and no script or style written in the page. */
const checkPage = (where, html) => {
  const box = /<div\b[^>]*\bdata-k-filter\b[^>]*>/.exec(html);
  if (!box) fail(where, 'no filter box');
  else if (!/\shidden(?=[\s>=])/.test(box[0])) fail(where, 'the filter box is not hidden in the HTML');
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/^\s*type="application\/ld\+json"\s*$/.test(m[1])) continue; // data for search engines, read by check-dist.mjs; the browser does not run it
    if (!/\bsrc\s*=/.test(m[1]) || m[2].trim() !== '') fail(where, 'an inline <script>');
  }
  if (!/<script\b[^>]*\bsrc="[^"]*"/.test(html)) fail(where, 'no script file is loaded');
  if (/<style\b/i.test(html)) fail(where, 'an inline <style>');
  if (/<[a-z][^>]*\sstyle\s*=/i.test(html)) fail(where, 'a style attribute');
};
const LEFT_OUT = new Set(['fewer than 6', 'not shown', 'no count shown']);
/** The small-number rule for one claims cell: a count of 0 or 6 and more, or words with the one sort value they all share. */
const checkClaims = (where, { text, sort }) => {
  if (LEFT_OUT.has(text)) {
    if (sort !== undefined && sort !== '0.5') fail(where, `a "${text}" row sorts by "${sort}", expected 0.5`);
    return;
  }
  const digits = text.replace(/^at least /, '').replaceAll(',', '');
  if (!/^\d+$/.test(digits)) fail(where, `a claims cell that is not a count: "${text}"`);
  else if (Number(digits) >= 1 && Number(digits) <= 5) fail(where, `a claims cell of ${text} (a count of 1 to 5)`);
  if (sort !== undefined && sort !== digits) fail(where, `a claims cell of "${text}" sorts by "${sort}"`);
};

const bySize = [...expected.entries()].sort((a, b) => a[1] - b[1]);

// Names from the FDA directory, per filing: how many detail rows carry a code the directory lists.
const filedCode = (cell) => {
  const text = cell.trim();
  if (/^[0-9]{11}$/.test(text)) return text;
  if (/^[0-9]{5}-[0-9]{4}-[0-9]{2}$/.test(text)) return text.replaceAll('-', '');
  return null;
};
const namesPath = join(root, 'reference', 'fda-ndc', 'names.csv');
const listedCodes = new Set();
if (!existsSync(namesPath)) fail('reference/fda-ndc/names.csv', 'missing');
else {
  const [nameHead, ...nameLines] = readCsv(readFileSync(namesPath, 'utf8'));
  for (const l of nameLines) if (['package', 'product'].includes(l[nameHead.indexOf('match')])) listedCodes.add(l[nameHead.indexOf('ndc_11')]);
}
const listedRows = new Map(); // filing id -> detail rows whose code the directory lists
for (const r of schedG) {
  if (r[col('row_kind')] !== 'detail') continue;
  const code = filedCode(r[col('ndc_as_filed')]);
  if (code !== null && listedCodes.has(code)) listedRows.set(r[col('filing_id')], (listedRows.get(r[col('filing_id')]) ?? 0) + 1);
}
let fdaRowsShown = 0;
const named = new Map(); // filing id -> rows seen

for (const { slug, file } of pages) {
  const where = `/scorecard/ri/${slug}/drugs/`;
  const html = readFileSync(file, 'utf8');
  const filingId = `ri-2025-${slug}`;
  const want = expected.get(filingId);
  if (want === undefined) {
    fail(where, `no Schedule G rows for ${filingId} in line_items.csv`);
    continue;
  }

  checkPage(where, html);
  const rows = tableRows(html, 'table-drugs');
  if (rows === null) {
    fail(where, 'no table of drug rows');
    continue;
  }
  named.set(filingId, rows.length);
  if (rows.length !== want) fail(where, `${rows.length} rows in the page, ${want} in the data`);

  // Every row whose code the FDA directory lists says so once, and no other row does.
  const fdaLines = rows.filter((r) => !['None', undefined].includes(r.cells.get('Listed by the FDA as')?.text)).length;
  fdaRowsShown += fdaLines;
  if (fdaLines !== (listedRows.get(filingId) ?? 0)) fail(where, `${fdaLines} rows carry a name from the FDA directory, the names file gives ${listedRows.get(filingId) ?? 0}`);
  if (fdaLines > 0 && !html.includes('is not part of the filing')) fail(where, 'rows carry a name from the FDA directory, and the page does not say whose name it is');

  // The small-number rule, cell by cell.
  for (const r of rows) {
    const claims = r.cells.get('Claims');
    if (claims?.sort === undefined) fail(where, `a row without a claims cell to sort by: "${words(r.name)}"`);
    else checkClaims(where, claims);
  }
  const fewer = rows.filter((r) => r.cells.get('Claims')?.text === 'fewer than 6').length;
  const wantFewer = schedG.filter((r) => r[col('filing_id')] === filingId && r[col('claims_withheld')] === 'fewer_than_6').length;
  if (fewer !== wantFewer) fail(where, `${fewer} rows say "fewer than 6", the data has ${wantFewer}`);

  // The rows that close the schedule print no small count either.
  const closing = tableRows(html, 'table-closing') ?? [];
  const wantClosing = schedG.filter((r) => r[col('filing_id')] === filingId && r[col('row_kind')] !== 'detail').length;
  if (closing.length !== wantClosing) fail(where, `${closing.length} closing rows in the page, ${wantClosing} in the data`);
  for (const r of closing) checkClaims(where, r.cells.get('Claims') ?? { text: '' });

  // A filer's own drug lists, where the page draws them: the same rule, cell by cell.
  for (const [, list] of html.matchAll(/<tbody id="table-list-([a-z]+)-rows"/g)) {
    for (const r of tableRows(html, `table-list-${list}`) ?? []) checkClaims(`${where} (${list} list)`, r.cells.get('Claims') ?? { text: '' });
  }
}

// The largest and the smallest page, by name.
if (bySize.length > 0) {
  for (const [label, [filingId, want]] of [['smallest', bySize[0]], ['largest', bySize[bySize.length - 1]]]) {
    const seen = named.get(filingId);
    if (seen !== want) fail(`${label} page (${filingId})`, `${seen ?? 'no'} rows built, ${want} expected`);
  }
}

// The page of all filers' rows, and its download.
const allPage = join(riDir, 'drugs', 'index.html');
const detailTotal = [...expected.values()].reduce((sum, v) => sum + v, 0);
let allGroups = 0;
let fdaNote = '';
if (!existsSync(allPage)) fail('/scorecard/ri/drugs/', 'the page of all drug rows is not built');
else {
  const where = '/scorecard/ri/drugs/';
  const html = readFileSync(allPage, 'utf8');
  checkPage(where, html);
  const rows = tableRows(html, 'table-drugs') ?? [];
  allGroups = rows.length;
  // Every row as filed is on the page once: alone in its drug's row, or in the list behind "N filers".
  const filedRows = rows.map((r) => [...(r.cells.get('Filed by')?.html ?? '').matchAll(/<div role="listitem">([\s\S]*?)<\/div>/g)].map((m) => words(m[1])));
  const onPage = filedRows.reduce((sum, list) => sum + Math.max(1, list.length), 0);
  if (onPage !== detailTotal) fail(where, `${onPage} rows as filed on the page, ${detailTotal} in the data`);

  let fewer = 0;
  rows.forEach((r, i) => {
    const claims = r.cells.get('Claims');
    if (claims?.sort === undefined) fail(where, `a row without a claims cell to sort by: "${words(r.name)}"`);
    else checkClaims(where, claims);
    if (filedRows[i].length === 0 && claims?.text === 'fewer than 6') fewer++;
    for (const text of filedRows[i]) {
      const filed = / · claims: (.+)$/.exec(text)?.[1] ?? '';
      checkClaims(where, { text: filed });
      if (filed === 'fewer than 6') fewer++;
    }
  });
  const wantFewer = schedG.filter((r) => r[col('row_kind')] === 'detail' && r[col('claims_withheld')] === 'fewer_than_6').length;
  if (fewer !== wantFewer) fail(where, `${fewer} rows say "fewer than 6", the data has ${wantFewer}`);

  // Names from the FDA directory: every code filed as one 11-digit NDC shows its listed name or says it has none.
  const namesFile = join(root, 'reference', 'fda-ndc', 'names.csv');
  if (!existsSync(namesFile)) fail(where, 'reference/fda-ndc/names.csv is missing');
  else {
    const [nameHead, ...nameLines] = readCsv(readFileSync(namesFile, 'utf8'));
    const matchOf = new Map(nameLines.map((l) => [l[nameHead.indexOf('ndc_11')], l[nameHead.indexOf('match')]]));
    const labelerOf = new Map(nameLines.map((l) => [l[nameHead.indexOf('ndc_11')], l[nameHead.indexOf('labeler_name')]]));
    const rowOf = new Map(rows.map((r) => [/\bid="ndc-(\d{11})"/.exec(r.name)?.[1], words(r.name).toLowerCase()]));
    const filedCodes = new Set();
    for (const r of schedG) {
      if (r[col('row_kind')] !== 'detail') continue;
      const cell = r[col('ndc_as_filed')].trim();
      if (/^[0-9]{11}$/.test(cell)) filedCodes.add(cell);
      else if (/^[0-9]{5}-[0-9]{4}-[0-9]{2}$/.test(cell)) filedCodes.add(cell.replaceAll('-', ''));
    }
    let listed = 0;
    let shown = 0;
    for (const code of filedCodes) {
      const match = matchOf.get(code);
      if (match === undefined) fail(where, `drug code ${code} was never looked up in the FDA directory`);
      else if (match === 'package' || match === 'product') {
        listed++;
        // The firm's first word, in the row the code has: the listing is beside its own code.
        const firm = /[a-z0-9]+/.exec(labelerOf.get(code).toLowerCase())?.[0];
        if (firm !== undefined && rowOf.get(code)?.includes(firm)) shown++;
      }
    }
    const notListed = (html.match(/The FDA directory does not list this code/g) ?? []).length;
    if (shown !== listed) fail(where, `${shown} drugs show a name from the FDA directory, the names file lists ${listed}`);
    if (notListed !== filedCodes.size - listed) fail(where, `${notListed} drugs say the FDA directory does not list the code, expected ${filedCodes.size - listed}`);
    fdaNote = ` ${listed} of ${filedCodes.size} drug codes carry a name from the FDA directory.`;
  }

  const csvFiles = existsSync(join(dist, 'data')) ? readdirSync(join(dist, 'data')).filter((f) => /^drug-rows-ri-\d{4}\.csv$/.test(f)) : [];
  if (csvFiles.length !== 1) fail('/data/', `${csvFiles.length} drug-rows-ri files, expected 1`);
  else {
    const name = csvFiles[0];
    if (!html.includes(`href="/data/${name}"`)) fail(where, `no link to /data/${name}`);
    const [head, ...lines] = readCsv(readFileSync(join(dist, 'data', name), 'utf8'));
    const at = (n) => head.indexOf(n);
    if (lines.length !== detailTotal) fail(`/data/${name}`, `${lines.length} lines, ${detailTotal} rows in the data`);
    for (const line of lines) {
      const claims = line[at('claims')];
      const asFiled = line[at('claims_as_filed')].replaceAll(',', '');
      const withheld = line[at('claims_withheld')];
      if (withheld === '') {
        if (!/^(0|[6-9]|[1-9]\d+)$/.test(claims) || claims !== asFiled) fail(`/data/${name}`, `a claims field of "${claims}" (as filed "${asFiled}")`);
      } else if (claims !== '' || asFiled !== '') fail(`/data/${name}`, `a count beside claims_withheld "${withheld}"`);
    }
  }
}

if (problems.length > 0) {
  for (const p of problems.slice(0, 40)) console.error(`check-drug-pages: ${p}`);
  console.error(`check-drug-pages: FAILED with ${problems.length} problem(s).`);
  process.exit(1);
}
const lo = bySize[0];
const hi = bySize[bySize.length - 1];
console.log(`check-drug-pages: ${pages.length} drug pages; smallest ${lo[1]} rows, largest ${hi[1]} rows; filter box hidden, no inline script or style, no claim count of 1 to 5; ${fdaRowsShown} rows carry a name from the FDA directory. The page of all filers: ${allGroups} drugs, ${detailTotal} rows on the page and in its download.${fdaNote} All checks pass.`);
