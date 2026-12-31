import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cellsOf, costReportProblems, readCostReports, reportRow } from '../scripts/cost-reports.mjs';
import { withoutPrintedHcWords, costReportNames, BANNED } from '../scripts/hc/printed-words.mjs';
import {
  COST_FILES,
  SMALLEST_GROUP,
  aboveWithExtra,
  baseRate,
  bySize,
  byKind,
  costCenters,
  costFile,
  costStates,
  filedAs,
  group,
  lastWhole,
  listed,
  middlePayment,
  nationalYear,
  ordinary,
  point,
  repeatedReports,
  sameFilers,
  stateCsv,
  stateMoves,
  stateReports,
  stateYear,
  tables,
  withoutLowPayments,
  yearPairs,
  yearsInWords,
} from '../src/lib/hc-cost-visits';
import page from '../src/pages/health-centers/cost-per-visit/index.astro?raw';
import statePage from '../src/pages/health-centers/cost-per-visit/[st]/index.astro?raw';

/**
 * The cost per visit pages, counted a second way: from the text of the tables, with a reader and a middle of this
 * file's own, in whole cents. Nothing here uses the page's loader except to compare with it.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const at = (name: string): string => join(root, 'src', 'data', 'medicare-cost-reports', name);
const lines = (name: string): string[][] => readFileSync(at(name), 'utf8').trimEnd().split('\n').slice(1).map((l) => l.split(','));
/** table, number, begin, end, status, covers, kind, visits, cost, per visit, Medicare visits, payments: none holds a comma. */
const reports = lines('reports.csv');
const state = new Map(lines('centers.csv').map((c) => [c[0]!, c[1]!]));
const factor = new Map(lines('area-factors.csv').map((f) => [`${f[0]} ${f[1]}`, Math.round(Number(f[4]) * 1000)]));
/** CMS's base rates in cents, typed here from its notices and rules. */
const RATE: Record<number, number> = { 2019: 16977, 2020: 17350, 2021: 17645, 2022: 18016, 2023: 18719, 2024: 19599, 2025: 20265, 2026: 20772 };
const cents = (r: string[]): number => Math.round(Number(r[9]) * 100);
const length = (r: string[]): number => (new Date(`${r[3]}T00:00:00Z`).getTime() - new Date(`${r[2]}T00:00:00Z`).getTime()) / 864e5 + 1;
const year = (y: number): string[][] => reports.filter((r) => r[0] === String(y) && r[9] !== '' && length(r) > 349 && length(r) < 381);
/** Twice the middle, in cents, so that it is a whole number for an even count too. */
const twiceMiddle = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!;
};
const above = (r: string[]): boolean => {
  const ends = Number(r[3]!.slice(0, 4));
  return cents(r) > Math.round((RATE[ends]! * factor.get(`${ends} ${state.get(r[1]!)}`)!) / 1000);
};
const same = (a: number, cents2: number): void => expect(Math.round(a * 200)).toBe(cents2);

