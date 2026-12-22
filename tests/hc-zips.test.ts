import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { HRSA_HIDES_TO, LEFT_OPEN, UNPLACED, ZIPS_DATA, ZIP_FILES, byFirstTwo, centersOf as reportsOf, hiddenHere, hideKinds, lookupFile, lookupModule, rowsOf, tallyOf, yearSpan, zipFile, zipFileNames, zipStates, zipYears } from '../src/lib/hc-zips';
import { headerRows } from '../src/lib/hc-records';
import { KINDS, MOST_ZIPS, NOT_LISTED, NOT_NAMED, NO_ENTRY, WITHHELD, centersIn, firstTwo, hashOf, lookupAddress, notNamedLine, readZips, tableHead, zipsOfHash, type Held } from '../src/lib/zip-lookup';
import page from '../src/pages/health-centers/zip-codes/index.astro?raw';
import script from '../src/scripts/zip-lookup.ts?raw';

// These tests read every row of every report, and try every small row the hiding rule can meet.
vi.setConfig({ testTimeout: 120_000 });

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The second count. It reads the center files itself, by the names of their columns, and shares no code with the
 * library: a mistake in one is not repeated in the other.
 */
type Row = { zip: string; center: string; total: string; kinds: string[] };
const reports = new Map<number, Row[]>();
const everyRow = new Map<number, number>();
/** By year: the health centers with a report, and those with two sites that differ in ZIP code or in the number of the street. */
const sitesApart = new Map<number, { all: number; spread: number }>();
{
  const folder = join(root, 'src', 'data', 'health-centers', 'records', 'centers');
  for (const name of readdirSync(folder).filter((f) => f.endsWith('.json'))) {
    const doc = JSON.parse(readFileSync(join(folder, name), 'utf8')) as { years: Record<string, { zip_codes: { columns: string[]; rows: string[][] }; sites: { columns: string[]; rows: string[][] } }> };
    for (const [year, { zip_codes: table, sites }] of Object.entries(doc.years)) {
      const list = reports.get(Number(year)) ?? [];
      reports.set(Number(year), list);
      everyRow.set(Number(year), (everyRow.get(Number(year)) ?? 0) + table.rows.length);
      const at = sites.rows.map((cells) => Object.fromEntries(sites.columns.map((c, i) => [c, cells[i] ?? ''])) as Record<string, string>);
      const start = (street: string): string => street.trim().match(/^\W*(\d+)/)?.[1] ?? street.toUpperCase().replace(/\W+/g, '');
      const apart = at.some((a) => a['zip']!.slice(0, 5) !== at[0]!['zip']!.slice(0, 5) || start(a['street']!) !== start(at[0]!['street']!));
      const had = sitesApart.get(Number(year)) ?? { all: 0, spread: 0 };
      sitesApart.set(Number(year), { all: had.all + 1, spread: had.spread + Number(apart) });
      for (const cells of table.rows) {
        const row = Object.fromEntries(table.columns.map((c, i) => [c, cells[i]!]));
        if (row['zip'] === '-') continue;
        list.push({ zip: row['zip']!, center: name.replace('.json', ''), total: row['total_as_published']!, kinds: ['uninsured', 'medicaid_chip_other_public', 'medicare', 'private'].map((k) => row[`${k}_as_published`]!) });
      }
    }
  }
}
const centersOf = (year: number): Map<string, Row[]> => {
  const out = new Map<string, Row[]>();
  for (const row of reports.get(year)!) out.set(row.zip, [...(out.get(row.zip) ?? []), row]);
  return out;
};
const bytes = (text: string): number => new TextEncoder().encode(text).length;
const parse = (text: string): string[][] =>
  text
    .trimEnd()
    .split('\n')
    .map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1]!.replace(/^"|"$/g, '').replaceAll('""', '"')).slice(0, line.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)!.length - 1));

const [first, last] = yearSpan();

