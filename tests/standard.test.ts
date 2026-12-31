// The text rules of the design standard (scripts/standard/rules.mjs), each held to an example, and the
// type map held to the templates on disk.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { claimsTableProblems, dataDatesOf, declarationsOf, docPieces, docProblems, dollarsWithLongDecimals, dropDocs, dropLegacy, dropQuotes, flat, isWidePage, pageProblems, quotedWords, repeatedPhrases, repeatedSentences, siblingProblems, tokenProblems, typeMap, typeTable, PAGE_TYPES as RULE_TYPES } from '../scripts/standard/rules.mjs';
import { PAGE_TYPES } from '../src/lib/kit';
import { TEMPLATE_TYPES, TYPE_WORDS } from '../src/lib/kit-types';

const templates = Object.keys(import.meta.glob('../src/pages/**/*.astro'))
  .map((p) => p.replace('../src/pages/', '').replace(/\.astro$/, ''))
  .filter((p) => !/(^|\/)_/.test(p));
const read = (path: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), path), 'utf8');
const sources: Record<string, string> = Object.fromEntries(['../STANDARD.md', '../src/lib/kit-types.ts', '../src/styles/kit.css'].map((p) => [p, read(p)]));

const page = (inner: string, type = 'hub'): string =>
  `<main><div data-k-type="${type}"><header data-k-part="head"><h1>T</h1><p class="k-answer" data-k-answer>What the page found.</p></header>${inner}</div></main>`;

describe('the page types', () => {
  it('are the same in the kit and in the checks', () => {
    expect([...RULE_TYPES].sort()).toEqual([...PAGE_TYPES].sort());
    expect(Object.keys(TYPE_WORDS).sort()).toEqual([...PAGE_TYPES].sort());
  });
  it('are given for every template, and for nothing else', () => {
    expect(Object.keys(TEMPLATE_TYPES).sort()).toEqual([...templates].sort());
  });
  it('are read the same from the source and from STANDARD.md', () => {
    expect(typeMap(sources['../src/lib/kit-types.ts']!)).toEqual(TEMPLATE_TYPES);
    expect(typeTable(sources['../STANDARD.md']!)).toEqual(TEMPLATE_TYPES);
  });
});

describe('tokens only', () => {
  it('the kit stylesheet passes', () => {
    expect(declarationsOf(sources['../src/styles/kit.css']!).length).toBeGreaterThan(300);
    expect(tokenProblems(sources['../src/styles/kit.css']!, 'kit.css')).toEqual([]);
  });
  it('refuses a raw spacing, a raw radius and a raw colour', () => {
    const css = '.a { padding: 12px var(--s2); }\n.b { border-radius: 9px; }\n@media (max-width: 600px) { .c { color: #fff; gap: 0.5rem } }\n.d { margin: 0 auto; padding: 0; border-radius: var(--r-sm); color: var(--ink); width: 12rem; border: 1px solid var(--line) }';
    const found = tokenProblems(css, 'x.css');
    expect(found).toHaveLength(4);
    expect(found[0]).toContain('12px');
    expect(found[1]).toContain('corner radius');
    expect(found.join('\n')).toContain('#fff');
    expect(found.join('\n')).toContain('0.5rem');
  });
});

describe('dollar figures', () => {
  it('pass as filed: whole dollars, one decimal or two, with or without a unit', () => {
    expect(dollarsWithLongDecimals('It is $1,234 or $213, and $14,012,475 in all.')).toEqual([]);
    expect(dollarsWithLongDecimals('It is $1,234.5, then $1,234.56, up from $173.50 and $28,553,467.00.')).toEqual([]);
    expect(dollarsWithLongDecimals('It is $409.9M, of $4.2 million and $3 billion, or $5.40B.')).toEqual([]);
  });
  it('fail with more than two decimals', () => {
    expect(dollarsWithLongDecimals('It is $9,764.98509282327 or $12.345.')).toEqual(['$9,764.98509282327', '$12.345']);
    expect(dollarsWithLongDecimals('It is $213 or $9,764.98509 or $1,200.5.')).toEqual(['$9,764.98509']);
    expect(dollarsWithLongDecimals('The factor is $33.4009, or $33.4009 million.')).toEqual(['$33.4009', '$33.4009']);
  });
  it('are not misread at the end of a sentence or beside other numbers', () => {
    expect(dollarsWithLongDecimals('It cost $1,234.56. In all, 9.87654 percent of 1,234.5678 units, and $12.34.')).toEqual([]);
  });
  it('are a page problem only with a long decimal tail', () => {
    const page = (body: string): string =>
      `<html><body data-k-type="story"><main><header data-k-part="head"><p data-k-answer>What the page found.</p></header>${body}</main></body></html>`;
    expect(pageProblems(page('<p>The state reported $1,234, then $1,234.5 and $1,234.56.</p>')).join(' | ')).not.toContain('dollar figures');
    expect(pageProblems(page('<p>The state reported $9,764.98509282327 in one cell and $9,764.98509282327 in the next.</p>')).join(' | ')).toContain('dollar figures with more than two decimals: $9,764.98509282327');
  });
});

