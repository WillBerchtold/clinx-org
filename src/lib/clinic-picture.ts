/**
 * The clinic picture: one health center's patients by ZIP code on a map, who else reports patients there and what
 * changed, read from src/data/health-centers/picture. This file turns those files into what the page draws when the
 * site is built: the first view of the map as path text, the names and where each may show, and the file of finer
 * shapes the live map asks for when the reader zooms in.
 *
 * Rules kept here (see also the head of hc-zips.ts): a count HRSA withholds is never worked out and no figure is
 * printed that lets a reader do it; the health center's own total is not in these files; counts of two health centers
 * are never added.
 */
import { plainTown, shortName } from '../scripts/clinic-picture/draft/names';
import { shareWords } from '../scripts/clinic-picture/draft/words';
import type { FindCenter, FindZips } from '../scripts/clinic-picture/find';
import { boxesOf, centersByZip, clipLine, clipRing, coreHolds, cutDoc, cutShapes, linesIn, pictureKeys, pictureRow, siteTowns, townsIn, watersIn, type Area, type Box, type Flat, type Layer, type People, type PictureDoc, townName } from './clinic-picture-cut';
import { NOW, areaLine, changeFigure, changeLine, coreChange, opening, othersLine, packLines, patientsClass, patientsOf, piecesOf, shadeOf, type CoreChange, type LiveFile, type LiveZip } from './clinic-picture-shared';
import type { Held } from './zip-lookup';

export { pictureKeys, pictureSource, townName } from './clinic-picture-cut';
export type { PictureDoc } from './clinic-picture-cut';

/** Keeps what was made for the last few health centers: the page and its two files ask for the same one, and all of them at once would fill the memory. */
function lately<T>(make: (key: string) => T): (key: string) => T {
  const kept = new Map<string, T>();
  return (key) => {
    let v = kept.get(key);
    if (v === undefined) { v = make(key); kept.set(key, v); if (kept.size > 4) kept.delete(kept.keys().next().value!); }
    return v;
  };
}
export const pictureDoc = lately(cutDoc);

/** The everyday name of a health center: as the Word draft has it, without the "Inc." a form needs and a heading does not. One word alone ("Change, Inc.") keeps it. */
export const plainName = (name: string): string => shortName(name).name.replace(/^(\S+ \S.*?),? (?:Inc\.|Incorporated|LLC)$/, '$1');

// ---------------------------------------------------------------------------------------------
// Shapes

const R2D = 180 / Math.PI;
const mx = (lon: number): number => lon / R2D;
const my = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + lat / R2D / 2));

/**
 * The picture's own units: a box of 1600 by 900, drawn far wider and taller than any window shows, so that one
 * picture serves a wide screen and a phone. The first view fits the square of 560 in its middle, and the page scales
 * the picture so that this square is always in sight (clinic-picture.css, the cover).
 */
export const VW = 1600;
export const VH = 900;
export const SAFE = 560;
const SAFE_W = SAFE - 30;
const SAFE_H = SAFE - 30;
/** How much finer than the first view the live shapes are, at most. */
const MOST_ZOOM = 12;
/** The box the page's own shapes are cut to: a little more than the picture. */
const JUST: Box = [-20, -20, VW + 20, VH + 20];
/** How plain a line may get beyond the picture's own box, in its units: about one pixel at the widest zoom. */
const FAR = 2;
/** An area counts as small where a square of its size is under this many units wide. */
const SMALL = 90;
/** The size of the smallest island drawn. */
const ISLAND = 1;
/** How many times its least size a lake or a line may need where a picture holds very much. */
const MOST_GROW = 15;

/** The rings of an area from its edges, each a flat list without its closing point. A ring under four points is left out, and a polygon whose outside is. */
function ringsOf(area: Area, edge: (id: number) => Flat): { edges: number[]; pts: Flat }[] {
  const out: { edges: number[]; pts: Flat }[] = [];
  for (const poly of area.polys) {
    let first = true;
    for (const ring of poly) {
      const pts: Flat = [];
      for (const e of ring) {
        const a = edge(e < 0 ? ~e : e);
        if (e >= 0) for (let i = 0; i < a.length - 2; i += 2) pts.push(a[i]!, a[i + 1]!);
        else for (let i = a.length - 2; i > 0; i -= 2) pts.push(a[i]!, a[i + 1]!);
      }
      if (pts.length >= 8) out.push({ edges: ring, pts });
      else if (first) break;
      first = false;
    }
  }
  return out;
}
interface Proj { k: number; x: (lon: number) => number; y: (lat: number) => number; lon: (x: number) => number; lat: (y: number) => number; mpu: number }
export function fit(box: Box): Proj {
  const x0 = mx(box[0]), x1 = mx(box[2]), y0 = my(box[1]), y1 = my(box[3]);
  const k = Math.min(SAFE_W / (x1 - x0), SAFE_H / (y1 - y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return {
    k,
    x: (lon) => VW / 2 + (mx(lon) - cx) * k,
    y: (lat) => VH / 2 - (my(lat) - cy) * k,
    lon: (x) => ((x - VW / 2) / k + cx) * R2D,
    lat: (y) => (2 * Math.atan(Math.exp((VH / 2 - y) / k + cy)) - Math.PI / 2) * R2D,
    mpu: (6378137 * Math.cos((box[1] + box[3]) / 2 / R2D)) / k,
  };
}
/** Whether a point is in the picture's own box of 1600 by 900. */
const inPicture = (x: number, y: number): boolean => x >= 0 && x <= VW && y >= 0 && y <= VH;
/** Leaves out points nearer than `tol` to the line through their neighbors (Douglas and Peucker). Flat [x, y, ...] in, the same out. */
function thin(p: Flat, tol: number | ((x: number, y: number) => number)): Flat {
  const n = p.length / 2;
  if (n < 3) return p;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [0, n - 1];
  while (stack.length) {
    const b = stack.pop()!, a = stack.pop()!;
    const ax = p[a * 2]!, ay = p[a * 2 + 1]!, dx = p[b * 2]! - ax, dy = p[b * 2 + 1]! - ay;
    const len = Math.hypot(dx, dy);
    let most = 1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const x = p[i * 2]!, y = p[i * 2 + 1]!, ex = x - ax, ey = y - ay;
      const d = (len === 0 ? Math.hypot(ex, ey) : Math.abs(ex * dy - ey * dx) / len) / (typeof tol === 'number' ? tol : tol(x, y));
      if (d > most) { most = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push(a, at, at, b); }
  }
  const out: Flat = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2]!, p[i * 2 + 1]!);
  return out;
}
/** A number of tenths, as short as path text allows: 0.5 is ".5". */
const tenths = (v: number): string => `${v < 0 ? '-' : ''}${Math.trunc(Math.abs(v) / 10) || (v % 10 ? '' : '0')}${v % 10 ? `.${Math.abs(v % 10)}` : ''}`;
/** Path text of lines in the picture's units, to a tenth of a unit, in relative steps. A space goes only where two numbers would run together. */
function pathOf(lines: Flat[], close: boolean): string {
  const f = 10;
  let d = '';
  for (const r of lines) {
    let px = Math.round(r[0]! * f), py = Math.round(r[1]! * f);
    let s = `M${tenths(px)} ${tenths(py)}l`, before = 'l';
    let n = 0;
    for (let i = 2; i < r.length; i += 2) {
      const x = Math.round(r[i]! * f), y = Math.round(r[i + 1]! * f);
      if (x === px && y === py) continue;
      for (const step of [tenths(x - px), tenths(y - py)]) { s += (before === 'l' || step.startsWith('-') || (step.startsWith('.') && before.includes('.')) ? '' : ' ') + step; before = step; }
      px = x;
      py = y;
      n++;
    }
    if (n >= (close ? 2 : 1)) d += s + (close ? 'z' : '');
  }
  return d;
}
const boundsOf = (lines: Flat[]): Box => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of lines) for (let i = 0; i < r.length; i += 2) { const x = r[i]!, y = r[i + 1]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
};

