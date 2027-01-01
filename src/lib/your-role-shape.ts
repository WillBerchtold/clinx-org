/** One state drawn by itself: its outline, its county lines and the places its clinics give care. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import figures from '../data/your-role/state-figures.json';
import { parseCsv } from './csv';

interface At { lon: number; lat: number; n: number; c: number; scale: number; x: number; y: number }
interface Figure { wide: number; tall: number; at: At; land: string; lines: string }
const DRAWN = figures.states as Record<string, Figure>;
const RAD = Math.PI / 180;
/** A place on its state's figure: the equal-area projection scripts/make-state-figures.mjs drew the state in. */
export function placeOn(at: At, lon: number, lat: number): [number, number] {
  const far = (b: number): number => Math.sqrt(at.c - 2 * at.n * Math.sin(b * RAD)) / at.n, r = far(lat), t = at.n * ((lon > 0 ? lon - 360 : lon) - at.lon) * RAD;
  return [Math.round(r * Math.sin(t) * at.scale - at.x), Math.round((r * Math.cos(t) - far(at.lat)) * at.scale - at.y)];
}
let all: Map<string, [number, number][]> | null = null;
/** The places that give care, by state. Offices that only run the center are left out, as on the home page's map. */
export function sitesOf(code: string): [number, number][] {
  if (!all) {
    all = new Map();
    for (const r of parseCsv(readFileSync(join(cwd(), 'src', 'data', 'health-centers', 'picture', 'sites.csv'), 'utf8'))) {
      if (r['role'] === 'Administrative' || r['lon'] === '') continue;
      if (!all.has(r['state']!)) all.set(r['state']!, []);
      all.get(r['state']!)!.push([Number(r['lon']), Number(r['lat'])]);
    }
  }
  return all.get(code) ?? [];
}
/** How wide a dot is: smaller where a state has more places, so a city stays a crowd of dots and not one patch. */
const dotOf = (n: number): number => Math.round(Math.min(46, Math.max(19, 150 / n ** 0.3)));
export function shapeOf(code: string): { box: string; tall: number; land: string; lines: string; dots: string; dot: number; count: number } {
  const f = DRAWN[code]!, sites = sitesOf(code), dot = dotOf(sites.length);
  // Two places closer than a third of a dot would print as one.
  const step = Math.max(1, Math.round(dot / 3)), spots = new Map(sites.map(([lon, lat]) => { const [x, y] = placeOn(f.at, lon, lat); return [`${Math.round(x / step)},${Math.round(y / step)}`, [x, y] as const]; }));
  const at = [...spots.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { box: `0 0 ${f.wide} ${f.tall}`, tall: f.tall / f.wide, land: f.land, lines: f.lines, dots: at.map(([x, y]) => `M${x} ${y}h0`).join(''), dot, count: at.length };
}