describe('a sentence said twice', () => {
  it('is found in running text', () => {
    expect(repeatedSentences('<p>Every figure links to its source record. More.</p><h2>Other</h2><p>Every figure links to its source record.</p>')).toEqual(['Every figure links to its source record.']);
  });
  it('is not a row of a list, a table cell, a short label or a source line', () => {
    const html = '<ul><li><p>One state report with totals only today.</p></li><li><p>One state report with totals only today.</p></li></ul><p>First year listed.</p><p>First year listed.</p><p>Source: the rate file of 1 December 2026.</p><p>Source: the rate file of 1 December 2026.</p>';
    expect(repeatedSentences(html)).toEqual([]);
  });
  it('lists words a page uses in more than one place, for the reviewer of Q4', () => {
    const html = '<main><p>Tools for the reports and schedules a clinic keeps.</p><h2>Other</h2><p>The tools work on the reports and schedules a clinic keeps, in the browser.</p><p>Source: the reports and schedules a clinic keeps.</p></main>';
    expect(repeatedPhrases(html)).toEqual(['the reports and schedules a']);
    expect(repeatedPhrases('<main><p>One thing said here.</p><p>Another thing said there.</p></main>')).toEqual([]);
    // The rows of a list of figures that differ are records, like the rows of a table.
    const row = '<li><h3>The rows added together beside the total row of it</h3></li>';
    expect(repeatedPhrases(`<main><ol class="k-diffs">${row}${row.replace('The', 'All the')}${row.replace('The', 'So the')}</ol></main>`, 5, 3)).toEqual([]);
  });
  it('reads a list of documents as one place: its entries are records', () => {
    const entry = (n: number) => `<li><article class="k-entry"><h3>2026-${n}</h3><p class="k-entry-ours">Asks for comment on the plan to collect claim data from every site, part ${n}.</p><dl><div><dt>Agency</dt><dd>Centers for Medicare and Medicaid Services of the department</dd></div></dl></article></li>`;
    const list = `<ol class="k-entries" id="docs" aria-label="Documents">${entry(1)}${entry(2)}${entry(3)}${entry(4)}</ol>`;
    expect(repeatedPhrases(`<main>${list}</main>`, 5, 3)).toEqual([]);
    expect(repeatedPhrases(`<main>${list}</main>`)).toEqual([]);
    // Words the list shares with the rest of the page still count: the list is one place, not none.
    const said = '<p>The plan to collect claim data from every site is open.</p>';
    expect(repeatedPhrases(`<main>${said}${list}</main>`, 5, 3)).toEqual([]);
    expect(repeatedPhrases(`<main>${said}<h2>Next</h2><p>Read the plan to collect claim data from every site first.</p>${list}</main>`, 5, 3)).toEqual(['the plan to collect claim']);
    // Two lists are two places, and only a list of documents is read this way.
    expect(repeatedPhrases(`<main>${said}${list}${list.replace('id="docs"', 'id="more"')}</main>`, 5, 3).length).toBeGreaterThan(0);
    expect(repeatedPhrases(`<main>${list.replace('class="k-entries"', 'class="other"')}</main>`, 5, 3).length).toBeGreaterThan(0);
  });
  it('reads a state’s answers as one place, as it reads a list of documents', () => {
    const answer = (thing: string) => `<li><p>The documents on this page do not say how the ${thing} is set.</p></li>`;
    const list = `<ol class="k-answers">${answer('rate')}${answer('visit')}${answer('update')}</ol>`;
    expect(repeatedPhrases(`<main>${list}</main>`, 5, 3)).toEqual([]);
    expect(repeatedPhrases(`<main>${list.replace('class="k-answers"', 'class="other"')}</main>`, 5, 3).length).toBeGreaterThan(0);
  });
  it('leaves out the lines of a state map, one for each state', () => {
    const line = (name: string) => `<p class="k-map-card c-xx" aria-hidden="true"><b>${name}</b> Has a reporting law and is not in the scorecard yet.</p>`;
    expect(repeatedPhrases(`<main><div class="k-map">${line('Ohio')}${line('Utah')}${line('Iowa')}</div></main>`, 5, 3)).toEqual([]);
    expect(repeatedSentences(`<main><div class="k-map">${line('Ohio')}${line('Utah')}</div></main>`)).toEqual([]);
  });
  it('leaves out the words that name a link for a screen reader only', () => {
    const link = (label: string) => `<p><a href="/x/">${label}<span class="visually-hidden">, Ohio 340B laws, 17 December 2026</span></a></p>`;
    expect(repeatedPhrases(`<main>${link('The act')}${link('The note')}${link('The code')}</main>`, 5, 3)).toEqual([]);
  });
  it('skips parts not yet on the kit', () => {
    expect(dropLegacy('<p>a</p><div data-k-legacy="map"><div><p>x</p></div></div><p>b</p>')).toBe('<p>a</p><p>b</p>');
  });
});

