/**
 * The figures behind "At your health center" on the role pages: each health center of a state in HRSA's latest file, and
 * the state's own line beside it. Every figure comes from the module that owns it, so nothing HRSA withholds is worked
 * out here: a hidden figure is null, and the page says nothing about it.
 */
import { plainName } from './clinic-picture';
import { parseCsv } from './csv';
import reachData from '../data/registry/reach.json';
import scores from '../data/health-centers/area-sites/centers.csv?raw';
import { comparedYears, grantStates } from './hc-grants';
import { insuranceCenters, insuranceStates, inYear, patientsIn, reportsIn, stateCount, type KindId } from './hc-insurance';
import { payersCenters, perDollar, tableOf } from './hc-payers';
import { isNumber, peerCenters, peersYear } from './hc-peers';
import { reportedValue } from './hc-records';
import { formatDay } from './us-days';
import { PATIENTS_FIELD, centerRows, statusOf } from './hc-work-rule';
import { itemOf, linkOf, stagesOf, theOf } from './your-role-pictures';
import { nameOf } from './your-role';
import { lineFor } from './your-role-work';
import { plainTown } from '../scripts/clinic-picture/draft/names';
import type { Center, Rules, StateFigures } from '../scripts/your-role-results';

/** HRSA's file shortens the longer town names. */
const TOWNS: Record<string, string> = { Spgs: 'Springs', Cty: 'City', Flds: 'Fields', Ctr: 'Center', Dorchestr: 'Dorchester', Gt: 'Great', Blfs: 'Bluffs', Sq: 'Square', Hbr: 'Harbor', Twp: 'Township', Bch: 'Beach', Jct: 'Junction', Cpe: 'Cape', Hts: 'Heights', Mt: 'Mount', Ft: 'Fort', Gly: 'Gauley', On: 'on', Capo: 'Capistrano', Sn: 'San', Bernrdno: 'Bernardino', Kensingtn: 'Kensington', Jeffersonvlle: 'Jeffersonville', Hendersonvlle: 'Hendersonville', Christiansbrg: 'Christiansburg', Mcclellanvle: 'McClellanville', Mcalester: 'McAlester', Defuniak: 'DeFuniak', Sta: 'Station', E: 'East', N: 'North', S: 'South', W: 'West' };
const WHOLE: Record<string, string> = { 'Coeur D Alene': 'Coeur d’Alene', 'Roanoke Rapid': 'Roanoke Rapids', 'Bayou Labatre': 'Bayou La Batre', Lafollette: 'LaFollette' };
export const inFull = (town: string): string => WHOLE[town] ?? town.split(' ').map((w) => TOWNS[w] ?? w).join(' ');
/** The year the grants pages compare the latest one with. */
export const FIRST_YEAR = comparedYears().from;
const once = <T>(make: () => T): (() => T) => { let held: T | undefined; return () => (held ??= make()); };
const num = (key: string, id: string): number | null => { const v = reportedValue(key, peersYear(), id); return v !== undefined && /^\d+(?:\.\d+)?(?:e\+\d+)?$/i.test(v) ? Number(v) : null; };
/** In-person and virtual visits. A line with no virtual visits entered has none. */
const visits = (key: string, line: string): number | null => { const seen = num(key, `T5_${line}_Cb`); return seen === null ? null : seen + (num(key, `T5_${line}_Cb2`) ?? 0); };