// ---------------------------------------------------------------------------------------------
// Names on the map

/**
 * The steps of scale (screen pixels for one unit of the picture) at which a name may first show. The page's stylesheet
 * shows the names of a step once the map is that large, and the live map does the same as the reader zooms.
 */
export const SCALE_STEPS = [0.36, 0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6, 8, 11.2, 16] as const;
/** Names up to this step are in the page itself; the rest come with the live file. */
export const STATIC_STEPS = SCALE_STEPS.findIndex((v) => v > 1.4);
/**
 * A name on the map. `rank`: city (the strongest: the main place inside the outlined areas), town (a place where this
 * health center has patients), faint (a place outside the shaded areas, for finding one's way: a small dot with the
 * name beside it), zip (a ZIP code's number), water, country.
 *
 * `x`, `y` is the place's true point and never anything else. `at` says, for each step of scale, where the middle of
 * the text stands from that point, in screen pixels, or null where the name does not show at that step. The name is
 * placed again at every step from the true point, so a shift of a few pixels can never grow into miles.
 */
export interface MapName {
  /** `base` is a town where the health center has a care site: a step above other towns. */
  rank: 'city' | 'base' | 'town' | 'faint' | 'zip' | 'water' | 'country';
  text: string;
  x: number;
  y: number;
  at: ((readonly [number, number]) | null)[];
  /** The name stands beside a dot on its point. */
  dot: boolean;
  /** The name stands beside one of the health center's site marks in that town: `x`, `y` is that site. */
  onSite: boolean;
}
/** The room a name takes on the screen, in pixels: the widths the page's type gives, a little wide. */
export const nameBox = (rank: MapName['rank'], text: string): [number, number] => [text.length * (rank === 'city' ? 8.2 : rank === 'base' ? 7 : rank === 'town' ? 6.4 : rank === 'zip' ? 6.4 : rank === 'country' ? 9.4 : 5.8) + 4, rank === 'city' ? 17 : 13];
/** The town of a ZIP code. New York City is one place to the Census Bureau; people there, and HRSA, name the borough. */
const BOROUGHS: Readonly<Record<string, string>> = { 'Kings County': 'Brooklyn', 'Queens County': 'Queens', 'Bronx County': 'Bronx', 'Richmond County': 'Staten Island' };
export const townOfZip = (z: { place: string | null; county: string | null; county_state: string | null }): string =>
  (z.place === 'New York' && z.county_state === 'NY' ? BOROUGHS[z.county ?? ''] : undefined) ?? z.place ?? '';
/** The words beside a ZIP code: its town; where the Census Bureau gives none, the town of the sites there; or its county. */
export const placeOfZip = (z: { zip: string; place: string | null; county: string | null; county_state: string | null }, home: string): string =>
  townOfZip(z) || siteTowns().get(z.zip) || (z.county ? `${z.county}${z.county_state && z.county_state !== home ? `, ${z.county_state}` : ''}` : '');
/** The neighbors a map can reach, each with a box (west, south, east, north) its land there lies in. */
const NEIGHBORS: readonly (readonly [string, number, number, number, number])[] = [
  ['Russia', -200, 50, -168.9, 75], ['Canada', -141.1, 41.6, -52, 75], ['Mexico', -118, 14, -86, 32.8], ['Cuba', -85, 19.7, -74, 23.4],
  ['Bahamas', -80, 20.8, -72, 27.5], ['Dominican Republic', -72.1, 17.4, -68.2, 20], ['British Virgin Islands', -65, 18.2, -64.2, 18.9],
];
export const neighborAt = (lon: number, lat: number): string => {
  const west = lon > 0 ? lon - 360 : lon;
  return NEIGHBORS.find(([, w, s, e, n]) => west >= w && west <= e && lat >= s && lat <= n)?.[0] ?? '';
};
/** Two ways to write one town: "St. Louis" and "SAINT LOUIS", "Ft Worth" and "Fort Worth", "Mayagüez" and "MAYAGUEZ". */
export const sameTown = (name: string): string => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\bsaint\b/g, 'st').replace(/\bsainte\b/g, 'ste').replace(/\bfort\b/g, 'ft').replace(/\bmount\b/g, 'mt').replace(/[-\s]+/g, ' ').trim();
/** An area a name may stand over or must keep off: its box, its rings, and the town it belongs to ('' where the file names none). */
interface Ground { b: Box; rings: Flat[]; place: string }
interface Want {
  rank: MapName['rank'];
  text: string;
  x: number;
  y: number;
  /** The scale from which the name may show at all. */
  from: number;
  /** The areas the name belongs to: the one its point lies in, and others of the same town. Empty for a place outside every area. */
  home: Ground[];
  /** A place outside the areas: a dot on its point and the name beside it. */
  dot?: boolean;
  /** Inside the outline: when nothing else is free the name may stand over a site mark. */
  first?: boolean;
  /**
   * Other points that are as truly the place as the first: the middles of the town's other ZIP areas. The first of
   * them at which the name fits becomes the name's point, once, and stays it at every later step.
   */
  spots?: [number, number][];
  /**
   * The health center's own town, or a town where it has a care site: named at every step where it can be at all.
   * Where the text does not fit its own area it stands right beside a dot on the town's point, or beside one of the
   * health center's site marks in that town (`marks`), and may then run over another area: the dot ties it to its place.
   */
  tied?: boolean;
  marks?: [number, number][];
}
/** Of a name's box, the part over its own areas and the part over areas of another place: 35 points across the text. */
function standsOn(cx: number, cy: number, hw: number, hh: number, home: Ground[], grounds: Ground[]): { own: number; other: number } {
  let own = 0, other = 0;
  const close = grounds.filter((q) => q.b[2] >= cx - hw && q.b[0] <= cx + hw && q.b[3] >= cy - hh && q.b[1] <= cy + hh);
  for (let j = 0; j < 5; j++) {
    const y = cy + hh * (j / 2 - 1) * 0.8;
    const row = close.filter((q) => y >= q.b[1] && y <= q.b[3]).map((q) => ({ q, xs: crossings(q.rings, y) }));
    for (let i = 0; i < 7; i++) {
      const x = cx + hw * (i / 3 - 1) * 0.92;
      const g = row.find(({ xs }) => xs.reduce((n, v) => n + (x < v ? 1 : 0), 0) % 2 === 1)?.q;
      if (!g) continue;
      if (home.includes(g)) own++; else other++;
    }
  }
  return { own: own / 35, other: other / 35 };
}
/** A name stands mainly over its own ground: at least this part of a town's or a ZIP code's text is inside its own area. */
export const NAME_OWN = 0.6;
/** No name has more than this part of its text over the area of another place. */
export const NAME_OTHER = 0.34;
/**
 * Places every wanted name at every step of scale, each time from its true point. The list comes heaviest first.
 *
 * - A town or a ZIP code's number stands on its point, or a few pixels above or below it, and only where the text is
 *   mainly inside its own area.
 * - A place outside every area gets a dot on its point and its name right beside the dot. So does a town whose
 *   area is too small for its text, where the text beside the dot does not come to stand over another place's area;
 *   where it would, the name is left out at that step.
 * - The health center's own town and the towns where it has a care site come first and are named wherever they can
 *   be: in their own area, or right beside a dot on the town's point or beside one of its site marks there.
 * - No other name stands mainly over the area of another place. No name stands over another name or a site mark,
 *   and none on the outline but the own town's where nothing else is free.
 */