describe('a built kit page', () => {
  it('passes with its head', () => {
    expect(pageProblems(page('<p>Body.</p>'))).toEqual([]);
  });
  it('fails without an answer, with a bare table, a typed style or a report without findings', () => {
    expect(pageProblems(page('').replace('What the page found.', '')).join(' ')).toContain('does not give the page’s answer');
    expect(pageProblems(page('<details class="k-fold" id="x"><summary><h2>X</h2></summary><figure data-k-part="evidence"></figure></details>')).join(' ')).toContain('in a row that opens');
    expect(pageProblems(page('<table><tr><td>1</td></tr></table>')).join(' ')).toContain('not drawn by KTable');
    // A run of tables may share one source line, which has to be on the page.
    const run = '<figure data-k-part="table" data-k-shares="s"><table><tr><td>1</td></tr></table></figure>'.repeat(2);
    expect(pageProblems(page(`${run}<p id="s" data-k-source>Source: a file.</p>`))).toEqual([]);
    expect(pageProblems(page(run)).join(' ')).toContain('names the source line "s", which is not on the page');
    expect(pageProblems(page(`${run}<p id="other" data-k-source>Source: a file.</p>`)).join(' ')).toContain('names the source line "s"');
    expect(pageProblems(page(`${run}<figure data-k-part="table"><table><tr><td>1</td></tr></table></figure><p id="s" data-k-source>Source: a file.</p>`)).join(' ')).toContain('a table has no source line');
    expect(pageProblems(page('<p style="margin:3px">x</p>')).join(' ')).toContain('style of their own');
    expect(pageProblems(page('', 'report')).join(' ')).toContain('opens on its evidence');
    expect(pageProblems(page('', 'poster')).join(' ')).toContain('is not a page type');
  });
  it('fails a picture without alt text, a crowded row of actions and tags without a legend', () => {
    expect(pageProblems(page('<img src="/a.jpg" alt="">')).join(' ')).toContain('no alt text');
    expect(pageProblems(page('<img src="/a.jpg" alt="Portrait of the founder." width="4" height="5">'))).toEqual([]);
    const btn = (ghost = false) => `<a class="btn${ghost ? ' ghost' : ''}" href="/x/">Go</a>`;
    expect(pageProblems(page(`<p class="k-actions" data-k-part="actions">${btn()}${btn(true)}</p>`))).toEqual([]);
    expect(pageProblems(page(`<p class="k-actions" data-k-part="actions">${btn()}${btn()}</p>`)).join(' ')).toContain('more than one main button');
    expect(pageProblems(page(`<p class="k-actions" data-k-part="actions">${btn()}${btn(true)}${btn(true)}${btn(true)}</p>`)).join(' ')).toContain('holds 4 buttons');
    const tag = (words: string) => `<span class="k-tag" data-k-tag>${words}</span>`;
    expect(pageProblems(page(`<p>${tag('Draft')}</p><p>${tag('Draft')} ${tag('Calculated by ClinX')}</p>`))).toEqual([]);
    expect(pageProblems(page(`<p>${tag('Draft')} ${tag('Firm')}</p>`)).join(' ')).toContain('no legend');
    expect(pageProblems(page(`<p>${tag('Draft')} ${tag('Firm')}</p><span class="k-tag-key" data-k-part="tag-key">${tag('Draft')} not final</span>`))).toEqual([]);
  });
  it('fails a finding with no source link', () => {
    const findings = '<section data-k-part="findings"><ul><li class="k-finding"><p><a href="/a/">6</a></p></li><li class="k-finding"><p>7</p></li></ul></section>';
    expect(pageProblems(page(findings))).toEqual(['finding 2 has no link to its source']);
  });
});

describe('the same words in three places (Q4, repetition)', () => {
  const said = (n: number) => '<main>' + Array.from({ length: n }, (_, i) => `<p>Part ${'abcdefgh'[i]}: the file you choose stays on your computer always.</p>`).join('') + '</main>';
  it('is allowed twice and is a fault the third time', () => {
    expect(repeatedPhrases(said(2), 5, 3)).toEqual([]);
    expect(repeatedPhrases(said(3), 5, 3).length).toBeGreaterThan(0);
  });
  it('does not count the words of a quotation', () => {
    const quote = '<blockquote>the base payment rate reflects a market basket update</blockquote>';
    expect(repeatedPhrases(`<main>${quote}${quote}${quote}</main>`, 5, 3)).toEqual([]);
  });
  it('does not count an official title marked as quoted, and still counts an unmarked line', () => {
    // The same title on three bills, each with its own number, as a legislature writes them.
    const title = (mark: string, n: number) => `<p class="k-event-title"${mark}>An Act to protect the providers of the drug discount program (H ${n})</p>`;
    const three = (mark: string) => `<main>${[1, 2, 3].map((n) => title(mark, n)).join('')}</main>`;
    expect(repeatedPhrases(three(' data-k-quoted'), 5, 3)).toEqual([]);
    expect(repeatedPhrases(three(''), 5, 3).length).toBeGreaterThan(0);
  });
  it('reads the mark as a whole attribute name, on the paragraph that carries it', () => {
    const line = (open: string, n: number) => `${open}An Act to protect the providers of the drug discount program (H ${n})</p>`;
    const three = (open: string) => `<main>${[1, 2, 3].map((n) => line(open, n)).join('')}</main>`;
    expect(repeatedPhrases(three('<p class="t" id="a" data-k-quoted>'), 5, 3)).toEqual([]);
    // A longer attribute name, a class of that name and a mention in the text are not the mark.
    expect(repeatedPhrases(three('<p data-k-quoted-no>'), 5, 3).length).toBeGreaterThan(0);
    expect(repeatedPhrases(three('<p class="x data-k-quoted">'), 5, 3).length).toBeGreaterThan(0);
    expect(repeatedPhrases(three('<p>data-k-quoted: '), 5, 3).length).toBeGreaterThan(0);
    // A marked paragraph does not take the next paragraph with it.
    const after = (n: number) => `<p data-k-quoted>A title</p><p>The file you choose stays on your computer always (${n}).</p>`;
    expect(repeatedPhrases(`<main>${after(1)}${after(2)}${after(3)}</main>`, 5, 3).length).toBeGreaterThan(0);
  });
  it('does not count a span marked as a legislature\'s own words, and still counts an unmarked one', () => {
    // Three bills whose newest step begins alike, as rows of links.
    const row = (mark: string, n: number) => `<li><a href="/b/${n}"><strong>H.R. ${n}</strong><span${mark}>Referred to the Committee on Energy and Commerce, and in addition to ${n} others.</span></a></li>`;
    const three = (mark: string) => `<main><ul>${[1, 2, 3].map((n) => row(mark, n)).join('')}</ul></main>`;
    expect(repeatedPhrases(three(' data-k-quoted'), 5, 3)).toEqual([]);
    expect(repeatedPhrases(three(' data-k-quoted=""'), 5, 3)).toEqual([]);
    expect(repeatedPhrases(three(''), 5, 3).length).toBeGreaterThan(0);
    expect(repeatedPhrases(three(' data-k-quoted-no'), 5, 3).length).toBeGreaterThan(0);
    // A marked span ends at its own end: the words after it still count.
    const after = (n: number) => `<p><span data-k-quoted>Read twice.</span> The file you choose stays on your computer always (${n}).</p>`;
    expect(repeatedPhrases(`<main>${after(1)}${after(2)}${after(3)}</main>`, 5, 3).length).toBeGreaterThan(0);
  });
  it('does not count a label many rows share, a table or the side panel', () => {
    const label = '<li>One state report with totals only</li>';
    const html = `<main><ul>${label}${label}${label}${label}</ul><table><tr><td>the rule of the year two thousand</td></tr><tr><td>the rule of the year two thousand</td></tr><tr><td>the rule of the year two thousand</td></tr></table></main>`;
    expect(repeatedPhrases(html, 5, 3)).toEqual([]);
  });
});