describe('the national figures, counted a second time', () => {
  it('have the rates CMS states', () => {
    for (const [y, c] of Object.entries(RATE)) expect(Math.round(baseRate(Number(y)) * 100)).toBe(c);
  });
  it('give the same middle, the same number of reports and the same number above the rate in every year', () => {
    for (const y of tables().filter((t) => t <= lastWhole())) {
      const mine = year(y);
      const page = nationalYear(y);
      expect(page.reports).toBe(mine.length);
      same(page.middle, twiceMiddle(mine.map(cents)));
      expect(page.above).toBe(mine.filter(above).length);
    }
  });
  it('are, for the reports of 2024, the figures the page was written with', () => {
    const y = nationalYear(2024);
    expect([y.reports, y.above, Math.round(y.quarter), Math.round(y.middle), Math.round(y.threeQuarters)]).toEqual([1790, 1507, 233, 297, 410]);
    expect(lastWhole()).toBe(2024);
    expect(aboveWithExtra(2024)).toBe(year(2024).filter((r) => cents(r) > Math.round((Math.round((RATE[Number(r[3]!.slice(0, 4))]! * factor.get(`${r[3]!.slice(0, 4)} ${state.get(r[1]!)}`)!) / 1000) * 13416) / 10000)).length);
  });
  it('count the reports that share their visits and cost with a report under another Medicare number', () => {
    const mine = year(2024).filter((r) => /^[1-9]\d*$/.test(r[7]!) && Number(r[8]) > 0);
    const twins = mine.filter((r) => mine.some((o) => o[1] !== r[1] && o[7] === r[7] && o[8] === r[8]));
    expect([twins.length, new Set(twins.map((r) => `${r[7]} ${r[8]}`)).size]).toEqual([32, 12]);
    expect(repeatedReports(2024)).toBe(twins.length);
  });
  it('give the same middle payment and count of costs above it', () => {
    const both = year(lastWhole()).filter((r) => /^\d+$/.test(r[10]!) && Number(r[10]) > 0 && Number(r[11]) > 0);
    const paid = middlePayment(lastWhole());
    expect(paid.reports).toBe(both.length);
    expect(paid.costAbove).toBe(both.filter((r) => Number(r[9]) * Number(r[10]) > Number(r[11])).length);
    const values = both.map((r) => Number(r[11]) / Number(r[10])).sort((a, b) => a - b);
    expect(paid.middle).toBeCloseTo((values[Math.floor((values.length - 1) / 2)]! + values[Math.ceil((values.length - 1) / 2)]!) / 2, 6);
  });
  it('give the same count of payments under half the base rate, and the same figures without them', () => {
    const y = lastWhole();
    const both = year(y).filter((r) => /^\d+$/.test(r[10]!) && Number(r[10]) > 0 && Number(r[11]) > 0);
    const rest = both.filter((r) => Number(r[11]) * 200 >= Number(r[10]) * RATE[y]!);
    const shown = withoutLowPayments(y);
    expect([shown.low, shown.reports]).toEqual([both.length - rest.length, rest.length]);
    expect(shown.costAbove).toBe(rest.filter((r) => Number(r[9]) * Number(r[10]) > Number(r[11])).length);
    const values = rest.map((r) => Number(r[11]) / Number(r[10])).sort((a, b) => a - b);
    expect(shown.middle).toBeCloseTo((values[Math.floor((values.length - 1) / 2)]! + values[Math.ceil((values.length - 1) / 2)]!) / 2, 6);
  });
  it('bear out every word on how the middle cost and the rate moved, over all the years and in the last one', () => {
    const words = yearsInWords();
    const all = tables().filter((t) => t <= lastWhole());
    const [from, before, to] = [all[0]!, all.at(-2)!, all.at(-1)!];
    const middle = (y: number): number => twiceMiddle(year(y).map(cents));
    const said = /^From (\d+) to (\d+) the middle cost (rose|fell) (under 1|\d+)% and the base rate (?:(rose|fell) )?(under 1|\d+)%\. In the last year (it went the other way: )?the rate (rose|fell) (under 1|\d+)% and the middle (?:(rose|fell) )?(under 1|\d+)%\. The share above the rate was (\d+)% in (\d+), (\d+)% in (\d+) and (\d+)% in (\d+)\.$/.exec(words);
    expect(said, words).not.toBeNull();
    const [, a, b, wayCost, cost, wayRate, rate, turned, lastWayRate, lastRate, lastWayCost, lastCost, ...shares] = said!;
    expect([Number(a), Number(b)]).toEqual([from, to]);
    const check = (way: string, size: string, was: number, is: number): void => {
      const change = ((is - was) * 100) / was;
      expect(way, words).toBe(change >= 0 ? 'rose' : 'fell');
      if (size === 'under 1') expect(Math.abs(change)).toBeLessThan(1);
      else expect(Math.abs(Math.abs(change) - Number(size)), words).toBeLessThanOrEqual(0.5);
    };
    check(wayCost!, cost!, middle(from), middle(to));
    check(wayRate ?? wayCost!, rate!, RATE[from]!, RATE[to]!);
    check(lastWayRate!, lastRate!, RATE[before]!, RATE[to]!);
    check(lastWayCost ?? lastWayRate!, lastCost!, middle(before), middle(to));
    // "The other way" is said only when one led over all the years and the other in the last.
    const ledAll = middle(to) * RATE[from]! > middle(from) * RATE[to]!;
    const ledLast = middle(to) * RATE[before]! > middle(before) * RATE[to]!;
    expect(turned !== undefined).toBe(ledAll !== ledLast);
    const shareOf = (y: number): string => String(Math.round((year(y).filter(above).length * 100) / year(y).length));
    expect(shares).toEqual([shareOf(from), String(from), shareOf(before), String(before), shareOf(to), String(to)]);
    expect(page).toContain('point={yearsInWords()}');
  });
  it('follow the same Medicare numbers from the first year to the last', () => {
    const years = tables().filter((t) => t <= lastWhole());
    const by = years.map((y) => new Map(year(y).map((r) => [r[1]!, cents(r)])));
    const numbers = [...by[0]!.keys()].filter((n) => by.every((m) => m.has(n)));
    expect(sameFilers().numbers).toBe(numbers.length);
    for (const [i, y] of sameFilers().years.entries()) same(y.middle, twiceMiddle(numbers.map((n) => by[i]!.get(n)!)));
  });
  it('split every report once by size and once by kind', () => {
    const all = nationalYear(lastWhole()).reports;
    for (const groups of [bySize(lastWhole()), byKind(lastWhole())]) expect(groups.reduce((n, g) => n + g.group.reports, 0)).toBe(all);
    const small = year(lastWhole()).filter((r) => Number(r[7]) < 5000);
    same(bySize(lastWhole())[0]!.group.middle, twiceMiddle(small.map(cents)));
  });
  it('count the back-to-back reports that moved by more than a quarter', () => {
    const long = reports.filter((r) => Number(r[0]) <= lastWhole() && r[9] !== '' && length(r) > 349 && length(r) < 381);
    const starts = new Map(long.map((r) => [`${r[1]} ${r[2]}`, r]));
    let [pairs, moved] = [0, 0];
    for (const r of long) {
      const next = starts.get(`${r[1]} ${new Date(new Date(`${r[3]}T00:00:00Z`).getTime() + 864e5).toISOString().slice(0, 10)}`);
      if (!next) continue;
      pairs += 1;
      if (4 * cents(next) > 5 * cents(r) || 5 * cents(next) < 4 * cents(r)) moved += 1;
    }
    expect(yearPairs()).toEqual({ pairs, moved });
  });
});

