/**
 * The clinic picture's rules that the build and the page's script both use, with nothing in them that needs the build:
 * the classes a ZIP area is shaded by in each of the map's three views, and the shape of the file the live map reads.
 * One copy, so the picture drawn when the site is built and the live map cannot shade an area differently.
 */
import type { Held } from './zip-lookup';

/** Where the clinic picture stands on the site, and its name. A health center's own page is at its key, in small letters. */
export const PICTURE_PATH = '/health-centers/picture/';
export const PICTURE_NAME = 'Clinic Picture';
export const picturePath = (key: string): string => `${PICTURE_PATH}${key.toLowerCase()}/`;
export const PICTURE_YEARS = [2021, 2022, 2023, 2024, 2025] as const;
/** The place of the latest year in every list of five. */
export const NOW = 4;

/** The map's three views, in the order of their buttons. */
export const VIEWS = ['patients', 'others', 'change'] as const;
export type View = (typeof VIEWS)[number];

/** A count is shaded by the first of these it is below: the same steps for every health center. */
export const PATIENT_STEPS = [100, 500, 2000, 10000] as const;
/** The words of each class of patients, palest first; class 1 is a withheld count. */
export const PATIENT_WORDS = ['Withheld', 'Under 100', '100 to 499', '500 to 1,999', '2,000 to 9,999', '10,000 or more'] as const;
export const OTHER_WORDS = ['None', '1 or 2', '3 to 9', '10 to 19', '20 to 29', '30 or more'] as const;
/** Two years are compared only where at least one of them has this many patients: a change of a few patients is not a trend. */
export const CHANGE_LEAST = 100;
/** A change is "about the same" inside this many percent either way, and large from the second number on. */
export const CHANGE_STEPS = [5, 25] as const;
export const CHANGE_WORDS = ['Fell by a quarter or more', 'Fell', 'About the same', 'Rose', 'Rose by a quarter or more'] as const;

/** 0 where the health center has no row for the ZIP code that year, 1 where its count is withheld, 2 to 6 by size. */
export function patientsClass(v: Held): number {
  if (v === 'h') return 1;
  if (typeof v !== 'number') return 0;
  let c = 2;
  for (const step of PATIENT_STEPS) if (v >= step) c++;
  return c;
}
/** Whether a health center's row for a year says it had patients there: a count, or a withheld count (1 to 15). */
export const reported = (v: Held): boolean => typeof v === 'number' ? v > 0 : v === 'h';
/** How many other health centers reported patients from the ZIP code that year, 4 standing for 4 or more. */
export const othersCount = (others: readonly (readonly Held[])[], year: number): number => others.reduce((n, o) => n + (reported(o[year] ?? null) ? 1 : 0), 0);
/** The class of a count of other health centers: none, 1 or 2, 3 to 9, 10 to 19, 20 to 29, 30 or more. A big city's ZIP codes run from 18 to 35, so the top needs steps of its own. */
export const othersClass = (n: number): number => (n === 0 ? 0 : n <= 2 ? 1 : n <= 9 ? 2 : n <= 19 ? 3 : n <= 29 ? 4 : 5);

/**
 * A ZIP code's latest count against an earlier one: 1 to 5 from a large fall to a large rise, only where both are
 * printed. 0 where the two cannot be compared (either is withheld, blank or not listed, or both are under 100).
 * Nothing is worked out from a withheld count.
 */
export function changeClass(then: Held, now: Held): number {
  if (typeof then !== 'number' || typeof now !== 'number' || then <= 0 || Math.max(then, now) < CHANGE_LEAST) return 0;
  const pct = (100 * (now - then)) / then;
  const [same, large] = CHANGE_STEPS;
  return pct <= -large ? 1 : pct <= -same ? 2 : pct < same ? 3 : pct < large ? 4 : 5;
}
/** Why a ZIP code's two years cannot be compared, in a few words. */
export function changeGap(then: Held, now: Held, from: number): string {
  const word = (v: Held): string => (v === 'h' ? 'withheld' : v === 'b' ? 'left blank' : 'not listed');
  if (typeof then !== 'number') return `${from} is ${word(then)}`;
  if (typeof now !== 'number') return `${PICTURE_YEARS[NOW]} is ${word(now)}`;
  return `both years are under ${CHANGE_LEAST}`;
}

