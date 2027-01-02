/**
 * Writes src/data/your-role/state-figures.json: each state drawn by itself, for its own page under /your-role/states/.
 *
 * The outlines and county lines are the U.S. Census Bureau's cartographic boundary file for counties, 2025, at 1:500,000
 * (https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip). Every state gets an equal-area projection
 * of its own, turned to its own middle, so it stands upright. A county line and the coast it meets share their points.
 *
 * It is run by hand, only when the outlines should change, with the folder the file was unpacked in:
 *   node scripts/make-state-figures.mjs <folder>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2], NAME = 'cb_2025_us_county_500k';
const FIPS = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 11: 'DC', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY' };
/** The longer side of a figure, how far a drawn line may stray from the true one, and the smallest island drawn. */
const LONG = 2000, STRAY = 1.6, ISLAND = 14;
/** Hawaii's small northwestern islands reach 1,200 miles out to sea; the figure keeps the eight main ones. */
const HAWAII_WEST = -160.6;

// ---- The file: which state each county is in, then its rings.
const dbf = readFileSync(join(folder, `${NAME}.dbf`)), count = dbf.readUInt32LE(4), head = dbf.readUInt16LE(8), size = dbf.readUInt16LE(10);
let at = 1, where = -1;
for (let o = 32; dbf[o] !== 0x0d; o += 32) { if (dbf.toString('latin1', o, o + 11).replace(/\0.*/s, '') === 'STATEFP') where = at; at += dbf[o + 16]; }
const stateOf = (i) => FIPS[dbf.toString('latin1', head + i * size + where, head + i * size + where + 2)];
const shp = readFileSync(join(folder, `${NAME}.shp`)), rings = {};
for (let o = 100, i = 0; i < count; i++) {
  const words = shp.readInt32BE(o + 4), b = o + 8, code = stateOf(i);
  o += 8 + words * 2;
  if (!code) continue;
  const parts = shp.readInt32LE(b + 36), points = shp.readInt32LE(b + 40), from = b + 44 + parts * 4;
  for (let p = 0; p < parts; p++) {
    const s = shp.readInt32LE(b + 44 + p * 4), e = p + 1 < parts ? shp.readInt32LE(b + 48 + p * 4) : points, ring = [];
    for (let k = s; k < e; k++) { const lon = shp.readDoubleLE(from + k * 16), lat = shp.readDoubleLE(from + k * 16 + 8); ring.push([lon > 0 ? lon - 360 : lon, lat]); }
    if (code === 'HI' && ring.some(([lon]) => lon < HAWAII_WEST)) continue;
    (rings[code] ??= []).push(ring);
  }
}

// ---- The drawing.
const RAD = Math.PI / 180;
export function projection({ lon, lat, n, c, scale, x, y }) {
  const far = (b) => Math.sqrt(c - 2 * n * Math.sin(b * RAD)) / n, mid = far(lat);
  return (lo, la) => { const r = far(la), t = n * (lo - lon) * RAD; return [r * Math.sin(t) * scale - x, (r * Math.cos(t) - mid) * scale - y]; };
}
/** The points to keep, so that no point left out is further than STRAY from the line. */
function thin(line) {
  const keep = new Set([0, line.length - 1]), stack = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = line[a], [dx, dy] = [line[b][0] - ax, line[b][1] - ay], len = Math.hypot(dx, dy);
    let worst = 0, far = -1;
    for (let i = a + 1; i < b; i++) { const [px, py] = [line[i][0] - ax, line[i][1] - ay], d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py); if (d > worst) { worst = d; far = i; } }
    if (worst > STRAY) { keep.add(far); stack.push([a, far], [far, b]); }
  }
  return line.filter((_, i) => keep.has(i));
}
const write = (line, closed) => {
  const p = line.map(([x, y]) => [Math.round(x), Math.round(y)]).filter((q, i, all) => i === 0 || q[0] !== all[i - 1][0] || q[1] !== all[i - 1][1]);
  if (closed && p.length > 1 && p[0].join() === p.at(-1).join()) p.pop();
  if (p.length < (closed ? 3 : 2)) return '';
  return `M${p[0].join(' ')}l${p.slice(1).map(([x, y], i) => `${x - p[i][0]} ${y - p[i][1]}`).join(' ').replace(/ -/g, '-')}${closed ? 'z' : ''}`;
};
const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2);

