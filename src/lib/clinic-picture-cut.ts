/**
 * Cuts one health center's picture out of the national files, when the site is built. Nothing is kept for a single
 * health center: who has a picture, its rows, its areas and the land around them all come from
 *   src/data/health-centers/records    each health center's yearly reports to HRSA (read through hc-zips.ts)
 *   src/data/health-centers/picture    the Census Bureau's ZIP areas, the people who live there, places, water, roads,
 *                                      and HRSA's list of sites; described in SOURCE.json
 *
 * Rules kept here (see also the head of hc-zips.ts): a count HRSA withholds stays the mark for it, a health center's
 * own total is not read, and counts of two health centers are never added.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { brotliDecompressSync } from 'node:zlib';
import { add, shareOf, together as oneArea } from '../scripts/clinic-picture/draft/area';
import { plainTown } from '../scripts/clinic-picture/draft/names';
import { PARTS, type Center, type Count, type FigureId, type Holds, type Language, type People as DraftPeople } from '../scripts/clinic-picture/draft/types';
import { holdsOf } from '../scripts/clinic-picture/draft/words';
import { parseCsv } from './csv';
import { headerRows, listRows, type ListRow } from './hc-records';
import { latestYear, namedZips, zipYears } from './hc-zips';
import type { Held } from './zip-lookup';

const DIR = join(cwd(), 'src', 'data', 'health-centers', 'picture');
const once = <T,>(make: () => T): (() => T) => { let made: { v: T } | undefined; return () => (made ??= { v: make() }).v; };
const readJson = <T,>(name: string): T => JSON.parse(readFileSync(join(DIR, name), 'utf8')) as T;
const readTable = (name: string): Record<string, string>[] => parseCsv(readFileSync(join(DIR, name), 'utf8'));

// ---------------------------------------------------------------------------------------------
// The tables

export type Est = readonly [number | null, number | null];
/** People who live somewhere: the Census Bureau's estimate and its margin of error, and shares in percent the same way. */
export interface People { total: Est; shares: Record<string, Est> }
interface ZipArea { town: string | null; county: string; state: string; label: [number, number]; room: number; people: Record<string, Est> | null; /** As the table has them: the place in people.json's list, people and their margin, of them those who speak English less than very well and theirs. */ languages: string }
/** Each share with the figure it is a share of. */
const SHARES = {
  below_100: 'income_known', below_200: 'income_known', uninsured: 'insurance_known', under_18: 'total', from_65: 'total',
  other_language: 'aged_5_up', english_less_than_very_well: 'aged_5_up',
} as const;
const FIGURES = [...new Set(['total', ...Object.values(SHARES), ...Object.keys(SHARES)])];
const num = (text: string): number | null => (text === '' ? null : Number(text));

/**
 * A town's name as people say it. The Bureau's names carry the form of government: "Anaconda-Deer Lodge County",
 * "Butte-Silver Bow (balance)", "Nashville-Davidson metropolitan government (balance)", "Lexington-Fayette urban
 * county", "North Attleborough Town". The form is cut, and of a merged name the first part is kept; an ordinary town
 * with a hyphen ("Winston-Salem") or with City in its name ("Jersey City") is left alone. So is a county that is one
 * place as a whole ("Echols County").
 */
export function townName(raw: string, state = ''): string {
  let n = raw.replace(/\s*\(balance\)$/, '');
  const form = /\s+(metropolitan government|consolidated government|unified government|metro government|urban county|municipality|city and borough|city|town|village|borough|township|CDP)$/;
  let merged = n !== raw;
  while (form.test(n)) { if (/government|urban county/.test(form.exec(n)![1]!)) merged = true; n = n.replace(form, ''); }
  if (/[-/,].*\sCounty$/.test(n)) { merged = true; n = n.replace(/\sCounty$/, ''); }
  // "Barnstable Town" is how the Bureau writes a Massachusetts city that keeps the word town in its legal name. Elsewhere
  // the word belongs to the name: Old Town, Maine.
  if (state === 'MA') n = n.replace(/(\S) Town$/, '$1');
  // The Bureau's name for the city of Honolulu, which has no government of its own.
  if (n === 'Urban Honolulu') n = 'Honolulu';
  return merged ? n.split(/[-/,]/)[0]!.trim() : n;
}
const zipAreas = once(() => new Map(readTable('zip-areas.csv').map((r): [string, ZipArea] => [r['zip_area']!, {
  town: r['town'] ? townName(r['town'], r['state']) : null,
  county: r['county']!,
  state: r['state']!,
  label: [Number(r['label_lon']), Number(r['label_lat'])],
  room: Number(r['label_room_m']),
  people: r['total'] === '' ? null : Object.fromEntries(FIGURES.map((f) => [f, [num(r[f]!), num(r[`${f}_moe`]!)] as const])),
  languages: r['languages']!,
}])));

