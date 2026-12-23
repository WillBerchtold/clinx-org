/**
 * Names on the clinic picture's map: every name stands in its own ZIP area, or right beside its own dot (a dot on the
 * place's point, or one of the health center's site marks in that town), at every step of scale, for every health
 * center that has a picture. Only the health center's own town and the towns of its sites may, beside their dot, run
 * over another area. Checked a second way: the areas are read back from the file
 * the live map asks for, and each name's box is laid over them point by point.
 */
import { describe, expect, it } from 'vitest';
import { SCALE_STEPS, nameBox, pictureDoc, pictureMap, sameTown, townName, townOfZip } from '../../src/lib/clinic-picture';
import { readLines } from '../../src/lib/clinic-picture-shared';

type Ring = number[];
/** The rings of an area, put together from the edges in the file the live map asks for. */
function ringsOf(rings: readonly (readonly number[])[], arcs: Float64Array[]): Ring[] {
  return rings.map((edges) => edges.flatMap((e) => {
    const line = arcs[e < 0 ? ~e : e]!, points: number[][] = [];
    for (let i = 0; i < line.length; i += 2) points.push([line[i]!, line[i + 1]!]);
    return (e < 0 ? points.reverse() : points).flat();
  }));
}
function inside(rings: Ring[], x: number, y: number): boolean {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1]! > y !== r[j + 1]! > y && x < ((r[j]! - r[i]!) * (y - r[i + 1]!)) / (r[j + 1]! - r[i + 1]!) + r[i]!) c = !c;
  return c;
}

/**
 * A spread of places, not every health center: three looked at by eye; cities whose Census name joins town and county
 * (Louisville, Nashville); names written two ways (Saint Louis); a border (El Paso, Laredo, Detroit, Buffalo); islands
 * and coast (Honolulu, San Juan, Lowell); very large places (Los Angeles, San Diego, Anchorage); a small city (Burlington).
 */
const SPREAD = ['010580', '020490', '08E00468', '046840', '044110', '072100', '067960', '061750', '052910', '02E01074', '093410', '020700', '011460', '093110', '093120', '106180', '010150'];
describe.each(SPREAD)('names on the map of %s', (key) => {
  it('stand on their own ground at every step of scale', async () => {
    const doc = pictureDoc(key), built = pictureMap(key), map = built.map(), full = built.live();
    const placeOf = new Map(doc.zips.map((z) => [z.zip, townOfZip(z)]));
    const arcs = readLines(full.arcs);
    const areas = full.zips.map((z) => ({ zip: z.z, place: placeOf.get(z.z) ?? '', rings: ringsOf(z.a, arcs) }));
    const at = (x: number, y: number): (typeof areas)[number] | undefined => areas.find((a) => inside(a.rings, x, y));
    const faults: string[] = [];
    let placed = 0;
    for (const name of map.names) {
      const home = name.rank === 'zip' ? areas.find((a) => a.zip === name.text) : at(name.x, name.y);
      // A town's point always lies in an area of its own, or in none: never in an area the file gives to another town.
      if (!name.onSite && name.rank !== 'zip' && name.rank !== 'water' && name.rank !== 'country' && home && home.place !== '' && home.place !== name.text) faults.push(`${name.text}: its point lies in ${home.zip}, which is ${home.place}`);
      SCALE_STEPS.forEach((s, step) => {
        const off = name.at[step];
        if (!off) return;
        placed++;
        const [w, h] = nameBox(name.rank, name.text);
        const cx = name.x + off[0] / s, cy = name.y + off[1] / s;
        // The text never stands farther from its point than its own size: a few pixels, at every scale.
        if (Math.abs(off[0]) > w / 2 + 9 || Math.abs(off[1]) > h + 9) faults.push(`${name.text} at step ${step}: ${off[0]}, ${off[1]} pixels from its point`);
        let own = 0, other = 0;
        const over = new Map<string, number>();
        const N = 9 * 5;
        for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
          const a = at(cx + ((i / 4 - 1) * w * 0.46) / s, cy + ((j / 2 - 1) * h * 0.4) / s);
          if (!a) continue;
          if (home && (a === home || (home.place !== '' && a.place === home.place) || a.place === name.text)) own++;
          else { other++; over.set(a.zip, (over.get(a.zip) ?? 0) + 1); }
        }
        const tied = (name.rank === 'city' || name.rank === 'base') && (name.dot || name.onSite);
        if (name.onSite && !map.sites.some((q) => Math.abs(q.x - name.x) < 0.01 && Math.abs(q.y - name.y) < 0.01)) faults.push(`${name.text}: said to stand beside a site mark, but none is at its point`);
        if (!tied && other / N > 0.5) faults.push(`${name.text} at step ${step}: ${Math.round((100 * other) / N)}% of its text is over ${[...over.keys()].join(', ')}`);
        // A name on its point stands mainly in its own area; a name beside a dot is tied to the place by the dot.
        if (home && !name.dot && !name.onSite && name.rank !== 'water' && name.rank !== 'country' && own / N < 0.5) faults.push(`${name.text} at step ${step}: only ${Math.round((100 * own) / N)}% of its text is over its own area ${home.zip}`);
      });
    }
    expect(faults).toEqual([]);
    expect(placed).toBeGreaterThan(20);
  });
});

describe('a town\'s name as people say it', () => {
  it.each([
    ['Anaconda-Deer Lodge County', 'Anaconda'],
    ['Butte-Silver Bow (balance)', 'Butte'],
    ['Nashville-Davidson metropolitan government (balance)', 'Nashville'],
    ['Lexington-Fayette urban county', 'Lexington'],
    ['Augusta-Richmond County consolidated government (balance)', 'Augusta'],
    ['Louisville/Jefferson County metro government (balance)', 'Louisville'],
    ['Indianapolis city (balance)', 'Indianapolis'],
    ['North Attleborough Town', 'North Attleborough', 'MA'],
    ['Old Town', 'Old Town', 'ME'],
    ['Charles Town city', 'Charles Town', 'WV'],
    ['Echols County consolidated government', 'Echols County', 'GA'],
    ['Anaconda-Deer Lodge County', 'Anaconda', 'MT'],
    ['Winston-Salem', 'Winston-Salem'],
    ['Jersey City', 'Jersey City'],
    ['Juneau city and borough', 'Juneau'],
    ['Urban Honolulu', 'Honolulu'],
    ['Union City', 'Union City'],
    ['Providence', 'Providence'],
  ])('%s is %s', (raw, plain, state = '') => { expect(townName(raw, state)).toBe(plain); });
  it('knows one town in two spellings', () => {
    for (const [a, b] of [['Mayagüez', 'MAYAGUEZ'], ['St. Louis', 'SAINT LOUIS'], ['Fort Worth', 'Ft Worth']] as const) expect(sameTown(a)).toBe(sameTown(b));
    expect(sameTown('Union')).not.toBe(sameTown('Union City'));
  });
  // Mayagüez in the Bureau's spelling and HRSA's; Plattsburgh, a city with a town of the same name around it.
  it.each(['021040', '0112220'])('no town is named twice on the map of %s', (key) => {
    const map = pictureMap(key).map(), towns = map.names.filter((n) => !['zip', 'water', 'country'].includes(n.rank));
    for (const [i, a] of towns.entries()) for (const b of towns.slice(i + 1)) expect([a.text, b.text, sameTown(a.text) === sameTown(b.text) && Math.hypot(a.x - b.x, a.y - b.y) * map.mpu < 25_000]).toEqual([a.text, b.text, false]);
  });
});
