import { describe, expect, it } from 'vitest';
import answersCsv from '../src/data/ohio-accounting/answers.csv?raw';
import { parseCsv } from '../src/lib/csv';
import { LARGEST, PRISONS, dollars, estimated, estimates, filers, share } from '../src/lib/ohio-accounting';
import {
  MONEY_COLUMNS, MONEY_CSV, besideCommercial, clarkCounty, feeLists, feeShare, feeSummary, feesByDrugCost, filerWays, halfEstimates, inGroup, inLargestSystem, isLargest, knox, mainWay, moneyCsv, partWay, payerTotals, sameCostTwice, sameInBoth, tablesThat, waysOf, withEstimate,
  type FilerWays,
} from '../src/lib/ohio-ways';
import { PAYERS, WAY_IDS as IDS, indeterminate, n, num, recount, table, type Way } from './ohio-recount';

/**
 * Where Ohio's 340B money comes in. Each figure of the page is counted a second time here: from the dataset's own
 * file (tests/ohio-recount.ts), with ordinary numbers and none of the functions the page uses.
 */
const all = filerWays();
const counted = all.filter((r) => r.counted);

// ---- The second count ----
const answers = parseCsv(answersCsv);
const again = answers.map((r) => {
  const id = r['filing_id']!;
  const group = /^oh-2025-(dsh|cah|rrc|sch|ped)/.test(id) ? 'hospital' : /^oh-2025-(ch\d|chc|fqhcla)/.test(id) ? 'health-center' : 'other';
  return { ...recount(id), group, estimate: n(id, 'administered_payments_estimated', 'total'), system: r['shared_text'] === 'Cleveland Clinic' };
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
      ['all', () => true, () => true, 186, ['22.8%', '8.7%', '68.5%']],
      ['without the largest', (r) => !isLargest(r), (r) => r.id !== LARGEST, 185, ['30.4%', '13.5%', '56.1%']],
      ['without the seven', (r) => !inLargestSystem(r), (r) => !r.system, 179, ['36.9%', '15.5%', '47.6%']],
      ['hospitals', (r) => r.filer.group === 'hospital', (r) => r.group === 'hospital', 88, ['20.3%', '7.3%', '72.4%']],
      ['hospitals without the largest', (r) => r.filer.group === 'hospital' && !isLargest(r), (r) => r.group === 'hospital' && r.id !== LARGEST, 87, ['26.9%', '11.5%', '61.6%']],
      ['health centers', (r) => r.filer.group === 'health-center', (r) => r.group === 'health-center', 53, ['69.0%', '28.3%', '2.7%']],
      ['other grantees', (r) => r.filer.group === 'other', (r) => r.group === 'other', 45, ['40.2%', '59.1%', '0.7%']],
      ['hospitals with no estimate', (r) => r.filer.group === 'hospital' && !withEstimate(r), (r) => r.group === 'hospital' && r.estimate === 0, 26, ['38.6%', '16.2%', '45.1%']],
    ];
    for (const [name, a, b, filers, want] of lists) {
      expect([counted.filter(a).length, inAgain.filter(b).length], name).toEqual([filers, filers]);
      expect(site(counted.filter(a)), name).toEqual(want);
      expect(shares(inAgain.filter(b)), name).toEqual(want);
    }
    expect(dollars(waysOf(counted).total)).toBe('$7,032,629,873.61');
    // The amounts beside the shares, as the page rounds them.
    const left = (list: readonly Again[]): number => add(list.flatMap((r) => IDS.map((w) => r.ways[w].left)));
    expect([left(inAgain.filter((r) => r.id !== LARGEST)), left(inAgain.filter((r) => !r.system))].map((v) => (v / 1e9).toFixed(2))).toEqual(['4.20', '3.45']);
    expect((left(inAgain.filter((r) => r.group === 'health-center')) / 1e6).toFixed(1)).toBe('327.1');
    expect(add(inAgain.flatMap((r) => IDS.map((w) => r.ways[w].left)))).toBeCloseTo(7032629873.61, 0);
  });

  it('agrees with the plain reading wherever a filer fills both sides of its tables and leaves Indeterminate alone', () => {
    const plain = inAgain.filter((r) => !r.extra && IDS.every((w) => r.ways[w].counts || (r.ways[w].cost === 0 && r.ways[w].paid === 0)));
    expect(plain.length).toBeGreaterThan(140);
    for (const r of plain) expect(add(IDS.map((w) => r.ways[w].left)), r.id).toBeCloseTo(add([['in_house_payments_received', 'in_house_acquisition_cost'], ['contract_payments_received', 'contract_acquisition_cost'], ['administered_payments_total', 'administered_acquisition_cost']].map(([paid, cost]) => table(r.id, paid!) - table(r.id, cost!))), 1);
  });

  it('counts the estimates and how far apart the hospitals are', () => {
    const e = estimates(counted.map((r) => r.filer));
    expect([e.filers, e.ofClinic.shown, dollars(e.total)]).toEqual([72, '62.1%', '$4,326,068,758.96']);
    const mine = again.filter((r) => r.ways.administered.counts);
    expect(mine.filter((r) => r.estimate !== 0)).toHaveLength(72);
    expect(one((100 * add(mine.map((r) => r.estimate))) / add(mine.map((r) => r.ways.administered.paid)))).toBe('62.1%');
    // Half of the estimates are the largest filer's.
    expect([share(estimated(filers().find((f) => f.id === LARGEST)!), e.total).shown, one((100 * n(LARGEST, 'administered_payments_estimated', 'total')) / add(mine.map((r) => r.estimate)))]).toEqual(['50.3%', '50.3%']);
    const ratio = (r: Again): number => r.ways.administered.paid / r.ways.administered.cost;
    const hospitals = mine.filter((r) => r.group === 'hospital');
    expect([hospitals.length, median(hospitals.map(ratio)).toFixed(2), ratio(mine.find((r) => r.id === LARGEST)!).toFixed(2)]).toEqual([83, '2.10', '9.26']);
  });

  it('finds the way that brought each filer the most', () => {
    const most = (r: Again): Way => IDS.filter((w) => r.ways[w].counts).reduce((a, b) => (r.ways[b].left > r.ways[a].left ? b : a));
    for (const [group, want] of [['hospital', [15, 10, 63]], ['health-center', [36, 17, 0]], ['other', [12, 14, 19]]] as const) {
      expect(IDS.map((w) => inGroup(counted, group).filter((r) => mainWay(r) === w).length), group).toEqual(want);
      expect(IDS.map((w) => inAgain.filter((r) => r.group === group && most(r) === w).length), group).toEqual(want);
    }
  });

  it('counts the hospitals whose clinic still brings the most if every estimate were half as large', () => {
    const hospitals = inAgain.filter((r) => r.group === 'hospital');
    const halved = hospitals.filter((r) => {
      const of = (w: Way): number => (r.ways[w].counts ? r.ways[w].left - (w === 'administered' ? r.estimate / 2 : 0) : -Infinity);
      return of('administered') > Math.max(of('in-house'), of('contract'));
    });
    expect([inGroup(counted, 'hospital').map(halfEstimates).filter((r) => mainWay(r) === 'administered').length, halved.length, hospitals.length]).toEqual([42, 42, 88]);
  });

  it('adds the Indeterminate column at seven filers and nowhere else', () => {
    const want = ['ch052270', 'chc2657600', 'dsh360012', 'dsh360035', 'dsh360048', 'dsh360137', 'ped363302'].map((id) => `oh-2025-${id}`);
    expect(all.filter((r) => r.added).map((r) => r.filer.id).sort()).toEqual(want);
    expect(again.filter((r) => r.extra).map((r) => r.id).sort()).toEqual(want);
  });

  it('counts the tables with one side missing, and what the Indeterminate column adds', () => {
    const half = (keep: (w: { cost: number; paid: number }) => boolean) => again.flatMap((r) => IDS.filter((w) => !r.ways[w].counts && keep(r.ways[w])).map((w) => ({ r, w })));
    const [cost, paid] = [half((w) => w.cost !== 0), half((w) => w.cost === 0 && w.paid !== 0)];
    expect([tablesThat(all, 'cost only').length, tablesThat(all, 'payments only').length]).toEqual([25, 10]);
    expect([cost.length, new Set(cost.map((t) => t.r.id)).size, paid.length]).toEqual([25, 21, 10]);
    expect(add(cost.map((t) => t.r.ways[t.w].cost))).toBeCloseTo(107365276.95, 1);
    // The line on a filing's page says there are no payments above 0: no payments cell of these tables holds a figure but 0.
    const paidIn: Record<Way, string[]> = { 'in-house': ['in_house_payments_received'], contract: ['contract_payments_received'], administered: ['administered_payments_actual', 'administered_payments_estimated', 'administered_payments_total'] };
    for (const t of cost) for (const s of paidIn[t.w]) for (const l of [...PAYERS, 'indeterminate', 'total']) expect(n(t.r.id, s, l), `${t.r.id} ${s} ${l}`).toBe(0);
    expect(add(paid.map((t) => t.r.ways[t.w].paid))).toBeCloseTo(1489852.57, 1);
    expect(add(again.map((r) => (r.extra ? r.extra.paid - r.extra.cost : 0)))).toBeCloseTo(28959392.1, 1);
  });

  it('finds the filers whose own pharmacy and clinic tables are the same', () => {
    const same = again.filter((r) => r.ways['in-house'].counts && r.ways.administered.counts && r.ways['in-house'].cost === r.ways.administered.cost && r.ways['in-house'].paid === r.ways.administered.paid);
    expect(same.map((r) => r.id).sort()).toEqual(['cah36132200', 'tb44615', 'tb45801std45801fp45801'].map((id) => `oh-2025-${id}`));
    expect(sameInBoth(all).map((r) => r.filer.id).sort()).toEqual(same.map((r) => r.id).sort());
  });

  it('accounts for the filers in no total', () => {
    const out = again.filter((r) => !r.counted);
    expect([out.length, out.filter((r) => IDS.some((w) => r.ways[w].cost !== 0 || r.ways[w].paid !== 0)).length]).toEqual([56, 16]);
    expect(all.length - counted.length).toBe(56);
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
    expect([lists.tables.length, lists.above.length, lists.paying.length]).toEqual([116, 113, 107]);
    expect([tables.length, above.length, rows.length]).toEqual([116, 113, 107]);
  });

  it('gives the sums and the middles for each group, counted twice', () => {
    const want: Record<string, string[]> = {
      all: ['16.3%', '6.0%', '28.3%', '11.7%'], hospital: ['13.1%', '3.8%', '31.7%', '7.0%'], 'health-center': ['29.5%', '20.1%', '25.6%', '16.9%'], other: ['24.7%', '1.9%', '25.5%', 'few'],
    };
    for (const [group, figures] of Object.entries(want)) {
      const s = feeSummary(lists.paying.filter((r) => group === 'all' || r.row.filer.group === group));
      expect([s.toPharmacies.shown, s.toAdministrators.shown, one(s.pharmacies!.middle), s.administrators ? one(s.administrators.middle) : 'few'], group).toEqual(figures);
      const mine = rows.filter((r) => group === 'all' || r.r.group === group);
      const left = add(mine.map((r) => r.left));
      const paid = mine.filter((r) => r.administrators > 0);
      expect([one((100 * add(mine.map((r) => r.pharmacies))) / left), one((100 * add(mine.map((r) => r.administrators))) / left), one(median(mine.map((r) => (100 * r.pharmacies) / r.left))), paid.length < 5 ? 'few' : one(median(paid.map((r) => (100 * r.administrators) / r.left)))], group).toEqual(figures);
    }
    expect([rows.filter((r) => r.administrators > 0).length, rows.filter((r) => r.pharmacies > r.left).length]).toEqual([84, 7]);
    const s = feeSummary(lists.paying);
    expect([s.withAdministrator, s.more]).toEqual([84, 7]);
    // The two together, at the filers that give both amounts: not the sum of the two middles.
    const both = rows.filter((r) => r.administrators > 0);
    expect([one(s.both!.middle), one(median(both.map((r) => (100 * (r.pharmacies + r.administrators)) / r.left)))]).toEqual(['38.9%', '38.9%']);
  });

  it('shows how much two hospitals move the sum', () => {
    const big = [...rows].sort((a, b) => b.left - a.left).slice(0, 2);
    expect(big.map((r) => r.r.id)).toEqual(['oh-2025-dsh360137', 'oh-2025-dsh360134']);
    const rest = rows.filter((r) => !big.includes(r));
    const part = (list: typeof rows): string => one((100 * add(list.map((r) => r.pharmacies))) / add(list.map((r) => r.left)));
    expect([one((100 * add(big.map((r) => r.left))) / add(rows.map((r) => r.left))), part(big), part(rest)]).toEqual(['36.3%', '1.5%', '24.7%']);
    expect(big.map((r) => [part([r]), feeShare(all.find((x) => x.filer.id === r.r.id)!, 'contract_pharmacies')!.shown])).toEqual([['0.7%', '0.7%'], ['3.8%', '3.8%']]);
  });

  const count = (id: string): number => (num(`${id}|contract_rx_340b|pharmacy_1_total`) === null ? n(id, 'contract_rx_340b', 'total') : 0) + (indeterminate(id)?.count ?? 0);

  it('gives the amounts for each prescription, counted twice', () => {
    const { each } = feeSummary(lists.paying);
    expect([each.filers, each.withheld, each.few]).toEqual([92, 3, 12]);
    const shown = [each.left, each.pharmacies, each.administrators].map((s) => s!.middle.toFixed(2));
    expect(shown).toEqual(['331.89', '71.87', '32.22']);
    // The one workbook with a block of figures for each pharmacy has a count withheld in one of them, so it has no sum.
    expect(num('oh-2025-dsh360003|contract_rx_340b|pharmacy_3_total')).toBeNull();
    const enough = rows.map((r) => ({ ...r, count: count(r.r.id) })).filter((r) => r.count >= 100);
    expect(enough).toHaveLength(92);
    expect([median(enough.map((r) => r.left / r.count)), median(enough.map((r) => r.pharmacies / r.count)), median(enough.filter((r) => r.administrators > 0).map((r) => r.administrators / r.count))].map((v) => v.toFixed(2))).toEqual(shown);
  });

  it('gives every cell of the two tables: what was left, the middles and the middle half, counted twice', () => {
    /** A quarter of the way through a list: between two neighbors, in proportion. */
    const at = (list: readonly number[], part: number): number => { const l = [...list].sort((a, b) => a - b); const k = (l.length - 1) * part; const i = Math.floor(k); return l[i]! + (k - i) * ((l[i + 1] ?? l[i]!) - l[i]!); };
    const half = (list: readonly number[], show: (v: number) => string): string => (list.length < 5 ? 'few' : `${show(median(list))}, ${show(at(list, 0.25))} to ${show(at(list, 0.75))}`);
    const cents = (v: number): string => v.toFixed(2);
    const want: Record<string, (string | number)[]> = {
      all: [107, '612339099.99', '28.3%, 16.3% to 44.9%', '11.7%, 3.2% to 26.8%', 92, '331.89, 149.36 to 774.65', '71.87, 35.19 to 169.92', '32.22, 8.88 to 61.62'],
      hospital: [57, '481902291.84', '31.7%, 15.8% to 51.8%', '7.0%, 1.2% to 31.8%', 46, '366.68, 102.65 to 1274.44', '95.21, 27.01 to 303.11', '23.70, 6.45 to 49.36'],
      'health-center': [38, '88156775.05', '25.6%, 16.6% to 39.4%', '16.9%, 8.0% to 26.5%', 37, '264.94, 146.57 to 475.68', '64.37, 41.98 to 98.06', '34.58, 19.66 to 69.39'],
      other: [12, '42280033.10', '25.5%, 16.8% to 39.9%', 'few', 9, '818.82, 691.33 to 1495.72', '207.81, 127.94 to 358.92', 'few'],
    };
    for (const [group, cells] of Object.entries(want)) {
      const mine = rows.filter((r) => group === 'all' || r.r.group === group);
      const each = mine.map((r) => ({ ...r, count: count(r.r.id) })).filter((r) => r.count >= 100);
      expect([
        mine.length, cents(add(mine.map((r) => r.left))),
        half(mine.map((r) => (100 * r.pharmacies) / r.left), one), half(mine.filter((r) => r.administrators > 0).map((r) => (100 * r.administrators) / r.left), one),
        each.length, half(each.map((r) => r.left / r.count), cents), half(each.map((r) => r.pharmacies / r.count), cents), half(each.filter((r) => r.administrators > 0).map((r) => r.administrators / r.count), cents),
      ], group).toEqual(cells);
    }
  });

  it('sorts the filers by the price of the drugs: the fee rises and the share does not, counted twice', () => {
    const ours = feesByDrugCost(lists.paying);
    const cost = (r: (typeof rows)[number]): number => r.r.ways.contract.cost / count(r.r.id);
    const byCost = rows.filter((r) => count(r.r.id) >= 100).sort((a, b) => cost(a) - cost(b));
    const thirds = [byCost.slice(0, 30), byCost.slice(30, 61), byCost.slice(61)];
    expect([ours.map((g) => g.from), ours.map((g) => g.rows.length), thirds.map((t) => t.length)]).toEqual([[0, 167, 454], [30, 31, 31], [30, 31, 31]]);
    const shown = ours.map((g) => feeSummary(g.rows)).map((s) => [s.each.pharmacies!.middle.toFixed(2), one(s.pharmacies!.middle)]);
    expect(shown).toEqual([['35.05', '30.2%'], ['71.16', '24.7%'], ['341.25', '24.8%']]);
    expect(thirds.map((t) => [median(t.map((r) => r.pharmacies / count(r.r.id))).toFixed(2), one(median(t.map((r) => (100 * r.pharmacies) / r.left)))])).toEqual(shown);
    // The printed limits part the filers as the list does.
    expect([byCost.filter((r) => cost(r) < 167).length, byCost.filter((r) => cost(r) >= 454).length]).toEqual([30, 31]);
    expect(() => feesByDrugCost(lists.paying.slice(0, 14))).toThrow('too few');
  });
});

