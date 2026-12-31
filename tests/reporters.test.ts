import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { describe, expect, it, vi } from 'vitest';
import base from '../src/layouts/Base.astro?raw';
import about from '../src/pages/about/index.astro?raw';
import contact from '../src/pages/contact/index.astro?raw';
import page from '../src/pages/reporters/index.astro?raw';
import hub from '../src/pages/ai/index.astro?raw';
import rely from '../src/components/LawsRely.astro?raw';
import { LABELS } from '../src/lib/ai-labels';
import { OWED, OWED_MORE } from '../src/lib/ai-who-pays';
import { NAV, foot } from '../src/lib/nav';
import { LARGEST } from '../src/lib/ohio-accounting';
import { BEATS, REPORTERS_PATH, limits, lookups, reporterFacts, stateRows } from '../src/lib/reporters';
import { formatDate } from '../src/lib/data';
import { statePages } from '../src/lib/state-pages';
import { COURTS_READ_ON } from '../src/lib/when-broken';
import { MAP_PLACES } from '../src/lib/state-map';
import { parseCsv } from '../src/lib/csv';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { n as cell, recount } from './ohio-recount';

/**
 * The page for reporters (/reporters/). Its facts are counted a second time from the site's own data files, with
 * none of the functions the page uses; every link leads to a page and a place on it that exist; and the row of
 * each state holds the pages that state has.
 */
// The second count reads every report of every health center.
vi.setConfig({ testTimeout: 60_000 });

const root = cwd();
const json = (path: string): unknown => JSON.parse(readFileSync(join(root, 'src/data', path), 'utf8'));
const [ai, money, centers, laws] = reporterFacts();
const table = json('dataset/340b-state-laws.json') as { laws: { law_id: string; state: string; kinds: string[]; retrieved: string }[] };
const bills = json('bills/340b-bills.json') as { bills: Record<string, string>[] };
const records = join(root, 'src/data/health-centers/records');
const DAYS = /\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) \d{4}/;
const said = (n: number): string => n.toLocaleString('en-US');

