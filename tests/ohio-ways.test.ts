import { describe, expect, it } from 'vitest';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { parseCsv } from '../src/lib/csv';
import { LARGEST, dollars } from '../src/lib/ohio-accounting';
import {
  MONEY_COLUMNS, MONEY_CSV, besideCommercial, bridge, clinicEstimates, feeLists, feeSummary, filerWays, inGroup, inLargestSystem, isLargest, mainWay, moneyCsv, partWay, sameInBoth, tablesThat, waysOf, withEstimate,
  type FilerWays,
} from '../src/lib/ohio-ways';
import { administered, contract, inHouse, num, table } from './ohio-recount';

/**
 * Where Ohio's 340B money comes in. Each figure of the page is counted a second time here: from the dataset's own
 * file (tests/ohio-recount.ts), with ordinary numbers and none of the functions the page uses.
 */
const all = filerWays();
const counted = all.filter((r) => r.counted);

// ---- The second count ----
const answers = parseCsv(answersCsv);
const PAYERS = ['commercial', 'medicare', 'medicaid', 'other_third_party', 'uninsured'];
const n = (id: string, schedule: string, line: string): number => num(`${id}|${schedule}|${line}`) ?? 0;
/** The Indeterminate column of the contract pharmacy table, where the form's total is the five payers without it. */
function indeterminate(id: string): { cost: number; paid: number; count: number } | null {
  const [cost, paid] = ['contract_acquisition_cost', 'contract_payments_received'].map((s) => {
    const [own, total] = [n(id, s, 'indeterminate'), n(id, s, 'total')];
    const five = PAYERS.reduce((a, p) => a + n(id, s, p), 0);
    return own > 0 && total !== 0 && Math.abs(five - total) < 0.005 && Math.abs(own - total) >= 1 ? own : 0;
  }) as [number, number];
  return cost > 0 && paid > 0 ? { cost, paid, count: n(id, 'contract_rx_340b', 'indeterminate') } : null;
}
type Way = 'in-house' | 'contract' | 'administered';
const TABLES: Record<Way, [string, string]> = {
  'in-house': ['in_house_acquisition_cost', 'in_house_payments_received'],
  contract: ['contract_acquisition_cost', 'contract_payments_received'],
  administered: ['administered_acquisition_cost', 'administered_payments_total'],
};
const IDS: Way[] = ['in-house', 'contract', 'administered'];
const again = answers.map((r) => {
  const id = r['filing_id']!;
  const extra = indeterminate(id);
  const ways = Object.fromEntries(IDS.map((w) => {
    const add = w === 'contract' && extra ? extra : { cost: 0, paid: 0 };
    const [cost, paid] = [table(id, TABLES[w][0]) + add.cost, table(id, TABLES[w][1]) + add.paid];
    return [w, { cost, paid, counts: cost > 0 && paid > 0, left: cost > 0 && paid > 0 ? paid - cost : 0 }];
  })) as Record<Way, { cost: number; paid: number; counts: boolean; left: number }>;
  const group = /^oh-2025-(dsh|cah|rrc|sch|ped)/.test(id) ? 'hospital' : /^oh-2025-(ch\d|chc|fqhcla)/.test(id) ? 'health-center' : 'other';
  return { id, extra, ways, group, estimate: n(id, 'administered_payments_estimated', 'total'), system: r['shared_text'] === 'Cleveland Clinic', counted: IDS.some((w) => ways[w].counts) };
});
type Again = (typeof again)[number];
const inAgain = again.filter((r) => r.counted);
const add = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const one = (value: number): string => `${value.toFixed(1)}%`;
const shares = (list: readonly Again[]): string[] => {
  const total = add(list.flatMap((r) => IDS.map((w) => r.ways[w].left)));
  return IDS.map((w) => one((100 * add(list.map((r) => r.ways[w].left))) / total));
};
const site = (list: readonly FilerWays[]): string[] => { const w = waysOf(list); return IDS.map((id) => w.by[id].shown); };
/** The middle of a list by its own rule: the one in the middle, or halfway between the two in the middle. */
const median = (list: readonly number[]): number => { const s = [...list].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2; };