describe('pages of one section agree on the side panel (S3, D3)', () => {
  it('fails a page without the panel when a sibling has it, hubs aside', () => {
    const pages = [
      { url: '/preview/standard/', type: 'hub', side: false },
      { url: '/preview/standard/report/', type: 'report', side: true },
      { url: '/preview/standard/tool/', type: 'tool', side: false },
      { url: '/', type: 'hub', side: false },
    ];
    const found = siblingProblems(pages);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('/preview/standard/tool/');
  });
  it('a working tool page is wide and carries no side panel, whatever its section does', () => {
    const pages = [
      { url: '/writing/a/', type: 'story', side: true },
      { url: '/writing/a/demo/', type: 'tool', side: false, wide: true },
    ];
    expect(siblingProblems(pages)).toEqual([]);
    expect(isWidePage('<div class="wrap k-page k-type-tool is-wide" data-k-type="tool">')).toBe(true);
    expect(isWidePage('<div class="wrap k-page k-type-tool" data-k-type="tool">')).toBe(false);
  });
});

describe('the claims table (Q4, accuracy)', () => {
  const html = '<main><section data-k-part="findings"><ul><li class="k-finding"><p class="k-fig">6</p><p class="k-fig-say">States in the scorecard.</p></li></ul></section><p>The rate is $213.12 for 2027.</p></main>';
  const row = (text: string, id = 'C1') => ({ id, page: '/x/', text, source: 'rate.csv', check: 'last row' });
  it('passes when every row is on the page and every finding has a row', () => {
    expect(claimsTableProblems({ claims: [row('States in the scorecard.'), row('The rate is $207.72 for 2026.', 'C2')] }, [{ url: '/x/', html }])).toEqual([]);
  });
  it('compares with digits blanked, so a refreshed figure still matches', () => {
    expect(flat('$213.12 for 2027')).toBe(flat('$207.72 for 2026'));
  });
  it('fails a row that is not on the page, a finding without a row, and a row without a source', () => {
    const found = claimsTableProblems({ claims: [{ ...row('The rate fell.'), source: '' }] }, [{ url: '/x/', html }]).join(' | ');
    expect(found).toContain('does not say "The rate fell."');
    expect(found).toContain('has no row in the claims table');
    expect(found).toContain('"source" is missing');
  });
});

