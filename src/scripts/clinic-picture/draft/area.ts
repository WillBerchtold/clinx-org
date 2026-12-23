/**
 * The place a draft is about: the ZIP codes the clinic picked, or the core of its patients, and the people who live
 * there. Everything about it is worked out here from the single ZIP codes, so any list gives figures of its own.
 *
 * The Census figures of several ZIP areas are put together the way the Bureau describes: estimates are added, and the
 * margin of a sum is the square root of the sum of the squared margins. Patients are never added up.
 */
import { PARTS, type AreaChange, type Center, type CenterZip, type Count, type DraftInput, type Estimate, type FigureId, type Language, type People, type ShareId } from './types';
import { inWords, isCount, stateName, steady } from './words';

/** Estimates added, with the margin of the sum. Of the parts that are zero only the largest margin counts. */
export function add(parts: readonly Estimate[]): Estimate {
  if (!parts.length || parts.some(([e]) => e === null)) return [null, null];
  const total = parts.reduce((sum, [e]) => sum + e!, 0);
  if (parts.length === 1) return [total, parts[0]![1]];
  if (parts.some(([, m]) => m === null)) return [total, null];
  const zero = Math.max(0, ...parts.filter(([e]) => e === 0).map(([, m]) => m!));
  return [total, Math.round(Math.sqrt(parts.reduce((sum, [e, m]) => sum + (e ? m! * m! : 0), zero * zero)))];
}
const tenth = (x: number): number => Math.floor(10 * x + 0.5) / 10;
/** A part of a whole in percent, with the Bureau's margin for a proportion. */
export function shareOf([part, partMargin]: Estimate, [whole, wholeMargin]: Estimate): Estimate {
  if (!whole || part === null) return [null, null];
  const p = part / whole;
  if (partMargin === null) return [tenth(100 * p), null];
  const [a, b] = [partMargin ** 2, (p * (wholeMargin ?? 0)) ** 2];
  return [tenth(100 * p), tenth((100 * Math.sqrt(a >= b ? a - b : a + b)) / whole)];
}

const FIGURES = [...new Set<FigureId>(['total', ...(Object.entries(PARTS).flat() as FigureId[])])];
export interface AreaPeople extends People {
  zctas: readonly string[];
}
/** The people of several ZIP codes as one place, or null where the Census Bureau has no area for any of them. */
export function together(center: Center, zips: readonly CenterZip[]): AreaPeople | null {
  const zctas = [...new Set(zips.flatMap((z) => (z.zcta && center.people?.[z.zcta] ? [z.zcta] : [])))];
  if (!zctas.length) return null;
  const all = zctas.map((z) => center.people![z]!);
  const figures = Object.fromEntries(FIGURES.map((id) => [id, add(all.map((p) => p[id]))])) as Record<FigureId, Estimate>;
  const shares = Object.fromEntries((Object.keys(PARTS) as ShareId[]).map((id) => [id, shareOf(figures[id], figures[PARTS[id]])])) as Record<ShareId, Estimate>;
  let languages: Language[] | null = null;
  if (all.every((p) => p.languages)) {
    const rows = all.flatMap((p) => p.languages!);
    languages = [...new Set(rows.map(([name]) => name))].map((name) => {
      const same = rows.filter(([n]) => n === name);
      return [name, add(same.map(([, people]) => people)), add(same.map(([, , less]) => less))];
    });
  }
  return { ...figures, shares, languages, zctas };
}
/** Whether the first share is above the second by more than the margins of error of both. */
export function above(a: Estimate | undefined, b: Estimate | undefined): boolean {
  if (typeof a?.[0] !== 'number' || typeof b?.[0] !== 'number') return false;
  return a[0] - b[0] > Math.hypot(a[1] ?? 0, b[1] ?? 0);
}

/** How the text names the place. */
export interface AreaWords {
  /** "our core ZIP codes", "our service area" */
  place: string;
  /** "our six core ZIP codes", "the six ZIP codes of our service area" */
  all: string;
  /** "core ZIP codes", "ZIP codes" */
  zips: string;
  head: string;
}
function wordsFor(own: boolean, n: number): AreaWords {
  const code = n === 1 ? 'ZIP code' : 'ZIP codes';
  const many = n === 1 ? '' : `${inWords(n)} `;
  return own ? { place: 'our service area', all: `the ${many}${code} of our service area`, zips: code, head: 'Service area' } : { place: `our core ${code}`, all: `our ${many}core ${code}`, zips: `core ${code}`, head: `Core ${code}` };
}