/** The people of several ZIP areas as one place. */
function together(areas: readonly string[]): People {
  const have = areas.map((z) => zipAreas().get(z)!.people).filter((p) => p !== null);
  const sum = (f: string): Est => add(have.map((p) => p[f]!));
  return { total: sum('total'), shares: Object.fromEntries(Object.entries(SHARES).map(([k, whole]) => [k, shareOf(sum(k), sum(whole))])) };
}
const places = once(() => readJson<{ languages: string[]; states: Record<string, People>; country: People }>('people.json'));

export interface PictureSite { name: string; role: string; hours_a_week: string; city: string; zip: string; point: [number, number] | null }
const sites = once(() => {
  const by = new Map<string, PictureSite[]>();
  for (const r of readTable('sites.csv')) {
    const list = by.get(r['health_center']!) ?? [];
    if (list.length === 0) by.set(r['health_center']!, list);
    list.push({ name: r['name']!, role: r['role']!, hours_a_week: r['hours_a_week']!, city: r['city']!, zip: r['zip']!, point: r['lon'] === '' ? null : [Number(r['lon']), Number(r['lat'])] });
  }
  return by;
});

/** The town HRSA's list of sites most often gives for a ZIP code, where a health center has a site in it. */
export const siteTowns = once(() => {
  const by = new Map<string, Map<string, number>>();
  for (const s of [...sites().values()].flat()) { const towns = by.get(s.zip) ?? new Map<string, number>(); by.set(s.zip, towns.set(plainTown(s.city), (towns.get(plainTown(s.city)) ?? 0) + 1)); }
  return new Map([...by].map(([zip, towns]) => [zip, [...towns].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))[0]![0]]));
});

export interface PictureSource { id: string; title: string; by: string; year: string; url: string; copied: string; used_for: string }
/** The sources, and the day the national files were made. */
export const pictureSource = once(() => readJson<{ made: string; sources: PictureSource[] }>('SOURCE.json'));

// ---------------------------------------------------------------------------------------------
// Rows of a health center

export interface PictureZip {
  zip: string;
  /** Patients in each year, first to latest. */
  patients: readonly Held[];
  /** The four kinds of insurance of the latest year, as hc-zips.ts shows them. */
  kinds: readonly Held[] | null;
  others: { center: number; patients: readonly Held[] }[];
  /** The Census Bureau's area for the ZIP code: the one of the same five digits, or none. */
  zcta: string | null;
  place: string | null;
  county: string | null;
  county_state: string | null;
}
export interface PictureDoc {
  key: string;
  name: string;
  city: string;
  state: string;
  years: number[];
  zips: PictureZip[];
  centers: { key: string; name: string; city: string; state: string }[];
  /** The fewest ZIP codes, largest first, that hold three in four patients of the rows with a printed count. */
  core: string[];
  people_core: People;
  /** The state's figures, or null where the survey has none for it (island areas). */
  people_places: { state: (People & { code: string }) | null; country: People };
  sites: PictureSite[];
}

const CORE_SHARE = 75;
/** Printed counts first, largest first; then withheld, no entry, no row. */
const rank = (v: Held): number => (typeof v === 'number' ? 0 : v === 'h' ? 1 : v === 'b' ? 2 : 3);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const last = <T,>(list: readonly T[]): T => list[list.length - 1]!;
const byLatest = (a: readonly Held[], b: readonly Held[]): number => {
  const x = last(a), y = last(b);
  return rank(x) - rank(y) || (typeof x === 'number' && typeof y === 'number' ? y - x : 0);
};

type Row = Pick<PictureZip, 'zip' | 'patients' | 'kinds'>;
/** Every health center's rows, in the order the page lists them. */
const rowsByCenter = once(() => {
  const by = new Map<string, Row[]>();
  for (const [zip, entries] of namedZips()) for (const e of entries) {
    const list = by.get(e.center.key) ?? [];
    if (list.length === 0) by.set(e.center.key, list);
    list.push({ zip, patients: e.patients, kinds: e.kinds ?? null });
  }
  for (const list of by.values()) list.sort((a, b) => byLatest(a.patients, b.patients) || byText(a.zip, b.zip));
  return by;
});
function coreOf(rows: readonly Row[]): string[] {
  const shown = rows.map((r) => ({ zip: r.zip, n: last(r.patients) })).filter((r): r is { zip: string; n: number } => typeof r.n === 'number' && r.n > 0);
  const all = shown.reduce((t, r) => t + r.n, 0);
  const out: string[] = [];
  let run = 0;
  for (const r of shown) {
    if (run * 100 >= CORE_SHARE * all) break;
    run += r.n;
    out.push(r.zip);
  }
  return out;
}

