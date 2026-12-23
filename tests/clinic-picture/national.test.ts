/**
 * Every health center's picture is cut from the national files when the site is built. Checked here: the three the
 * page was drawn with come out as they were when each had files of its own; a spread of others, from one ZIP code to
 * 893, from Alaska to Puerto Rico, holds together; and who has no picture is settled by rule.
 *
 * New reports or new Census areas change the fingerprints below. Look at the three pages first, then set them again.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { firstFrom, keepPagePart, neighborAt, pagePart, pictureFacts, pictureMap } from '../../src/lib/clinic-picture';
import { boxesOf, cutDoc, cutShapes, linesIn, pictureKeys, pictureRow, withoutPicture, type PictureDoc, type Shapes } from '../../src/lib/clinic-picture-cut';
import { NOW, PICTURE_YEARS, changeFigure, changeLine, factsOf, packLines, readLines } from '../../src/lib/clinic-picture-shared';
import { listRows } from '../../src/lib/hc-records';
import { latestYear } from '../../src/lib/hc-zips';

const LEVELS = [0, 3, 5, 9];
const print = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
/** The rows, the people and the sites, in the order the ready-made files had them. */
const rowsOf = (d: PictureDoc): unknown => [d.name, d.city, d.state, d.years, d.centers.map((c) => [c.key, c.name, c.city, c.state]), d.core,
  d.zips.map((z) => [z.zip, z.patients, z.kinds, z.others.map((o) => [o.center, o.patients]), z.zcta, z.place, z.county, z.county_state]),
  [d.people_core.total, d.people_core.shares], d.people_places.state?.shares ?? null, d.sites.map((s) => [s.name, s.role, s.point])];
/** Every edge of every area, at four levels of detail, to a hundred-thousandth of a degree. */
const shapesOf = (s: Shapes): unknown => [s.view, s.most, s.areas.map((a) => [a.zip, a.label, a.room, a.polys.map((p) => p.map((r) => r.map((e) => [e < 0, ...LEVELS.map((l) => s.edge(e < 0 ? ~e : e, l).map((v) => Math.round(v * 1e5)))])))])];

const tally = (of: readonly string[]): Record<string, number> => of.reduce<Record<string, number>>((t, v) => ({ ...t, [v]: (t[v] ?? 0) + 1 }), {});

it('the years the page names end with the latest reports', () => expect(PICTURE_YEARS[NOW]).toBe(latestYear()));

describe('the three health centers the page was drawn with', () => {
  it.each([
    ['010580', 'edf527960e86e04e', 'd6c67fedd18bf50f'],
    ['020490', 'bce1515efddb0af9', 'd10507b3081c0e51'],
    ['08E00468', '6dee404888a182a7', 'b4141e6c9a828d60'],
  ])('%s: the same rows and the same shapes as from its own files', (key, rows, shapes) => {
    const doc = cutDoc(key);
    expect(print(rowsOf(doc))).toBe(rows);
    expect(print(shapesOf(cutShapes(doc)))).toBe(shapes);
  });
});