function placeNames(wants: Want[], sites: { x: number; y: number }[], rim: { x: number; y: number }[], grounds: Ground[]): MapName[] {
  const out: MapName[] = wants.map((w) => ({ rank: w.rank, text: w.text, x: w.x, y: w.y, at: [], dot: w.dot === true, onSite: false }));
  const fixed = new Set<MapName>();
  const nearby = (x: number, y: number, dx: number, dy: number): Ground[] => grounds.filter((q) => q.b[2] >= x - dx && q.b[0] <= x + dx && q.b[3] >= y - dy && q.b[1] <= y + dy);
  SCALE_STEPS.forEach((s, step) => {
    const taken: { x: number; y: number; hw: number; hh: number }[] = [];
    const hits = (cx: number, cy: number, hw: number, hh: number): boolean => taken.some((p) => Math.abs(p.x - cx) < hw + p.hw + 4 / s && Math.abs(p.y - cy) < hh + p.hh + 2 / s);
    wants.forEach((w, n) => {
      const name = out[n]!;
      name.at.push(null);
      if (s < w.from) return;
      const [pw, ph] = nameBox(w.rank, w.text);
      const hw = pw / 2 / s, hh = ph / 2 / s;
      const beside: [number, number][] = [[pw / 2 + 8, 0], [-(pw / 2 + 8), 0], [0, -(ph / 2 + 7)], [0, ph / 2 + 7], [pw / 2 + 6, -(ph / 2 + 3)], [-(pw / 2 + 6), -(ph / 2 + 3)], [pw / 2 + 6, ph / 2 + 3], [-(pw / 2 + 6), ph / 2 + 3]];
      const onPoint: [number, number][] = w.rank === 'zip' ? [[0, 0]] : [[0, 0], [0, -ph * 0.55], [0, ph * 0.55]];
      const canDot = w.rank === 'town' || w.rank === 'city' || w.rank === 'base' || w.rank === 'faint';
      // The ways a name can stand, in the order they are tried: on its point inside its own area; beside a dot on
      // its point; and, for the health center's own places, beside one of its site marks there.
      type Way = { mode: 'on' | 'dot' | 'site'; points: [number, number][]; offs: [number, number][] };
      const ways: Way[] = [];
      const placedBefore = fixed.has(name);
      if (placedBefore) ways.push({ mode: name.onSite ? 'site' : name.dot ? 'dot' : 'on', points: [[name.x, name.y]], offs: name.dot || name.onSite ? beside : onPoint });
      else {
        if (!w.dot) ways.push({ mode: 'on', points: [[w.x, w.y], ...(w.spots ?? [])], offs: onPoint });
        // Beside one of its own site marks first: that is where the reader looks for the health center.
        if (w.tied && w.marks?.length) ways.push({ mode: 'site', points: w.marks, offs: beside });
        if (canDot) ways.push({ mode: 'dot', points: [[w.x, w.y]], offs: beside });
      }
      // The place of the step before is tried first, so a name does not hop as the reader zooms.
      const before = step > 0 ? name.at[step - 1] : null;
      // The own town is tried twice more, without regard to the outline, and then to the site marks and to how much of the
      // name stands on its own ground (the rest may be water): it must be on the map.
      for (const loose of w.rank === 'city' ? [0, 1, 2] : [0]) {
        for (const way of ways) {
          const offs = before ? [[before[0], before[1]] as [number, number], ...way.offs.filter((t) => t[0] !== before[0] || t[1] !== before[1])] : way.offs;
          for (const [px, py] of way.points) {
            const near = nearby(px, py, (pw + 20) / s, (ph + 20) / s);
            if (way.mode === 'dot' && (hits(px, py, 4 / s, 4 / s) || loose < 2 && sites.some((b) => Math.abs(b.x - px) < 8 / s && Math.abs(b.y - py) < 8 / s))) continue;
            for (const [ox, oy] of offs) {
              const cx = px + ox / s, cy = py + oy / s;
              if (hits(cx, cy, hw, hh)) continue;
              // Clear of every site mark; a name beside a site mark is clear of all the others.
              if (loose < 2 && sites.some((b) => !(way.mode === 'site' && b.x === px && b.y === py) && Math.abs(b.x - cx) < hw + 6 / s && Math.abs(b.y - cy) < hh + 6 / s) && !(way.mode === 'on' && w.first && loose)) continue;
              // A name of the health center's own places that stands beside its dot may cross the outline: the dot says where it belongs.
              if (!loose && !(w.tied && way.mode !== 'on') && w.rank !== 'zip' && w.rank !== 'water' && rim.some((b) => Math.abs(b.x - cx) < hw + 1.5 / s && Math.abs(b.y - cy) < hh + 1.5 / s)) continue;
              const on = standsOn(cx, cy, hw, hh, w.home, near);
              // On its point a name stands mainly in its own area. Beside a dot it is tied to its place by the dot;
              // only the health center's own places may then run over another area.
              if (way.mode === 'on' ? on.other > NAME_OTHER || (loose < 2 && w.home.length > 0 && on.own < NAME_OWN) : !w.tied && on.other > NAME_OTHER) continue;
              name.x = px; name.y = py;
              name.dot = way.mode === 'dot';
              name.onSite = way.mode === 'site';
              fixed.add(name);
              name.at[step] = [Math.round(ox), Math.round(oy)];
              taken.push({ x: cx, y: cy, hw, hh });
              if (way.mode !== 'on') taken.push({ x: px, y: py, hw: 5 / s, hh: 5 / s });
              return;
            }
          }
        }
      }
    });
  });
  return out.filter((n) => n.at.some((v) => v !== null));
}
/** Where rings (flat lists) cross a level line. */
function crossings(rings: Flat[], y: number): number[] {
  const xs: number[] = [];
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > y !== r[j + 1]! > y) xs.push(((r[j]! - r[i]!) * (y - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!);
  return xs;
}
/** Whether a point is inside rings, by the even-odd rule. */
const inside = (rings: Flat[], x: number, y: number): boolean => crossings(rings, y).reduce((n, v) => n + (x < v ? 1 : 0), 0) % 2 === 1;

/** A ring or line of a layer. `up` is the ring directly around it, and `deep` how many rings are around it: a lake lies in land, an island in the lake. */
interface Ring { l: Flat; b: Box; size: number; up: Ring | null; deep: number }
const sized = (l: Flat): Ring => { const b = boundsOf([l]); return { l, b, size: Math.max(b[2] - b[0], b[3] - b[1]), up: null, deep: 0 }; };
const areaOf = (l: Flat): number => { let sum = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) sum += l[j]! * l[i + 1]! - l[i]! * l[j + 1]!; return Math.abs(sum) / 2; };
/**
 * Water in tiles, so that a frame draws only the shore near it: where a tile holds much it is cut in four. Tiles
 * overlap, so no seam shows, and the live map draws no shore along the side of a tile.
 */