/** Why a health center has no picture, in the order the reasons are tried. */
export const NO_PICTURE = {
  'no report': 'No report for the latest year',
  'no ZIP codes': 'No ZIP code with a printed count in the latest year',
  'no areas': 'The Census Bureau draws no ZIP area for any ZIP code that makes up its core',
} as const;
const sorted = once(() => {
  const keys: string[] = [], without: { key: string; why: keyof typeof NO_PICTURE }[] = [];
  for (const c of [...listRows()].sort((a, b) => byText(a.key, b.key))) {
    const core = coreOf(rowsByCenter().get(c.key) ?? []);
    const why = c.lastYear !== latestYear() ? 'no report' : core.length === 0 ? 'no ZIP codes' : !core.some((z) => zipAreas().has(z)) ? 'no areas' : null;
    if (why) without.push({ key: c.key, why }); else keys.push(c.key);
  }
  return { keys, without };
});
/** The health centers that have a picture, and those that cannot have one, by rule. */
export const pictureKeys = (): readonly string[] => sorted().keys;
const keySet = once(() => new Set(pictureKeys()));
/** Whether a health center has a clinic picture. */
export const hasPicture = (key: string): boolean => keySet().has(key);
export const withoutPicture = (): readonly { key: string; why: keyof typeof NO_PICTURE }[] => sorted().without;
const centerRows = once(() => new Map(listRows().map((c): [string, ListRow] => [c.key, c])));
export const pictureRow = (key: string): ListRow => centerRows().get(key)!;
/** For each ZIP code the health centers with a row for it in one year, those with the most patients there first, then those whose count is withheld. */
export const centersByZip = (year: number): Map<string, string[]> => new Map([...namedZips()].map(([zip, entries]) => [zip, entries
  .map((e) => ({ key: e.center.key, v: e.patients[year] ?? null })).filter((e) => e.v !== null && e.v !== 'b')
  .sort((a, b) => rank(a.v) - rank(b.v) || (typeof a.v === 'number' && typeof b.v === 'number' ? b.v - a.v : 0) || byText(a.key, b.key)).map((e) => e.key)]));

export function cutDoc(key: string): PictureDoc {
  const me = pictureRow(key);
  // A health center that reports under a new grant number stands in the reports twice (Rutgers, until 2022 and from 2023).
  // Its older self is no other health center.
  const itself = (c: { key: string; name: string; city: string; state: string }): boolean => c.key === key || (c.name === me.name && c.city === me.city && c.state === me.state);
  const rows = rowsByCenter().get(key)!;
  const centers: PictureDoc['centers'] = [], at = new Map<string, number>();
  const zips = rows.map((r): PictureZip => {
    const others = namedZips().get(r.zip)!.filter((e) => !itself(e.center))
      .sort((a, b) => byLatest(a.patients, b.patients) || byText(a.center.name, b.center.name) || byText(a.center.key, b.center.key))
      .map((e) => {
        let n = at.get(e.center.key);
        if (n === undefined) { n = centers.length; at.set(e.center.key, n); centers.push({ key: e.center.key, name: e.center.name, city: e.center.city, state: e.center.state }); }
        return { center: n, patients: e.patients };
      });
    const area = zipAreas().get(r.zip);
    return { ...r, others, zcta: area ? r.zip : null, place: area?.town ?? null, county: area?.county ?? null, county_state: area?.state ?? null };
  });
  const core = coreOf(rows);
  const state = places().states[me.state];
  return {
    key, name: me.name, city: me.city, state: me.state, years: zipYears(), zips, centers, core,
    people_core: together(core.filter((z) => zipAreas().has(z))),
    people_places: { state: state ? { code: me.state, ...state } : null, country: places().country },
    sites: sites().get(key) ?? [],
  };
}