describe('which way the money came in', () => {
  it('gives the three shares for each group, counted twice', () => {
    const lists: [string, (r: FilerWays) => boolean, (r: Again) => boolean, number, string[]][] = [
      ['all', () => true, () => true, 184, ['22.8%', '8.7%', '68.5%']],
      ['without the largest', (r) => !isLargest(r), (r) => r.id !== LARGEST, 183, ['30.4%', '13.5%', '56.1%']],
      ['without the seven', (r) => !inLargestSystem(r), (r) => !r.system, 177, ['36.9%', '15.4%', '47.6%']],
      ['hospitals', (r) => r.filer.group === 'hospital', (r) => r.group === 'hospital', 88, ['20.3%', '7.3%', '72.4%']],
      ['hospitals without the largest', (r) => r.filer.group === 'hospital' && !isLargest(r), (r) => r.group === 'hospital' && r.id !== LARGEST, 87, ['26.9%', '11.5%', '61.6%']],
      ['health centers', (r) => r.filer.group === 'health-center', (r) => r.group === 'health-center', 51, ['69.0%', '28.3%', '2.7%']],
      ['other grantees', (r) => r.filer.group === 'other', (r) => r.group === 'other', 45, ['40.2%', '59.1%', '0.7%']],
      ['no estimate', (r) => !withEstimate(r), (r) => r.estimate === 0, 112, ['42.9%', '19.9%', '37.2%']],
    ];
    for (const [name, a, b, filers, want] of lists) {
      expect([counted.filter(a).length, inAgain.filter(b).length], name).toEqual([filers, filers]);
      expect(site(counted.filter(a)), name).toEqual(want);
      expect(shares(inAgain.filter(b)), name).toEqual(want);
    }
    expect(dollars(waysOf(counted).total)).toBe('$7,029,851,171.26');
    expect(add(inAgain.flatMap((r) => IDS.map((w) => r.ways[w].left)))).toBeCloseTo(7029851171.26, 0);
  });

  it('agrees with the plain reading wherever a filer fills both sides of its tables and leaves Indeterminate alone', () => {
    const plain = inAgain.filter((r) => !r.extra && IDS.every((w) => r.ways[w].counts || (r.ways[w].cost === 0 && r.ways[w].paid === 0)));
    expect(plain.length).toBeGreaterThan(140);
    for (const r of plain) expect(add(IDS.map((w) => r.ways[w].left)), r.id).toBeCloseTo(inHouse(r.id) + contract(r.id) + administered(r.id), 1);
  });

  it('counts the estimates and how far apart the hospitals are', () => {
    const e = clinicEstimates(counted);
    expect([e.filers, e.tables, e.share.shown, dollars(e.total)]).toEqual([71, 131, '62.1%', '$4,326,067,234.47']);
    const mine = again.filter((r) => r.ways.administered.counts);
    expect(mine.filter((r) => r.estimate !== 0)).toHaveLength(71);
    expect(one((100 * add(mine.map((r) => r.estimate))) / add(mine.map((r) => r.ways.administered.paid)))).toBe('62.1%');
    const ratio = (r: Again): number => r.ways.administered.paid / r.ways.administered.cost;
    const hospitals = mine.filter((r) => r.group === 'hospital');
    expect([hospitals.length, median(hospitals.map(ratio)).toFixed(2), ratio(mine.find((r) => r.id === LARGEST)!).toFixed(2)]).toEqual([83, '2.10', '9.26']);
  });

  it('finds the way that brought each filer the most', () => {
    const most = (r: Again): Way => IDS.filter((w) => r.ways[w].counts).reduce((a, b) => (r.ways[b].left > r.ways[a].left ? b : a));
    for (const [group, want] of [['hospital', [15, 10, 63]], ['health-center', [34, 17, 0]], ['other', [12, 14, 19]]] as const) {
      expect(IDS.map((w) => inGroup(counted, group).filter((r) => mainWay(r) === w).length), group).toEqual(want);
      expect(IDS.map((w) => inAgain.filter((r) => r.group === group && most(r) === w).length), group).toEqual(want);
    }
  });

  it('adds the Indeterminate column at seven filers and nowhere else', () => {
    const want = ['ch052270', 'chc2657600', 'dsh360012', 'dsh360035', 'dsh360048', 'dsh360137', 'ped363302'].map((id) => `oh-2025-${id}`);
    expect(all.filter((r) => r.added).map((r) => r.filer.id).sort()).toEqual(want);
    expect(again.filter((r) => r.extra).map((r) => r.id).sort()).toEqual(want);
  });

  it('counts the tables with one side missing, and the steps between the two totals', () => {
    const half = (keep: (w: { cost: number; paid: number }) => boolean) => again.flatMap((r) => IDS.filter((w) => !r.ways[w].counts && keep(r.ways[w])).map((w) => ({ r, w })));
    const [cost, paid] = [half((w) => w.cost !== 0), half((w) => w.cost === 0 && w.paid !== 0)];
    expect([tablesThat(all, 'cost only').length, tablesThat(all, 'payments only').length]).toEqual([25, 10]);
    expect([cost.length, new Set(cost.map((t) => t.r.id)).size, paid.length]).toEqual([25, 21, 10]);
    const steps = bridge(all);
    expect([steps.accounting.count, steps.below.count, steps.indeterminate.count]).toEqual([170, 30, 7]);
    expect(dollars(steps.costOnly.amount)).toBe('$107,365,276.95');
    expect(add(cost.map((t) => t.r.ways[t.w].cost - t.r.ways[t.w].paid))).toBeCloseTo(107365276.95, 1);
    expect(dollars(steps.paymentsOnly.amount)).toBe('-$1,489,852.57');
    expect(add(paid.map((t) => t.r.ways[t.w].paid))).toBeCloseTo(1489852.57, 1);
    expect(add(again.map((r) => (r.extra ? r.extra.paid - r.extra.cost : 0)))).toBeCloseTo(28959392.1, 1);
    expect(dollars(steps.indeterminate.amount)).toBe('$28,959,392.10');
  });

  it('finds the filers whose own pharmacy and clinic tables are the same', () => {
    const same = again.filter((r) => r.ways['in-house'].counts && r.ways.administered.counts && r.ways['in-house'].cost === r.ways.administered.cost && r.ways['in-house'].paid === r.ways.administered.paid);
    expect(same.map((r) => r.id).sort()).toEqual(['cah36132200', 'tb44615', 'tb45801std45801fp45801'].map((id) => `oh-2025-${id}`));
    expect(sameInBoth(all).map((r) => r.filer.id).sort()).toEqual(same.map((r) => r.id).sort());
  });

  it('accounts for the filers in no total', () => {
    const out = again.filter((r) => !r.counted);
    expect([out.length, out.filter((r) => IDS.some((w) => r.ways[w].cost !== 0 || r.ways[w].paid !== 0)).length]).toEqual([55, 16]);
    expect(all.length - counted.length).toBe(55);
  });
});