describe('the states', () => {
  it('hold every Medicare number once, and the counts of the states add up to the country', () => {
    expect(costStates().reduce((n, s) => n + s.centers.length, 0)).toBe(state.size);
    expect(costStates().reduce((n, s) => n + stateReports(s, lastWhole()).length, 0)).toBe(year(lastWhole()).length);
  });
  it('are described only with enough reports, by the same middle', () => {
    for (const s of costStates()) {
      const mine = year(lastWhole()).filter((r) => state.get(r[1]!) === s.code);
      const shown = stateYear(s, lastWhole());
      expect(shown === null, s.code).toBe(mine.length < SMALLEST_GROUP);
      if (shown) same(shown.middle, twiceMiddle(mine.map(cents)));
    }
    expect(group([])).toBeNull();
  });
  it('move from one year to the next as the page says', () => {
    const middleOf = (y: number, st: string): number | null => {
      const values = year(y).filter((r) => state.get(r[1]!) === st).map(cents);
      return values.length < 10 ? null : twiceMiddle(values);
    };
    const both = [...new Set(state.values())].map((st) => [middleOf(2023, st), middleOf(2024, st)]).filter((m): m is [number, number] => m[0] !== null && m[1] !== null);
    expect(stateMoves(2024)).toEqual({ states: both.length, moved: both.filter(([a, b]) => b * 100 > a * 105 || b * 100 < a * 95).length });
  });
  it('show a center’s figure exactly as the table has it, and the longer of two reports', () => {
    for (const c of costCenters().filter((_, i) => i % 50 === 0)) {
      for (const y of tables()) {
        const mine = reports.filter((r) => r[1] === c.number && r[0] === String(y) && r[9] !== '').sort((a, b) => length(b) - length(a));
        expect(listed(c, y)?.perVisit ?? null).toBe(mine[0] ? Number(mine[0][9]) : null);
      }
    }
  });
});

