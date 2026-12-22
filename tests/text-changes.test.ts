import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compareSites, downloadUnits, owedClaimsRows, pageUnits, recordProblems, reportLines, sincePublished } from '../scripts/check-text-changes.mjs';

const temp = mkdtempSync(join(tmpdir(), 'text-changes-'));
afterAll(() => rmSync(temp, { recursive: true, force: true }));
let n = 0;
const write = (files: Record<string, string>) => {
  const dir = join(temp, `t${n++}`);
  for (const [f, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), body); }
  return dir;
};
const page = (main: string, footer = 'Data: CC BY 4.0.') =>
  `<!DOCTYPE html><html><head><title>A page | ClinX</title><meta name="description" content="What the page shows."></head><body><header><nav aria-label="Main"><a href="/">Home</a></nav></header><main>${main}</main><footer>${footer}</footer></body></html>`;
const states = ['Ohio', 'Texas', 'Maine', 'Iowa'];
const base = (over: Record<string, string> = {}) => ({
  'index.html': page('<h1>ClinX</h1><p>Open data for clinics.</p>'),
  'bills/index.html': page('<h1>Bills</h1><table><tr><th>State</th><th>Bills</th></tr><tr><td>Ohio</td><td>12</td></tr></table><p class="note">Counts to 16 December 2026; 3 bills were withdrawn.</p><p>Ohio does not publish its 340B reports. Counts before 2017 are a lower bound.</p>'),
  'registry/index.html': page('<h1>Registry</h1><figure><svg role="img" aria-label="Contract pharmacies rose from 1,300 in 2010 to 33,000 in 2026."><title>Contract pharmacies by year</title></svg><figcaption>Registry history.</figcaption></figure>'),
  ...Object.fromEntries(states.map((s, i) => [`scorecard/${s.toLowerCase()}/index.html`, page(`<h1>${s}</h1><p>In 2025, ${s} filed ${10 + i} reports.</p>`)])),
  'data/bills.csv': 'state,bill,status\nOH,HB 1,Introduced\n',
  ...over,
});
const compare = (over: Record<string, string>) => compareSites(write(base()), write(base(over)));
const say = (g: { pairs: Map<string, { was: string | null; now: string | null }> }) => [...g.pairs.values()].map((p) => [p.was, p.now]);

describe('what a reader sees', () => {
  it('reads headings, table rows, notes, titles, descriptions and the text given for charts', () => {
    const u = pageUnits(base()['registry/index.html']!);
    expect(u).toContain('A page | ClinX');
    expect(u).toContain('Page description: What the page shows.');
    expect(u).toContain('Label: Contract pharmacies rose from 1,300 in 2010 to 33,000 in 2026.');
    expect(u).toContain('Contract pharmacies by year');
    expect(pageUnits(base()['bills/index.html']!)).toContain('Ohio | 12');
  });

  it('counts the column names of a download, not its rows', () => {
    expect(downloadUnits('a.csv', 'state,bill\nOH,1\n')).toEqual(downloadUnits('a.csv', 'state,bill\nTX,9\nME,2\n'));
    expect(downloadUnits('a.json', '{"rows":[{"state":"OH","count":1}],"OH":{"count":2}}')).toEqual(['Field names: count, rows, state']);
  });
});