describe('the fact of each beat, counted a second time', () => {
  it('AI: no maker promises to defend the clinic or pay for it over a wrong note, by the answers kept maker by maker', () => {
    const answers = [...OWED, ...OWED_MORE];
    expect(new Set(answers.map((o) => o.maker)).size).toBe(9);
    expect(LABELS).toHaveLength(9);
    // What each does cover, where it covers anything, is a claim that the product copies a patent, a copyright or a secret.
    const some = answers.filter((o) => !/^(None|Not addressed)/.test(o.covers.say));
    for (const o of some) expect(o.covers.say, o.maker).toMatch(/infringe/);
    // eClinicalWorks says none, in so many words; the others with none hold no such clause.
    const refused = answers.filter((o) => /takes the AI products out of/.test(o.covers.say));
    expect([some.length, refused.length, answers.length - some.length - refused.length]).toEqual([3, 1, 5]);
    expect(ai!.figure).toBe('0 of 9');
    expect(ai!.say).toContain('Five makers’ terms do not address it. The other four limit their promise to claims of copying, or leave AI products out of it.');
  });

  it('340B money: the share that came in on clinic drugs in Ohio, with and without its largest filer', () => {
    // The answers file has one row for each filer. A filer that sent more than one workbook is counted once.
    const counted = parseCsv(answersCsv).map((r) => recount(r['filing_id']!)).filter((r) => r.counted);
    const add = (list: number[]): number => list.reduce((a, v) => a + v, 0);
    const share = (list: typeof counted): string => `${((100 * add(list.map((r) => r.ways.administered.left))) / add(list.map((r) => r.left))).toFixed(1)}%`;
    const clinic = counted.filter((r) => r.ways.administered.counts);
    const guess = (100 * add(clinic.map((r) => cell(r.id, 'administered_payments_estimated', 'total')))) / add(clinic.map((r) => r.ways.administered.paid));
    expect(Math.max(...counted.map((r) => r.left))).toBe(counted.find((r) => r.id === LARGEST)!.left);
    expect(money!.figure).toBe(share(counted));
    const [left, filers] = [add(counted.map((r) => r.left)), parseCsv(answersCsv).length];
    expect(money!.say).toContain(`of the $${(left / 1e9).toFixed(2)} billion that ${counted.length} Ohio filers had left from 340B payments after drug costs`);
    expect(money!.say).toContain(`In all, ${filers} hospitals, clinics and state agencies filed a 340B report for 2025; the ${counted.length} are those with a table that gives both a cost and payments.`);
    const largest = (100 * counted.find((r) => r.id === LARGEST)!.left) / left;
    expect(money!.say).toContain(`Cleveland Clinic Hospital holds ${largest.toFixed(1)}% of that money; without it the share is ${share(counted.filter((r) => r.id !== LARGEST))}.`);
    expect(money!.say).toContain(`The filers estimated ${guess.toFixed(1)}% of the payments for those drugs.`);
    expect(money!.say).toContain('it is not profit');
    // The share of all the payments, in the table of what the figures cannot say.
    const paid = add(counted.flatMap((r) => Object.values(r.ways).filter((w) => w.counts).map((w) => w.paid)));
    const all = (100 * add(clinic.map((r) => cell(r.id, 'administered_payments_estimated', 'total')))) / paid;
    expect(JSON.stringify(limits())).toContain(`In Ohio, ${all.toFixed(1)}% of the payments behind it are the filers’ own estimates`);
  });

  it('health centers: patients with no insurance, from every health center’s own file', () => {
    const files = readdirSync(join(records, 'centers')).filter((f) => f.endsWith('.json'));
    const reports = files.map((f) => (JSON.parse(readFileSync(join(records, 'centers', f), 'utf8')) as { years: Record<string, { values: Record<string, string | null> }> }).years);
    const years = [...new Set(reports.flatMap((r) => Object.keys(r).map(Number)))].sort((a, b) => a - b);
    const [from, to] = years.slice(-2) as [number, number];
    const read = (r: (typeof reports)[number], year: number, cell: string): number | null => {
      const values = r[String(year)]?.values ?? {};
      const key = Object.keys(values).find((k) => k.toUpperCase() === cell);
      const v = key === undefined ? null : values[key];
      return typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null;
    };
    const both = (a: number, b: number, cells: string[]): [number, number, number] =>
      reports.reduce<[number, number, number]>(([n, x, y], r) => {
        const got = [a, b].map((year) => cells.map((c) => read(r, year, c)));
        if (got.flat().some((v) => v === null)) return [n, x, y];
        const sum = (list: (number | null)[]): number => list.reduce<number>((s, v) => s + v!, 0);
        // The first cell is all patients: it has to be printed for a health center to count, and is not added.
        return [n + 1, x + sum(got[0]!.slice(1)), y + sum(got[1]!.slice(1))];
      }, [0, 0, 0]);
    const [n, first, last] = both(from, to, ['T3B_L8_CD', 'T4_L7_CA', 'T4_L7_CB']);
    expect(centers!.figure).toBe(`${(((first - last) / first) * 100).toFixed(1)}%`);
    expect(centers!.say).toContain(`fewer patients with no insurance in ${to} than in ${from}, at the ${said(n)} health centers whose reports show the number for both years: ${said(last)}, against ${said(first)}.`);
  });

  it('state laws: states with a law of each kind, from the laws table', () => {
    const states = (kind: string): number => new Set(table.laws.filter((l) => l.kinds.includes(kind)).map((l) => l.state)).size;
    expect(laws!.figure).toBe(String(states('contract-pharmacy')));
    expect(laws!.say).toContain(`In ${states('payer-nondiscrimination')} states a law limits what an insurer`);
    // The page the fact opens gives the same caution on court rulings.
    expect(laws!.say).toContain(`Court rulings are the ones found by ${formatDate(COURTS_READ_ON)}.`);
    expect(rely).toContain('The court rulings here were found by {formatDate(COURTS_READ_ON)}.');
  });

  it('each names its source and a day, and says ClinX did the sum', () => {
    const facts = reporterFacts();
    expect(facts).toHaveLength(BEATS.length);
    for (const f of facts) {
      expect(f.source.date, f.figure).toMatch(DAYS);
      expect(f.calculated, f.figure).toBe(true);
    }
  });

  it('is typed nowhere on the page: no figure of a fact stands in the page’s own file', () => {
    for (const f of reporterFacts()) for (const figure of f.say.match(/\d[\d,.]*\d\b/g) ?? []) if (!/^20\d\d$/.test(figure)) expect(page, figure).not.toContain(figure);
  });
});

/** The file that draws an address, for the pages with a fixed address and for a state's own page. */
function fileOf(path: string): string | undefined {
  const dir = join(root, 'src/pages', path);
  const fixed = join(dir, 'index.astro');
  if (existsSync(fixed)) return fixed;
  const parent = join(dir, '..');
  const slot = existsSync(parent) ? readdirSync(parent).find((f) => /^\[[a-z]+\](\.astro)?$/.test(f)) : undefined;
  if (!slot) return undefined;
  return slot.endsWith('.astro') ? join(parent, slot) : join(parent, slot, 'index.astro');
}
/** Every link the page's library gives it. */
const links = [
  ...reporterFacts().map((f) => f.source.href),
  ...BEATS.flatMap((b) => b.rows.map((r) => r.href)),
  ...lookups().map((r) => r.href),
  ...limits().flatMap((r) => Object.values(r).flatMap((c) => (typeof c === 'string' || !c.href ? [] : [c.href]))),
  ...[...page.matchAll(/href(?:=|: )["'](\/[^"']*)["']/g)].map((m) => m[1]!),
];