/** The shade of one area in one view: the name of the colour (see clinic-picture.css), or '' for no shade. */
export function shadeOf(view: View, patients: readonly Held[], others: readonly (readonly Held[])[], year: number): string {
  if (view === 'patients') {
    const c = patientsClass(patients[year] ?? null);
    return c === 0 ? '' : `p${c}`;
  }
  if (view === 'others') return patientsClass(patients[year] ?? null) === 0 ? '' : `o${othersClass(othersCount(others, year))}`;
  // In the change view every area the health center listed in any year is shaded: one flat gray where two years cannot be compared.
  if (!patients.some((v) => patientsClass(v) > 0)) return '';
  return `d${changeClass(patients[year] ?? null, patients[NOW] ?? null)}`;
}
/** Every shade name, for reading the colours once. */
export const SHADES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5'] as const;
/** Shades drawn with fine lines over them: a withheld count. */
export const HATCHED: readonly string[] = ['p1'];

// ---------------------------------------------------------------------------------------------
// The live map's file

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/**
 * Lines as text, a third of the size of path text: whole numbers of hundredths of a unit, five bits to a letter, the
 * sign in the lowest bit. For each line the number of its points, then its points as steps from the one before; the
 * first steps from the first point of the line before.
 */
export function packLines(lines: readonly (readonly number[])[]): string {
  let out = '', fx = 0, fy = 0;
  const put = (v: number): void => { let n = v < 0 ? -v * 2 + 1 : v * 2; do { out += LETTERS[(n & 31) | (n > 31 ? 32 : 0)]; n >>>= 5; } while (n > 0); };
  for (const l of lines) {
    const q: number[] = [];
    let x = NaN, y = NaN;
    for (let i = 0; i < l.length; i += 2) { const a = Math.round(l[i]! * 100), b = Math.round(l[i + 1]! * 100); if (a !== x || b !== y) q.push(a, b); x = a; y = b; }
    put(q.length / 2);
    x = fx; y = fy;
    for (let i = 0; i < q.length; i += 2) { put(q[i]! - x); put(q[i + 1]! - y); x = q[i]!; y = q[i + 1]!; }
    fx = q[0]!; fy = q[1]!;
  }
  return out;
}
/** The lines of a packed text, each as x, y in turn, in the picture's units. */
export function readLines(text: string): Float64Array[] {
  let at = 0;
  const next = (): number => { let n = 0, shift = 0, c: number; do { const k = text.charCodeAt(at++); c = k > 96 ? k - 71 : k > 64 ? k - 65 : k > 47 ? k + 4 : k === 43 ? 62 : 63; n |= (c & 31) << shift; shift += 5; } while (c > 31); return n & 1 ? -(n >>> 1) : n >>> 1; };
  const out: Float64Array[] = [];
  let fx = 0, fy = 0;
  while (at < text.length) {
    const l = new Float64Array(next() * 2);
    let x = fx, y = fy;
    for (let i = 0; i < l.length; i += 2) { x += next(); y += next(); if (i === 0) { fx = x; fy = y; } l[i] = x / 100; l[i + 1] = y / 100; }
    out.push(l);
  }
  return out;
}