export interface Facts {
  center: Center;
  /** True for a list of the clinic's own, false for the core. */
  own: boolean;
  zips: readonly CenterZip[];
  /** ZIP codes the clinic picked that are not in its HRSA file. */
  unknown: readonly string[];
  now: number;
  /** The last report before the latest one, and the year to compare with. Null where there is none. */
  before: number | null;
  then: number | null;
  at: (z: { patients: readonly Count[] }, year: number) => Count;
  people: AreaPeople | null;
  words: AreaWords;
}
/** HRSA works out its own patient trend from this year on (notice, page 56). */
export const START_YEAR = 2022;
export function factsOf({ center, startYear = START_YEAR, zips }: DraftInput): Facts {
  const now = center.years.at(-1)!;
  const byZip = new Map(center.zips.map((z) => [z.zip, z]));
  const core = center.core?.zips ?? [];
  const picked = [...new Set((zips ?? []).map((z) => z.replace(/[^0-9A-Za-z-]/g, '')).filter(Boolean))];
  const own = picked.length > 0 && (picked.length !== core.length || picked.some((z) => !core.includes(z)));
  const at: Facts['at'] = (z, year) => z.patients[center.years.indexOf(year)] ?? 'not listed';
  const chosen = (own ? picked : core).flatMap((z) => byZip.get(z) ?? []);
  // The file's own order: the largest printed count first.
  const order = new Map(center.zips.map((z, i) => [z.zip, i]));
  chosen.sort((a, b) => order.get(a.zip)! - order.get(b.zip)!);
  const earlier = center.report_years.filter((y) => y < now && center.years.includes(y));
  return {
    center, own, zips: chosen, unknown: own ? picked.filter((z) => !byZip.has(z)) : [], now, at,
    before: earlier.at(-1) ?? null,
    then: earlier.find((y) => y >= startYear) ?? null,
    people: together(center, chosen),
    words: wordsFor(own, chosen.length),
  };
}

// ---------------------------------------------------------------------------------------------
// What the text and the notes both ask of the figures

/** Longest list of ZIP codes a sentence or a table cell spells out beside other words. */
export const FEW_ZIPS = 8;

export interface Measure {
  id: 'below_200' | 'below_100' | 'uninsured';
  /** After "About 76,600 people in our core ZIP codes". */
  people: string;
  /** After "the share". */
  share: string;
  /** Where the sentence before has said the same with the line at twice its height. */
  itself: string;
  table: string;
}
export const MEASURES: readonly Measure[] = [
  { id: 'below_200', people: 'live below twice the federal poverty line', share: 'living below twice the federal poverty line', itself: '', table: 'C17002' },
  { id: 'below_100', people: 'live below the federal poverty line', share: 'living below the federal poverty line', itself: 'below the poverty line itself', table: 'B17025' },
  { id: 'uninsured', people: 'have no health insurance', share: 'with no health insurance', itself: '', table: 'B27020' },
];
/** The state and the country with their share, where there is one. */
export function besides(f: Facts, id: ShareId): { where: string; share: Estimate }[] {
  const places = f.center.people_places;
  return ([[places?.state, stateName(f.center.state)], [places?.country, 'the United States']] as const).flatMap(([p, where]) => (steady(p?.shares[id]) ? [{ where, share: p!.shares[id]! }] : []));
}
export const worseThan = (f: Facts, id: ShareId, share: Estimate | undefined): { where: string; share: Estimate }[] => (steady(share) ? besides(f, id).filter((b) => above(share, b.share)) : []);

export const number = (share: string): number => Number.parseFloat(share);
/** A share this many percentage points above the middle half of similar health centers is said to be above it. */
const CLEARLY = 1;
export const clearlyAbove = (r: { own: string; high: string }): boolean => number(r.own) - number(r.high) >= CLEARLY - 1e-9;

/** Whether the health center's own patients' income goes into the text: most of them poor, or more than at similar ones. */
export const incomeSaid = (r: { own: string; high: string }): boolean => number(r.own) >= 50 || clearlyAbove(r);