describe('the links', () => {
  it('each lead to a page of the site', () => {
    expect(links.length).toBeGreaterThan(30);
    for (const href of links.filter((h) => h.startsWith('/'))) expect(existsSync(fileOf(href.split('#')[0]!) ?? ''), href).toBe(true);
    for (const href of links.filter((h) => h.startsWith('#'))) expect(page, href).toContain(`id: '${href.slice(1)}'`);
  });

  it('come from the footer, About and Contact, and not from the top menu', () => {
    expect(foot().maker).toContainEqual({ href: '/reporters/', label: 'For reporters' });
    expect(base).toContain('footer.maker.map(');
    for (const source of [about, contact]) expect(source).toContain('<a href="/reporters/">For reporters</a>');
    const menu = NAV.flatMap((item) => ('items' in item ? item.items : [item])).map((l) => l.href);
    expect(menu).not.toContain(REPORTERS_PATH);
  });
});

describe('the row of each state', () => {
  const rows = stateRows();
  const cell = (r: (typeof rows)[number], key: string) => r[key] as { text: string; value?: number; href?: string; label?: string };

  it('is there once for every place on the map, A to Z', () => {
    const names = rows.map((r) => r['name'] as string);
    expect(names).toHaveLength(MAP_PLACES.length);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }))).toEqual(names);
  });

  it('links only to pages the state has, and to all of those kinds', () => {
    const kinds = ['340B laws', '340B bills', 'Health center records', 'Medicaid’s work rule'];
    const wanted = MAP_PLACES.flatMap(({ code }) => statePages(code).filter((p) => kinds.includes(p.label)).map((p) => p.href)).sort();
    const given = rows.flatMap((r) => ['laws', 'bills', 'centers', 'rule'].flatMap((k) => cell(r, k).href ?? [])).sort();
    expect(given).toEqual(wanted);
    for (const r of rows) for (const k of ['laws', 'bills', 'centers', 'rule']) if (cell(r, k).href) expect(cell(r, k).label).toContain(r['name'] as string);
  });

  it('counts the laws, bills and health centers of the data files', () => {
    const total = (key: string): number => rows.reduce((a, r) => a + cell(r, key).value!, 0);
    expect(total('laws')).toBe(table.laws.length);
    expect(total('bills')).toBe(bills.bills.filter((b) => b['jurisdiction'] !== 'US').length);
    // Health centers: the rows of the latest year's file, place by place.
    const listed = parseCsv(readFileSync(join(records, 'health-centers.csv'), 'utf8'));
    const latest = String(Math.max(...listed.map((r) => Number(r['year']))));
    const inLatest = listed.filter((r) => r['year'] === latest);
    expect(total('centers')).toBe(inLatest.length);
    for (const { code } of MAP_PLACES) {
      const row = rows.find((r) => cell(r, 'centers').href === `/health-centers/records/${code.toLowerCase()}/`)!;
      expect(cell(row, 'centers').value, code).toBe(inLatest.filter((r) => r['state'] === code).length);
    }
    for (const r of rows) for (const k of ['laws', 'bills']) expect(cell(r, k).text === 'None listed', `${r['name'] as string} ${k}`).toBe(cell(r, k).value === 0);
  });
});

describe('the words', () => {
  it('promise no reply time and give no phone number', () => {
    expect(page).not.toMatch(/within (a|one|two|\d+) (hour|day)|same day|\(\d{3}\)|\d{3}-\d{4}/i);
  });

  it('say what the maker has at stake, and how the site is made in the words of the AI pages', () => {
    expect(page).toContain('so his field has a stake in these figures');
    for (const source of [page, hub]) expect(source).toContain('ClinX is built with AI from Anthropic and others.');
  });

  it('give each reading that goes wrong a sentence to write instead, in quotation marks', () => {
    for (const r of limits()) expect(r['instead'], r['name'] as string).toMatch(/^“[A-Z][^“”]+\.”$/);
  });
});

// Against the built page, as search-dist.test.ts does. Without a build in dist/ these are skipped.
const file = join(root, 'dist', REPORTERS_PATH, 'index.html');
describe.skipIf(!existsSync(file))('the built page, with scripts off', () => {
  const html = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const noScript = html.replace(/<script\b[\s\S]*?<\/script>/g, '');

  it('holds every state’s row and links whole, and hides only the filter', () => {
    const body = /<tbody id="state-table-rows">([\s\S]*?)<\/tbody>/.exec(noScript)![1]!;
    expect(body.match(/<tr\b/g)).toHaveLength(MAP_PLACES.length);
    expect(body).not.toMatch(/\bhidden\b/);
    for (const { code } of MAP_PLACES) expect(body, code).toContain(`href="/health-centers/records/${code.toLowerCase()}/"`);
    expect(noScript).toMatch(/<div class="k-filter"[^>]*\bhidden\b/);
  });

  it('leads every link, and every place on a page, to something in the build', () => {
    const hrefs = [...new Set([...noScript.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]!))].filter((h) => /^[/#]/.test(h));
    expect(hrefs.length).toBeGreaterThan(200);
    for (const href of hrefs) {
      const [path, id] = href.split('#') as [string, string | undefined];
      const target = join(root, 'dist', path === '' ? REPORTERS_PATH : path, path.endsWith('/') || path === '' ? 'index.html' : '');
      expect(existsSync(target), href).toBe(true);
      if (id) expect(readFileSync(target, 'utf8'), href).toMatch(new RegExp(`\\bid="${id}"`));
    }
  });
});
