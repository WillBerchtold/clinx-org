/**
 * The map's land and water, on pages with many islands, marshes and shores: the first view keeps every listed area and
 * every care site above the water, the live map keeps the land when the reader zooms right out, names stand on the
 * water they belong to, and land from OpenStreetMap comes with its credit.
 */
import { describe, expect, it } from 'vitest';
import { VH, VW, fit, pictureMap } from '../../src/lib/clinic-picture';
import { boxesOf, cutDoc, cutShapes, linesIn, watersIn } from '../../src/lib/clinic-picture-cut';
import { readLines } from '../../src/lib/clinic-picture-shared';

type Rings = ArrayLike<number>[];
interface Grid { x: number; y: number; step: number; cols: number; rows: number }
/** The points of a grid that rings cover, by the even-odd rule. */
function covered(rings: Rings, g: Grid): Uint8Array {
  const cuts = Array.from({ length: g.rows }, (): number[] => []), on = new Uint8Array(g.cols * g.rows);
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const y0 = (r[j + 1]! - g.y) / g.step, y1 = (r[i + 1]! - g.y) / g.step;
    for (let row = Math.max(0, Math.ceil(Math.min(y0, y1))); row < Math.min(g.rows, Math.ceil(Math.max(y0, y1))); row++) cuts[row]!.push((r[j]! + ((r[i]! - r[j]!) * (row - y0)) / (y1 - y0) - g.x) / g.step);
  }
  cuts.forEach((xs, row) => { xs.sort((a, b) => a - b); for (let i = 1; i < xs.length; i += 2) for (let col = Math.max(0, Math.ceil(xs[i - 1]!)); col < Math.min(g.cols, Math.ceil(xs[i]!)); col++) on[row * g.cols + col] = 1; });
  return on;
}
/** Water comes in pieces that may overlap: it is where any of them is. */
interface Ground { land: Rings; water: Rings[] }
/** Land with no water on it. */
const dry = (s: Ground, g: Grid): Uint8Array => { const on = covered(s.land, g); for (const piece of s.water) covered(piece, g).forEach((v, i) => { if (v) on[i] = 0; }); return on; };
const count = (a: Uint8Array, keep: (i: number) => boolean): number => a.reduce((n, v, i) => n + (v && keep(i) ? 1 : 0), 0);
const ringsOf = (d: string): number[][] => d.split('M').slice(1).map((ring) => { const v = (ring.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number); for (let i = 2; i < v.length; i++) v[i]! += v[i - 2]!; return v; });

const PAGES = ['041190', '021510', '02E00510', '101020', '014580', '045800'];
describe.each(PAGES)('%s', (key) => {
  const built = pictureMap(key), map = built.map(), file = built.live();
  const first: Ground = { land: ringsOf(map.land), water: [ringsOf(map.water)] };
  const live: Ground = { land: file.land.flatMap(readLines), water: file.water.map(readLines) };
  // What a wide window shows of the first view, a point to each unit.
  const view: Grid = { x: VW / 2 - 463, y: VH / 2 - 283, step: 1, cols: 926, rows: 566 };

  it('no listed area is under water in the first view that the finer shapes do not have', () => {
    const before = dry(first, view), after = dry(live, view);
    const drowned = map.zips.flatMap((z) => {
      const area = covered(ringsOf(z.d), view), land = count(area, (i) => after[i] === 1);
      const share = count(area, (i) => after[i] === 1 && before[i] === 0) / Math.max(1, land);
      return land >= 100 && share > 0.1 ? [`${z.zip}: ${Math.round(share * 100)}%`] : [];
    });
    expect(drowned).toEqual([]);
  });
  it('no care site stands in such water', () => {
    const at = (s: Ground, x: number, y: number): boolean => dry(s, { x, y, step: 1, cols: 1, rows: 1 })[0] === 1;
    expect(map.sites.filter((s) => Math.abs(s.x - VW / 2) < 463 && Math.abs(s.y - VH / 2) < 283 && at(live, s.x, s.y) && !at(first, s.x, s.y)).map((s) => s.name)).toEqual([]);
  });
  it('zoomed right out, the live map keeps the land of the national files', () => {
    const { frame, world } = boxesOf(cutShapes(cutDoc(key)).view), P = fit(frame), step = 1 / 0.35;
    const inUnits = (l: number[]): number[] => l.map((v, i) => (i % 2 ? P.y(v) : P.x(v)));
    const whole: Grid = { x: P.x(world[0]), y: P.y(world[3]), step, cols: Math.ceil((P.x(world[2]) - P.x(world[0])) / step), rows: Math.ceil((P.y(world[1]) - P.y(world[3])) / step) };
    const truth = dry({ land: linesIn('land', world).map(inUnits), water: [linesIn('water', world).map(inUnits)] }, whole), drawn = dry(live, whole);
    expect(count(truth, (i) => drawn[i] === 0) / count(truth, () => true)).toBeLessThan(0.02);
  });
  it('land from OpenStreetMap comes with its credit, and only then', () => expect(map.across).toBe(file.abroad.length > 0));
});

describe('names on the water', () => {
  const near = (lon: number, lat: number, by = 0.4): string[] => watersIn([lon - by, lat - by, lon + by, lat + by]).filter((w) => w.ha >= 500).map((w) => w.name);
  it('a pond, a cove or a cape does not name the open water beside it', () => {
    expect(near(-73.3, 41.05)).toContain('Long Island Sound');
    expect(near(-73.9, 41.07)).toContain('Hudson River');
    expect([...near(-73.3, 41.05), ...near(-73.7, 40.93), ...near(-73.88, 41.07), ...near(-70.45, 41.98)].filter((n) => /Pond|Playland|Kemeys|^Cape Cod$/.test(n))).toEqual([]);
  });
  it.each([['Cape Cod Bay', -70.3, 41.9], ['Selawik Lake', -160.69, 66.5], ['Lake Borgne', -89.6, 30], ['Penn Cove', -122.68, 48.23], ['Lake Michigan', -87, 43]])('%s keeps its name', (name, lon, lat) => expect(near(lon, lat)).toContain(name));
});