describe('the counts, a second time', () => {
  it('finds the same ZIP codes, and the same ones with one health center, in every year', () => {
    expect(zipYears()).toEqual([...reports.keys()].sort());
    for (const year of zipYears()) {
      const mine = [...centersOf(year).values()];
      const one = mine.filter((list) => new Set(list.map((r) => r.center)).size === 1);
      const shown = (lists: Row[][]): number => lists.flat().reduce((t, r) => t + (r.total === '--' ? 0 : Number(r.total)), 0);
      expect(tallyOf(year), String(year)).toEqual({ zips: mine.length, one: one.length, shown: shown(mine), oneShown: shown(one), oneHidden: one.filter((list) => list[0]!.total === '--').length });
      expect(rowsOf(year)).toEqual({ all: everyRow.get(year), named: reports.get(year)!.length });
      expect(reportsOf(year), String(year)).toEqual(sitesApart.get(year));
      expect(reportsOf(year).all).toBe(headerRows().filter((h) => h.year === year).length);
    }
  });

  it('has the main figures of the page, which a new year of reports will change', () => {
    expect(rowsOf(2025).all).toBe(99_299);
    expect([tallyOf(2025).zips, tallyOf(2025).one, tallyOf(2025).oneHidden]).toEqual([29_990, 10_378, 2_085]);
    expect([tallyOf(2021).zips, tallyOf(2021).one]).toEqual([30_112, 11_178]);
    expect(reportsOf(2025)).toEqual({ all: 1_356, spread: 1_281 });
  });

  it('files every ZIP code in one state, so the lines of the state table add up to the country', () => {
    const states = zipStates();
    for (const key of ['zips', 'one', 'oneHidden'] as const) expect(states.reduce((t, s) => t + s.now[key], 0)).toBe(tallyOf(last)[key]);
    expect(states.at(-1)!.code).toBe(UNPLACED);
    expect(states.filter((s) => s.code !== UNPLACED).every((s) => /^[A-Z]{2}$/.test(s.code) && s.name.length > 3)).toBe(true);
  });
});