/** The step the share of the core falls in, of the patients in ZIP codes with a printed count. The share itself is never printed. */
export const coreHolds = (doc: PictureDoc): Holds => {
  const printed = (zips: readonly PictureZip[]): number => zips.reduce((t, z) => { const n = last(z.patients); return t + (typeof n === 'number' ? n : 0); }, 0);
  return holdsOf(printed(doc.zips.filter((z) => doc.core.includes(z.zip))) / printed(doc.zips));
};
/** The notice the Word draft follows. It goes with the draft's data, because the site's scripts may name no outside address. */
const NOTICE: Center['sources'][number] = {
  id: 'notice',
  title: 'Notice of Funding Opportunity HRSA-27-006, Service Area Competition, fiscal year 2027',
  by: 'Health Resources and Services Administration (HRSA)',
  year: '2026',
  url: 'https://www.grants.gov/search-results-detail/363419',
  copied: '2026-12-23',
};
/** The parts of a health center's file that the Word draft reads (scripts/clinic-picture/draft), in its words. */
export function draftCenter(doc: PictureDoc): Center {
  const word = (v: Held): Count => (typeof v === 'number' ? v : v === 'h' ? 'withheld' : v === 'b' ? 'no entry' : 'not listed');
  const mine = headerRows().filter((h) => h.key === doc.key).sort((a, b) => a.year - b.year);
  // The share of the core is worked out here; only the step it falls in goes into the file.
  const people = (z: string): [string, DraftPeople][] => {
    const area = zipAreas().get(z), p = area?.people;
    if (!p) return [];
    const languages = area!.languages.split(' ').filter(Boolean).map((l): Language => { const [i, a, b, c, d] = l.split(':'); return [places().languages[Number(i)]!, [num(a!), num(b!)], [num(c!), num(d!)]]; });
    const shares = Object.fromEntries((Object.keys(PARTS) as (keyof typeof PARTS)[]).map((k) => [k, shareOf(p[k]!, p[PARTS[k]]!)]));
    return [[z, { ...(Object.fromEntries(['total', ...new Set(Object.entries(PARTS).flat())].map((f) => [f, p[f]!])) as Record<FigureId, Est>), shares, languages }]];
  };
  const areas = Object.fromEntries(doc.zips.flatMap((z) => people(z.zip)));
  const zips = doc.zips.map((z) => ({ zip: z.zip, patients: z.patients.map(word), others: z.others.map((o) => ({ center: o.center, patients: o.patients.map(word) })), zcta: z.zcta, place: z.place, county: z.county, county_state: z.county_state }));
  // The languages of every ZIP area would add a quarter to the file. Those of the core, taken together, go in.
  const spoken = oneArea({ people: areas } as unknown as Center, zips.filter((z) => doc.core.includes(z.zip)))?.languages ?? [];
  return {
    key: doc.key, made: pictureSource().made, name: doc.name, city: doc.city, state: doc.state, setting: last(mine).urbanRural, years: doc.years, report_years: mine.map((h) => h.year),
    zips,
    centers: doc.centers,
    core: { share_asked: CORE_SHARE, zips: doc.core, holds: coreHolds(doc) },
    people: Object.fromEntries(Object.entries(areas).map(([z, { languages: _, ...rest }]) => [z, rest])),
    people_core: { languages: spoken.map(([name, all, less]) => ({ name, people: all, english_less_than_very_well: less })) },
    people_places: doc.people_places,
    sites: doc.sites.map(({ name, role, hours_a_week, city, zip }) => ({ name, role, hours_a_week, city, zip })),
    sources: [NOTICE, ...pictureSource().sources],
  };
}

// ---------------------------------------------------------------------------------------------
// Packed files

/** A packed file: the length of a short JSON text, that text (it names the parts in order, with their lengths), then the parts. */
function open<H>(name: string): { head: H & { parts: Record<string, number> }; part: (id: string) => Uint8Array } {
  const all = brotliDecompressSync(readFileSync(join(DIR, name)));
  const n = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n))) as H & { parts: Record<string, number> };
  const at = new Map<string, Uint8Array>();
  let from = 4 + n;
  for (const [id, size] of Object.entries(head.parts)) { at.set(id, all.subarray(from, from + size)); from += size; }
  return { head, part: (id) => at.get(id)! };
}
/** Whole numbers, seven bits to a byte, the sign in the lowest bit. */
function numbers(b: Uint8Array): Int32Array {
  let n = 0;
  for (const v of b) if (v < 128) n++;
  const out = new Int32Array(n);
  for (let i = 0, at = 0; at < n; at++) {
    let v = 0, shift = 0, x: number;
    do { x = b[i++]!; v += (x & 127) * 2 ** shift; shift += 7; } while (x > 127);
    out[at] = v % 2 ? -(v + 1) / 2 : v / 2;
  }
  return out;
}
interface Lines { /** Where each line starts, and after the last one the end. */ start: Int32Array; /** Longitude and latitude in turn. */ xy: Int32Array }
/** Lines kept as steps from point to point; a line starts from the start of the one before. */
function linesOf(file: { part: (id: string) => Uint8Array }, id: string): Lines {
  const sizes = numbers(file.part(`${id}.points`)), xy = numbers(file.part(`${id}.xy`));
  const start = new Int32Array(sizes.length + 1);
  let fx = 0, fy = 0;
  for (let i = 0, p = 0; i < sizes.length; i++) {
    let x = (fx += xy[p * 2]!), y = (fy += xy[p * 2 + 1]!);
    const end = p + sizes[i]!;
    for (let q = p; q < end; q++) {
      if (q > p) { x += xy[q * 2]!; y += xy[q * 2 + 1]!; }
      xy[q * 2] = x;
      xy[q * 2 + 1] = y;
    }
    start[i + 1] = p = end;
  }
  return { start, xy };
}

