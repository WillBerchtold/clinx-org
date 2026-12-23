import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import {
  COMPARED,
  ENOUGH,
  PAYERS,
  PAYERS_FILES,
  SINCE,
  cents,
  checkFindings,
  comparedStates,
  countryEach,
  countryMiddle,
  countryOff,
  covidLineYears,
  forOne,
  isWithheld,
  lineWords,
  medicaidDollar,
  middleIn,
  middleOf,
  moneyOf,
  pagedStates,
  patientDollar,
  payersCenterPath,
  payersCenters,
  payersFile,
  payersStates,
  perDollar,
  perMedicaidPatient,
  publishedYears,
  readAmount,
  sameCenters,
  sameLine,
  sideBySide,
  sinceWithheld,
  tableOf,
  withoutEarlier,
  yearCounts,
  type PayerId,
} from '../src/lib/hc-payers';

// The second count. It shares no code with the loader: it reads every health center's file itself and finds the cells
// by HRSA's line numbers without regard to case. A report is withheld when no cell of the table can be read as a number.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src', 'data', 'health-centers', 'records', 'centers');
type Row = { key: string; year: number; state: string; patients: number; open: boolean; hidden: number; at: (id: string) => number | undefined; raw: Map<string, string> };
const header = parseCsv(readFileSync(join(dir, '..', 'health-centers.csv'), 'utf8'));
const stateOf = new Map(header.map((h) => [`${h['health_center']}/${h['year']}`, h]));
const again: Row[] = [];
for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as { key: string; years: Record<string, { values: Record<string, string> }> };
  for (const [year, report] of Object.entries(doc.years)) {
    const raw = new Map(Object.entries(report.values).map(([id, v]) => [id.toUpperCase(), v]));
    const cells = [...raw].filter(([id]) => id.startsWith('T9D_'));
    const at = (id: string): number | undefined => {
      const v = raw.get(id);
      return v !== undefined && /^\d/.test(v) ? Number(v) : undefined;
    };
    again.push({ key: doc.key, year: Number(year), state: stateOf.get(`${doc.key}/${year}`)!['state']!, patients: at('T3B_L8_CD')!, open: cells.some(([, v]) => /^\d/.test(v)), hidden: cells.filter(([, v]) => v === '---').length, at, raw });
  }
}
const years = [...new Set(again.map((r) => r.year))].sort((a, b) => a - b);
const last = years[years.length - 1]!;
const since = years.filter((y) => y >= SINCE);
const LINE: Record<PayerId, number> = { medicaid: 3, medicare: 6, public: 9, private: 12, patients: 13, all: 14 };
const IDS = Object.keys(LINE) as PayerId[];
const inYear = (year: number): Row[] => again.filter((r) => r.year === year);
const openIn = (year: number): Row[] => inYear(year).filter((r) => r.open);
const ratioOf = (r: Row, id: PayerId): number | undefined => {
  const [a, b] = [r.at(`T9D_L${LINE[id]}_CA`), r.at(`T9D_L${LINE[id]}_CB`)];
  return a === undefined || a === 0 || b === undefined ? undefined : b / a;
};
/** The median the long way: the value with as many at or under it as at or over it, or the mean of the two in the middle. */
const median = (values: readonly (number | undefined)[]): number => {
  const v = values.filter((x): x is number => x !== undefined).sort((a, b) => a - b);
  return v.length % 2 === 1 ? v[(v.length - 1) / 2]! : (v[v.length / 2 - 1]! + v[v.length / 2]!) / 2;
};
const total = (rows: readonly Row[], id: string): number => rows.reduce((t, r) => t + (r.at(id) ?? 0), 0);
const byKey = new Map<string, Row[]>();
for (const r of again) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
const panel = [...byKey.values()].filter((rows) => since.every((y) => rows.some((r) => r.year === y && r.open)));
const panelIn = (year: number): Row[] => panel.map((rows) => rows.find((r) => r.year === year)!);
const table = (name: string): Record<string, string>[] => parseCsv(payersFile(name));