type Frame = readonly [number, number, number, number];
/** Lines in pieces, each with its box, so that a frame draws only those in sight: what lies near each other together, a long one on its own. */
export function piecesOf<T>(items: readonly { item: T; box: Frame }[], cell: number): { box: Frame; items: T[] }[] {
  const pieces = new Map<string, { box: Frame; items: T[] }>();
  let own = 0;
  for (const { item, box: b } of items) {
    const id = b[2] - b[0] > cell || b[3] - b[1] > cell ? `own${own++}` : `${Math.floor((b[0] + b[2]) / 2 / cell)},${Math.floor((b[1] + b[3]) / 2 / cell)}`;
    const p = pieces.get(id) ?? { box: b, items: [] };
    pieces.set(id, p);
    p.items.push(item);
    p.box = around(p.box, b);
  }
  return [...pieces.values()];
}
const around = (a: Frame, b: Frame): Frame => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/** One ZIP area in the file the live map reads. */
export interface LiveZip {
  /** The rings of the area, each a list of edges: places in the file's `arcs`, or ~place for an edge walked backward. None where the Census Bureau draws no area. */
  a: readonly (readonly number[])[];
  /** The ZIP code. */
  z: string;
  /** Patients in each of the five years. */
  p: readonly Held[];
  /** The four kinds of insurance in the latest year, or null. */
  k: readonly Held[] | null;
  /** Other health centers: a place in `centers`, then five counts. */
  o: readonly (readonly [number, readonly Held[]])[];
  /** The town, or the county where there is no town. */
  t: string;
}
export interface LiveFile {
  v: 1;
  key: string;
  /** How far the reader may zoom in: the source has no finer detail. */
  zoom: number;
  /** The edges of the areas (packLines): the areas are made of them, and so is the line around a set of areas, of the edges only one of them has. */
  arcs: string;
  /** What lies around, each layer in pieces (packLines) that a frame may leave out when they are out of sight. */
  abroad: readonly string[];
  land: readonly string[];
  water: readonly string[];
  rivers: readonly string[];
  roads: readonly string[];
  lanes: readonly string[];
  lines: readonly string[];
  counties: readonly string[];
  centers: readonly string[];
  zips: readonly LiveZip[];
  /**
   * Every name: text, its place's true point in the picture's units, rank, and for each step of scale where the middle
   * of the text stands from that point in screen pixels (0 where the name does not show). `d` is 1 for a name that
   * stands beside a dot on its point, 2 for one that stands beside a site mark.
   */
  names: readonly { t: string; x: number; y: number; r: string; a: readonly (readonly number[] | 0)[]; d?: 1 | 2 }[];
}
/** What the page itself tells the script about the picture. */
export interface PictureMeta {
  key: string;
  w: number;
  h: number;
  /** The address of the live file. */
  live: string;
  /** The label scale steps (see clinic-picture-map.ts). */
  core: readonly string[];
}

// ---------------------------------------------------------------------------------------------
// The readout: what the panel under the map says about one ZIP area. The build draws it once for the first view and
// the script draws it again for each area the reader points at, from this one description.