describe('the comparison', () => {
  it('passes the same site with nothing to file', () => {
    const r = compareSites(write(base()), write(base()));
    expect(r.groups).toEqual([]);
    expect(r.hash).toBeNull();
    expect(r.problems).toEqual([]);
  });

  it('ignores markup that only splits or joins the same words', () => {
    const r = compare({ 'index.html': page('<h1>ClinX</h1><p>Open <span>data</span></p><p>for clinics.</p>') });
    expect(r.groups).toEqual([]);
  });

  it('catches one changed digit in a table note', () => {
    const r = compare({ 'bills/index.html': base()['bills/index.html']!.replace('3 bills were withdrawn', '4 bills were withdrawn') });
    expect(r.groups.map((g) => g.kind)).toEqual(['numbers']);
    expect(say(r.groups[0]!)).toEqual([['Counts to 16 December 2026; 3 bills were withdrawn.', 'Counts to 16 December 2026; 4 bills were withdrawn.']]);
  });

  it('catches a dropped negation and a removed caveat', () => {
    const r = compare({ 'bills/index.html': base()['bills/index.html']!.replace('does not publish', 'publishes').replace(' Counts before 2017 are a lower bound.', '') });
    expect(r.groups.map((g) => g.kind).sort()).toEqual(['removed', 'words']);
    expect(r.groups.flatMap(say)).toContainEqual(['Counts before 2017 are a lower bound.', null]);
    expect(r.groups.flatMap(say)).toContainEqual(['Ohio does not publish its 340B reports.', 'Ohio publishes its 340B reports.']);
  });

  it('catches a sentence moved from one page to another', () => {
    const b = base();
    const r = compare({
      'bills/index.html': b['bills/index.html']!.replace(' Counts before 2017 are a lower bound.', ''),
      'registry/index.html': b['registry/index.html']!.replace('Registry history.', 'Registry history. Counts before 2017 are a lower bound.'),
    });
    expect(r.groups.map((g) => [g.kind, [...g.files]])).toEqual([['removed', ['bills/index.html']], ['added', ['registry/index.html']]]);
  });

  it('catches a changed chart description', () => {
    const r = compare({ 'registry/index.html': base()['registry/index.html']!.replace('33,000', '38,000') });
    expect(say(r.groups[0]!)).toEqual([['Label: Contract pharmacies rose from 1,300 in 2010 to 33,000 in 2026.', 'Label: Contract pharmacies rose from 1,300 in 2010 to 38,000 in 2026.']]);
  });

  it('counts a footer change once, not once per page', () => {
    const changed = Object.fromEntries(Object.entries(base()).filter(([f]) => f.endsWith('.html')).map(([f, h]) => [f, h.replace('CC BY 4.0', 'CC0')]));
    const r = compare(changed);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.files.size).toBe(7);
  });

  it('counts the same sentence changed on many generated pages once, and still shows every version of its words', () => {
    const over = Object.fromEntries(states.map((s, i) => [`scorecard/${s.toLowerCase()}/index.html`, page(`<h1>${s}</h1><p>In 2025, ${s} filed ${10 + i} reports to the state.</p>`)]));
    const r = compare(over);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.pairs.size).toBe(4);
    const shown = reportLines(r.groups, r.pages).join('\n');
    for (const s of states) expect(shown).toContain(`In 2025, ${s} filed`);
  });

  it('never hides "Some" to "Most" among changes of a number', () => {
    const say = (w: string, n: number) => page(`<h1>States</h1><p>${w} states publish ${n} reports a year.</p>`);
    const r = compareSites(write({ 'index.html': say('Some', 12), 'a/index.html': say('Some', 12), 'b/index.html': say('Some', 12) }),
      write({ 'index.html': say('Most', 12), 'a/index.html': say('Some', 13), 'b/index.html': say('Some', 14) }));
    expect(r.groups.map((g) => g.kind).sort()).toEqual(['numbers', 'words']);
    expect(reportLines(r.groups, r.pages).join('\n')).toContain('now: "Most states publish 12 reports a year."');
  });

  it('lists 40 versions of a row, counts the rest, and still ties the record to every one of them', () => {
    const row = (label: string, i: number) => page(`<h1>Report</h1><table><tr><td>${label}</td><td>${1000 + i}</td></tr></table>`);
    const site = (label: string, last = 129) => write(Object.fromEntries(['index.html', ...Array.from({ length: 129 }, (_, i) => `p${i}/index.html`)].map((f, i) => [f, row(label, i === 129 ? last : i)])));
    const old = site('Patients seen'), r = compareSites(old, site('People who came')), same = compareSites(old, site('People who came')), other = compareSites(old, site('People who came', 7000));
    expect(r.groups).toHaveLength(1);
    expect([r.groups[0]!.pairs.size, r.groups[0]!.more, r.groups[0]!.files.size]).toEqual([40, 90, 130]);
    expect(reportLines(r.groups, r.pages).join('\n')).toContain('more than 40 different versions');
    expect(reportLines(r.groups, r.pages).join('\n')).toContain('and 90 more changes of this pattern, all in the hash');
    expect(same.hash).toBe(r.hash);
    expect(other.groups[0]!.id).toBe(r.groups[0]!.id);
    expect(other.hash).not.toBe(r.hash);
  });

  it('lets one note cover many rows of one template, and never a sentence, a few rows or a page elsewhere', () => {
    const word = (i: number) => [...String(i)].map((d) => 'abcdefghij'[Number(d)]).join('');
    const site = (label: string, n: number, say: string) => write({ 'index.html': page(`<h1>${label}</h1>`),
      'data/years/a/index.html': page(`<h1>Year</h1><p>${say}</p><table>${Array.from({ length: n }, (_, i) => `<tr><td>${label} ${word(i)}</td><td>${label}</td></tr>`).join('')}</table>`) });
    const problems = (n: number, pages: object, checks: object = {}) => { const r = compareSites(site('Seen', n, 'Some came.'), site('Counted', n, 'Most came.'));
      return { r, said: recordProblems(write({ 'r.json': JSON.stringify({ changes: r.hash, author: 'author-1', checkedBy: 'reviewer-2', date: '2026-12-21', checks, pages }) }), r.hash!, r.groups).join('\n') }; };
    const note = 'src/pages/data/years/index.astro, read whole', many = problems(1100, { 'data/years/': note });
    const own = many.r.groups.filter((g) => [...g.pairs.values()].some((p) => p.was === 'Some came.' || p.now === 'Most came.') || g.files.has('index.html'));
    expect(many.said.match(/no note in "checks"/g)).toHaveLength(own.length);
    for (const g of own) expect(many.said).toContain(g.id);
    expect(problems(1100, { 'data/years/': note }, Object.fromEntries(own.map((g) => [g.id, note]))).said).toBe('');
    expect(problems(1100, { 'data/years/': 'looked fine' }).said).toMatch(/names no source/);
    expect(problems(40, { 'data/years/': note }).said).toMatch(/does not count: it covers/);
    expect(problems(1100, { '': note }).said).toMatch(/does not count/);
  });

  it('shows one "Vermont" to "Maine" among 40 changes of a number, and samples only the numbers', () => {
    const names = Array.from({ length: 40 }, (_, i) => `State${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`);
    const say = (s: string, n: number) => page(`<h1>${s}</h1><p>${s} filed ${n} reports in 2025.</p>`);
    const before = { 'index.html': say('Vermont', 5), ...Object.fromEntries(names.map((s, i) => [`s${i}/index.html`, say(s, 10 + i)])) };
    const after = { 'index.html': say('Maine', 5), ...Object.fromEntries(names.map((s, i) => [`s${i}/index.html`, say(s, 11 + i)])) };
    const r = compareSites(write(before), write(after));
    const numbers = r.groups.filter((g) => g.kind === 'numbers');
    expect(numbers).toHaveLength(1);
    expect(numbers[0]!.pairs.size).toBe(40);
    const shown = reportLines(r.groups, r.pages).join('\n');
    expect(shown).toContain('was: "Vermont filed 5 reports in 2025."');
    expect(shown).toContain('now: "Maine filed 5 reports in 2025."');
    expect(shown.match(/now: "State/g)).toHaveLength(3);
    expect(reportLines(r.groups, r.pages, true).join('\n').match(/now: "State/g)).toHaveLength(40);
  });

  it('keeps the space between words, so "not able" to "notable" shows', () => {
    const t = compareSites(write(base({ 'index.html': page('<h1>ClinX</h1><p>Open data for clinics.</p><p>A clinic is not able to file.</p>') })), write(base({ 'index.html': page('<h1>ClinX</h1><p>Open data for clinics.</p><p>A clinic is notable to file.</p>') })));
    expect(t.groups).toHaveLength(1);
    expect(say(t.groups[0]!)).toEqual([['A clinic is not able to file.', 'A clinic is notable to file.']]);
  });

  it('reads the column names a stacked table paints on phones, and a slider\'s spoken value', () => {
    const row = (a: string, b: string) => page(`<table class="stack"><tr><th>Line</th><th>Amount</th></tr><tr><td data-label="${a}">340B savings</td><td data-label="${b}">$12,000</td></tr></table><input type="range" aria-valuetext="December 2026">`);
    expect(pageUnits(row('Line', 'Amount'))).toContain('Line: 340B savings | Amount: $12,000');
    expect(pageUnits(row('Line', 'Amount'))).toContain('Value: December 2026');
    const t = compareSites(write({ 'index.html': row('Line', 'Amount') }), write({ 'index.html': row('Amount', 'Line') }));
    expect(say(t.groups[0]!)).toEqual([['Line: 340B savings | Amount: $12,000', 'Amount: 340B savings | Line: $12,000']]);
  });

  it('lists a changed column name in a download', () => {
    const r = compare({ 'data/bills.csv': 'state,bill,stage\nOH,HB 1,Introduced\n' });
    expect(say(r.groups[0]!)).toEqual([['Column names: state,bill,status', 'Column names: state,bill,stage']]);
  });

  it('fails closed when it cannot see a site or the words of a page', () => {
    expect(compareSites(join(temp, 'nothing'), write(base())).problems[0]).toMatch(/cannot see the site as last published/);
    expect(compare({ 'bills/index.html': '<html><body><main></main></body></html>' }).problems).toEqual(['cannot see any words on bills/index.html']);
    expect(compare({ 'index.html': page('<script type="application/ld+json">{oops</script><p>x</p>') }).problems[0]).toMatch(/structured data does not parse/);
  });
});

describe('the record', () => {
  const r = compare({ 'bills/index.html': base()['bills/index.html']!.replace('does not publish', 'publishes') });
  const id = r.groups[0]!.id;
  const rec = (body: object) => write({ 'r.json': JSON.stringify({ changes: r.hash, author: 'author-1', checkedBy: 'reviewer-2', date: '2026-12-16', checks: { [id]: 'https://example.gov/ohio-statute, section 1.2, read 16 Dec' }, ...body }) });

  it('passes a record that names this set of changes', () => {
    expect(recordProblems(rec({}), r.hash!, r.groups)).toEqual([]);
  });

  it('no longer matches when the wording changes after the check', () => {
    const again = compare({ 'bills/index.html': base()['bills/index.html']!.replace('does not publish', 'now publishes') });
    expect(again.hash).not.toBe(r.hash);
    expect(recordProblems(rec({}), again.hash!, again.groups)[0]).toMatch(/no record/);
  });

  it('refuses a record its author checked, or one with a changed sentence left without a note', () => {
    expect(recordProblems(rec({ checkedBy: 'author-1' }), r.hash!, r.groups).join()).toMatch(/its own author/);
    expect(recordProblems(rec({ checks: {} }), r.hash!, r.groups).join()).toMatch(new RegExp(`no note in "checks" for ${id}`));
  });

  it('wants a source for a changed claim, and takes "wording only" for plain navigation words', () => {
    expect(recordProblems(rec({ checks: { [id]: 'yes' } }), r.hash!, r.groups).join()).toMatch(/names no source/);
    const nav = compare({ 'index.html': base()['index.html']!.replace('<a href="/">Home</a>', '<a href="/">Start here</a>') });
    const ok = write({ 'r.json': JSON.stringify({ changes: nav.hash, author: 'author-1', checkedBy: 'reviewer-2', date: '2026-12-16', checks: Object.fromEntries(nav.groups.map((g) => [g.id, 'wording only'])) }) });
    expect(recordProblems(ok, nav.hash!, nav.groups)).toEqual([]);
  });

  it('refuses "wording only" where a short label gains or loses a negation', () => {
    for (const [a, b] of [['Covered', 'Uncovered'], ['Covered', 'Not covered'], ['Open now', 'Never open']]) {
      const c = compareSites(write({ 'index.html': page(`<p>x y z.</p><button>${a}</button>`) }), write({ 'index.html': page(`<p>x y z.</p><button>${b}</button>`) }));
      const rec = write({ 'r.json': JSON.stringify({ changes: c.hash, author: 'author-1', checkedBy: 'reviewer-2', date: '2026-12-16', checks: Object.fromEntries(c.groups.map((g) => [g.id, 'wording only'])) }) });
      expect(recordProblems(rec, c.hash!, c.groups).join()).toMatch(/names no source/);
    }
  });

  it('writes a record for a proposal that matches only that exact set', () => {
    const [a, b] = [write(base()), write(base({ 'bills/index.html': base()['bills/index.html']!.replace('does not publish', 'publishes') }))];
    const out = join(temp, 'proposal.json');
    execFileSync('node', ['scripts/check-text-changes.mjs', '--root', temp, '--old', a, '--new', b, '--list', join(temp, 'list.txt'), '--write-record', out, '--author', 'refresh job', '--checked-by', 'the person who merges this proposal', '--note', 'src/data/bills/ from the bills refresh'], { encoding: 'utf8' });
    const dir = write({ 'r.json': readFileSync(out, 'utf8') });
    const r2 = compareSites(a, b);
    expect(recordProblems(dir, r2.hash!, r2.groups)).toEqual([]);
    const other = compareSites(a, write(base({ 'bills/index.html': base()['bills/index.html']!.replace('does not publish', 'now publishes') })));
    expect(recordProblems(dir, other.hash!, other.groups)[0]).toMatch(/no record/);
  });
});

describe('data only', () => {
  const repo = join(temp, 'repo');
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
  mkdirSync(join(repo, 'src/data'), { recursive: true });
  writeFileSync(join(repo, 'src/data/bills.json'), '{"n":1}');
  writeFileSync(join(repo, 'src/page.ts'), 'export const n = 1;');
  git('init', '-q'); git('add', '.'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x'); git('tag', 'published');

  it('is data only when the code is the published commit and only data files differ', () => {
    writeFileSync(join(repo, 'src/data/bills.json'), '{"n":2}');
    expect(sincePublished(repo, 'published').dataOnly).toBe(true);
  });

  it('is not data only when a number changes by code', () => {
    writeFileSync(join(repo, 'src/page.ts'), 'export const n = 2;');
    expect(sincePublished(repo, 'published').dataOnly).toBe(false);
    git('checkout', '-q', 'src/page.ts');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'data, committed');
    expect(sincePublished(repo, 'published').dataOnly).toBe(false);
  });
});

describe('owed claims rows', () => {
  it('names every row whose check starts "OWED " and no other', () => {
    const dir = write({
      'claims-tables/bills.json': JSON.stringify({ claims: [{ id: 'C1', check: 'Counted.' }, { id: 'C2', check: 'OWED 2026-12-16: x. Last check: Counted.' }, { id: 'C3', check: 'Was OWED once.' }] }),
      'claims-tables/calendar.json': JSON.stringify({ claims: [{ id: 'C27', check: 'OWED 2026-12-17: x' }] }),
    });
    expect(owedClaimsRows(dir)).toEqual(['bills.json C2', 'calendar.json C27']);
    expect(owedClaimsRows(join(dir, 'nothing-here'))).toEqual([]);
  });
});