const states = {};
for (const code of Object.values(FIPS).sort()) {
  const all = rings[code], lons = all.flat().map((p) => p[0]), lats = all.flat().map((p) => p[1]);
  const span = (v) => [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))], [w, e] = span(lons), [s, n] = span(lats);
  const [p1, p2] = [Math.sin((s + (n - s) / 6) * RAD), Math.sin((n - (n - s) / 6) * RAD)], cone = (p1 + p2) / 2;
  const at = { lon: (w + e) / 2, lat: (s + n) / 2, n: cone, c: 1 - p1 * p1 + 2 * cone * p1, scale: 1, x: 0, y: 0 };
  const raw = projection(at), flat = all.flat().map(([lo, la]) => raw(lo, la)), [x0, x1] = span(flat.map((p) => p[0])), [y0, y1] = span(flat.map((p) => p[1]));
  at.scale = LONG / Math.max(x1 - x0, y1 - y0); at.x = x0 * at.scale; at.y = y0 * at.scale;
  const draw = projection(at);

  // Each edge of a ring once in each direction: an edge with its twin lies between two counties, and one without is the outline.
  const key = (p) => p.join(), spot = new Map(), next = new Map(), inner = new Map(), edges = new Set();
  for (const r of all) for (let i = 0; i + 1 < r.length; i++) { const a = key(r[i]), b = key(r[i + 1]); if (a === b) continue; spot.set(a, r[i]); spot.set(b, r[i + 1]); edges.add(`${a}|${b}`); }
  const ends = new Map(), add = (m, a, b) => { if (!m.has(a)) m.set(a, []); m.get(a).push(b); };
  for (const edge of edges) { const [a, b] = edge.split('|'), twin = edges.has(`${b}|${a}`); if (!twin) add(next, a, b); else add(inner, a, b); if (!twin || a < b) { add(ends, a, b); add(ends, b, a); } }
  const node = (k) => ends.get(k).length !== 2, put = (k) => draw(...spot.get(k));

  let land = '', lines = '';
  for (const [start] of next) while (next.get(start)?.length) {
    const ring = [start]; let k = start;
    do { k = next.get(k).pop(); ring.push(k); } while (k !== start && next.get(k)?.length);
    const cuts = [0, ...ring.map((q, i) => (i > 0 && i < ring.length - 1 && node(q) ? i : -1)).filter((i) => i > 0), ring.length - 1];
    if (cuts.length === 2) cuts.splice(1, 0, Math.floor(ring.length / 2));
    const line = cuts.slice(1).flatMap((c, i) => thin(ring.slice(cuts[i], c + 1).map(put)).slice(i === 0 ? 0 : 1));
    if (area(line) >= ISLAND) land += write(line, true);
  }
  const done = new Set();
  for (const [a, to] of inner) if (node(a)) for (const b of to) {
    if (done.has(`${a}|${b}`)) continue;
    const line = [a, b]; done.add(`${b}|${a}`);
    while (!node(line.at(-1))) { const k = line.at(-1), on = inner.get(k).find((q) => q !== line.at(-2)); if (on === undefined) break; line.push(on); done.add(`${on}|${k}`); }
    lines += write(thin(line.map(put)), false);
  }
  const short = (v, d) => Number(v.toFixed(d));
  states[code] = { wide: Math.round((x1 - x0) * at.scale), tall: Math.round((y1 - y0) * at.scale), at: { lon: short(at.lon, 6), lat: short(at.lat, 6), n: short(at.n, 9), c: short(at.c, 9), scale: short(at.scale, 3), x: short(at.x, 2), y: short(at.y, 2) }, land, lines };
}
const text = JSON.stringify({ source: 'U.S. Census Bureau, cartographic boundary file for counties, 2025, 1:500,000', url: `https://www2.census.gov/geo/tiger/GENZ2025/shp/${NAME}.zip`, by: 'scripts/make-state-figures.mjs', states }, null, 1);
writeFileSync(new URL('../src/data/your-role/state-figures.json', import.meta.url), `${text}\n`);
console.log(Object.entries(states).map(([c, s]) => `${c} ${s.wide}x${s.tall} ${Math.round((s.land.length + s.lines.length) / 1024)}K`).join(', '), Math.round(text.length / 1024), 'KB');