describe('what contract pharmacies and administrators were paid', () => {
  const tables = again.filter((r) => r.ways.contract.counts);
  const above = tables.filter((r) => r.ways.contract.left > 0);
  const toPharmacies = (r: Again): number => n(r.id, 'costs', 'contract_pharmacies');
  const toAdministrators = (r: Again): number => n(r.id, 'costs', 'third_party_administrators');
  const rows = above.map((r) => ({ r, left: r.ways.contract.left, pharmacies: toPharmacies(r), administrators: toAdministrators(r) })).filter((r) => r.pharmacies > 0);
  const lists = feeLists(all);

  it('reads the same filers twice', () => {
    expect([lists.tables.length, lists.above.length, lists.paying.length]).toEqual([114, 111, 105]);
    expect([tables.length, above.length, rows.length]).toEqual([114, 111, 105]);
  });

  it('gives the sums and the middles for each group, counted twice', () => {
    const want: Record<string, string[]> = {
      all: ['16.3%', '6.0%', '27.8%', '10.6%'], hospital: ['13.1%', '3.8%', '31.7%', '7.0%'], 'health-center': ['29.5%', '20.1%', '24.6%', '15.5%'], other: ['24.7%', '1.9%', '25.5%', 'few'],
    };
    for (const [group, figures] of Object.entries(want)) {
      const s = feeSummary(lists.paying.filter((r) => group === 'all' || r.row.filer.group === group));
      expect([s.toPharmacies.shown, s.toAdministrators.shown, one(s.pharmacies!.middle), s.administrators ? one(s.administrators.middle) : 'few'], group).toEqual(figures);
      const mine = rows.filter((r) => group === 'all' || r.r.group === group);
      const left = add(mine.map((r) => r.left));
      const paid = mine.filter((r) => r.administrators > 0);
      expect([one((100 * add(mine.map((r) => r.pharmacies))) / left), one((100 * add(mine.map((r) => r.administrators))) / left), one(median(mine.map((r) => (100 * r.pharmacies) / r.left))), paid.length < 5 ? 'few' : one(median(paid.map((r) => (100 * r.administrators) / r.left)))], group).toEqual(figures);
    }
    expect([rows.filter((r) => r.administrators > 0).length, rows.filter((r) => r.pharmacies > r.left).length]).toEqual([82, 7]);
    const s = feeSummary(lists.paying);
    expect([s.withAdministrator, s.more]).toEqual([82, 7]);
  });

  it('shows how much two hospitals move the sum', () => {
    const big = [...rows].sort((a, b) => b.left - a.left).slice(0, 2);
    expect(big.map((r) => r.r.id)).toEqual(['oh-2025-dsh360137', 'oh-2025-dsh360134']);
    const rest = rows.filter((r) => !big.includes(r));
    const part = (list: typeof rows): string => one((100 * add(list.map((r) => r.pharmacies))) / add(list.map((r) => r.left)));
    expect([one((100 * add(big.map((r) => r.left))) / add(rows.map((r) => r.left))), part(big), part(rest)]).toEqual(['36.3%', '1.5%', '24.7%']);
  });

  it('gives the amounts for each prescription, counted twice', () => {
    const { each } = feeSummary(lists.paying);
    expect([each.filers, each.withheld, each.few]).toEqual([91, 3, 11]);
    const shown = [each.left, each.pharmacies, each.administrators].map((s) => s!.middle.toFixed(2));
    expect(shown).toEqual(['345.38', '72.58', '30.58']);
    // The one workbook with a block of figures for each pharmacy has a count withheld in one of them, so it has no sum.
    expect(num('oh-2025-dsh360003|contract_rx_340b|pharmacy_3_total')).toBeNull();
    const count = (id: string): number => (num(`${id}|contract_rx_340b|pharmacy_1_total`) === null ? n(id, 'contract_rx_340b', 'total') : 0) + (indeterminate(id)?.count ?? 0);
    const enough = rows.map((r) => ({ ...r, count: count(r.r.id) })).filter((r) => r.count >= 100);
    expect(enough).toHaveLength(91);
    expect([median(enough.map((r) => r.left / r.count)), median(enough.map((r) => r.pharmacies / r.count)), median(enough.filter((r) => r.administrators > 0).map((r) => r.administrators / r.count))].map((v) => v.toFixed(2))).toEqual(shown);
  });
});