function tilesOf(rings: Flat[], b = boundsOf(rings)): Flat[][] {
  if (rings.length === 0) return [];
  if (b[2] - b[0] < 60 || rings.reduce((n, r) => n + r.length, 0) < 3000) return [rings];
  const x = Math.round((b[0] + b[2]) / 2), y = Math.round((b[1] + b[3]) / 2);
  const parts: Box[] = [[b[0], b[1], x, y], [x, b[1], b[2], y], [b[0], y, x, b[3]], [x, y, b[2], b[3]]];
  return parts.flatMap((q) => tilesOf(rings.map((r) => clipRing(r, [q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2])).filter((r) => r.length >= 6), q));
}
/**
 * Finds what lies in what, largest first. Rings of one layer never cross, so one point surely inside a ring, the middle of its widest
 * stretch at half its height, tells which rings are around it. Each ring is walked once, against the points at its height.
 */
function nested(lines: Flat[]): Ring[] {
  const rings = lines.map((l) => ({ q: sized(l), area: areaOf(l) })).sort((a, b) => b.area - a.area).map((r) => r.q);
  const points = rings.map((q, n) => {
    const y = (q.b[1] + q.b[3]) / 2, xs = crossings([q.l], y).sort((a, b) => a - b);
    let x = q.l[0]!, wide = 0;
    for (let i = 1; i < xs.length; i += 2) if (xs[i]! - xs[i - 1]! > wide) { wide = xs[i]! - xs[i - 1]!; x = (xs[i]! + xs[i - 1]!) / 2; }
    return { n, x, y };
  }).sort((a, b) => a.y - b.y);
  const from = (y: number): number => { let lo = 0, hi = points.length; while (lo < hi) { const m = (lo + hi) >> 1; if (points[m]!.y < y) lo = m + 1; else hi = m; } return lo; };
  rings.forEach((q, n) => {
    const start = from(q.b[1]), end = from(q.b[3]), odd = new Uint8Array(end - start), l = q.l;
    if (!points.slice(start, end).some((p) => p.n > n && p.x > q.b[0] && p.x < q.b[2])) return;
    for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) {
      const y0 = l[j + 1]!, y1 = l[i + 1]!, top = Math.max(y0, y1);
      for (let p = from(Math.min(y0, y1)); p < end && points[p]!.y < top; p++) if (points[p]!.x < l[j]! + ((l[i]! - l[j]!) * (points[p]!.y - y0)) / (y1 - y0)) odd[p - start]! ^= 1;
    }
    // From the largest ring to the smallest: the last one found around a ring is the one directly around it.
    for (let p = start; p < end; p++) if (odd[p - start] && points[p]!.n > n) { const inner = rings[points[p]!.n]!; inner.up = q; inner.deep++; }
  });
  return rings;
}

// ---------------------------------------------------------------------------------------------
// The picture

export interface MapZip {
  zip: string;
  /** The shade of the first view: the latest year's patients. */
  shade: string;
  d: string;
  core: boolean;
  /** Its size in the picture's units, and its middle: an area drawn under 9 pixels gets a small square. */
  size: number;
  x: number;
  y: number;
}
export interface MapSite { name: string; x: number; y: number }
export interface PictureMap {
  zips: MapZip[];
  land: string;
  /** Land across a border, from OpenStreetMap; '' where the picture stays inside the country. */
  abroad: string;
  /** Whether land across a border shows on the live map, here or further out: then its source is named. */
  across: boolean;
  water: string;
  rivers: string;
  /** Primary roads, and secondary roads on a close picture. */
  roads: string;
  lanes: string;
  /** State lines. */
  lines: string;
  /** County lines, on a picture wide enough to need them. */
  counties: string;
  core: string;
  names: MapName[];
  sites: MapSite[];
  /** How many of its care sites HRSA's list gives no point the map could use. */
  sitesNotShown: number;
  /** ZIP codes of the health center with no Census area, or too far away for the map: in the table, not on the map. */
  offMap: string[];
  noArea: string[];
  /** Meters to one unit of the picture at the first view. */
  mpu: number;
}

/** What the page draws, and on request the file of finer shapes for the live map. */
export interface Built { /** The first picture. */ map: () => PictureMap; /** Whether it shows land across a border. */ abroad: boolean; /** Names of the other health centers, as the readout has them. */ centers: string[]; rows: LiveZip[]; live: () => LiveFile }
export const pictureMap = lately(build);
/**
 * What the page takes from a map. The build writes all live files first and the pages after them; so that no map is made
 * twice, the live file's turn keeps the page's part, packed (about 0.2 MB each), until the page asks for it.
 */
export type PagePart = { map: PictureMap } & Pick<Built, 'centers' | 'rows'>;
const kept = new Map<string, Uint8Array>();
export const keepPagePart = (key: string): void => { const { map, centers, rows } = pictureMap(key); kept.set(key, new TextEncoder().encode(JSON.stringify({ map: map(), centers, rows }))); };
export function pagePart(key: string): PagePart {
  if (!kept.has(key)) keepPagePart(key);
  const part = JSON.parse(new TextDecoder().decode(kept.get(key))) as PagePart;
  kept.delete(key);
  return part;
}