describe('what is hidden stays hidden', () => {
  /** What a row looks like in HRSA's file: a count from 1 to 15 is hidden, 0 and the rest are printed. */
  const asPublished = (k: number): Held => (k >= 1 && k <= HRSA_HIDES_TO ? 'h' : k);

  it('leaves every hidden kind of insurance open, whatever the row', () => {
    let [least, tried] = [Infinity, 0];
    for (let total = HRSA_HIDES_TO + 1; total <= 80; total += 1) {
      // Every row with this total that looks the same on the page, and what each hidden cell of it could be.
      const looks = new Map<string, Set<number>[]>();
      for (let a = 0; a <= total; a += 1) {
        for (let b = 0; a + b <= total; b += 1) {
          for (let c = 0; a + b + c <= total; c += 1) {
            const kinds = [a, b, c, total - a - b - c];
            const shown = hideKinds(total, kinds.map(asPublished));
            for (const [i, k] of kinds.entries()) if (k >= 1 && k <= HRSA_HIDES_TO && shown[i] !== 'h') throw new Error(`${kinds.join(' ')}: a count of ${k} is shown`);
            const could = looks.get(shown.join()) ?? kinds.map(() => new Set<number>());
            kinds.forEach((k, i) => could[i]!.add(k));
            looks.set(shown.join(), could);
            tried += 1;
          }
        }
      }
      for (const [look, could] of looks) {
        for (const [i, cell] of look.split(',').entries()) {
          if (cell !== 'h') continue;
          least = Math.min(least, could[i]!.size);
          expect(Math.max(...could[i]!), `${look} of ${total}`).toBeGreaterThan(5);
        }
      }
    }
    expect(tried).toBeGreaterThan(1_000_000);
    expect(least).toBeGreaterThanOrEqual(LEFT_OPEN);
  });

  it('hides nothing where HRSA hid nothing, and every kind where the number of patients is hidden', () => {
    expect(hideKinds(100, [20, 30, 0, 50])).toEqual([20, 30, 0, 50]);
    expect(hideKinds('h', ['h', 0, 'h', 'b'])).toEqual(['h', 'h', 'h', 'h']);
  });

  it('shows no count from 1 to 15 in any lookup file, and no number HRSA hid', () => {
    const published = new Map(zipYears().map((y) => [y, new Map(reports.get(y)!.map((r) => [`${r.zip} ${r.center}`, r]))]));
    let [rows, withHidden] = [0, 0];
    for (const two of byFirstTwo().keys()) {
      const file = lookupFile(two);
      for (const [zip, list] of Object.entries(file.zips)) {
        expect(zip.slice(0, 2)).toBe(two);
        for (const [at, patients, kinds] of list) {
          const id = `${zip} ${file.centers[at]![0]}`;
          for (const v of [...patients, ...(kinds ?? [])]) if (typeof v === 'number' && v >= 1 && v <= HRSA_HIDES_TO) throw new Error(`${id}: ${v} is shown`);
          patients.forEach((v, i) => {
            const row = published.get(file.years[i]!)!.get(id);
            const want = row === undefined ? null : row.total === '--' ? 'h' : Number(row.total);
            if (v !== want) throw new Error(`${id} ${file.years[i]}: ${v} on the page, ${want} in HRSA's file`);
          });
          const row = published.get(last)!.get(id);
          if ((row === undefined) !== (kinds === undefined)) throw new Error(`${id}: kinds of insurance with no row, or a row with none`);
          if (!row) continue;
          rows += 1;
          if (kinds!.includes('h') || row.total === '--') withHidden += 1;
          if (row.total === '--' && kinds!.some((k) => k !== 'h')) throw new Error(`${id}: the number of patients is hidden and a kind of their insurance is not`);
          row.kinds.forEach((k, i) => {
            if (k === '--' ? kinds![i] !== 'h' : kinds![i] !== 'h' && kinds![i] !== (k === '-' ? 'b' : Number(k))) throw new Error(`${id}: ${KINDS[i]!.label} is ${kinds![i]} on the page, ${k} in HRSA's file`);
          });
        }
      }
    }
    expect({ rows, withHidden }).toEqual(hiddenHere());
    expect(rows).toBe(reports.get(last)!.length);
  });

  it('says on no page and in no file what a health center reported in all, or a sum across health centers', () => {
    expect(tableHead(zipYears()).filter((h) => /total|sum/.test(h))).toEqual([]);
    expect(script).not.toMatch(/reduce\(/);
  });
});

describe('the files', () => {
  it('holds the same rows in the state files as in the lookup files, each once', () => {
    const fromLookups = new Set<string>();
    for (const two of byFirstTwo().keys()) {
      const file = lookupFile(two);
      for (const [zip, list] of Object.entries(file.zips)) for (const [at, patients, kinds] of list) fromLookups.add([zip, file.centers[at]![0], ...[...patients, ...(kinds ?? KINDS.map(() => null))].map((v) => (v === 'h' ? WITHHELD : v === 'b' ? NO_ENTRY : v === null ? NOT_LISTED : String(v)))].join());
    }
    let lines = 0;
    for (const state of zipStates()) {
      const [head, ...rows] = parse(zipFile(state.file));
      expect(head).toEqual(tableHead(zipYears()));
      for (const row of rows) {
        lines += 1;
        if (!fromLookups.has([row[0], row[1], ...row.slice(5)].join())) throw new Error(`${state.file}: a row the lookup files do not have, ${row.join()}`);
      }
      expect(new Set(rows.map((r) => r[0])).size).toBeGreaterThanOrEqual(state.now.zips);
    }
    expect(lines).toBe(fromLookups.size);
  });

  it('counts the health centers of each ZIP code in zip-codes.csv as the center files do', () => {
    const [head, ...rows] = parse(zipFile('zip-codes.csv'));
    expect(head).toEqual(['zip', 'filed_under', ...zipYears().map((y) => `health_centers_${y}`)]);
    const byYear = zipYears().map((y) => centersOf(y));
    expect(rows.length).toBe(new Set(byYear.flatMap((m) => [...m.keys()])).size);
    for (const [zip, , ...counts] of rows) expect(counts, zip).toEqual(byYear.map((m) => String(m.get(zip!)?.length ?? 0)));
    const all = parse(zipFile('states.csv')).at(-1)!;
    expect(all).toEqual(['all', 'All', String(tallyOf(first).zips), String(tallyOf(first).one), String(tallyOf(last).zips), String(tallyOf(last).one)]);
  });

  it('stays under 25 MB in all, with a hundred lookup files, none a heavy thing to load on a phone', () => {
    const modules = [...byFirstTwo().keys()].map(lookupModule);
    const lookups = modules.map(bytes);
    const tables = zipFileNames().map((n) => bytes(zipFile(n)));
    expect(new Set(zipFileNames()).size).toBe(ZIP_FILES.length + zipStates().length);
    expect([...lookups, ...tables].reduce((a, b) => a + b, 0)).toBeLessThan(25_000_000);
    expect(lookups).toHaveLength(100);
    // The site's host sends these compressed. The largest is about 55 KB that way.
    const sent = (m: string): number => brotliCompressSync(new TextEncoder().encode(m), { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }).length;
    expect(Math.max(...modules.map(sent))).toBeLessThan(70_000);
  });

  it('name only health centers that have a record page, by the number in its address', () => {
    const pages = new Set(headerRows().map((h) => h.key.toLowerCase()));
    const gone = [...byFirstTwo().keys()].flatMap((first) => lookupFile(first).centers.map(([id]) => id.toLowerCase())).filter((id) => !pages.has(id));
    expect([...new Set(gone)]).toEqual([]);
  });

  it('are modules of plain data: the default export and nothing that runs', () => {
    const text = lookupModule('02');
    expect(text.startsWith('export default {')).toBe(true);
    expect(JSON.parse(text.replace(/^export default /, '').replace(/;\n$/, ''))).toEqual(lookupFile('02'));
  });
});

describe('what a person types', () => {
  it('is read as ZIP codes however it is parted, each once', () => {
    expect(readZips('02907, 02908;02909\n02907  02910-1234').zips).toEqual(['02907', '02908', '02909', '02910']);
  });
  it('gets back the first zeros a spreadsheet dropped, and says so', () => {
    expect(readZips('2907 603')).toEqual({ zips: ['02907', '00603'], padded: [{ typed: '2907', zip: '02907' }, { typed: '603', zip: '00603' }], not: [], over: 0 });
  });
  it('may be nine digits with or without a hyphen, in quotes, or end with a period', () => {
    expect(readZips('029071234 "02908" 02909. 02910–1234 “02911” 2912-1234').zips).toEqual(['02907', '02908', '02909', '02910', '02911', '02912']);
  });
  it('does not take a count from the next column for a ZIP code', () => {
    expect(readZips('02907\t412\n02908\t96\n00501\t500')).toEqual({ zips: ['02907', '02908', '00501'], padded: [], not: ['412', '96', '500'], over: 0 });
    expect(readZips('501').zips).toEqual(['00501']);
  });
  it('is in the saved list even when no health center named it', () => {
    expect(notNamedLine('99999', [2024, 2025])).toBe(`99999,,${NOT_NAMED},,,${Array(6).fill(NOT_LISTED).join()}\n`);
    expect(parse(notNamedLine('99999', zipYears()))[0]).toHaveLength(tableHead(zipYears()).length);
    expect(script).toContain('[notNamedLine(f.zip, years)]');
  });
  it('names what is not a ZIP code, and counts what is past the most one lookup takes', () => {
    expect(readZips('Providence 12 123456 02907').not).toEqual(['Providence', '12', '123456']);
    const many = Array.from({ length: MOST_ZIPS + 5 }, (_, i) => String(10_000 + i)).join(' ');
    expect([readZips(many).zips.length, readZips(many).over]).toEqual([MOST_ZIPS, 5]);
  });
  it('goes into the address and comes back the same, and no other address is read as a lookup', () => {
    expect(zipsOfHash(hashOf(['02907', '00603']))).toEqual(['02907', '00603']);
    expect(zipsOfHash('#02907%2C02908')).toEqual(['02907', '02908']);
    for (const other of ['', '#', '#states-table', '#029', '#02907,', '#02907,x', '#<b>']) expect(zipsOfHash(other)).toEqual([]);
  });
  it('asks only for a file named by the first two digits', () => {
    expect(lookupAddress(firstTwo('02907'))).toBe(`${ZIPS_DATA}02.js`);
    expect(script.match(/import\(/g)!.length).toBe(1);
    expect(script).toContain('lookupAddress(first)');
    expect(script).toContain('load(firstTwo(zip))');
    expect(script).not.toMatch(/fetch|sendBeacon|localStorage|sessionStorage|location\.search/);
  });
  it('counts health centers by the rows a ZIP code has in a year, hidden ones too', () => {
    expect(centersIn([[0, [null, 'h']], [1, [20, 'b']], [2, [null, null]]], 1)).toBe(2);
    expect(centersIn([[0, [null, 'h']], [1, [20, 'b']]], 0)).toBe(1);
  });
});

describe('the page', () => {
  it('types no figure by hand: every number of three digits or more in its words is counted or named here', () => {
    const body = page.replace(/^---[\s\S]*?\n---\n/, '').replace(/\{[^{}]*\}/g, '');
    const allowed = new Set(['330']);
    const typed = [...body.replace(/<[^>]*>/g, ' ').matchAll(/\b\d[\d,.]{2,}\b/g)].map((m) => m[0]).filter((n) => !allowed.has(n) && !/^20(24|25)$/.test(n));
    expect(typed).toEqual([]);
  });
  it('keeps the site’s words: no dash as punctuation, no ranking word', () => {
    const body = page.replace(/^---[\s\S]*?\n---\n/, '');
    expect(body).not.toMatch(/[—–]|\b(highest|lowest|best|worst)\b|\btop\s/i);
  });
});