describe('the claims table: a date the data sets (dataDates)', () => {
  const page = (body: string) => ({ url: '/x/', html: `<main>${body}</main>` });
  const row = (text: string, dataDates: unknown, id = 'C1') => ({ id, page: '/x/', text, source: 'src/data/bills/340b-bills.json', check: 'retrieved', dataDates });
  const dates = dataDatesOf({ bills: '2026-12-10', calendar: '2026-12-10' });
  const asOf = (text = 'Data as of 4 December 2026') => ({ claims: [row(text, [{ says: '4 December 2026', is: 'bills.retrieved' }])] });

  it('reads the named dates from the tables, the year end as the last day of the twelfth month', () => {
    expect(dates).toEqual({ 'bills.retrieved': '2026-12-10', 'calendar.retrieved': '2026-12-10', 'calendar.yearEnd': '2027-11-30' });
    expect(dataDatesOf({ bills: undefined, calendar: '2027-01-05' })).toEqual({ 'calendar.retrieved': '2027-01-05', 'calendar.yearEnd': '2027-12-31' });
    expect(dataDatesOf({ bills: '10 Dec', calendar: null })).toEqual({});
  });
  it('the old row breaks when the day gains a digit (the failure it fixes)', () => {
    const { dataDates, ...plain } = asOf().claims[0]!;
    expect(dataDates).toBeDefined();
    expect(claimsTableProblems({ claims: [plain] }, [page('<p>Data as of 10 December 2026</p>')]).join(' | ')).toContain('does not say "Data as of 4 December 2026"');
  });
  it('passes a marked date that is the date in the data, one digit or two, in either form', () => {
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 10 December 2026</p>')], dates)).toEqual([]);
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 1 January 2027</p>')], dataDatesOf({ bills: '2027-01-01', calendar: '2027-01-01' }))).toEqual([]);
    const span = { claims: [row('from 4 December 2026 to 30 November 2027, as listed.', [{ says: '4 December 2026', is: 'calendar.retrieved' }, { says: '30 November 2027', is: 'calendar.yearEnd' }])] };
    expect(claimsTableProblems(span, [page('<p>Each day, from 10 December 2026 to 30 November 2027, as listed.</p>')], dates)).toEqual([]);
    const short = { claims: [row('None on the calendar from 4 December', [{ says: '4 December', is: 'calendar.retrieved' }])] };
    expect(claimsTableProblems(short, [page('<p>None on the calendar from 10 December</p>')], dates)).toEqual([]);
  });
  it('blocks a marked date that is not the date in the data, even with the same number of digits', () => {
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 11 December 2026</p>')], dates).join(' | ')).toContain('does not say "Data as of 10 December 2026"');
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 10 November 2026</p>')], dates)).toHaveLength(1);
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 10 December 2025</p>')], dates)).toHaveLength(1);
  });
  it('still blocks a change of wording or of a figure around the marked date', () => {
    expect(claimsTableProblems(asOf(), [page('<p>Data from 10 December 2026</p>')], dates)).toHaveLength(1);
    const counted = { claims: [row('Filed, 64 against 141, to 3 December 2026.', [{ says: '3 December 2026', is: 'bills.retrieved' }])] };
    expect(claimsTableProblems(counted, [page('<p>Filed, 64 against 141, to 10 December 2026.</p>')], dates)).toEqual([]);
    expect(claimsTableProblems(counted, [page('<p>Filed, 164 against 141, to 10 December 2026.</p>')], dates)).toHaveLength(1);
    expect(claimsTableProblems(counted, [page('<p>Filed, 64 against 141 bills, to 10 December 2026.</p>')], dates)).toHaveLength(1);
  });
  it('refuses a mark that is malformed, unknown, unread, absent from the text or marked twice', () => {
    const one = (dataDates: unknown, text = 'Data as of 4 December 2026') => claimsTableProblems({ claims: [row(text, dataDates)] }, [page('<p>Data as of 10 December 2026</p>')], dates).join(' | ');
    expect(one([])).toContain('"dataDates" is a list');
    expect(one([{ says: 'December 4, 2026', is: 'bills.retrieved' }])).toContain('is a day written as');
    expect(one([{ says: '4 December 2026', is: 'notices.retrieved' }])).toContain('which is not a data date');
    expect(claimsTableProblems(asOf(), [page('<p>Data as of 10 December 2026</p>')], {}).join(' | ')).toContain('could not be read');
    expect(one([{ says: '5 December 2026', is: 'bills.retrieved' }])).toContain('not in the text exactly once');
    expect(one([{ says: '4 December 2026', is: 'bills.retrieved' }, { says: '4 December 2026', is: 'calendar.retrieved' }])).toContain('marked twice');
  });
  it('reads a finding that carries the date as the data gives it', () => {
    const html = '<main><section data-k-part="findings"><ul><li class="k-finding"><p class="k-fig">2</p><p class="k-fig-say">Steps in the month to 10 December 2026.</p></li></ul></section></main>';
    const t = { claims: [row('Steps in the month to 4 December 2026.', [{ says: '4 December 2026', is: 'bills.retrieved' }])] };
    expect(claimsTableProblems(t, [{ url: '/x/', html }], dates)).toEqual([]);
  });
});

describe('the claims table: words made from the daily tables (live)', () => {
  const page = { url: '/x/', html: '<main><p>One bill became law.</p></main>' };
  const row = (live?: boolean) => ({ id: 'C1', page: '/x/', text: 'Two bills became law.', source: 'src/data/bills/340b-bills.json', check: 'stage', live });
  const check = (claims: object[], pages = [page]) => {
    const moved: string[] = [];
    return { problems: claimsTableProblems({ claims }, pages, {}, moved), moved };
  };
  const said = 'claim C1: /x/ does not say "Two bills became law."; the page or the table changed';

  it('prints a live row that moved, and does not fail', () => {
    expect(check([row(true)])).toEqual({ problems: [], moved: [said] });
  });
  it('fails any other row that moved', () => {
    expect(check([row()])).toEqual({ problems: [said], moved: [] });
  });
  it('prints a finding with no row only where a live row of the same page moved', () => {
    const finding = '<section data-k-part="findings"><p class="k-fig-say">One bill became law.</p></section>';
    const other = { ...row(true), id: 'C2', text: 'Listed.' };
    const withFinding = { url: '/x/', html: `<main>${finding}<p>Listed.</p></main>` };
    const noRow = '/x/: the finding "One bill became law." has no row in the claims table';
    expect(check([row(true), other], [withFinding])).toEqual({ problems: [], moved: [said, noRow] });
    expect(check([other], [withFinding])).toEqual({ problems: [noRow], moved: [] });
  });
});