const say = (v: Held): string => (v === 'h' ? 'Withheld' : v === 'b' ? 'No entry' : v === null ? 'Not listed' : v.toLocaleString('en-US'));
export interface ReadBar { year: number; text: string; /** 0 to 1 of the tallest bar; -1 for a withheld count, -2 for no row. */ tall: number }
export interface Readout {
  zip: string;
  town: string;
  bars: ReadBar[];
  /** The line under the bars: the change the third view shades, or why there is none. */
  change: string;
  kinds: { label: string; text: string }[];
  others: { name: string; text: string }[];
  /** How many reported patients from it that year, how many of them are named, and one that did until an earlier year. */
  othersSay: string;
}
const KIND_WORDS = ['No insurance', 'Medicaid, other public', 'Medicare', 'Private'] as const;
/** The most other health centers the readout names; the list below the map has them all. */
export const READ_OTHERS = 2;
/** The years HRSA's files hold no report for, so that nothing in them reads as a ZIP code left out. */
export const yearsWithout = (zips: readonly (readonly Held[])[]): ReadonlySet<number> => new Set(PICTURE_YEARS.map((_, y) => y).filter((y) => zips.every((p) => (p[y] ?? null) === null)));
export function readoutOf(z: LiveZip, centers: readonly string[], year: number, from: number, without: ReadonlySet<number> = new Set()): Readout {
  const most = Math.max(1, ...z.p.map((v) => (typeof v === 'number' ? v : 0)));
  const now = z.p[NOW] ?? null, then = z.p[from] ?? null;
  const c = changeClass(then, now);
  const y0 = PICTURE_YEARS[from]!;
  let change: string;
  if (typeof then === 'number' && typeof now === 'number' && then > 0) {
    const d = now - then, pct = Math.round((100 * Math.abs(d)) / then);
    change = d === 0 ? `The same as in ${y0}` : `${Math.abs(d).toLocaleString('en-US')} ${d > 0 ? 'more' : 'fewer'} patients than in ${y0} (${pct < 1 ? 'under 1' : pct}% ${d > 0 ? 'more' : 'fewer'})`;
    if (c === 0) change += `. Too few to shade on the map`;
  } else change = `No comparison with ${y0}: ${without.has(from) ? 'no report for it' : changeGap(then, now, y0)}`;
  const there = z.o.filter(([, p]) => reported(p[year] ?? null));
  const num = (v: Held | undefined): number => (typeof v === 'number' ? v : 0);
  const sorted = [...there].sort((a, b) => num(b[1][year]) - num(a[1][year]));
  // "Not listed" is not "no patients there": the largest printed count of a health center that stopped before this year.
  let left: { name: string; last: number; n: number } | null = null;
  for (const [at, p] of z.o) {
    const last = p.reduce<number>((l, v, i) => (reported(v) ? i : l), -1), n = num(p[last]);
    if (last < year && n > (left?.n ?? 0)) left = { name: centers[at] ?? '', last, n };
  }
  const all = there.length, many = all === 1 ? '' : 's';
  const those = all === 0 ? '' : all > READ_OTHERS ? `${READ_OTHERS} of the ${all} other health centers that` : `${all} other health center${many}`;
  return {
    zip: z.z,
    town: z.t,
    bars: z.p.map((v, i) => ({ year: PICTURE_YEARS[i]!, text: without.has(i) ? 'No report' : say(v), tall: typeof v === 'number' ? v / most : v === 'h' ? -1 : -2 })),
    change,
    kinds: z.k ? z.k.map((v, i) => ({ label: KIND_WORDS[i]!, text: say(v) })) : [],
    others: sorted.slice(0, READ_OTHERS).map(([at, p]) => ({ name: centers[at] ?? '', text: say(p[year] ?? null) })),
    othersSay: `${all === 0 ? `No other health center is listed for it in ${PICTURE_YEARS[year]}.` : `${those} reported patients from it in ${PICTURE_YEARS[year]}.`}${left ? ` ${left.name} did until ${PICTURE_YEARS[left.last]}.` : ''}`,
  };
}

// ---------------------------------------------------------------------------------------------
// The key: a stepped scale with the numbers at its steps, drawn by the build for the first view and by the script after

export interface MapKey { title: string; shades: string[]; /** Words at the steps between shades, or under each shade when `under`. */ ticks: string[]; under: boolean; extra: { shade: string; text: string }[] }
export function keyOf(view: View, year: number, from: number): MapKey {
  const y = PICTURE_YEARS[year]!;
  if (view === 'patients') return { title: `Patients, ${y}`, shades: ['p2', 'p3', 'p4', 'p5', 'p6'], ticks: PATIENT_STEPS.map((n) => n.toLocaleString('en-US')), under: false, extra: [{ shade: 'p1', text: 'Count withheld by HRSA (1 to 15)' }, { shade: 'none', text: 'Not listed (10 or fewer, or none)' }] };
  if (view === 'others') return { title: `Other health centers with patients from the ZIP code, ${y}`, shades: ['o0', 'o1', 'o2', 'o3', 'o4', 'o5'], ticks: ['0', '1–2', '3–9', '10–19', '20–29', '30 +'], under: true, extra: [{ shade: 'none', text: 'No patients of this health center listed' }] };
  const [same, large] = CHANGE_STEPS;
  return { title: `Patients in ${PICTURE_YEARS[NOW]} against ${PICTURE_YEARS[from]}`, shades: ['d1', 'd2', 'd3', 'd4', 'd5'], ticks: [`−${large}%`, `−${same}%`, `+${same}%`, `+${large}%`], under: false, extra: [{ shade: 'd0', text: `Cannot be compared: a year is withheld or not listed, or too few patients (under ${CHANGE_LEAST} in both years)` }] };
}

// ---------------------------------------------------------------------------------------------
// The third fact beside the map: the core ZIP codes since the year the reader picks

