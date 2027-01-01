/** Where a state's people without insurance live, and where each health center's patients come from. Counts HRSA withholds are never shown or worked out. */
import { plainName } from './clinic-picture';
import { parseCsv } from './csv';
import { latestYear, namedZips, zipYears } from './hc-zips';
import areasFile from '../data/health-centers/picture/zip-areas.csv?raw';

/** ZIP code, town, people, percent with no insurance, percent with an income under twice the poverty line. */
export type ZipRow = [zip: string, town: string, people: number, uninsured: number | null, low: number | null];
export interface StateZip { zip: string; town: string; uninsured: number; share: number; low: number | null; centers: string[] }
const once = <T>(make: () => T): (() => T) => { let held: T | undefined; return () => (held ??= make()); };
const SHOWN = 8;
interface Area { zip: string; town: string; state: string; none: number; noneOf: number; low: number; lowOf: number; sure: boolean }
const areas = once(() => new Map(parseCsv(areasFile).map((r): [string, Area] => {
  const n = (k: string): number => Number(r[k] || 0);
  // The Census Bureau's margin of error has to be well under the figure for it to be shown.
  return [r['zip_area']!, { zip: r['zip_area']!, town: r['town'] || r['county'] || '', state: r['state']!, none: n('uninsured'), noneOf: n('insurance_known'), low: n('below_200'), lowOf: n('income_known'), sure: n('uninsured') > 0 && n('uninsured_moe') < n('uninsured') / 2 }];
})));
const percent = (a: number, of: number): number | null => (of < 500 ? null : Math.round((a / of) * 100));
/** The ZIP codes with the most people who have no insurance, and the health centers that already see patients from each. */
export function zipsOf(code: string): StateZip[] {
  const last = zipYears().length - 1;
  return [...areas().values()].filter((a) => a.state === code && a.sure && a.noneOf >= 500).sort((a, b) => b.none - a.none).slice(0, SHOWN).map((a) => ({
    zip: a.zip, town: a.town, uninsured: a.none, share: percent(a.none, a.noneOf)!, low: percent(a.low, a.lowOf),
    centers: (namedZips().get(a.zip) ?? []).filter((e) => { const v = e.patients[last]; return typeof v === 'number' && v > 0; }).sort((x, y) => Number(y.patients[last]) - Number(x.patients[last])).map((e) => plainName(e.center.name)),
  }));
}
/** How many people in the state have no insurance, by the same file, in percent. */
export function noneShare(code: string): number | null {
  let none = 0, of = 0;
  for (const a of areas().values()) if (a.state === code) { none += a.none; of += a.noneOf; }
  return of === 0 ? null : Math.round((none / of) * 1000) / 10;
}
const byCenter = once(() => {
  const last = zipYears().length - 1, out = new Map<string, ZipRow[]>();
  for (const [zip, entries] of namedZips()) for (const e of entries) {
    const v = e.patients[last], a = areas().get(zip);
    if (typeof v !== 'number' || v === 0) continue;
    const key = e.center.key;
    if (!out.has(key)) out.set(key, []);
    out.get(key)!.push([zip, a?.town ?? '', v, a ? percent(a.none, a.noneOf) : null, a ? percent(a.low, a.lowOf) : null]);
  }
  for (const list of out.values()) list.sort((a, b) => b[2] - a[2]).splice(SHOWN);
  return out;
});
export const centerZips = (keys: readonly string[]): Record<string, ZipRow[]> => Object.fromEntries(keys.flatMap((k) => (byCenter().has(k) ? [[k, byCenter().get(k)!]] : [])));
export { latestYear };