describe('a spread of others', () => {
  const SPREAD: [key: string, why: string][] = [
    ['0931570', 'one ZIP code, an island'], ['1012860', 'one ZIP code, Alaska'], ['099040', 'one ZIP code, American Samoa'],
    ['045800', 'the most ZIP codes'], ['100070', 'Alaska'], ['0912120', 'Hawaii'], ['020680', 'Puerto Rico'], ['093530', 'Guam'],
    ['04E01455', 'first report for 2022'], ['02E01476', 'first report for 2023'], ['02E01239', 'first report for 2025'],
    ['091080', 'ZIP codes on both sides of the 180th meridian'], ['011460', 'a few patients far away'],
  ];
  it.each([['099040', -171.08, -11.06], ['04E00517', -82.87, 24.63]])('%s opens on its places, with the far islet at %f, %f within reach', (key, lon, lat) => {
    const { frame, world } = boxesOf(cutShapes(cutDoc(key)).view), holds = (b: readonly number[]): boolean => lon >= b[0]! && lat >= b[1]! && lon <= b[2]! && lat <= b[3]!;
    expect([holds(frame), holds(world)]).toEqual([false, true]);
  });
  it.each(SPREAD)('%s (%s)', (key) => {
    const doc = cutDoc(key), shapes = cutShapes(doc), { frame, around, world } = boxesOf(shapes.view);
    // The box of the first picture lies inside the box of what is drawn around it, and that inside the widest.
    for (const [a, b] of [[frame, around], [around, world]] as const) expect(a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]).toBe(true);
    // One piece, however the date line cuts the country.
    expect(world[2] - world[0]).toBeLessThan(180);
    const built = pictureMap(key), map = built.map(), file = built.live();
    // Every ZIP code with a Census area near enough is on the map, all others are named under the table.
    const areas = doc.zips.filter((z) => z.zcta && z.patients.some((p) => p !== null && p !== 'b')).map((z) => z.zip);
    const drawn = new Set([...file.zips.filter((z) => z.a.length > 0).map((z) => z.z), ...map.zips.map((z) => z.zip), ...map.offMap]);
    expect(areas.filter((z) => !drawn.has(z))).toEqual([]);
    expect(doc.core.length).toBeGreaterThan(0);
    // Every area is made of closed rings of edges the file holds.
    const arcs = readLines(file.arcs), end = (e: number, last: boolean): string => { const l = arcs[e < 0 ? ~e : e]!, i = (e < 0) === last ? 0 : l.length - 2; return `${l[i]},${l[i + 1]}`; };
    for (const z of file.zips) for (const ring of z.a) ring.forEach((e, i) => expect(end(e, true)).toBe(end(ring[(i + 1) % ring.length]!, false)));
    // No path has a number that is none, and none is heavier than a page can carry.
    const drawing = [map.land, map.abroad, map.water, map.rivers, map.roads, map.lanes, map.lines, map.counties, map.core, ...map.zips.map((z) => z.d)];
    expect(drawing.filter((d) => /NaN|Infinity|undefined|e[-+]?\d/.test(d))).toEqual([]);
    // Water has the most room: a map of half a state on the sea needs every island and inlet an area lies on.
    for (const d of [map.rivers, map.roads, map.lanes, map.counties]) expect(d.length).toBeLessThan(200_000);
    expect(map.water.length).toBeLessThan(250_000);
    expect(JSON.stringify(file).length).toBeLessThan(1_300_000);
  });
  it.each([...SPREAD.map(([key]) => key), '025310', '025320', '060330'])('%s: the live map finds the facts the page was built with', (key) => {
    // The last three have a core ZIP code the Census Bureau draws no area for.
    const doc = cutDoc(key), built = pictureFacts(doc), from = firstFrom(doc);
    const { others, change } = factsOf(pictureMap(key).live().zips, new Set(doc.core), from);
    expect([String(others), changeFigure(change), changeLine(change, PICTURE_YEARS[from]!)]).toEqual([built[1]!.figure, built[2]!.figure, built[2]!.text]);
  });
  it('the packed lines read back as they went in, to a hundredth of a unit', () => {
    const lines = [[0, 0, 12.34, -5.67, 12.34, 900], [-2400.5, 1600.25, 0.01, 0]];
    expect(readLines(packLines(lines)).map((l) => [...l].map((v) => Math.round(v * 100) / 100))).toEqual(lines.map((l) => l.map((v) => Math.round(v * 100) / 100)));
  });
});