describe('the uninsured column beside the commercial one', () => {
  /** One payer's cell of a table, or its eleven cells in the workbook that gives each pharmacy a block of its own. */
  const cellsOf = (id: string, schedule: string, payer: string): number => n(id, schedule, payer) + add(Array.from({ length: 11 }, (_, i) => n(id, schedule, `pharmacy_${i + 1}_${payer}`)));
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
    ['in-house', 'in_house', 9, 63, 61, ['5.27', '51.44', '12.34', '116.80', '7.35', '63.73', '2.46', '2.35'], [54, 28, 5]],
    ['contract', 'contract', 11, 24, 22, ['12.61', '214.91', '15.39', '469.24', '3.66', '213.03', '1.60', '2.00'], [null, 15, 9]],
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
    expect([of('hospital'), of('health-center')]).toEqual([['23', '7.35', '31.06'], ['35', '7.18', '74.99']]);
    const { pairs, middle } = besideCommercial(all, 'in-house');
    const each1 = (group: string): string[] => (['uninsured', 'commercial'] as const).map((p) => middle((r) => r[p].ratio, pairs.filter((r) => r.row.filer.group === group)).toFixed(2));
    const again1 = (group: string): string[] => { const list = mine.filter((x) => x.r.group === group); return [median(list.map((x) => x.u.ratio)).toFixed(2), median(list.map((x) => x.c.ratio)).toFixed(2)]; };
    expect([each1('health-center'), each1('hospital')]).toEqual([['2.48', '2.27'], ['2.46', '3.00']]);
    expect([again1('health-center'), again1('hospital')]).toEqual([['2.48', '2.27'], ['2.46', '3.00']]);
    expect([mine.filter((x) => x.u.ratio <= x.c.ratio / 2).length, mine.filter((x) => x.u.ratio >= 2 * x.c.ratio).length, pairs.filter((r) => r.uninsured.ratio * 2 <= r.commercial.ratio).length, pairs.filter((r) => r.uninsured.ratio >= r.commercial.ratio * 2).length]).toEqual([11, 12, 11, 12]);
  });

  it('gives the Ohio page’s two ratios and the prison agency’s part of the first, counted twice', () => {
    const of = (payer: string, list = again) => ['cost', 'paid'].map((side) => add(list.flatMap((r) => [`in_house_${side === 'cost' ? 'acquisition_cost' : 'payments_received'}`, `contract_${side === 'cost' ? 'acquisition_cost' : 'payments_received'}`, side === 'cost' ? 'administered_acquisition_cost' : 'administered_payments_total'].map((s) => cellsOf(r.id, s, payer))))) as [number, number];
    const [u, c, prisons] = [of('uninsured'), of('commercial'), of('uninsured', again.filter((r) => r.id === PRISONS))];
    expect([u[1] / u[0], c[1] / c[0]].map((v) => v.toFixed(2))).toEqual(['1.12', '2.78']);
    expect([payerTotals('uninsured'), payerTotals('commercial')].map((p) => p.ratio.toFixed(2))).toEqual(['1.12', '2.78']);
    expect([prisons[0], prisons[1], one((100 * prisons[0]) / u[0])]).toEqual([28127964.68, 0, '34.1%']);
    // One cost in two tables, and the same share of prescriptions beside each.
    expect(['in_house_acquisition_cost', 'administered_acquisition_cost'].map((t) => n(PRISONS, t, 'uninsured'))).toEqual([14063982.34, 14063982.34]);
    expect(dollars(sameCostTwice(filers().find((f) => f.id === PRISONS)!)!)).toBe('$14,063,982.34');
    expect(sameCostTwice(filers().find((f) => f.id === LARGEST)!)).toBeNull();
    const site1 = payerTotals('uninsured', filers().filter((f) => f.id === PRISONS));
    expect([dollars(site1.cost), site1.paid, share(site1.cost, payerTotals('uninsured').cost).shown]).toEqual(['$28,127,964.68', 0n, '34.1%']);
  });
});