/** How many had more patients, fewer, or the same number, and how many lack a printed count for one of the two years. The map’s own steps play no part. */
export interface CoreChange { up: number; down: number; same: number; gap: number }
export function coreChange(core: readonly (readonly Held[])[], from: number): CoreChange {
  const out = { up: 0, down: 0, same: 0, gap: 0 };
  for (const p of core) {
    const then = p[from], now = p[NOW];
    if (typeof then !== 'number' || typeof now !== 'number') out.gap++; else if (now > then) out.up++; else if (now < then) out.down++; else out.same++;
  }
  return out;
}
/** The second and third fact beside the map, for the ZIP codes the reader picked: from the counts alone, whether or not the map draws an area for each. */
export function factsOf(zips: readonly LiveZip[], picked: ReadonlySet<string>, from: number): { others: number; change: CoreChange } {
  const mine = zips.filter((z) => picked.has(z.z));
  const there = new Set(mine.flatMap((z) => z.o.filter(([, p]) => reported(p[NOW] ?? null)).map(([at]) => at)));
  return { others: there.size, change: coreChange(mine.map((z) => z.p), from) };
}
const changeAll = (c: CoreChange): number => c.up + c.down + c.same + c.gap;
export const changeFigure = (c: CoreChange): string => (changeAll(c) > c.gap ? `${c.up} of ${changeAll(c)}` : '0');
export function changeLine(c: CoreChange, from: number): string {
  if (changeAll(c) === c.gap) return `ZIP codes to compare with ${from}`;
  const rest = [c.down ? `${c.down} had fewer` : '', c.same ? `${c.same} had the same number` : '', c.gap ? `${c.gap} cannot be compared` : ''].filter(Boolean);
  return `had more patients than in ${from}${rest.length ? `; ${rest.join(', ')}` : ''}`;
}

/** The patients of the suggested areas, by the step their share falls in (draft/words.ts): "about three of every four patients". */
export const patientsOf = (share: string): string => `${share} patients${share === 'all' ? ' with a printed count' : ''}`;
export const opening = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** The first fact's line: how much the suggested areas hold; a list of the clinic's own is only counted. */
export const areaLine = (n: number, own: boolean, share: string): string => (own ? `ZIP code${n === 1 ? '' : 's'} in your service area` : `ZIP code${n === 1 ? ' holds' : 's hold'} ${patientsOf(share)}`);
export const othersLine = (n: number, zips: number, year: number): string => `other health center${n === 1 ? '' : 's'} reported patients from ${zips === 0 ? 'a chosen ZIP code' : zips === 1 ? 'that ZIP code' : 'at least one of them'} in ${year}`;

// ---------------------------------------------------------------------------------------------
// The three facts as a short text for an AI assistant

/** The three facts as the page shows them: each a figure and its line. */
export interface ShownFacts { core: string; coreSay: string; others: string; othersSay: string; change: string; changeSay: string }
/** The most ZIP codes the text names; a longer list is only counted. */
export const MOST_NAMED = 10;
/** The last line of the text: what to write. The person can change it before they send it. */
export const PICTURE_ASK = 'Using only these figures, write three sentences for our board.';
/** `own` is true once the reader has set a service area of their own; the first line then counts it and gives no share. */
export function pictureText(name: string, year: number, address: string, own: boolean, zips: readonly string[], f: ShownFacts): string {
  const which = zips.length > 0 && zips.length <= MOST_NAMED ? ` (${zips.join(', ')})` : '';
  const area = own ? `Our service area: ${f.core} ZIP code${f.core === '1' ? '' : 's'}${which}.` : `${f.core} ${f.coreSay.replace(/^ZIP codes?/, (words) => words + which)}.`;
  // A line that already speaks of printed counts needs no second word on them.
  const of = own || area.endsWith('with a printed count.') ? '' : ' That share counts only ZIP codes with a printed count.';
  return [
    `Where patients of ${name} live, ${year}`,
    '',
    `- ${area}${of}`,
    `- ${f.others} ${f.othersSay}.`,
    `- ${f.change}${f.change.includes(' of ') ? ' ZIP codes' : ''} ${f.changeSay}.`,
    '',
    `Source: health centers’ yearly reports to HRSA (Uniform Data System), on ClinX: ${address}`,
    '',
    PICTURE_ASK,
  ].join('\n');
}