describe('neighbors on the map', () => {
  /** The steps from point to point of a path, each named the same from either end. */
  const stepsOf = (d: string): string[] => d.split('M').slice(1).flatMap((ring) => {
    const v = (ring.replace('z', '').match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map((t) => Math.round(Number(t) * 10));
    let x = v[0]!, y = v[1]!;
    const first = `${x},${y}`, points = [first];
    for (let i = 2; i < v.length; i += 2) points.push(`${(x += v[i]!)},${(y += v[i + 1]!)}`);
    if (points.at(-1) !== first) points.push(first);
    return points.slice(1).map((b, i) => { const a = points[i]!; return a < b ? `${a} ${b}` : `${b} ${a}`; });
  });
  it.each(['010580', '020490', '08E00468', '045800', '051880', '1016960'])('%s: two ZIP areas side by side share the line between them, with no gap', (key) => {
    const built = pictureMap(key), file = built.live(), shown = new Map(built.map().zips.map((z) => [z.zip, stepsOf(z.d)]));
    // In the live file each edge is there once, and at most two areas use it, one from each side.
    const users = new Map<number, string[]>(), sides = new Set<number>();
    for (const z of file.zips) for (const e of z.a.flat()) {
      expect(sides.has(e)).toBe(false);
      sides.add(e);
      users.set(e < 0 ? ~e : e, [...(users.get(e < 0 ? ~e : e) ?? []), z.z]);
    }
    // In the page an area with drawn neighbors on all sides has each of its steps in the path of a neighbor too.
    const all = new Map<string, number>();
    for (const step of [...shown.values()].flat()) all.set(step, (all.get(step) ?? 0) + 1);
    const ringed = file.zips.filter((z) => shown.has(z.z) && z.a.flat().every((e) => { const u = users.get(e < 0 ? ~e : e)!; return u.length === 2 && u.every((zip) => shown.has(zip)); }));
    expect(ringed.length).toBeGreaterThan(0);
    for (const z of ringed) expect([z.z, shown.get(z.z)!.filter((step) => all.get(step)! < 2)]).toEqual([z.z, []]);
  });
  /** The points of a grid over the first view that a set of rings covers, by the even-odd rule. */
  const covered = (rings: ArrayLike<number>[]): string => {
    let on = '';
    for (let y = 7.03; y < 900; y += 30) for (let x = 7.03; x < 1600; x += 30) {
      let c = false;
      for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > y !== r[j + 1]! > y && x < ((r[j]! - r[i]!) * (y - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!) c = !c;
      on += c ? '1' : '0';
    }
    return on;
  };
  const either = (parts: string[]): string => [...covered([])].map((_, i) => (parts.some((p) => p[i] === '1') ? '1' : '0')).join('');
  const ringsOf = (d: string): number[][] => d.split('M').slice(1).map((ring) => { const v = (ring.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number); for (let i = 2; i < v.length; i++) v[i]! += v[i - 2]!; return v; });
  // Puerto Rico, the Virgin Islands, Hawaii, Alaska, Detroit, Louisiana: sea and lakes cut at the sides of the map.
  it.each(['021870', '025320', '0912120', '100070', '051880', '045800'])('%s: land and water filled piece by piece, as the live map does, cover what they cover in the page', (key) => {
    const built = pictureMap(key), first = built.map(), file = built.live();
    for (const layer of ['land', 'water', 'abroad'] as const) {
      const page = covered(ringsOf(first[layer])), live = either(file[layer].map(readLines).map(covered));
      // A few points lie so near a shore that the finer line passes on their other side.
      expect([layer, [...page].filter((on, i) => on !== live[i]).length / page.length < 0.01]).toEqual([layer, true]);
    }
  });
  it('a health center comes out the same, to the last character, each time the site is built', async () => {
    const files = (of: typeof pictureMap, keys: string[]): Record<string, string> => Object.fromEntries(keys.map((key) => { const b = of(key); return [key, print([b.live(), b.map(), b.centers, b.rows])]; }));
    const once = files(pictureMap, ['010580', '08E00468', '100070', '051880']);
    vi.resetModules();
    // A second build from nothing, in another order.
    expect(files((await import('../../src/lib/clinic-picture')).pictureMap, ['051880', '100070', '010580', '08E00468'])).toEqual(once);
  });
  it('the page gets the same map whether the live file was made before it or not', () => {
    const { map, centers, rows } = pictureMap('010580'), direct = JSON.stringify({ map: map(), centers, rows });
    expect(JSON.stringify(pagePart('010580'))).toBe(direct);
    keepPagePart('010580');
    expect(JSON.stringify(pagePart('010580'))).toBe(direct);
  });
});

describe('land across a border', () => {
  const landAt = (lon: number, lat: number): boolean => linesIn('abroad', [lon - 0.02, lat - 0.02, lon + 0.02, lat + 0.02]).reduce((on, r) => {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > lat !== r[j + 1]! > lat && lon < ((r[j]! - r[i]!) * (lat - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!) on = !on;
    return on;
  }, false);
  it.each([
    ['Lake Erie', -82, 42.1], ['Lake St. Clair', -82.6, 42.45], ['Lake Huron', -82, 44.2], ['Georgian Bay', -81, 45.2], ['Lake Ontario', -78.5, 43.65], ['Lake Superior', -87.5, 48.2], ['Lake Michigan', -87, 43],
    ['the St. Lawrence', -74.45, 45.13], ['Lake Champlain', -73.33, 44.6], ['the Strait of Georgia', -123.4, 49.2], ['the Strait of Juan de Fuca', -123.9, 48.3], ['Lake of the Woods', -94.8, 49.3], ['the Bay of Fundy', -66.5, 45],
    ['the sea off Tijuana', -117.2, 32.45], ['the Gulf off Matamoros', -97, 25.5], ['the Bering Strait', -168.9, 65.6],
    ['Detroit', -83.1, 42.38], ['Buffalo', -78.85, 42.9], ['Brownsville', -97.49, 25.93], ['a marsh island on the Virginia coast', -75.62, 37.55],
  ])('%s is none', (_, lon, lat) => expect(landAt(lon, lat)).toBe(false));
  it.each([
    ['Canada', -82.95, 42.25], ['Canada', -79.4, 43.7], ['Canada', -78.97, 42.92], ['Canada', -123.1, 49.24], ['Canada', -89.3, 48.4], ['Canada', -67.28, 45.2],
    ['Mexico', -117.02, 32.5], ['Mexico', -106.45, 31.68], ['Mexico', -97.5, 25.87], ['Russia', -173.2, 64.45], ['British Virgin Islands', -64.62, 18.43],
  ])('%s at %f, %f is land under that name', (name, lon, lat) => expect([landAt(lon, lat), neighborAt(lon, lat)]).toEqual([true, name]));
});

describe('one health center under two grant numbers', () => {
  it('is not named among the others on its own page', () => {
    const own = pictureRow('02E01476'), doc = cutDoc('02E01476');
    expect(listRows().filter((c) => c.name === own.name && c.city === own.city)).toHaveLength(2);
    expect(doc.centers.length).toBeGreaterThan(5);
    expect(doc.centers.some((c) => c.name === own.name)).toBe(false);
  });
});

describe('who has no picture', () => {
  it('those with no report for the latest year, and those with no Census area under any core ZIP code', () => {
    const latest = latestYear(), all = listRows().map((c) => c.key), without = withoutPicture(), reported = (key: string): boolean => pictureRow(key).lastYear === latest;
    // Every health center in the reports is in one of the two lists, once.
    expect([...pictureKeys(), ...without.map((w) => w.key)].sort()).toEqual([...all].sort());
    for (const key of pictureKeys()) expect([key, reported(key), cutDoc(key).core.length > 0]).toEqual([key, true, true]);
    for (const { key, why } of without) expect([key, reported(key)]).toEqual([key, why !== 'no report']);
    // As of the 2025 reports: 1,350 with a picture; 21 with no 2025 report; 6 on Pacific islands without Census areas.
    if (latest === 2025) expect({ with: pictureKeys().length, ...tally(without.map((w) => w.why)) }).toEqual({ with: 1350, 'no report': 21, 'no areas': 6 });
  });
});