describe('who is published', () => {
  it('has the reports, the published and the withheld tables, and the share of patients of a second count', () => {
    for (const y of yearCounts()) {
      const rows = inYear(y.year);
      expect([y.reports, y.published, y.withheld]).toEqual([rows.length, openIn(y.year).length, rows.filter((r) => !r.open).length]);
      expect(y.patients).toBeCloseTo(openIn(y.year).reduce((t, r) => t + r.patients, 0) / rows.reduce((t, r) => t + r.patients, 0), 10);
    }
  });
  it('sets the two groups side by side from tables that are open for all', () => {
    const [open, hidden] = [openIn(last), inYear(last).filter((r) => !r.open)];
    const s = sideBySide();
    for (const [g, rows] of [[s.published, open], [s.withheld, hidden]] as const) {
      expect(g.centers).toBe(rows.length);
      expect(g.size).toBe(median(rows.map((r) => r.patients)));
      expect(g.urban).toBeCloseTo(rows.filter((r) => stateOf.get(`${r.key}/${last}`)!['urban_rural'] === 'Urban').length / rows.length, 10);
      const patients = rows.reduce((t, r) => t + r.patients, 0);
      for (const [kind, line] of [['none', 7], ['medicaid', 8], ['medicare', 9], ['private', 11]] as const) expect(g.insured[kind], kind).toBeCloseTo((total(rows, `T4_L${line}_CA`) + total(rows, `T4_L${line}_CB`)) / patients, 10);
    }
  });
  it('says how many of the withheld the check of the first year reaches', () => {
    const before = new Set(openIn(SINCE).map((r) => r.key));
    const hidden = inYear(last).filter((r) => !r.open);
    expect(sinceWithheld('all').since.n).toBe(hidden.filter((r) => before.has(r.key)).length);
    expect(yearCounts().find((y) => y.year === last)!.withheld).toBe(hidden.length);
  });
  it('compares the first year of those still published with that of those withheld since', () => {
    const now = new Map(inYear(last).map((r) => [r.key, r.open]));
    for (const id of [...COMPARED, 'all'] as const) {
      const before = openIn(SINCE).filter((r) => now.has(r.key));
      expect(sinceWithheld(id).still.middle).toBeCloseTo(median(before.filter((r) => now.get(r.key)).map((r) => ratioOf(r, id))), 10);
      expect(sinceWithheld(id).since.middle).toBeCloseTo(median(before.filter((r) => !now.get(r.key)).map((r) => ratioOf(r, id))), 10);
    }
  });
});

