/**
 * The pictures on the home page, drawn when the site is built from the same files as the pages they lead to.
 *
 *   the dots        HRSA's list of health center sites (src/data/health-centers/picture/sites.csv). A site that only
 *                   does office work is left out, and so is one HRSA gives no point for. The territories lie outside
 *                   the frame of the state outlines, so their sites are not drawn; their records are in the search.
 *   the contracts   the federal 340B registry by month (registry.ts)
 *
 * The dots are a file of their own (/home-sites.svg), so the page is not held up by them.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { parseCsv } from './csv';
import { H } from './registry';
import { SHAPE_FRAME } from './state-shapes';

// ---------------------------------------------------------------------------------------------
// The dots, on the projection of the state outlines (us-atlas: Albers USA, 1300 to the radian, in a frame of 975 by 610)

const SCALE = 1300;
const MIDDLE = [SHAPE_FRAME.width / 2, SHAPE_FRAME.height / 2] as const;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** One of the three maps the outlines are made of: its two true parallels, its middle, its scale and where the middle falls. */
function albers(parallels: readonly [number, number], turn: number, middle: readonly [number, number], scale: number, at: readonly [number, number]): (lon: number, lat: number) => [number, number] {
  const [s0, s1] = [Math.sin(rad(parallels[0])), Math.sin(rad(parallels[1]))];
  const n = (s0 + s1) / 2;
  const c = 1 + s0 * (2 * n - s0);
  const r0 = Math.sqrt(c) / n;
  const raw = (lon: number, lat: number): [number, number] => {
    const r = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(rad(lat)))) / n;
    return [r * Math.sin(rad(lon) * n), r0 - r * Math.cos(rad(lon) * n)];
  };
  const [mx, my] = raw(middle[0], middle[1]);
  return (lon, lat) => {
    const [x, y] = raw(((((lon + turn + 180) % 360) + 360) % 360) - 180, lat);
    return [at[0] + scale * (x - mx), at[1] - scale * (y - my)];
  };
}
const LOWER = albers([29.5, 45.5], 96, [-0.6, 38.7], SCALE, MIDDLE);
const ALASKA = albers([55, 65], 154, [-2, 58.5], SCALE * 0.35, [MIDDLE[0] - 0.307 * SCALE, MIDDLE[1] + 0.201 * SCALE]);
const HAWAII = albers([8, 18], 157, [-3, 19.9], SCALE, [MIDDLE[0] - 0.205 * SCALE, MIDDLE[1] + 0.212 * SCALE]);
const OUTSIDE = ['PR', 'VI', 'GU', 'AS', 'MP', 'FM', 'MH', 'PW'];

/** Where a point falls in the frame, or null for a territory. */
export function onMap(lon: number, lat: number, state: string): [number, number] | null {
  if (OUTSIDE.includes(state)) return null;
  return (state === 'AK' ? ALASKA : state === 'HI' ? HAWAII : LOWER)(lon, lat);
}

/** Every site that gives care as a dot, one for each half unit of the frame. The dots are pale: they lie on the dark band in both looks. */
export function sitesSvg(): string {
  const seen = new Set<string>();
  const dots: [number, number][] = [];
  for (const r of parseCsv(readFileSync(join(cwd(), 'src', 'data', 'health-centers', 'picture', 'sites.csv'), 'utf8'))) {
    if (r['role'] === 'Administrative' || r['lon'] === '') continue;
    const at = onMap(Number(r['lon']), Number(r['lat']), r['state']!);
    if (!at) continue;
    const dot: [number, number] = [Math.round(at[0] * 2), Math.round(at[1] * 2)];
    const key = dot.join();
    if (seen.has(key)) continue;
    seen.add(key);
    dots.push(dot);
  }
  dots.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let [x, y] = [0, 0];
  const d = dots.map(([nx, ny]) => {
    const step = `m${nx - x}${ny - y < 0 ? '' : ' '}${ny - y}h0`;
    [x, y] = [nx, ny];
    return step;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHAPE_FRAME.width * 2} ${SHAPE_FRAME.height * 2}"><path d="${d}" fill="none" stroke="#c9ccff" stroke-opacity=".78" stroke-width="4.2" stroke-linecap="round"/></svg>`;
}

// ---------------------------------------------------------------------------------------------
// The contracts, month by month, by the chain that holds them

const ORDER = ['CVS', 'Walgreens', 'Mail-order and specialty', 'Walmart', 'Other'] as const;
const SAID: Readonly<Record<string, string>> = { 'Mail-order and specialty': 'Mail-order, specialty', Other: 'All others' };
const WIDE = 760;
const HIGH = 300;

export interface Layer {
  name: string;
  now: number;
  d: string;
  /** The middle of the layer in the last month, as a share of the height from the top. */
  middle: number;
}
export interface Contracts {
  layers: Layer[];
  first: number;
  last: number;
  /** The day of the last month's count, the first of that month. */
  lastDay: string;
  years: { year: number; at: number }[];
  width: number;
  height: number;
}

export function contracts(): Contracts {
  const { months, national, chains } = H;
  if ([...chains.groups].sort().join() !== [...ORDER].sort().join()) throw new Error(`The registry's chains are ${chains.groups.join(', ')}, and the home page draws ${ORDER.join(', ')}`);
  const top = Math.max(...national.arrangements) * 1.02;
  const x = (i: number): string => ((i * WIDE) / (months.length - 1)).toFixed(1);
  const y = (v: number): number => HIGH - (v * HIGH) / top;
  let base: number[] = months.map(() => 0);
  const layers = ORDER.map((name): Layer => {
    const own = chains.arrangements[name]!;
    const up = base.map((v, i) => v + own[i]!);
    const over = up.map((v, i) => `${x(i)},${y(v).toFixed(1)}`);
    const under = base.map((v, i) => `${x(i)},${y(v).toFixed(1)}`).reverse();
    const layer = { name: SAID[name] ?? name, now: own.at(-1)!, d: `M${over.join('L')}L${under.join('L')}Z`, middle: (y(up.at(-1)!) + y(base.at(-1)!)) / 2 / HIGH };
    base = up;
    return layer;
  });
  base.forEach((v, i) => { if (v !== national.arrangements[i]) throw new Error(`${months[i]}: the chains add up to ${v}, and the registry has ${national.arrangements[i]}`); });
  const years = months.flatMap((m, i) => (m.endsWith('-01') && (Number(m.slice(0, 4)) - 2010) % 4 === 0 ? [{ year: Number(m.slice(0, 4)), at: i / (months.length - 1) }] : []));
  return { layers, first: national.arrangements[0]!, last: national.arrangements.at(-1)!, lastDay: `${months.at(-1)!}-01`, years, width: WIDE, height: HIGH };
}