describe('the names', () => {
  const read = (name: string): string[][] => readFileSync(at(name), 'utf8').trimEnd().split('\n').slice(1).map((l) => cellsOf(l));
  const latest = new Map(read('centers.csv').map((c) => [c[0]!, [c[2]!, c[3]!]]));
  const others = new Map(read('other-names.csv').map((o) => [`${o[0]} ${o[1]} ${o[2]}`, [o[3]!, o[4]!]]));
  it('are, on every row of the state files, the name and the city of that row’s own report', () => {
    const own = new Map(reports.map((r) => [`${r[0]} ${r[1]} ${r[2]}`, others.get(`${r[0]} ${r[1]} ${r[2]}`) ?? latest.get(r[1]!)!]));
    let rows = 0;
    for (const s of costStates()) {
      for (const cells of stateCsv(s.code).trimEnd().split('\n').slice(1).map((l) => cellsOf(l))) {
        const mine = own.get(`${cells[3]} ${cells[0]} ${cells[4]}`)!;
        expect(cells[1], cells.join()).toBe(mine[0]);
        expect(cells[2], cells.join()).toBe(ordinary(mine[1]!.replace(/ [A-Z]{2} \d{5}(-\d{4})?$/, '')));
        rows += 1;
      }
    }
    expect(rows).toBe(reports.length);
    // Each report listed apart differs from the latest one, and is a report of the table.
    for (const [key, [name, city]] of others) {
      const number = key.split(' ')[1]!;
      expect(name !== latest.get(number)![0] || city !== latest.get(number)![1], key).toBe(true);
      expect(own.has(key), key).toBe(true);
    }
  });
  it('are the ones CMS’s file has where a number changed its name, typed here from Worksheet S-1', () => {
    const named = (st: string, number: string): string[] => stateCsv(st).split('\n').map((l) => cellsOf(l)).filter((c) => c[0] === number).map((c) => `${c[3]} ${c[1]}`);
    expect(named('GA', '111967')).toEqual(expect.arrayContaining(['2021 NORTH GEORGIA HEALTHCARE CENTER', '2022 NORTH GEORGIA HEALTHCARE CENTER']));
    expect(named('LA', '191017')).toEqual(expect.arrayContaining(['2021 GOCARE COMMUNITY HEALTH CENTER']));
    expect(named('IN', '151864')).toEqual(expect.arrayContaining(['2021 THREE RIVERS HEALTH SERVICES']));
    expect(named('GA', '111967').at(-1)).toContain('TRI-MED FAMILY CARE');
  });
  it('are marked in a list where a year’s report has a clearly different one, and only there', () => {
    const center = (number: string) => costCenters().find((c) => c.number === number)!;
    const shown = tables().slice(-5);
    expect(filedAs(center('111967'), shown)).toBe('2021 and 2022 filed as North Georgia Healthcare Center');
    for (const c of costCenters()) if (c.reports.every((r) => r.filed === c.filed)) expect(filedAs(c, shown), c.number).toBeNull();
  });
  it('fail the check of the tables when a report gets another’s', () => {
    const sources = readCostReports(root);
    const text = sources['other-names.csv']!.replace('NORTH GEORGIA HEALTHCARE CENTER', 'TRI-MED FAMILY CARE INC');
    expect(text).not.toBe(sources['other-names.csv']);
    expect(costReportProblems({ ...sources, 'other-names.csv': text }).join()).toContain('the names are not the ones on the reports');
  });
});