// ---------------------------------------------------------------------------------------------
// ZIP areas

export type Box = [number, number, number, number];
/** An area as polygons, each a list of rings, the outside first. A ring is a list of edges; an edge walked backward is ~edge. */
export interface Area { zip: string; polys: number[][][]; label: [number, number]; room: number }
/** Points of an edge in steps of `unit` degrees, with the level each point belongs to (0 the coarsest). */
interface Edge { q: Int32Array; level: Uint8Array }
export interface Shapes {
  /** The core areas, those of the latest year and all of them, in degrees. */
  view: { core: Box; now: Box; all: Box };
  /** Each level's detail in meters. */
  meters: number[];
  /** The finest level cut for this health center. */
  most: number;
  areas: Area[];
  /** One edge at a level, as longitude, latitude in turn. */
  edge: (id: number, level: number) => number[];
}

const outlines = once(() => {
  const file = open<{ level_meters: number[] }>('outlines.br');
  const { start, xy } = linesOf(file, 'edge');
  const levels = file.part('edge_levels'), rings = numbers(file.part('area_rings'));
  const areas = new Map<string, { polys: number[][][]; box: Box }>();
  /** The one or two areas on the sides of each edge. */
  const sides: string[][] = Array.from({ length: start.length - 1 }, () => []);
  let p = 0, before = 0;
  for (const zip of zipAreas().keys()) {
    const polys: number[][][] = [], box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let n = rings[p++]!; n > 0; n--) {
      const size = rings[p++]!, ring: number[] = [];
      for (let i = 0; i < Math.abs(size); i++) {
        const id = (before += rings[p++]!);
        ring.push(rings[p++] ? ~id : id);
        sides[id]!.push(zip);
        for (let q = start[id]!; q < start[id + 1]!; q++) {
          const x = xy[q * 2]!, y = xy[q * 2 + 1]!;
          if (x < box[0]) box[0] = x;
          if (y < box[1]) box[1] = y;
          if (x > box[2]) box[2] = x;
          if (y > box[3]) box[3] = y;
        }
      }
      if (size > 0) polys.push([ring]); else last(polys).push(ring);
    }
    areas.set(zip, { polys, box });
  }
  return { meters: file.head.level_meters, start, xy, levels, areas, sides };
});

/** Halves go to the even number, as in the program that made the first files of this kind. */
const toEven = (v: number): number => { const r = Math.round(v); return Math.abs(v % 1) === 0.5 && r % 2 ? r - 1 : r; };
/** A turn around the globe, in millionths of a degree. */
const TURN = 360e6;