/** Words before a town's name that leave it the same town, or name a part of it. "Lake Los Angeles" and "North Miami" are other towns. */
const SAME_TOWN = /^(?:of|in|and|the|city|town|inner|central|downtown|greater|northeast|northwest|southeast|southwest|income|inc)$/;
/** "Eastern Sheridan" is a part of Sheridan County; "East Los Angeles" is a town of its own. */
const PART_OF_COUNTY = /^(?:north|south)?(?:north|south|east|west)ern$/;
/** Words after it that make another town: "Miami Beach". */
const OTHER_TOWN = /^ (?:beach|heights|hills?|park|springs?|gardens?|lakes?|shores?|falls|valley|junction|mills|village|township)\b/;
/** Lower case, with a bar for anything but a space between words. HRSA's letters in front, as in "NE Spokane", go. */
const lower = (s: string): string => s.replace(/\b[A-Z]{2,5} (?=[A-Z][a-z])/g, '').toLowerCase().replace(/[^a-z]+/g, (x) => (/^\s+$/.test(x) ? ' ' : '|'));
/** Whether a designation's name names this town, and not one whose name holds it. */
function namesTown(name: string, town: string, part?: RegExp): boolean {
  const [all, t] = [lower(name), lower(town)];
  if (!t) return false;
  for (let i = all.indexOf(t); i >= 0; i = all.indexOf(t, i + 1)) {
    const [before, after] = [all.slice(0, i), all.slice(i + t.length)];
    const word = before.endsWith(' ') ? before.trim().split(/[ |]/).at(-1)! : '';
    if (/(?:^|[ |])$/.test(before) && !/^[a-z]/.test(after) && !OTHER_TOWN.test(after) && (!word || SAME_TOWN.test(word) || part?.test(word))) return true;
  }
  return false;
}
/** Whether the name of a designation says the county by itself: "Spokane County North", or "Big Horn" for Big Horn County. */
export function namesCounty(name: string, county: string): boolean {
  const full = county.replace(/, \w\w$/, '');
  return lower(name).includes(lower(full)) || namesTown(name, full.replace(/ (?:County|Parish|Municipio|Municipality|Borough|Census Area)$/, ''), PART_OF_COUNTY);
}
/**
 * Whether a shortage designation is of the ZIP codes' own place: it names one of their towns, or their county, or
 * takes in several counties and theirs is one. One that names another town of the same county is not.
 */
export function isHere(c: Pick<AreaChange, 'name' | 'counties' | 'wide'>, zips: readonly CenterZip[], sites: Center['sites']): boolean {
  // Most of a ZIP area's land may lie outside the town its mail goes to; the town of a site there counts too.
  const towns = (z: CenterZip): string[] => [z.place ?? '', ...(sites ?? []).filter((s) => s.zip === z.zip).map((s) => s.city)];
  const homes = new Set(zips.map((z) => `${z.county}, ${z.county_state}`));
  const near = c.counties.filter((x) => homes.has(x));
  return near.length > 0 && (!!c.wide || near.some((x) => namesCounty(c.name, x)) || zips.some((z) => near.includes(`${z.county}, ${z.county_state}`) && towns(z).some((t) => namesTown(c.name, t))));
}

/** The other health centers of the file with a report that lists one of the ZIP codes, by what `has` asks of the counts. */
export function othersWith(f: Facts, has: (o: { center: number; patients: readonly Count[] }) => boolean): { center: Facts['center']['centers'][number]; zips: string[] }[] {
  const by = new Map<number, string[]>();
  for (const z of f.zips) for (const o of z.others) if (has(o)) by.set(o.center, [...(by.get(o.center) ?? []), z.zip]);
  return [...by].map(([i, zips]) => ({ center: f.center.centers[i]!, zips }));
}
/** Those with a printed count in the latest year, the ones in most of the ZIP codes first, for the notes. */
export const printedOthers = (f: Facts): ReturnType<typeof othersWith> =>
  othersWith(f, (o) => isCount(f.at(o, f.now))).sort((a, b) => b.zips.length - a.zips.length || Number(b.center.state === f.center.state) - Number(a.center.state === f.center.state) || a.center.name.localeCompare(b.center.name, 'en'));