describe('two amounts inside the totals', () => {
  it('finds one amount of payments in both Clark County workbooks, and only one of them in the amounts left', () => {
    expect(['fp45503', 'tb45503'].map((id) => n(`oh-2025-${id}`, 'administered_payments_total', 'total'))).toEqual([125875.83, 125875.83]);
    expect(dollars(clarkCounty().paid)).toBe('$125,875.83');
    expect(clarkCounty().filers.map((f) => f.money.ways.administered.state)).toEqual(['counted', 'payments only']);
  });
  it('finds the drug cost of four payers inside Knox Community Hospital’s payments total', () => {
    const id = 'oh-2025-sch36004000';
    const total = (t: string): number => n(id, `administered_payments_${t}`, 'total');
    const cost = add(PAYERS.slice(0, 4).map((p) => n(id, 'administered_acquisition_cost', p)));
    expect([(total('total') - total('actual') - total('estimated')).toFixed(2), cost.toFixed(2)]).toEqual(['7325144.86', '7325144.86']);
    expect(dollars(knox().cost)).toBe('$7,325,144.86');
    expect(knox().filer.money.counted).toBe(true);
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
    expect(file).toHaveLength(242);
    expect(Object.keys(file[0]!)).toEqual(MONEY_COLUMNS.map((c) => c.key));
    expect(new Set(MONEY_COLUMNS.map((c) => c.holds)).size).toBe(MONEY_COLUMNS.length);
  });
  it('adds to the total of the page, and an empty cell is not a zero', () => {
    expect(file.reduce((a, r) => a + Number(r['total_left']), 0)).toBeCloseTo(7032629873.61, 0);
    expect(file.filter((r) => r['total_left'] === '')).toHaveLength(56);
  });
  it('gives no count of prescriptions, so no withheld count can be worked out from it', () => {
    expect(MONEY_COLUMNS.filter((c) => /prescriptions$|_rx|count/.test(c.key))).toEqual([]);
  });
});