describe('collected for each dollar charged', () => {
  it('has the middle of every payer and year of a second count', () => {
    for (const year of years)
      for (const id of IDS) {
        const values = openIn(year).map((r) => ratioOf(r, id));
        expect(countryMiddle(year, id).n, `${id} ${year}`).toBe(values.filter((v) => v !== undefined).length);
        expect(countryMiddle(year, id).middle, `${id} ${year}`).toBeCloseTo(median(values), 10);
      }
  });
  it('says how many were paid more by Medicaid than they charged it', () => {
    const over = openIn(last).filter((r) => (r.at('T9D_L3_CB') ?? 0) > r.at('T9D_L3_CA')! && r.at('T9D_L3_CA')! > 0).length;
    expect(payersCenters().filter((c) => (perDollar(tableOf(c, last)?.by.medicaid) ?? 0) > 1).length).toBe(over);
  });
  it('follows the same health centers in every year', () => {
    expect(sameCenters().map((c) => c.key).sort()).toEqual(panel.map((rows) => rows[0]!.key).sort());
    for (const id of [...COMPARED, 'all'] as const) {
      const withAll = panel.filter((rows) => since.every((y) => ratioOf(rows.find((r) => r.year === y)!, id) !== undefined));
      const line = sameLine(id);
      expect(line.n).toBe(withAll.length);
      for (const y of line.years) expect(y.middle, `${id} ${y.year}`).toBeCloseTo(median(withAll.map((rows) => ratioOf(rows.find((r) => r.year === y.year)!, id))), 10);
    }
    expect(() => sameLine('public')).toThrow('rule 6');
    expect(covidLineYears()).toEqual([2021, 2022]);
  });
  it('has the page’s middles in the file by payer: the same health centers in every year, and no other public programs there', () => {
    const rows = table('by-payer.csv');
    const group = (name: string) => rows.filter((r) => r['group'] === name);
    const [open, every] = [group('every health center published for the year'), group(`published in every year from ${SINCE}`)];
    expect(open.length + every.length).toBe(rows.length);
    expect(open).toHaveLength(since.length * PAYERS.length);
    expect(every).toHaveLength(since.length * (PAYERS.length - 1));
    for (const p of PAYERS) {
      for (const year of since) {
        const row = open.find((r) => r['payer'] === p.name && r['year'] === String(year))!;
        const m = countryMiddle(year, p.id);
        expect([row['health_centers_counted'], ...['lower_quarter', 'middle', 'upper_quarter'].map((q) => forOne(Number(row[`collected_per_dollar_charged_${q}`])))], `${p.id} ${year}`).toEqual([String(m.n), ...[m.low, m.middle, m.high].map(forOne)]);
      }
      const line = every.filter((r) => r['payer'] === p.name);
      if (p.id === 'public') { expect(line).toEqual([]); continue; }
      const id = p.id;
      const withAll = panel.filter((x) => since.every((y) => ratioOf(x.find((r) => r.year === y)!, id) !== undefined));
      expect(line.map((r) => [r['year'], r['health_centers_counted'], forOne(Number(r['collected_per_dollar_charged_middle']))]), id).toEqual(sameLine(id).years.map((y) => [String(y.year), String(sameLine(id).n), forOne(y.middle)]));
      for (const r of line) expect(Number(r['collected_per_dollar_charged_middle']), `${id} ${r['year']}`).toBeCloseTo(median(withAll.map((x) => ratioOf(x.find((o) => o.year === Number(r['year']))!, id))), 3);
    }
  });
  it('writes a blank and a 0 as what they are', () => {
    expect(lineWords({ charged: null, collected: null })).toBe('No entry');
    expect(lineWords({ charged: 100, collected: null })).toBe('No entry');
    expect(lineWords({ charged: 0, collected: 0 })).toBe('No charges');
    expect(lineWords({ charged: 200, collected: 0 })).toBe('$0.00');
    expect(lineWords({ charged: 100, collected: 250 })).toBe('$2.50');
    expect(forOne(1204.4)).toBe('$1,204');
    expect(forOne(0.0004)).toBe('Under $0.01');
    expect(forOne(0)).toBe('$0.00');
    expect(cents(0.827)).toBe('83 cents');
    expect(() => cents(1.2)).toThrow('other words');
  });
});

describe('the dollars together', () => {
  it('are the sums of a second count, for the two groups', () => {
    for (const id of IDS) expect(moneyOf('published', last, id)).toEqual({ charged: total(openIn(last), `T9D_L${LINE[id]}_CA`), collected: total(openIn(last), `T9D_L${LINE[id]}_CB`) });
    for (const year of since) for (const id of IDS) expect(moneyOf('same', year, id)).toEqual({ charged: total(panelIn(year), `T9D_L${LINE[id]}_CA`), collected: total(panelIn(year), `T9D_L${LINE[id]}_CB`) });
  });
  it('split a dollar charged to patients into parts that add up to it', () => {
    for (const [who, rows, year] of [['published', openIn(last), last], ...since.map((y) => ['same', panelIn(y), y] as const)] as const) {
      const d = patientDollar(who, year);
      expect([d.charged, d.collected, d.sliding, d.badDebt]).toEqual(['CA', 'CB', 'CE', 'CF'].map((c) => total(rows, `T9D_L13_${c}`)));
      expect(d.collected + d.sliding + d.badDebt + d.rest).toBe(d.charged);
    }
    for (const [what, c] of [['sliding', 'CE'], ['badDebt', 'CF']] as const)
      expect(countryOff(last, what).middle).toBeCloseTo(median(openIn(last).map((r) => (r.at(`T9D_L13_${c}`) === undefined || !r.at('T9D_L13_CA') ? undefined : r.at(`T9D_L13_${c}`)! / r.at('T9D_L13_CA')!))), 10);
  });
  it('split Medicaid’s money into parts that add up to it, and take earlier years out of the middle', () => {
    const line = panel.filter((rows) => since.every((y) => ratioOf(rows.find((r) => r.year === y)!, 'medicaid') !== undefined));
    for (const year of since) {
      const d = medicaidDollar(year);
      expect([d.collected, d.current, d.earlier, d.other, d.paidBack]).toEqual(['CB', 'CC1', 'CC2', 'CC3', 'CC4'].map((c) => total(panelIn(year), `T9D_L3_${c}`)));
      expect(d.usual + d.current + d.earlier + d.other).toBe(d.collected);
      const without = line.map((rows) => rows.find((r) => r.year === year)!).map((r) => (r.at('T9D_L3_CB')! - (r.at('T9D_L3_CC2') ?? 0)) / r.at('T9D_L3_CA')!);
      expect(withoutEarlier(year)).toBeCloseTo(median(without), 10);
    }
  });
});