describe('the uninsured column beside the commercial one', () => {
  const column = (id: string, way: 'in_house' | 'contract', payer: string) => {
    const [count, cost, paid] = [n(id, `${way}_rx_340b`, payer), n(id, `${way}_acquisition_cost`, payer), num(`${id}|${way}_payments_received|${payer}`)];
    return count >= 100 && cost > 0 && paid !== null ? { count, cost: cost / count, paid: paid / count, over: (paid - cost) / count, ratio: paid / cost } : null;
  };
  /** One ratio of payments to cost in three payer columns or more, no more than 1% apart. */
  const oneRatio = (id: string, way: 'in_house' | 'contract'): boolean => {
    const ratios = PAYERS.map((p) => ({ cost: n(id, `${way}_acquisition_cost`, p), paid: num(`${id}|${way}_payments_received|${p}`) })).filter((r) => r.cost > 100 && r.paid !== null).map((r) => r.paid! / r.cost);
    return ratios.length >= 3 && Math.max(...ratios) > 0 && (Math.max(...ratios) - Math.min(...ratios)) / Math.max(...ratios) <= 0.01;
  };
  const count = (way: 'in_house' | 'contract') => {
    const first = again.filter((r) => r.id !== 'oh-2025-std43223').flatMap((r) => { const u = column(r.id, way, 'uninsured'); return u ? [{ r, u, c: column(r.id, way, 'commercial') }] : []; });
    const kept = first.filter((x) => !oneRatio(x.r.id, way));
    return { split: first.length - kept.length, kept, pairs: kept.flatMap((x) => (x.c ? [{ r: x.r, u: x.u, c: x.c }] : [])) };
  };

  it.each([
    ['in-house', 'in_house', 9, 61, 59, ['4.79', '48.49', '12.00', '115.54', '7.18', '61.56', '2.42', '2.35'], [52, 28, 5]],
    ['contract', 'contract', 11, 23, 21, ['13.70', '220.73', '17.59', '482.67', '3.29', '220.38', '1.51', '1.96'], [null, 15, 9]],
  ] as const)('gives the middles at %s pharmacies, counted twice', (way, key, split, kept, pairs, want, lower) => {
    const page = besideCommercial(all, way);
    const mine = count(key);
    expect([page.splitLeftOut, page.rows.length, page.pairs.length]).toEqual([split, kept, pairs]);
    expect([mine.split, mine.kept.length, mine.pairs.length]).toEqual([split, kept, pairs]);
    const measures = ['cost', 'paid', 'over', 'ratio'] as const;
    expect(measures.flatMap((m) => (['uninsured', 'commercial'] as const).map((p) => page.middle((r) => r[p][m]).toFixed(2)))).toEqual(want);
    expect(measures.flatMap((m) => [median(mine.pairs.map((x) => x.u[m])).toFixed(2), median(mine.pairs.map((x) => x.c[m])).toFixed(2)])).toEqual(want);
    if (lower[0] !== null) expect(mine.pairs.filter((x) => x.u.over < x.c.over)).toHaveLength(lower[0]);
    expect([mine.pairs.filter((x) => x.u.ratio < x.c.ratio).length, mine.pairs.filter((x) => x.u.over < 0).length]).toEqual([lower[1], lower[2]]);
    expect(add(page.pairs.map((r) => r.uninsured.prescriptions))).toBe(add(mine.pairs.map((x) => x.u.count)));
    expect(add(page.pairs.map((r) => r.commercial.prescriptions))).toBe(add(mine.pairs.map((x) => x.c.count)));
  });

  it('gives the middle hospital and the middle health center', () => {
    const mine = count('in_house').pairs;
    const of = (group: string): string[] => { const list = mine.filter((x) => x.r.group === group); return [String(list.length), median(list.map((x) => x.u.over)).toFixed(2), median(list.map((x) => x.c.over)).toFixed(2)]; };
    expect([of('hospital'), of('health-center')]).toEqual([['23', '7.35', '31.06'], ['33', '7.02', '74.94']]);
  });
});