describe('what is kept out', () => {
  const sources = readCostReports(root);
  it('passes the check of the tables, which finds a small count, a changed file and a wrong division', () => {
    expect(costReportProblems(sources)).toEqual([]);
    const row = sources['reports.csv']!.split('\n').find((l) => /^2024,[^,]+,[^,]+,[^,]+,\d,\d+,1,\d{5},/.test(l))!;
    const change = (at: number, value: string): string[] => {
      const cells = row.split(',');
      cells[at] = value;
      return costReportProblems({ ...sources, 'reports.csv': sources['reports.csv']!.replace(row, cells.join(',')) }).filter((p) => !p.includes('hash'));
    };
    expect(change(10, '7').join()).toContain('holds a count of 1 to 10');
    expect(change(9, '1.00').join()).toContain('is not the cost over the visits');
    expect(costReportProblems({ ...sources, 'centers.csv': `${sources['centers.csv']} ` }).join()).toContain('hash differs');
  });
  it('writes no count of 1 to 10 visits, nor a figure it could be worked out from', () => {
    const r = { year: 2024, number: '011800', begin: '2024-01-01', end: '2024-12-31', status: '1', members: 0, kind: '1', visits: '900', cost: '90000', perVisit: '100', medicareMedical: '6', medicareMental: '3', payments: '1500' };
    expect(reportRow(r).slice(7)).toEqual([900, '90000', '100', 'under 11', '']);
    expect(reportRow({ ...r, medicareMedical: '895', medicareMental: '0' }).slice(7)).toEqual([900, '90000', '100', '', '']);
    expect(reportRow({ ...r, visits: '9' }).slice(7)).toEqual(['under 11', '', '', '', '']);
    for (const s of costStates()) for (const l of stateCsv(s.code).trimEnd().split('\n').slice(1)) expect(l).not.toMatch(/,\d{1,2},\d{4}-\d{2}-\d{2},.*,(?:[1-9]|10),\d+,\d+\.\d\d,/);
  });
  it('names no person: the script reads five cells of words, none from the signature or the preparer’s worksheet', () => {
    const script = readFileSync(join(root, 'scripts', 'cost-reports.mjs'), 'utf8');
    expect(script).not.toMatch(/'S[12]00002|'S200/);
    expect([...script.matchAll(/^ {4}'(S\d+ \d+ \d+)':/gm)].map((m) => m[1])).toEqual(['S000001 00400 00100', 'S100001 00100 00100', 'S100001 00300 00100', 'S100001 00300 00200', 'S100001 01500 00100']);
  });
});

describe('the words', () => {
  it('set a name filed in capitals as ordinary words, and keep the names known by their letters', () => {
    expect(ordinary('WOOD RIVER HEALTH SERVICES INC.')).toBe('Wood River Health Services Inc.');
    expect(ordinary('EL CENTRO DE CORAZON')).toBe('El Centro de Corazon');
    expect(ordinary('CHCS OF SOUTHEASTERN IOWA INC.')).toBe('CHCS of Southeastern Iowa Inc.');
    expect(ordinary("ST. JUDE CHILDREN'S CTR")).toBe("St. Jude Children's Ctr");
    expect(ordinary('1ST CHOICE HEALTHCARE')).toBe('1st Choice Healthcare');
    expect(ordinary('KINGS DAUGHTERS MCKINNEY')).toBe('Kings Daughters McKinney');
  });
  it('lets a filed name through the word check on these pages only', () => {
    // Only these pages' own names: reading every part's takes a small machine a while, and the check of the built pages does it.
    const words = { costs: costReportNames(root) };
    const text = 'Broad Top Area Medical Center Inc. Huntingdon';
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/cost-per-visit/pa/index.html', text, words))).toBe(false);
    expect(BANNED.test(withoutPrintedHcWords('/health-centers/cost-per-visit/pa/index.html', 'the highest cost', words))).toBe(true);
    expect(BANNED.test(withoutPrintedHcWords('/data/index.html', text, words))).toBe(true);
  });
  it('say no year or amount by hand, call nothing a loss, and are not set beside HRSA’s cost figures', () => {
    for (const text of [page, statePage]) {
      const body = text.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/`(?:[^`\\]|\\.)*`/g, '');
      expect(body).not.toMatch(/\$\d/);
      expect(body).not.toMatch(/hc-records-costs|hc-cost-tables/);
    }
    expect(page).toContain('does not prove a loss, and it does not prove waste');
    expect(page).toContain('HRSA withholds many centers’ costs there');
    expect(page).toContain('are not HRSA’s figure');
    // A state's page opens with the limit of the comparison, in view under either answer.
    expect(statePage).toContain('caveat={CARE}');
  });
  it('read a cell with a quoted comma', () => {
    expect(cellsOf('"1","A, B ""C""",2')).toEqual(['1', 'A, B "C"', '2']);
  });
  it('take a point between two values', () => {
    expect(point([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(point([4, 1], 0.25)).toBe(1.75);
  });
});

describe('the files', () => {
  it('leave a group too small to describe empty', () => {
    const rows = costFile('states.csv').trimEnd().split('\n').slice(1).map((l) => l.split(','));
    for (const r of rows) expect(r[4] === '', r.join()).toBe(Number(r[3]) < SMALLEST_GROUP);
    expect(COST_FILES.map((f) => f.name)).toEqual(['national.csv', 'states.csv', 'groups.csv']);
  });
});