function build(key: string): Built {
  const doc = pictureDoc(key), shapes = cutShapes(doc), { frame, around, world } = boxesOf(shapes.view);
  const P = fit(frame);
  const levelFor = (meters: number): number => { const i = shapes.meters.findIndex((m) => m <= meters); return Math.min(shapes.most, i < 0 ? 9 : i); };
  const first = levelFor(P.mpu * 0.8);
  const zoom = Math.max(3, Math.min(MOST_ZOOM, Math.round((P.mpu * 1.5) / Math.max(12, shapes.meters[shapes.most]!))));
  const fine = levelFor((P.mpu / zoom) * 0.8);
  const toUnits = (ll: Flat): Flat => { const o: Flat = []; for (let i = 0; i < ll.length; i += 2) o.push(P.x(ll[i]!), P.y(ll[i + 1]!)); return o; };
  const inWorld = (b: Box): boolean => b[2] > P.x(world[0]) && b[0] < P.x(world[2]) && b[3] > P.y(world[3]) && b[1] < P.y(world[1]);
  const inView = (b: Box, pad = 40): boolean => b[2] > -pad && b[0] < VW + pad && b[3] > -pad && b[1] < VH + pad;
  /** An edge at the first view's detail. */
  const edges = new Map<number, Flat>();
  const edge = (id: number): Flat => { let e = edges.get(id); if (!e) { e = toUnits(shapes.edge(id, first)); edges.set(id, e); } return e; };

  const byZip = new Map(doc.zips.map((z) => [z.zip, z]));
  const coreSet = new Set(doc.core);
  const zips: MapZip[] = [], drawn: { area: Area; b: Box; rings: { edges: number[]; pts: Flat }[] }[] = [];
  const offMap: string[] = [];
  const wants: Want[] = [];
  const grounds: (Ground & { shade: string; core: boolean; zip: string; x: number; y: number })[] = [];
  for (const area of shapes.areas) {
    const z = byZip.get(area.zip)!, rings = ringsOf(area, edge);
    const b = boundsOf(rings.length ? rings.map((r) => r.pts) : area.polys.flat(2).map((e) => edge(e < 0 ? ~e : e)));
    if (!inWorld(b)) { offMap.push(z.zip); continue; }
    drawn.push({ area, b, rings });
    const shade = shadeOf('patients', z.patients, z.others.map((o) => o.patients), NOW);
    const pts = rings.map((r) => r.pts), x = P.x(area.label[0]), y = P.y(area.label[1]);
    // Also an area listed only in an earlier year: it is blank in the first view, but the reader can go back to that year.
    grounds.push({ b, rings: pts, shade, core: coreSet.has(z.zip), zip: z.zip, place: townOfZip(z), x, y });
    if (!shade) continue;
    zips.push({ zip: z.zip, shade, d: pathOf(pts, true), core: coreSet.has(z.zip), size: Math.max(b[2] - b[0], b[3] - b[1]), x, y });
  }
  const groundBy = new Map(grounds.map((g) => [g.zip, g]));
  for (const { area } of drawn) {
    // A ZIP code's number shows once the area has room for it: `room` is how far its label point is from the nearest edge.
    const room = area.room / P.mpu;
    const home = groundBy.get(area.zip);
    if (room > 0 && home) wants.push({ rank: 'zip', text: area.zip, x: P.x(area.label[0]), y: P.y(area.label[1]), from: 19 / room, home: [home] });
  }
  // The line around the core: the edges that only one core area has.
  const used = new Map<number, number>();
  for (const { area } of drawn) if (coreSet.has(area.zip)) for (const e of area.polys.flat(2)) { const a = e < 0 ? ~e : e; used.set(a, (used.get(a) ?? 0) + 1); }
  const rimLines = [...used].filter(([, n]) => n === 1).map(([a]) => edge(a));

  const care = doc.sites.filter((x) => x.role !== 'Administrative');
  const sites = care.filter((x) => x.point).map((x) => ({ name: x.name, x: P.x(x.point![0]), y: P.y(x.point![1]) })).filter((x) => inWorld([x.x, x.y, x.x, x.y]));
  // Names follow the patients, not the size of a place. First and strongest the places inside the outlined areas,
  // then places in the other areas, then places outside, faint, each with a dot, for finding one's way.
  const groundOf = (x: number, y: number): (typeof grounds)[number] | undefined => grounds.find((g) => x >= g.b[0] && x <= g.b[2] && y >= g.b[1] && y <= g.b[3] && inside(g.rings, x, y));
  // The towns where the health center has a care site, with the site marks in each.
  const siteTowns = new Map<string, [number, number][]>();
  for (const x of care) {
    if (!x.city) continue;
    const list = siteTowns.get(sameTown(x.city)) ?? [];
    if (x.point) { const sx = P.x(x.point[0]), sy = P.y(x.point[1]); if (!list.some((q) => q[0] === sx && q[1] === sy)) list.push([sx, sy]); }
    siteTowns.set(sameTown(x.city), list);
  }
  // The larger towns of the picture, those it has patients or a care site in whatever their size, and a few of what lies around it.
  const picture: Box = [P.lon(0), P.lat(VH), P.lon(VW), P.lat(0)];
  const byPlace = new Map<string, (typeof grounds)[number][]>();
  for (const g of grounds) if (g.place) byPlace.set(g.place, [...(byPlace.get(g.place) ?? []), g]);
  let within = 0, around1 = 0;
  const seenTowns = townsIn(world)
    .map((t) => ({ ...t, name: townName(t.name) }))
    .filter((t) => { const here = t.lon > picture[0] && t.lon < picture[2] && t.lat > picture[1] && t.lat < picture[3]; return (here ? within++ < 220 : around1++ < 50) || (here && (byPlace.has(t.name) || siteTowns.has(sameTown(t.name)))); })
    .map((t) => {
      // A town's point is the Bureau's. Where the file gives the town ZIP codes of its own and that point is in none
      // of them, the point is the middle of the roomiest of them (an outlined one first): still inside the town.
      let x = P.x(t.lon), y = P.y(t.lat);
      const own = byPlace.get(t.name) ?? [];
      let home = groundOf(x, y);
      // A town with outlined areas of its own is named in one of those, whatever area the Bureau's point is in.
      if (own.length > 0 && (!(home && own.includes(home)) || (own.some((g) => g.core) && !home.core))) {
        const pick = [...own].sort((a, b) => Number(b.core) - Number(a.core) || Number(b.shade !== '') - Number(a.shade !== '') || (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))[0]!;
        x = pick.x; y = pick.y; home = pick;
      }
      // A point inside an area that the file gives to another town: the name would name that town's ground. Left out.
      const wrong = home !== undefined && home.place !== '' && home.place !== t.name && own.length === 0;
      // Other points as truly the town: its other areas, the outlined ones only where it has any, and none out of the first view.
      const anyCore = own.some((g) => g.core);
      const spots = own.filter((g) => g !== home && g.shade !== '' && (!anyCore || g.core) && inView(g.b, -40)).sort((a, b) => Number(b.core) - Number(a.core) || (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1])).map((g): [number, number] => [g.x, g.y]);
      return { t, x, y, home, own, wrong, spots, markOnly: false };
    })
    .filter((t) => !t.wrong && inWorld([t.x, t.y, t.x, t.y]));
  const want = (q: (typeof seenTowns)[number], rank: MapName['rank'], from = 0): Want => ({ rank, text: q.t.name, x: q.x, y: q.y, from, home: q.home ? [...new Set([q.home, ...q.own])] : [], dot: !q.home || q.markOnly, ...(rank === 'city' || rank === 'base' ? { tied: true, marks: siteTowns.get(sameTown(q.t.name)) ?? [] } : {}), first: q.home?.core === true || q.own.some((g) => g.core), ...(q.spots.length ? { spots: q.spots } : {}) });
  const inCore = seenTowns.filter((q) => q.home?.core || q.own.some((g) => g.core)), shaded = seenTowns.filter((q) => !inCore.includes(q) && (q.home?.shade || q.own.some((g) => g.shade)));
  // A city and the town around it often share a name (Plattsburgh, New York). Within 25 km of each other the larger one is named.
  const outside = seenTowns.filter((q) => !inCore.includes(q) && !shaded.includes(q)).filter((q, i, list) => !list.slice(0, i).some((o) => o.t.name === q.t.name && Math.hypot(o.x - q.x, o.y - q.y) * P.mpu < 25_000));
  // First the health center's own town, in the strongest weight; then the towns where it has a care site, a step
  // above other towns; then the other places inside the outline, then those in the other areas.
  const seen1 = new Set<string>();
  const once = (q: (typeof seenTowns)[number]): boolean => { if (seen1.has(q.t.name)) return false; seen1.add(q.t.name); return true; };
  // Of two towns with one name, the one by the health center's own site marks. A town the Bureau's list does not have
  // (HRSA writes the post office's town) is named by its site marks alone.
  const all = [...siteTowns.values()].flat();
  const awayFrom = (q: { x: number; y: number }, marks: [number, number][]): number => Math.min(Infinity, ...marks.map(([x, y]) => (q.x - x) ** 2 + (q.y - y) ** 2));
  const townOf = (name: string): (typeof seenTowns)[number] | undefined => {
    const marks = siteTowns.get(name)?.length ? siteTowns.get(name)! : all;
    const near1 = seenTowns.filter((q) => sameTown(q.t.name) === name).sort((a, b) => awayFrom(a, marks) - awayFrom(b, marks))[0];
    const mark = siteTowns.get(name)?.[0];
    if (near1 && (!mark || near1.own.length > 0 || Math.sqrt(awayFrom(near1, marks)) * P.mpu < 40_000)) return near1;
    const said = care.find((x) => sameTown(x.city) === name)?.city;
    return mark && said && inWorld([mark[0], mark[1], mark[0], mark[1]]) ? { t: { name: plainTown(said), lon: 0, lat: 0, people: 0 }, x: mark[0], y: mark[1], home: groundOf(mark[0], mark[1]), own: [], wrong: false, spots: [], markOnly: true } : undefined;
  };
  const main = townOf(sameTown(doc.city)) ?? inCore[0];
  const bases = [...siteTowns.keys()].flatMap((name) => { const q = townOf(name); return q && q !== main && q.t.name !== main?.t.name ? [q] : []; }).sort((a, b) => b.t.people - a.t.people);
  const own1: Want[] = [...(main && once(main) ? [want(main, 'city')] : []), ...bases.filter(once).map((q) => want(q, 'base'))];
  const towns: Want[] = [...own1, ...inCore.filter(once).map((q) => want(q, 'town')), ...shaded.filter(once).slice(0, 160).map((q) => want(q, 'town'))];
  // Outside: five in the first view, more once the reader has zoomed in and needs them to find their way.
  const near = outside.filter((q) => !seen1.has(q.t.name) && inView([q.x, q.y, q.x, q.y], -60));
  const far: Want[] = [...near.slice(0, 5).map((q) => want(q, 'faint')), ...outside.filter((q) => !seen1.has(q.t.name) && !near.slice(0, 5).includes(q)).slice(0, 60).map((q) => want(q, 'faint', 2))];
  const waters: Want[] = watersIn(picture)
    .map((q) => ({ ...q, wide: Math.sqrt(q.ha * 1e4) / P.mpu }))
    .filter((q) => q.wide >= 4)
    .slice(0, 60)
    .map((q) => ({ rank: 'water' as const, text: q.name, x: P.x(q.lon), y: P.y(q.lat), from: Math.min(8, 46 / q.wide), home: [] }));

  const widthKm = ((frame[2] - frame[0]) * 111.3 * Math.cos((frame[1] + frame[3]) / 2 / R2D));
  // Where a shore keeps its place: along the small areas, of which the usual half unit to one unit is a good part (the smaller, the closer), and closest at the care sites.
  const CELL = 4, cols = Math.ceil(VW / CELL) + 1, exact = new Float32Array(cols * (Math.ceil(VH / CELL) + 1)).fill(1);
  const hold = (b: Box, tol: number): void => { for (let y = Math.max(0, Math.floor(b[1] / CELL)); y <= Math.min(VH, b[3]) / CELL; y++) for (let x = Math.max(0, Math.floor(b[0] / CELL)); x <= Math.min(VW, b[2]) / CELL; x++) exact[y * cols + x] = Math.min(tol, exact[y * cols + x]!); };
  for (const g of grounds) if (g.shade) hold(g.b, Math.max(0.25, Math.sqrt(g.rings.reduce((n, r) => n + areaOf(r), 0)) / SMALL));
  for (const s of sites) hold([s.x - 3, s.y - 3, s.x + 3, s.y + 3], 0.1);
  const plain = (tol: number, far: number, shore: boolean) => (x: number, y: number): number => (!inPicture(x, y) ? far : shore ? Math.min(tol, exact[Math.floor(y / CELL) * cols + Math.floor(x / CELL)]!) : tol);
  /**
   * A layer in the page and in the live file. `least` is the size, in the picture's units, of the smallest thing drawn.
   * Where a wide picture holds so much that its text would pass `most`, that size grows: a reader of half a state wants
   * its large rivers, and gets the small ones on the picture of a town. Only lines and lakes give way like that. Land
   * inside water stays at its own least size, however many islands there are, for without it an area of the picture
   * would stand under water; and it goes where the water around it goes.
   */
  const layer = (name: Layer, least = 0, most = { first: 40_000, fine: 90_000 }, shown = true): { lines: Flat[]; first: () => string; fine: () => string[] } => {
    const close = name === 'land' || name === 'abroad' || name === 'water', enough = close ? 6 : 4;
    const ground = (q: Ring): boolean => close && q.deep % 2 === (name === 'water' ? 1 : 0);
    const island = name === 'abroad' ? least : Math.min(least, ISLAND);
    // Water, roads and county lines belong to the picture; far from it, around single areas a long way off, only land, state lines and large water.
    const lines = shown ? linesIn(name, close || name === 'states' ? world : around).map(toUnits) : [];
    let rings: Ring[] | null = null;
    /** `limit` is in characters. */
    const fitting = (limit: number, least1: (b: Box, least: number) => number, tol: (grow: number) => number, make: (lines: Flat[]) => string[]): string[] => {
      let now = (rings ??= close ? nested(lines) : lines.map(sized));
      for (let grow = 1; ; grow *= 1.4) {
        // Larger rings come first, so what is around a ring is settled before it.
        const kept = new Set<Ring>();
        for (const q of now) if (q.size >= least1(q.b, ground(q) ? island : least * grow) && (!q.up || kept.has(q.up))) kept.add(q);
        now = [...kept];
        const made = make(now.map((q) => thin(q.l, plain(tol(grow), FAR * Math.min(1.5, grow ** 0.2), close))).filter((l) => l.length >= enough));
        if (grow >= MOST_GROW || made.reduce((n, t) => n + t.length, 0) <= limit) return made;
      }
    };
    return {
      lines,
      // The page's own shapes end just outside its drawing: the live map takes the file's shapes when it goes further.
      first: () => fitting(most.first, (b, own) => (inView(b, 20) ? own : Infinity), (grow) => 0.5 * Math.min(2, grow ** 0.3), (l) => [pathOf(l.flatMap((q) => (close ? [clipRing(q, JUST)] : clipLine(q, JUST))).filter((q) => q.length >= enough), close)])[0]!,
      fine: () => fitting(most.fine, (b, own) => (inView(b, 0) ? (own * 1.5) / zoom : Math.min(own, least * 2) * 4), (grow) => (0.9 / zoom) * grow ** 0.5, (l) => (name === 'water' ? tilesOf(l) : close ? (l.length ? [l] : []) : piecesOf(l.map((item) => ({ item, box: boundsOf([item]) })), 110).map((p) => p.items)).map(packLines)),
    };
  };
  const land = layer('land', 1), beyond = layer('abroad', 3);
  const water = layer('water', 2.6);
  // Land across a border goes on a little way under our own land and water; only where some of it comes out from under is it drawn, and its source named.
  const shows = beyond.fine().length > 0 && beyond.lines.some((l) => { for (let i = 0; i < l.length; i += 2) if (!inside(land.lines, l[i]!, l[i + 1]!) && !inside(water.lines, l[i]!, l[i + 1]!)) return true; return false; });
  const abroad = shows ? beyond : layer('abroad', 3, undefined, false);
  const layers = {
    abroad, land, water,
    rivers: layer('rivers', 12),
    roads: layer('roads', 2),
    // Secondary roads only where the picture is close enough for them to help a reader find a place.
    lanes: layer('lanes', 12, undefined, widthKm < 60),
    lines: layer('states'),
    counties: layer('counties', 0, undefined, widthKm > 150 && widthKm < 1500),
  };
  // A neighboring country in view gets its name once, on its own land, where the first view shows most of it around the name.
  const countries: Want[] = [];
  if (abroad.lines.length > 0) {
    const cell = 20, cols = Math.floor(SAFE / cell), x0 = VW / 2 - SAFE / 2 + cell / 2, y0 = VH / 2 - SAFE / 2 + cell / 2;
    const free = Array.from({ length: cols }, (_, j) => Array.from({ length: cols }, (_, i) => { const x = x0 + i * cell, y = y0 + j * cell; return inside(abroad.lines, x, y) && !inside(land.lines, x, y); }));
    let best = { room: 0, x: 0, y: 0, out: Infinity };
    for (let j = 0; j < cols; j++) for (let i = 2; i < cols - 2; i++) {
      if (![-2, -1, 0, 1, 2].every((n) => free[j]![i + n])) continue;
      let room = 0;
      for (let v = -2; v <= 2; v++) for (let n = -4; n <= 4; n++) if (free[j + v]?.[i + n]) room++;
      const x = x0 + i * cell, y = y0 + j * cell, out = Math.hypot(x - VW / 2, y - VH / 2);
      if (room > best.room || (room === best.room && out < best.out)) best = { room, x, y, out };
    }
    const name = best.room > 0 ? neighborAt(P.lon(best.x), P.lat(best.y)) : '';
    if (name) countries.push({ rank: 'country', text: name, x: best.x, y: best.y, from: 0, home: [] });
  }
  const order = new Map(doc.zips.map((z, i) => [z.zip, i]));
  wants.sort((a, b) => order.get(a.text)! - order.get(b.text)!);
  // The outline, as points a name must keep off.
  const rimPoints: { x: number; y: number }[] = [];
  for (const l of rimLines) for (let i = 0; i < l.length; i += 2) rimPoints.push({ x: l[i]!, y: l[i + 1]! });
  const lead = Math.max(8, own1.length);
  const names = placeNames([...towns.slice(0, lead), ...countries, ...waters.slice(0, 6), ...towns.slice(lead), ...far, ...waters.slice(6), ...wants], sites, rimPoints, grounds);

  const centers = doc.centers.map((c) => `${plainName(c.name)}, ${plainTown(c.city)}, ${c.state}`);
  const rows = doc.zips.map((z): LiveZip => ({
    a: [], z: z.zip, p: z.patients, k: z.kinds, o: z.others.map((o) => [o.center, o.patients] as const),
    t: placeOfZip(z, doc.state),
  }));
  const live = (): LiveFile => {
    // The edges the areas are made of, numbered anew. Full detail in the picture's own box, the first view's outside it.
    const at = new Map<number, number>(), arcs: Flat[] = [];
    const number = (id: number): number => {
      let n = at.get(id);
      if (n === undefined) { n = arcs.length; at.set(id, n); arcs.push(fine > first && inView(boundsOf([edge(id)]), 0) ? toUnits(shapes.edge(id, fine)) : edge(id)); }
      return n;
    };
    const areas = new Map(drawn.map(({ area }) => [area.zip, ringsOf(area, (id) => arcs[number(id)]!).map((r) => r.edges.map((e) => (e < 0 ? ~number(~e) : number(e))))]));
    return {
      v: 1, key, zoom, arcs: packLines(arcs),
      ...(Object.fromEntries(Object.entries(layers).map(([k, l]) => [k, l.fine()])) as Record<keyof typeof layers, string[]>),
      // A ZIP code the Census Bureau draws no area for has no rings, and still counts in the facts beside the map.
      centers, zips: rows.map((r) => ({ ...r, a: areas.get(r.z) ?? [] })),
      names: names.map((n) => ({ t: n.text, x: Math.round(n.x * 100) / 100, y: Math.round(n.y * 100) / 100, r: n.rank, a: n.at.map((v) => (v ? [v[0], v[1]] : 0)), ...(n.dot ? { d: 1 as const } : n.onSite ? { d: 2 as const } : {}) })),
    };
  };
  return {
    abroad: abroad.lines.length > 0,
    map: () => ({
      zips,
      ...(Object.fromEntries(Object.entries(layers).map(([k, l]) => [k, l.first()])) as Record<keyof typeof layers, string>),
      across: abroad.lines.length > 0,
      core: pathOf(rimLines.filter((l) => l.length >= 4), false),
      names,
      sites,
      sitesNotShown: care.filter((s) => !s.point).length,
      offMap,
      noArea: doc.zips.filter((z) => !z.zcta && patientsClass(z.patients[NOW]!) > 0).map((z) => z.zip),
      mpu: P.mpu,
    }),
    centers, rows, live,
  };
}
// ---------------------------------------------------------------------------------------------
// The sentences of the first screen, and the lists under it