describe('for each Medicaid patient', () => {
  it('divides line 3 of the money by line 8 of the patients, where both ages are printed', () => {
    const each = (r: Row, c: string): number | undefined => {
      const [adults, children, money] = [r.at('T4_L8_CB'), r.at('T4_L8_CA'), r.at(`T9D_L3_${c}`)];
      return adults === undefined || children === undefined || money === undefined || adults + children === 0 ? undefined : money / (adults + children);
    };
    const all = panel.filter((rows) => since.every((y) => ['CA', 'CB'].every((c) => each(rows.find((r) => r.year === y)!, c) !== undefined)));
    const p = perMedicaidPatient();
    expect(p.n).toBe(all.length);
    for (const y of p.years) {
      const rows = all.map((x) => x.find((r) => r.year === y.year)!);
      expect(y.collected.middle).toBeCloseTo(median(rows.map((r) => each(r, 'CB'))), 8);
      expect(y.charged.middle).toBeCloseTo(median(rows.map((r) => each(r, 'CA'))), 8);
    }
    expect(countryEach(last).middle).toBeCloseTo(median(openIn(last).map((r) => each(r, 'CB'))), 8);
  });
});

describe('what stays withheld', () => {
  it('is always a whole table: never one cell of it', () => {
    for (const r of again) expect(r.open ? r.hidden : 0, `${r.key} ${r.year}`).toBe(0);
    expect(isWithheld('row_withheld_unnamed', ['---', '---'], 'x')).toBe(true);
    expect(isWithheld('row_present', ['---', '---'], 'x')).toBe(true);
    expect(isWithheld('row_present', ['5', '-'], 'x')).toBe(false);
    for (const [status, cells] of [['row_present', ['5', '---']], ['row_missing', ['5']], [undefined, ['5']], ['row_present', undefined]] as const)
      if (cells) expect(() => isWithheld(status, cells, 'x')).toThrow('Table 9D');
  });
  it('is in no figure: the published reports are the open ones, and a mark is not read as a number', () => {
    const open = new Set(again.filter((r) => r.open).map((r) => `${r.key}/${r.year}`));
    expect(new Set(payersCenters().flatMap((c) => publishedYears(c).map((y) => `${c.key}/${y}`)))).toEqual(open);
    for (const mark of ['---', '--', '', null, undefined, '-5', '1.5', '1e+20']) expect(() => readAmount(mark, 'x')).toThrow('x:');
    expect(readAmount('-', 'x')).toBeNull();
    expect(readAmount('1.5e+06', 'x')).toBe(1_500_000);
  });
  it('is marked in the file of health centers, in every column, with one row for each report', () => {
    const rows = table('centers.csv');
    expect(rows).toHaveLength(again.length);
    const [money, seen] = [Object.keys(rows[0]!).filter((c) => /^(medicaid|medicare|other_public|private|patients|all)_/.test(c)), new Map(rows.map((r) => [`${r['health_center']}/${r['year']}`, r]))];
    expect(money).toHaveLength(20);
    for (const r of again) {
      const row = seen.get(`${r.key}/${r.year}`)!;
      expect(row['table']).toBe(r.open ? 'published' : 'withheld');
      if (!r.open) for (const c of money) expect(row[c]).toBe('withheld');
      else for (const [name, id] of [['medicaid', 'medicaid'], ['medicare', 'medicare'], ['other_public', 'public'], ['private', 'private'], ['patients', 'patients'], ['all', 'all']] as const) {
        expect(row[`${name}_charged`]).toBe(String(r.at(`T9D_L${LINE[id]}_CA`) ?? '-'));
        expect(row[`${name}_collected`]).toBe(String(r.at(`T9D_L${LINE[id]}_CB`) ?? '-'));
      }
    }
  });
});