const scoreOf = once(() => new Map(parseCsv(scores).map((r) => [r['organization_id']!, (['pc', 'mh', 'dh'] as const).map((f) => (r[`own_${f}`] === 'Designated' && /^\d+$/.test(r[`own_${f}_score`] ?? '') ? Number(r[`own_${f}_score`]) : null))])));
const all = once(() => {
  const adults = new Map(centerRows().map((r) => [r.key, r.medicaid.n]));
  const money = new Map(payersCenters().map((c) => [c.key, tableOf(c, peersYear())]));
  const cents = (key: string, id: 'private' | 'medicaid'): number | null => { const d = perDollar(money.get(key)?.by[id]); return d === undefined ? null : d * 100; };
  const insured = new Map(insuranceCenters().map((c) => [c.key, inYear(c, peersYear())]));
  /** A share from the counts themselves, so that it is rounded once, where it is written. */
  const part = (c: ReturnType<typeof peerCenters>[number], id: string, kind: KindId, ages: readonly ('adults' | 'children')[] = ['adults', 'children']): number | null => {
    if (!isNumber(c.figures[id]!)) return null;
    const y = insured.get(c.key)!;
    return Number(((ages.reduce((n, a) => n + (typeof y[a][kind] === 'number' ? y[a][kind] : 0), 0) / y.patients) * 1000).toFixed(4));
  };
  const by = new Map<string, Center[]>();
  for (const c of peerCenters()) {
    const f = (id: string): number | null => { const v = c.figures[id]!; return isNumber(v) ? v : null; };
    const then = reportedValue(c.key, FIRST_YEAR, PATIENTS_FIELD);
    const center: Center = {
      k: c.key, n: plainName(c.row.name).replace(/\bCo\.(?= )/, 'County'), c: inFull(plainTown(c.row.city)), p: c.patients, p0: then && /^[1-9]\d*$/.test(then) ? Number(then) : null,
      m: part(c, 'medicaid', 'medicaid'), u: part(c, 'uninsured', 'none'), r: part(c, 'medicare', 'medicare', ['adults']), v: part(c, 'private', 'private'), a: adults.get(c.key) ?? null,
      cv: cents(c.key, 'private'), cm: cents(c.key, 'medicaid'), d: num(c.key, 'T8a_L8b_Ca'),
      nv: visits(c.key, 'L9a'), mv: visits(c.key, 'L15'), nf: num(c.key, 'T5_L9a_Ca'), s: scoreOf().get(c.key)?.[0] ?? null, sm: scoreOf().get(c.key)?.[1] ?? null, sd: scoreOf().get(c.key)?.[2] ?? null, g: f('base'),
      pv: visits(c.key, 'L9b'), pf: num(c.key, 'T5_L9b_Ca'), rf: num(c.key, 'T5_L11_Ca'), hf: num(c.key, 'T5_L12_Ca'), df: num(c.key, 'T5_L8_Ca'), dv: visits(c.key, 'L8'), bf: num(c.key, 'T5_L20_Ca'), bp: num(c.key, 'T5_L20_Cc'),
    };
    by.set(c.row.state, [...(by.get(c.row.state) ?? []), center]);
  }
  for (const list of by.values()) list.sort((a, b) => a.n.localeCompare(b.n, 'en', { sensitivity: 'base', numeric: true }));
  return by;
});
export const centersOf = (code: string): Center[] => all().get(code) ?? [];

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const middle = (list: readonly (number | null)[]): number | null => { const v = list.filter((x): x is number => x !== null).sort((a, b) => a - b); return v.length < 5 ? null : v.length % 2 ? v[(v.length - 1) / 2]! : (v[v.length / 2 - 1]! + v[v.length / 2]!) / 2; };
const insuredIn = once(() => new Map(insuranceStates().map((s) => [s.code, s.centers])));
const grantsIn = once(() => new Map(grantStates().map((s) => [s.code, s.pair])));
/** A state's share as the insurance pages give it, in tenths of a percent and not rounded: every center's printed count over every patient. */
const share = (code: string, kind: KindId): number | null => { const s = stateCount(insuredIn().get(code) ?? [], peersYear(), kind); return s.share.value === undefined ? null : (s.n / s.all) * 1000; };
/** The same for adults alone, to stand beside one center's. */
const adultShare = (code: string, kind: KindId): number | null => { const list = insuredIn().get(code) ?? [], n = list.map((c) => inYear(c, peersYear())?.adults[kind]).filter((x): x is number => typeof x === 'number'); return n.length === 0 || share(code, kind) === null ? null : (sum(n) / patientsIn(list, peersYear())) * 1000; };
/** The state's line: totals over the centers with a figure, and the middle center for amounts of money and work. */
export function stateOf(code: string): StateFigures {
  const list = centersOf(code);
  const insured = insuredIn().get(code) ?? [], pair = grantsIn().get(code);
  const np = list.filter((c) => c.nv !== null && c.mv !== null);
  const pa = list.filter((c) => c.pv !== null && c.mv !== null);
  const dr = list.filter((c) => c.dv !== null && c.mv !== null);
  return {
    n: reportsIn(insured, peersYear()), p: patientsIn(insured, peersYear()), then: pair && pair.from.patients > 0 ? [pair.to.patients, pair.from.patients] : null,
    m: share(code, 'medicaid'), u: share(code, 'none'), r: share(code, 'medicare'), ra: adultShare(code, 'medicare'), v: share(code, 'private'),
    a: sum(list.map((c) => c.a ?? 0)), ...(list.some((c) => c.a === null) ? { least: true as const } : {}), cv: middle(list.map((c) => c.cv)), cm: middle(list.map((c) => c.cm)),
    dp: middle(list.map((c) => (c.d === null ? null : c.d / c.p))), np: np.length < 5 ? null : sum(np.map((c) => c.nv!)) / sum(np.map((c) => c.mv!)),
    nw: middle(list.map((c) => (c.nv !== null && c.nf !== null && c.nf >= 0.5 ? c.nv / c.nf : null))), g: middle(list.map((c) => c.g)),
    s: middle(list.map((c) => c.s)), sm: middle(list.map((c) => c.sm)), sd: middle(list.map((c) => c.sd)),
    pa: pa.length < 5 ? null : sum(pa.map((c) => c.pv!)) / sum(pa.map((c) => c.mv!)), pw: middle(list.map((c) => (c.pv !== null && c.pf !== null && c.pf >= 0.5 ? c.pv / c.pf : null))),
    md: dr.length < 5 ? null : sum(dr.map((c) => c.dv!)) / sum(dr.map((c) => c.mv!)), dw: middle(list.map((c) => (c.dv !== null && c.df !== null && c.df >= 0.5 ? c.dv / c.df : null))),
    bh: middle(list.map((c) => (c.bf === null ? null : (c.bf / c.p) * 1000))), bs: middle(list.map((c) => (c.bp === null ? null : (c.bp / c.p) * 1000))),
    rn: middle(list.map((c) => (c.rf === null ? null : (c.rf / c.p) * 1000))), hp: middle(list.map((c) => (c.hf === null ? null : (c.hf / c.p) * 1000))),
  };
}