const n0 = (v: number): string => Math.round(v).toLocaleString('en-US');
const listOf = (items: string[], most = 6): string => {
  if (items.length > most) return `${items.slice(0, 4).join(', ')} and ${items.length - 4} more`;
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number): string => NUMBER_WORDS[n] ?? n0(n);
/** How much of the patients the core holds, in words, and where they live, for the map's label. */
export const coreShare = (doc: PictureDoc): string => shareWords(coreHolds(doc));
export const sayWhere = (doc: PictureDoc): string => `${opening(patientsOf(coreShare(doc)))} live in ${inWords(doc.core.length)} ZIP code${doc.core.length === 1 ? '' : 's'}: ${listOf(doc.core)}.`;
/** Everyone who lives in the core areas, in two sentences, or why there is no figure. */
export function sayPeople(doc: PictureDoc): string {
  const p = doc.people_core, st = doc.people_places.state;
  if (p.total[0] === null) return 'The Census Bureau’s yearly survey does not cover these islands, so it has no figures for the people who live there.';
  const sh = (who: People, k: string): string => `${who.shares[k]?.[0] ?? ''}%`, beside = (k: string): string => (st ? ` (${st.code}: ${sh(st, k)})` : '');
  return `${n0(p.total[0])} people live in these ZIP areas. ${sh(p, 'below_200')} have income under twice the poverty line${beside('below_200')} and ${sh(p, 'uninsured')} have no health insurance${beside('uninsured')}.`;
}