/** The box of an area without its islets: the pieces with under 3 percent of the ground of its largest piece. */
function mainBox(zip: string): Box {
  const { start, xy, areas } = outlines(), { polys, box } = areas.get(zip)!;
  if (polys.length < 2) return box;
  const pieces = polys.map((rings) => {
    const b: Box = [Infinity, Infinity, -Infinity, -Infinity], at = start[Math.max(rings[0]![0]!, ~rings[0]![0]!)]! * 2;
    let ground = 0;
    for (const e of rings[0]!) {
      const id = e < 0 ? ~e : e;
      for (let q = start[id]!, end = start[id + 1]! - 1; q <= end; q++) {
        const x = xy[q * 2]!, y = xy[q * 2 + 1]!;
        b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
        if (q < end) ground += ((x - xy[at]!) * (xy[q * 2 + 3]! - xy[at + 1]!) - (xy[q * 2 + 2]! - xy[at]!) * (y - xy[at + 1]!)) * (e < 0 ? -1 : 1);
      }
    }
    return { b, ground: Math.abs(ground) };
  });
  const least = 0.03 * Math.max(...pieces.map((p) => p.ground));
  return pieces.filter((p) => p.ground >= least).reduce((all, { b }): Box => [Math.min(all[0], b[0]), Math.min(all[1], b[1]), Math.max(all[2], b[2]), Math.max(all[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity] as Box);
}

export function cutShapes(doc: PictureDoc): Shapes {
  const nation = outlines();
  const mine = doc.zips.filter((z) => z.zcta).map((z) => z.zip);
  const now = doc.zips.filter((z) => z.zcta && last(z.patients) !== null).map((z) => z.zip);
  const core = doc.core.filter((z) => nation.areas.has(z));
  // Alaska and the Pacific islands: west of the date line counting goes on past 180 degrees, so that the map stays in one piece.
  const boxes = mine.map((z) => nation.areas.get(z)!.box);
  const over = Math.max(...boxes.map((b) => b[2])) - Math.min(...boxes.map((b) => b[0])) > TURN / 2;
  const turned = (x: number): number => (over && x > 0 ? x - TURN : x);
  const boxOf = (zips: readonly string[], of = (zip: string): Box => nation.areas.get(zip)!.box): Box => {
    const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const z of zips) { const a = of(z); b[0] = Math.min(b[0], turned(a[0])); b[1] = Math.min(b[1], a[1]); b[2] = Math.max(b[2], turned(a[2])); b[3] = Math.max(b[3], a[3]); }
    return b;
  };
  const degrees = (b: Box): Box => b.map((v) => Number((v / 1e6).toFixed(5))) as Box;
  // A few small islets far out at sea would leave the places themselves too small to read. Where they alone make the first
  // view more than half as wide again, it is drawn around the rest. They stay on the map, and within the reader's reach.
  const allCore = boxOf(core), mainCore = boxOf(core, mainBox), side = (b: Box): number => Math.max(b[2] - b[0], b[3] - b[1]);

  // The levels that go in, by what one pixel of a first picture 1,000 pixels wide covers. All detail for the areas of
  // the latest year where the picture is close enough to show it; less for areas listed only in an earlier year.
  const c = side(allCore) > 1.5 * side(mainCore) ? mainCore : allCore;
  const fits = (size: number): number => { const i = nation.meters.findIndex((m) => m <= size); return i < 0 ? 9 : i; };
  const pixel = ((Math.max(c[2] - c[0], 1) / 1e6) * 111_320 * Math.cos(((c[1] + c[3]) / 2 / 1e6 / 180) * Math.PI)) / 1000;
  const most = fits(pixel) >= 6 ? 9 : fits(pixel), rest = Math.min(most, fits(1.5 * pixel)), far = Math.min(rest, 3);
  const unit = most === 9 ? 10 : 100;
  const w = Math.max(c[2] - c[0], (c[3] - c[1]) * 1.3), h = Math.max(c[3] - c[1], (c[2] - c[0]) * 0.7), cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2;
  const near = (z: string): boolean => { const b = nation.areas.get(z)!.box; return turned(b[0]) < cx + w && turned(b[2]) > cx - w && b[1] < cy + h && b[3] > cy - h; };
  const own = new Set(mine), latest = new Set(now);
  const finest = (id: number): number => { const s = nation.sides[id]!; return s.some((z) => latest.has(z)) ? most : s.some((z) => !own.has(z) && near(z)) ? rest : far; };

  const cut = new Map<number, Edge>();
  const cutEdge = (id: number): Edge => {
    const from = nation.start[id]!, end = nation.start[id + 1]!, top = finest(id);
    const q: number[] = [], level: number[] = [];
    for (let i = from; i < end; i++) {
      const tip = i === from || i === end - 1, lv = tip ? 0 : nation.levels[i]!;
      if (lv > top) continue;
      const x = toEven(nation.xy[i * 2]! / unit), y = toEven(nation.xy[i * 2 + 1]! / unit), n = q.length;
      if (n >= 2 && q[n - 2] === x && q[n - 1] === y) {
        // Two points in one place: the first stays, but an edge keeps its end.
        if (i === end - 1 && n > 2) level[level.length - 1] = 0;
        else if (i === end - 1) { q.push(x, y); level.push(0); }
        continue;
      }
      q.push(x, y);
      level.push(lv);
    }
    return { q: Int32Array.from(q), level: Uint8Array.from(level) };
  };
  return {
    view: { core: degrees(c), now: degrees(boxOf(now)), all: degrees(boxOf(mine)) },
    meters: nation.meters,
    most,
    areas: mine.map((zip) => ({ zip, polys: nation.areas.get(zip)!.polys, label: [turned(zipAreas().get(zip)!.label[0] * 1e6) / 1e6, zipAreas().get(zip)!.label[1]], room: zipAreas().get(zip)!.room })),
    edge: (id, level) => {
      let e = cut.get(id);
      if (!e) { e = cutEdge(id); cut.set(id, e); }
      const out: number[] = [];
      for (let i = 0; i < e.level.length; i++) if (e.level[i]! <= level) out.push(turned(e.q[i * 2]! * unit) / 1e6, (e.q[i * 2 + 1]! * unit) / 1e6);
      return out;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The land around the areas

export const grow = (b: Box, f: number): Box => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, w = ((b[2] - b[0]) * f) / 2, h = ((b[3] - b[1]) * f) / 2; return [cx - w, cy - h, cx + w, cy + h]; };
/** The first view's frame; around it what the picture of 1600 by 900 holds when the frame fills the square of 530 in its middle, and a third more; and the widest area the map may show, which also reaches to the areas of the latest year up to a whole picture away on each side. What lies farther is in the table only. */
export function boxesOf(view: Shapes['view']): { frame: Box; around: Box; world: Box } {
  const wide = grow(view.core, 1.25), within = (now: Box): Box => [Math.max(wide[0], now[0]), Math.max(wide[1], now[1]), Math.min(wide[2], now[2]), Math.min(wide[3], now[3])];
  const now = grow(view.now, 1.1), f = within(now);
  const lat = (f[1] + f[3]) / 2, stretch = 1 / Math.cos((lat * Math.PI) / 180);
  const side = Math.max(f[2] - f[0], (f[3] - f[1]) * stretch);
  const cx = (f[0] + f[2]) / 2, hw = (side * (1600 / 530) * 1.35) / 2, hh = ((side / stretch) * (900 / 530) * 1.5) / 2;
  const [w, s, e, n] = [cx - hw, Math.max(-85, lat - hh), cx + hw, Math.min(85, lat + hh)] as const;
  const most = grow([w, s, e, n], 3);
  return { frame: within(grow(view.now, 1.08)), around: [w, s, e, n], world: [Math.max(most[0], Math.min(w, now[0])), Math.max(-85, most[1], Math.min(s, now[1])), Math.min(most[2], Math.max(e, now[2])), Math.min(85, most[3], Math.max(n, now[3]))] };
}
/** Longitude and latitude in turn. A ring does not repeat its first point. */
export type Flat = number[];
/** Rings: land, land abroad, water (filled by the even-odd rule: an island in a lake is a ring in a ring). The rest are lines. */
export type Layer = 'land' | 'abroad' | 'water' | 'rivers' | 'roads' | 'lanes' | 'counties' | 'states';
const RINGS: readonly Layer[] = ['land', 'abroad', 'water'];

function boxOf(xy: Int32Array, from: number, to: number): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let p = from; p < to; p++) { const x = xy[p * 2]!, y = xy[p * 2 + 1]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
const around = once(() => {
  const file = open<object>('surroundings.br');
  const layers = new Map<string, (Lines & { steps: number; box: Int32Array; bounds: Map<number, Int32Array> })[]>();
  for (const id of Object.keys(file.head.parts)) {
    const [layer, grid, kind] = id.split('.');
    if (kind !== 'points') continue;
    const lines = linesOf(file, `${layer}.${grid}`), box = new Int32Array((lines.start.length - 1) * 4);
    for (let i = 0; i < lines.start.length - 1; i++) box.set(boxOf(lines.xy, lines.start[i]!, lines.start[i + 1]!), i * 4);
    layers.set(layer!, [...(layers.get(layer!) ?? []), { ...lines, steps: 1e5 / Number(grid), box, bounds: new Map() }]);
  }
  const at = numbers(file.part('names.at'));
  const names = new TextDecoder().decode(file.part('names.text')).split('\n').map((name, i) => ({ name, lon: at[i * 3]! / 1e4, lat: at[i * 3 + 1]! / 1e4, ha: at[i * 3 + 2]! }));
  return { layers, names };
});

/** The points of a long ring that a cut at the sides of a box can meet: of a stretch that lies wholly past one side the first point does. */
const STRETCH = 128;
function shortened(l: Lines & { bounds: Map<number, Int32Array> }, i: number, w: number, s: number, e: number, n: number): number[] {
  const from = l.start[i]!, to = l.start[i + 1]!, xy = l.xy;
  let boxes = l.bounds.get(i);
  if (!boxes) {
    boxes = new Int32Array(Math.ceil((to - from) / STRETCH) * 4);
    // Each stretch with the first point of the next one, so that no piece from point to point is left out.
    for (let a = from, k = 0; a < to; a += STRETCH, k += 4) boxes.set(boxOf(xy, a, Math.min(to, a + STRETCH + 1)), k);
    l.bounds.set(i, boxes);
  }
  const out: number[] = [];
  for (let a = from, k = 0; a < to; a += STRETCH, k += 4) {
    const past = boxes[k]! > e || boxes[k + 1]! > n || boxes[k + 2]! < w || boxes[k + 3]! < s;
    for (let p = a; p < (past ? a + 1 : Math.min(to, a + STRETCH)); p++) out.push(p);
  }
  return out;
}
/** A ring cut at the sides of a box, one side after another. */
export function clipRing(ring: Flat, b: Box): Flat {
  let pts = ring;
  for (const [axis, sign, edge] of [[0, 1, b[0]], [0, -1, b[2]], [1, 1, b[1]], [1, -1, b[3]]] as const) {
    const out: Flat = [];
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const a = sign * (pts[j + axis]! - edge) >= 0, c = sign * (pts[i + axis]! - edge) >= 0;
      if (a !== c) {
        const t = (edge - pts[j + axis]!) / (pts[i + axis]! - pts[j + axis]!), other = pts[j + 1 - axis]! + t * (pts[i + 1 - axis]! - pts[j + 1 - axis]!);
        if (axis === 0) out.push(edge, other); else out.push(other, edge);
      }
      if (c) out.push(pts[i]!, pts[i + 1]!);
    }
    pts = out;
  }
  return pts;
}
/** The stretches of a line whose pieces come near a box. */
export function clipLine(line: Flat, b: Box): Flat[] {
  const out: Flat[] = [];
  let run: Flat = [];
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i - 2]!, ay = line[i - 1]!, x = line[i]!, y = line[i + 1]!;
    if (Math.max(ax, x) < b[0] || Math.min(ax, x) > b[2] || Math.max(ay, y) < b[1] || Math.min(ay, y) > b[3]) { if (run.length) out.push(run); run = []; continue; }
    if (run.length === 0) run.push(ax, ay);
    run.push(x, y);
  }
  if (run.length) out.push(run);
  return out;
}
/** The lines or rings of a layer inside a box. West of 180 degrees counting may go on, as in cutShapes. */
export function linesIn(layer: Layer, box: Box): Flat[] {
  const out: Flat[] = [], ring = RINGS.includes(layer);
  for (const turn of [0, -360, 360]) {
    if (box[2] - turn < -180 || box[0] - turn > 180) continue;
    for (const l of around().layers.get(layer) ?? []) {
      const [w, s, e, n] = [(box[0] - turn) * l.steps, box[1] * l.steps, (box[2] - turn) * l.steps, box[3] * l.steps];
      for (let i = 0; i < l.start.length - 1; i++) {
        const x0 = l.box[i * 4]!, y0 = l.box[i * 4 + 1]!, x1 = l.box[i * 4 + 2]!, y1 = l.box[i * 4 + 3]!;
        if (x1 < w || x0 > e || y1 < s || y0 > n) continue;
        const whole = x0 >= w && x1 <= e && y0 >= s && y1 <= n, pts: Flat = [];
        const add = (p: number): void => { pts.push(l.xy[p * 2]! / l.steps + turn, l.xy[p * 2 + 1]! / l.steps); };
        if (ring && !whole && l.start[i + 1]! - l.start[i]! > 4 * STRETCH) shortened(l, i, w, s, e, n).forEach(add);
        else for (let p = l.start[i]!; p < l.start[i + 1]!; p++) add(p);
        if (whole) { out.push(pts); continue; }
        if (ring) { const cut = clipRing(pts, box); if (cut.length >= 6) out.push(cut); } else out.push(...clipLine(pts, box));
      }
    }
  }
  return out;
}