/** How many health centers a state has, counted as the live pages count them: with a HRSA grant, and in the latest year's reports. */
export const reported = (code: string): string => { const n = reportsIn(insuredIn().get(code) ?? [], peersYear()); return `${n} health center${n === 1 ? '' : 's'} with a HRSA grant here reported for ${peersYear()}.`; };
function workLine(code: string): string {
  const s = statusOf(code);
  if (s.group === 'no_pause' && s.start) return `Medicaid’s work rule can reach some of them from ${formatDay(s.start)}.`;
  if (s.group === 'waiver') return 'The work rule here reaches only the members of a waiver.';
  if (s.no_sooner) return `Medicaid’s work rule can reach some of them no sooner than ${formatDay(s.no_sooner)}.`;
  if (s.pause_end) return `Medicaid’s work rule can reach some of them once ${s.group === 'delay' ? 'the delay' : 'the pause'} ends on ${formatDay(s.pause_end)}.`;
  return `Medicaid’s work rule does not apply in ${theOf(code)}.`;
}
/** The part of a state's rules the results need. */
export function rulesOf(code: string): Rules {
  const reach = (reachData.states as unknown as Record<string, { all: number[][] } | undefined>)[code]?.all[0];
  const stages = stagesOf(code);
  const change = itemOf('finance', code, 'scope-change')?.short ?? '';
  return {
    name: nameOf(code), the: theOf(code), line: [lineFor(code, 1), lineFor(code, 4)], year: peersYear(), first: FIRST_YEAR, work: workLine(code),
    percent: Number(/(\d+(?:\.\d+)?)(?:%| percent)/.exec(change)?.[1] ?? 0) || null,
    // The states measure the change against the rate or against cost. Kentucky's plan names neither.
    of: /\bcosts?\b/.test(change) ? 'cost' : code === 'KY' ? null : 'rate',
    delivery: linkOf(code, 'delivery').on, payment: linkOf(code, 'payment').on,
    far: reach && sum(reach) > 0 ? { all: sum(reach), out: reach[2]! + reach[3]! } : null,
    bills: stages ? stages.columns.filter((_, i) => i < 4).flatMap((c) => c.bills.map((b) => b.name)) : [],
  };
}