export interface OtherCenter { key: string; name: string; town: string; shared: string[]; inCore: number }
/** Every other health center with a row, in the latest year, for a ZIP code this health center has a row for: name, town and the ZIP codes both list. */
export function otherCenters(doc: PictureDoc): OtherCenter[] {
  const core = new Set(doc.core);
  const by = new Map<number, OtherCenter>();
  const has = (v: Held | undefined): boolean => typeof v === 'number' || v === 'h';
  for (const z of doc.zips) {
    if (!has(z.patients[NOW])) continue;
    for (const o of z.others) {
      if (!has(o.patients[NOW])) continue;
      const c = doc.centers[o.center]!;
      let row = by.get(o.center);
      if (!row) { row = { key: c.key, name: plainName(c.name), town: `${plainTown(c.city)}, ${c.state}`, shared: [], inCore: 0 }; by.set(o.center, row); }
      row.shared.push(z.zip);
      if (core.has(z.zip)) row.inCore++;
    }
  }
  return [...by.values()].sort((a, b) => b.inCore - a.inCore || b.shared.length - a.shared.length || a.name.localeCompare(b.name));
}

/** Of the core ZIP codes, how many rose, fell or stayed within 5 percent since a year, and how many cannot be compared. */
export const coreChangeOf = (doc: PictureDoc, from: number): CoreChange => coreChange(doc.zips.filter((z) => doc.core.includes(z.zip)).map((z) => z.patients), from);
export interface Fact { id: string; figure: string; text: string; note?: string; href?: string; link?: string }
/** The year changes are counted from until the reader picks another: the place of 2022 in the list of years. */
export const FROM_FIRST = 1;
/** The year a page compares with at first: that one, or the nearest one after it with a report. */
export const firstFrom = (doc: PictureDoc): number => { const i = doc.years.findIndex((_, y) => y >= FROM_FIRST && y < NOW && doc.zips.some((z) => z.patients[y] !== null)); return i < 0 ? FROM_FIRST : i; };
/** The three facts beside the map: each a figure large enough to scan and one short line. */
export function pictureFacts(doc: PictureDoc): Fact[] {
  const year = doc.years[NOW]!;
  const core = doc.core;
  const rows = new Map(doc.zips.map((z) => [z.zip, z]));
  const there = new Set<number>();
  for (const zip of core) for (const o of rows.get(zip)?.others ?? []) { const v = o.patients[NOW]; if (typeof v === 'number' || v === 'h') there.add(o.center); }
  const from = firstFrom(doc), ch = coreChangeOf(doc, from);
  return [
    { id: 'core', figure: String(core.length), text: areaLine(core.length, false, coreShare(doc)), note: `Outlined on the map. Of patients in ZIP codes with a printed count, ${year}.` },
    { id: 'others', figure: String(there.size), text: othersLine(there.size, core.length, year), href: '#others', link: 'Who they are' },
    { id: 'change', figure: changeFigure(ch), text: changeLine(ch, doc.years[from]!) },
  ];
}