describe('an outside document on a page (KDoc)', () => {
  const file = '# Methods\n\nThe program paid **$812.9M** in 2024, as the report prints it.\n\n| Value | Meaning |\n|---|---|\n| `both` | The two reads agree |\n';
  const read = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? file : null);
  const doc = (inside: string, path = 'src/data/dataset/METHODS.md'): string => `<div class="k-prose k-doc" data-k-part="doc" data-k-doc="${path}">${inside}</div>`;
  const words = '<p>The program paid <strong>$812.9M</strong> in 2024, as the report prints it.</p>';
  const table = '<figure data-k-part="table"><div><table><caption>Methods: a table</caption><tr><th>Value</th><th>Meaning</th></tr><tr><th><code>both</code></th><td>The two reads agree</td></tr></table></div><p data-k-note data-k-source>Source: <a href="/x">METHODS.md</a>.</p></figure>';
  const page = (body: string): string =>
    `<html><body data-k-type="story"><main><header data-k-part="head"><p data-k-answer>What the page found.</p></header>${body}</main></body></html>`;

  it('drops the part and nothing around it', () => {
    expect(dropDocs(`<p>a</p>${doc('<div><p>x</p></div>')}<p>b</p>`)).toBe('<p>a</p><p>b</p>');
  });
  it('lets a figure stand as the document printed it, and only inside the part', () => {
    const tail = '<p>The factor is <strong>$33.4009</strong>, as the notice prints it.</p>';
    expect(pageProblems(page(doc(tail))).join(' | ')).not.toContain('more than two decimals');
    expect(pageProblems(page(`${doc(tail)}<p>The page adds $32.6286 of its own.</p>`)).join(' | ')).toContain('dollar figures with more than two decimals: $32.6286');
    expect(pageProblems(page(`${doc(words)}<p>The page adds $812.9M of its own.</p>`)).join(' | ')).not.toContain('dollar figures');
  });
  it('does not count the document\u2019s repeated words, and still counts the page\u2019s own', () => {
    const said = '<p>The reader was given only the page images of that filing.</p>';
    expect(pageProblems(page(doc(said + said + said))).join(' | ')).not.toMatch(/same sentence|same words/);
    expect(pageProblems(page(said + said + said)).join(' | ')).toMatch(/same sentence/);
  });
  it('passes a part made of its file\u2019s words, with its tables\u2019 spoken titles and source lines', () => {
    expect(docProblems(page(doc(words + table)), read)).toEqual([]);
  });
  it('sets aside the table\u2019s own script where the build put it inside a part, and refuses any other script', () => {
    const kit = '<script type="module" src="/_astro/KTable.astro_astro_type_script_index_0_lang.C4PFwDqd.js"></script>';
    expect(docProblems(page(doc(words + kit + table)), read)).toEqual([]);
    expect(docProblems(page(doc(`${words}${kit}<p>ClinX thinks this is high.</p>`)), read).join(' | ')).toContain('says what its file does not');
    for (const other of [
      kit.replace('></script>', '>document.title = 1</script>'),
      kit.replace('KTable.astro', 'Other.astro'),
      kit.replace('/_astro/', 'https://example.com/_astro/'),
      kit.replace(' src=', ' async src='),
      '<script>1</script>',
    ]) expect(docProblems(page(doc(words + other + table)), read).join(' | ')).toContain('holds <script>');
  });
  it('reads an autolink as its address, the way the page draws it, and leaves any other <tag> as it was', () => {
    expect(docPieces('From <https://x.example/r.pdf>. Then.')).toEqual(['from https x.example r.pdf. then.']);
    expect(docPieces('See <tag>. Then.')).toEqual(['see tag . then.']);
    const linked = '# Methods\n\nThe report is at <https://x.example/r.pdf>.\n';
    const reads = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? linked : null);
    expect(docProblems(page(doc('<p>The report is at https://x.example/r.pdf.</p>')), reads)).toEqual([]);
    expect(docProblems(page(doc('<p>The report is at https://x.example/s.pdf.</p>')), reads).join(' | ')).toContain('says what its file does not');
  });
  it('fails a part that says what the file does not, changes a figure, or names no file', () => {
    expect(docProblems(page(doc(`${words}<p>ClinX thinks this is high.</p>`)), read).join(' | ')).toContain('says what its file does not: "clinx thinks this is high."');
    expect(docProblems(page(doc(words.replace('812.9', '912.9'))), read).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc(words, 'src/data/dataset/OTHER.md')), read).join(' | ')).toContain('there is no such file');
    expect(docProblems(page(doc(words, '../secrets.md')), read).join(' | ')).toContain('names a markdown file by its path under src/data/');
    expect(docProblems(page(doc(words, '')), read).join(' | ')).toContain('names a markdown file by its path under src/data/');
  });
  it('holds each paragraph and cell to the file whole, and the part to the file\u2019s order', () => {
    const two = `${file}| \`one\` | Only one read was made |\n\nNo row was read by a person.\n`;
    const reads = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? two : null);
    const cells = (a: string, b: string, c: string, d: string): string => `<table><tr><th><code>${a}</code></th><td>${b}</td></tr><tr><th><code>${c}</code></th><td>${d}</td></tr></table>`;
    expect(docProblems(page(doc(cells('both', 'The two reads agree', 'one', 'Only one read was made'))), reads)).toEqual([]);
    // A meaning moved to another value.
    expect(docProblems(page(doc(cells('both', 'Only one read was made', 'one', 'The two reads agree'))), reads).join(' | ')).toContain('says what its file does not: "both | only one read was made"');
    // A true row shown after a later one.
    expect(docProblems(page(doc(cells('one', 'Only one read was made', 'both', 'The two reads agree'))), reads).join(' | ')).toContain('out of its file');
    // A word dropped from the start, a piece cut from the middle, and marks that split a sentence into true halves.
    expect(docProblems(page(doc('<p>row was read by a person.</p>')), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc('<p>am paid</p>')), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc('<p><strong>row was</strong> read by <strong>a person</strong>.</p>')), reads).join(' | ')).toContain('says what its file does not');
    // Words carried where the comparison cannot see them, a tag left open, and a lookalike character.
    expect(docProblems(page(doc(`${words}<img alt="ClinX adds this">`)), reads).join(' | ')).toContain('holds <img>');
    expect(docProblems(page(doc(`${words}<p title="more">No row was read by a person.</p>`)), reads).join(' | ')).toContain('title on <p>');
    expect(docProblems(page(doc('<table><tr><th><code>both</code><tr><td>Only one read was made</td></tr></table>')), reads).join(' | ')).toContain('without its closing tag');
    expect(docProblems(page(doc(words.replace('$812.9M', '$\uff11812.9M'))), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc(words.replace('2024', '\u22122024'))), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc(`${words}<p class="data-k-source">ClinX adds this.</p>`)), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc('<table><tr><th>Value</th><th>Meaning</th></tr><tr><th><code>both</code></th><td data-label="Verdict">The two reads agree</td></tr></table>')), reads).join(' | ')).toContain('labels a cell "verdict"');
    // Text outside any paragraph or cell.
    expect(docProblems(page(doc(`${words}<div>ClinX adds this.</div>`)), reads).join(' | ')).toContain('says what its file does not: "clinx adds this."');
  });
  it('holds a table row to one whole row of the file, and a paragraph to a piece that is not a cell', () => {
    const two = `${file}| \`one\` | Only one read was made |\n\nNo row was read by a person.\n`;
    const reads = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? two : null);
    const rows = (...of: string[][]): string => `<table>${of.map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
    expect(docProblems(page(doc(rows(['both', 'The two reads agree'], ['one', 'Only one read was made']))), reads)).toEqual([]);
    // A row cut to its value, and a row cut to its meaning.
    expect(docProblems(page(doc(rows(['both']))), reads).join(' | ')).toContain('says what its file does not: "both"');
    expect(docProblems(page(doc(rows(['The two reads agree']))), reads).join(' | ')).toContain('says what its file does not: "the two reads agree"');
    // The same cells in the file's order, grouped across its rows: a meaning beside the next row's value.
    expect(docProblems(page(doc(rows(['both'], ['The two reads agree', 'one'], ['Only one read was made']))), reads).join(' | ')).toContain('says what its file does not');
    // Two rows of the file run together as one, and a cell set as a paragraph.
    expect(docProblems(page(doc(rows(['both', 'The two reads agree', 'one', 'Only one read was made']))), reads).join(' | ')).toContain('says what its file does not');
    expect(docProblems(page(doc('<p>The two reads agree</p>')), reads).join(' | ')).toContain('says what its file does not');
    // A paragraph of the file set as a table row.
    expect(docProblems(page(doc(rows(['No row was read by a person.']))), reads).join(' | ')).toContain('says what its file does not');
  });
  it('sees a mark set on a letter', () => {
    const reads = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? 'No rows were read by a person.\n' : null);
    expect(docProblems(page(doc('<p>No rows were read by a person.</p>')), reads)).toEqual([]);
    // An s with a tilde above has no single character of its own, so it stays a letter and a mark.
    expect(docProblems(page(doc('<p>No rows\u0303 were read by a person.</p>')), reads).join(' | ')).toContain('says what its file does not');
    // A letter and its mark that do have one character compare equal to it, as before.
    const cafe = (path: string): string | null => (path === 'src/data/dataset/METHODS.md' ? 'The caf\u00e9 was read.\n' : null);
    expect(docProblems(page(doc('<p>The cafe\u0301 was read.</p>')), cafe)).toEqual([]);
  });
});

describe('a quotation from an outside document (KQuote)', () => {
  const line = (text: string): string => `<p class="k-note" data-k-note>Source: <a href="/files/report.pdf">${text}</a>, page 4, 1 March 2026.</p>`;
  const quote = (words: string, source = line('The annual report'), open = '<div class="k-quote-part k-noted" data-k-part="quote" data-k-quote="/files/report.pdf">'): string =>
    `${open}<blockquote class="k-quote" cite="/files/report.pdf">${words}</blockquote>${source}</div>`;
  const words = '<p>The program reported $409.98765 in net revenue for the year.</p>';
  const page = (body: string): string =>
    `<html><body data-k-type="story"><main><header data-k-part="head"><p data-k-answer>What the page found.</p></header>${body}</main></body></html>`;
  const found = (body: string): string => pageProblems(page(body)).join(' | ');

  it('drops the quoted words and keeps the rest of the part and the page', () => {
    expect(dropQuotes(`<p>a</p>${quote(words)}<p>b</p>`)).toBe(`<p>a</p>${quote(words).replace(/<blockquote[\s\S]*<\/blockquote>/, '')}<p>b</p>`);
    expect(dropQuotes(`<p>a</p>${quote(words)}<p>b</p>`)).toContain('Source: <a href="/files/report.pdf">The annual report</a>, page 4, 1 March 2026.');
    expect(quotedWords(quote(words) + quote(words)).length).toBe(2);
  });
  it('lets a figure stand as the document printed it inside the quoted words', () => {
    expect(found(quote(words))).toBe('');
  });
  it('still checks the same figure in the source line of the part', () => {
    expect(found(quote(words, line('The annual report on $409.98765 of revenue')))).toContain('dollar figures with more than two decimals: $409.98765');
    // Other text of the part, beside the quoted words, is the page's own too.
    expect(found(quote(words, `<p>The page adds $409.98765 here.</p>${line('The annual report')}`))).toContain('dollar figures with more than two decimals: $409.98765');
    expect(found(quote(words, `<blockquote><p>A second passage of $409.98765.</p></blockquote>${line('The annual report')}`))).toContain('dollar figures with more than two decimals: $409.98765');
  });
  it('still checks the same figure outside any quotation', () => {
    expect(found(`${quote(words)}<p>The page adds $409.98765 of its own.</p>`)).toContain('dollar figures with more than two decimals: $409.98765');
    expect(found(`<blockquote>${words}</blockquote>`)).toContain('dollar figures with more than two decimals: $409.98765');
    expect(found(`<p>The page says $409.98765 first.</p>${quote(words)}`)).toContain('dollar figures with more than two decimals: $409.98765');
  });
  it('does not take a marker inside another attribute\u2019s value, or a longer name, for a part', () => {
    for (const open of [
      '<div class="data-k-quote">',
      '<div class="k-noted data-k-quote k-quote-part">',
      '<div title="x data-k-quote=&quot;/files/report.pdf&quot;">',
      '<div title=\'a data-k-quote="/files/report.pdf" b\'>',
      '<div data-k-quote-no="/files/report.pdf">',
      '<div data-note="> data-k-quote">',
      '<section data-k-quote="/files/report.pdf">',
    ]) {
      expect(quotedWords(quote(words, undefined, open).replace(/<\/div>$/, open.startsWith('<section') ? '</section>' : '</div>'))).toEqual([]);
      expect(found(quote(words, undefined, open))).toContain('dollar figures with more than two decimals: $409.98765');
    }
    // The mark with no value, and after other attributes, is still the mark.
    expect(found(quote(words, undefined, '<div class="k-quote-part" title="a > b" data-k-quote>'))).toBe('');
  });
  it('holds a part to divs and a blockquote that close, and to the blockquote that opens it', () => {
    // Divs nested in the quoted words and beside them: the part ends at its own closing tag.
    expect(found(quote(`<div>${words}</div>`, `<div>${line('The annual report')}</div>`))).toBe('');
    expect(found(`${quote(`<div>${words}</div>`)}<p>The page adds $409.98765 of its own.</p>`)).toContain('dollar figures with more than two decimals: $409.98765');
    // A part that never closes, or whose blockquote never closes, leaves nothing aside.
    expect(found(quote(words).replace(/<\/div>$/, ''))).toContain('dollar figures with more than two decimals: $409.98765');
    expect(found(quote(words).replace('</blockquote>', ''))).toContain('dollar figures with more than two decimals: $409.98765');
    expect(found(`${quote(words).replace('</blockquote>', '')}<blockquote><p>Later words.</p></blockquote>`)).toContain('dollar figures with more than two decimals: $409.98765');
    // An extra opening div inside does not stretch the part over the page that follows.
    expect(found(`${quote(`<div>${words}`)}<p>The page adds $409.98765 of its own.</p></div>`)).toContain('dollar figures with more than two decimals: $409.98765');
    // A blockquote that is not the first thing in the part is not its quoted words.
    expect(found(quote(words).replace('<blockquote', '<p>Before.</p><blockquote'))).toContain('dollar figures with more than two decimals: $409.98765');
    // A quotation inside the quoted words is part of them, and does not end them early.
    expect(found(quote(`<blockquote>${words}</blockquote>${words}`))).toBe('');
  });
  it('does not count the document\u2019s repeated words, and still counts the page\u2019s own', () => {
    const said = '<p>The reader was given only the page images of that filing.</p>';
    expect(found(quote(said + said + said))).not.toMatch(/same sentence|same words/);
    expect(found(quote(said) + quote(said) + quote(said))).not.toMatch(/same sentence|same words/);
    expect(found(quote(words, said + said + said))).toMatch(/same sentence/);
    expect(found(`<blockquote>${said}${said}</blockquote>`)).toMatch(/same sentence/);
    expect(repeatedSentences(dropQuotes(quote(said + said)))).toEqual([]);
    // Five words in three places: the quoted words are no place, the source line and the page's own text are.
    const own = (n: number): string => `<p>Part ${n}: the reader was given only the page images.</p>`;
    expect(repeatedPhrases(page(quote(own(1)) + quote(own(2)) + own(3) + own(4)), 5, 3)).toEqual([]);
    expect(repeatedPhrases(page(quote(words, own(1)) + quote(words, own(2)) + own(3)), 5, 3).length).toBeGreaterThan(0);
  });
  it('leaves an outside document (KDoc) as it was', () => {
    const doc = '<div class="k-prose k-doc" data-k-part="doc" data-k-doc="src/data/dataset/METHODS.md"><p>The program paid $812.9M in 2024.</p></div>';
    expect(dropQuotes(doc)).toBe(doc);
    expect(dropDocs(doc + quote(words))).toBe(quote(words));
    expect(found(doc + quote(words))).toBe('');
  });
});