describe('the parts of a list', () => {
  it('reads a middle between two neighbors, and quarters by the same rule', () => {
    expect([partWay([3, 1, 2], 0.5), partWay([4, 1, 2, 3], 0.5), partWay([1, 2, 3, 4, 5], 0.25), partWay([1, 2, 3, 4], 0.75)]).toEqual([2, 2.5, 2, 3.25]);
  });
});

describe('the download', () => {
  const file = parseCsv(moneyCsv());
  it('has a row for each filer and a described column for each field', () => {
    expect(MONEY_CSV).toBe('/data/ohio-340b-money-2025.csv');
    expect(file).toHaveLength(239);
    expect(Object.keys(file[0]!)).toEqual(MONEY_COLUMNS.map((c) => c.key));
    expect(new Set(MONEY_COLUMNS.map((c) => c.holds)).size).toBe(MONEY_COLUMNS.length);
  });
  it('adds to the total of the page, and an empty cell is not a zero', () => {
    expect(file.reduce((a, r) => a + Number(r['total_left']), 0)).toBeCloseTo(7029851171.26, 0);
    expect(file.filter((r) => r['total_left'] === '')).toHaveLength(55);
  });
  it('gives no count of prescriptions, so no withheld count can be worked out from it', () => {
    expect(MONEY_COLUMNS.filter((c) => /prescriptions$|_rx|count/.test(c.key))).toEqual([]);
  });
});