const SHORT: readonly [RegExp, string][] = ([['Riv', 'River'], ['Lk', 'Lake'], ['Rsvr', 'Reservoir'], ['Pd', 'Pond'], ['Hbr', 'Harbor'], ['Crk', 'Creek'], ['Brk', 'Brook'], ['Snd', 'Sound'], ['Cv', 'Cove'], ['Chnl', 'Channel'], ['Chnnl', 'Channel'], ['Cnl', 'Canal'], ['Byu', 'Bayou'], ['Inlt', 'Inlet'], ['Psge', 'Passage'], ['Lks', 'Lakes'], ['Frk', 'Fork'], ['Resv', 'Reservoir'], ['Pnt', 'Point'], ['Br', 'Branch']] as const).map(([a, b]) => [new RegExp(`\\b${a}\\b`, 'g'), b]);
/** Named water in a box, largest first: the parts of one water added up, at the place of the largest part. The open sea is left out. */
export function watersIn(box: Box): { name: string; lon: number; lat: number; ha: number }[] {
  const by = new Map<string, { name: string; lon: number; lat: number; ha: number }>();
  for (const n of around().names) {
    const lon = n.lon < box[0] ? n.lon + 360 : n.lon > box[2] ? n.lon - 360 : n.lon;
    if (lon < box[0] || lon > box[2] || n.lat < box[1] || n.lat > box[3] || /^(?:(?:Atlantic|Pacific) Ocean|Oc[eé]ano Atl[aá]ntico|Mar Caribe)$/.test(n.name)) continue;
    const name = SHORT.reduce((t, [a, b]) => t.replace(a, b), n.name), have = by.get(name);
    if (have) have.ha += n.ha; else by.set(name, { name, lon, lat: n.lat, ha: n.ha });
  }
  return [...by.values()].sort((a, b) => b.ha - a.ha);
}
const towns = once(() => readTable('towns.csv').map((r) => ({ name: r['name']!, lon: Number(r['lon_e5']) / 1e5, lat: Number(r['lat_e5']) / 1e5, people: Number(r['people']) })));
/** Towns in a box, most people first. */
export const townsIn = (box: Box): { name: string; lon: number; lat: number; people: number }[] =>
  towns().flatMap((t) => { const lon = t.lon > box[2] ? t.lon - 360 : t.lon; return lon >= box[0] && lon <= box[2] && t.lat >= box[1] && t.lat <= box[3] ? [{ ...t, lon }] : []; });