/**
 * What the box that finds a health center reads (scripts/clinic-picture/find.ts): name, town and state of each, and
 * for each ZIP code the places in that list of those with a row for it in the latest year, most patients there first.
 */
export const findNames = (): FindCenter[] => pictureKeys().map((key) => { const r = pictureRow(key); return [key, plainName(r.name), `${plainTown(r.city)}, ${r.state}`]; });
export function findZips(): FindZips {
  const at = new Map(pictureKeys().map((k, i) => [k, i]));
  return Object.fromEntries([...centersByZip(NOW)].map(([zip, list]) => [zip, list.flatMap((k) => at.get(k) ?? [])] as const).filter(([, l]) => l.length > 0).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// ---------------------------------------------------------------------------------------------
// A small picture of a health center's map, for the front page

/** A health center's first view as a still drawing for the front page: the same shapes, names and site marks the page's own map shows, with less detail. */
export interface Thumb {
  /** The part of the picture shown, as a view box: the square the first view fits, and as much again to its sides as makes it 8 to 5. */
  box: string;
  land: string;
  abroad: string;
  water: string;
  roads: string;
  /** The line around the ZIP codes most patients come from. */
  core: string;
  /** The ZIP areas of each shade, as one path a shade. */
  shades: { shade: string; d: string }[];
  /** How many ZIP areas are inside the line. */
  outlined: number;
  sites: { x: number; y: number }[];
  /** Names as the map places them at this size: where the text's middle stands, and the dot of a place named beside its point. */
  names: { rank: MapName['rank']; text: string; x: number; y: number; dot: { x: number; y: number } | null }[];
}
/** The lines of path text as this file writes it: "M x y l dx dy ...", in relative steps. */
function linesOf(d: string): Flat[] {
  const out: Flat[] = [];
  for (const sub of d.split('M')) {
    const n = sub.match(/-?\d*\.?\d+/g);
    if (!n) continue;
    let x = Number(n[0]), y = Number(n[1]);
    const r: Flat = [x, y];
    for (let i = 2; i + 1 < n.length; i += 2) { x += Number(n[i]); y += Number(n[i + 1]); r.push(x, y); }
    out.push(r);
  }
  return out;
}
const THUMB_W = 896, THUMB_H = 560;
/** The drawing is about 530 pixels wide on a desktop: this many pixels to a unit of the picture, and the step of scale names take there. */
const THUMB_SCALE = 0.6;
/**
 * The drawing is cut from the map the page itself draws (`pictureMap`), so the two cannot differ in what they shade
 * or where a name stands. A point matters only if it moves a line by about a pixel.
 */
export function pictureThumb(key: string): Thumb {
  const map = pictureMap(key).map();
  const x0 = (VW - THUMB_W) / 2, y0 = (VH - THUMB_H) / 2, x1 = x0 + THUMB_W, y1 = y0 + THUMB_H;
  const seen = (l: Flat): boolean => { const b = boundsOf([l]); return b[2] > x0 && b[0] < x1 && b[3] > y0 && b[1] < y1; };
  // Whole units, relative steps.
  const write = (lines: Flat[], close: boolean, tol: number, least = 0): string => {
    let d = '';
    for (const line of lines) {
      if (!seen(line)) continue;
      const b = boundsOf([line]);
      if (Math.max(b[2] - b[0], b[3] - b[1]) < least) continue;
      const p = thin(line, tol);
      let px = Math.round(p[0]!), py = Math.round(p[1]!), s = `M${px} ${py}l`, n = 0;
      for (let i = 2; i < p.length; i += 2) {
        const x = Math.round(p[i]!), y = Math.round(p[i + 1]!);
        if (x === px && y === py) continue;
        s += `${n && x - px >= 0 ? ' ' : ''}${x - px}${y - py >= 0 ? ' ' : ''}${y - py}`;
        px = x; py = y; n++;
      }
      if (n >= (close ? 2 : 1)) d += s + (close ? 'z' : '');
    }
    return d;
  };
  const byShade = new Map<string, Flat[]>();
  for (const z of map.zips) {
    if (!z.shade) continue;
    const list = byShade.get(z.shade) ?? [];
    list.push(...linesOf(z.d));
    byShade.set(z.shade, list);
  }
  const inBox = (x: number, y: number, pad = 0): boolean => x > x0 + pad && x < x1 - pad && y > y0 + pad && y < y1 - pad;
  const step = SCALE_STEPS.reduce((at, v, i) => (v <= THUMB_SCALE * 1.001 ? i : at), 0);
  const names: Thumb['names'] = [];
  for (const n of map.names) {
    const at = n.at[step];
    if (!at || n.rank === 'zip' || n.rank === 'water' || n.rank === 'country') continue;
    const x = n.x + at[0] / THUMB_SCALE, y = n.y + at[1] / THUMB_SCALE, half = nameBox(n.rank, n.text)[0] / 2 / THUMB_SCALE;
    if (!inBox(x - half, y, 6) || !inBox(x + half, y, 6)) continue;
    names.push({ rank: n.rank, text: n.text, x: Math.round(x), y: Math.round(y), dot: n.dot ? { x: Math.round(n.x), y: Math.round(n.y) } : null });
  }
  return {
    box: `${x0} ${y0} ${THUMB_W} ${THUMB_H}`,
    land: write(linesOf(map.land), true, 1.5),
    abroad: write(linesOf(map.abroad), true, 2, 6),
    water: write(linesOf(map.water), true, 1.3, 7),
    roads: write(linesOf(map.roads), false, 1.4, 24),
    core: write(linesOf(map.core), false, 0.8),
    shades: [...byShade].sort((a, b) => a[0].localeCompare(b[0])).map(([shade, lines]) => ({ shade, d: write(lines, true, 1.1, 2) })).filter((q) => q.d),
    outlined: map.zips.filter((z) => z.core).length,
    sites: map.sites.filter((q) => inBox(q.x, q.y, 6)).map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })),
    names,
  };
}