describe('the smallest group', () => {
  it('has ten health centers: a middle of fewer is not given', () => {
    expect(ENOUGH).toBe(10);
    expect(middleOf(Array.from({ length: 9 }, (_, i) => i))).toBeUndefined();
    expect(middleOf([...Array.from({ length: 9 }, (_, i) => i), undefined, undefined])).toBeUndefined();
    expect(middleOf(Array.from({ length: 10 }, (_, i) => i))).toEqual({ n: 10, low: 2.25, middle: 4.5, high: 6.75 });
  });
  it('holds in every state, year and payer, and in every file', () => {
    for (const s of payersStates())
      for (const year of years)
        for (const id of IDS) {
          const values = openIn(year).filter((r) => r.state === s.code).map((r) => ratioOf(r, id)).filter((v) => v !== undefined);
          const m = middleIn(s.centers, year, id);
          if (values.length < 10) expect(m, `${s.code} ${year} ${id}`).toBeUndefined();
          else expect(m!.middle, `${s.code} ${year} ${id}`).toBeCloseTo(median(values), 10);
        }
    for (const r of table('states.csv')) for (const p of ['medicaid', 'medicare', 'other_public', 'private', 'patients', 'all']) {
      const [n, v] = [r[`${p}_health_centers`]!, r[`${p}_collected_per_dollar_charged_middle`]!];
      if (n === 'too few') expect(v).toBe('too few');
      else expect(Number(n)).toBeGreaterThanOrEqual(10);
    }
    for (const r of table('by-payer.csv')) expect(Number(r['health_centers_counted'])).toBeGreaterThanOrEqual(100);
    expect(comparedStates().map((s) => s.code)).toEqual(payersStates().filter((s) => openIn(last).filter((r) => r.state === s.code).length >= 10).map((s) => s.code));
  });
  it('has dollars for the two groups only', () => {
    expect(Object.keys(table('states.csv')[0]!).filter((c) => /dollars|_charged$|_collected$/.test(c))).toEqual([]);
    const page = readFileSync(join(root, 'src/pages/health-centers/payers/[st]/index.astro'), 'utf8');
    for (const word of ['moneyOf', 'patientDollar', 'medicaidDollar', 'bigDollars']) expect(page).not.toContain(word);
  });
});

describe('the pages', () => {
  it('stand on findings that hold', () => expect(checkFindings).not.toThrow());
  it('give a state a page where a table was published in some year, and a health center a place there only then', () => {
    const open = new Set(again.filter((r) => r.open).map((r) => r.key));
    expect(pagedStates().map((s) => s.code).sort()).toEqual([...new Set(again.filter((r) => open.has(r.key)).map((r) => r.state))].sort());
    for (const c of payersCenters()) expect(payersCenterPath(c.key) !== undefined, c.key).toBe(open.has(c.key));
  });
  it('offer each file with one header and full rows', () => {
    for (const f of PAYERS_FILES) {
      const rows = table(f.name);
      expect(rows.length, f.name).toBeGreaterThan(4);
      for (const r of rows) for (const v of Object.values(r)) expect(v, f.name).not.toMatch(/^(undefined|NaN|null|)$/);
    }
    expect(PAYERS).toHaveLength(6);
  });
});
