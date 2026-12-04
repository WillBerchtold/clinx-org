/**
 * Writes src/lib/state-shapes.ts: the outline of each state and the District of Columbia, and the
 * point where its two-letter code is drawn.
 *
 * The outlines are the U.S. Census Bureau's cartographic boundary files, as the us-atlas package
 * prepares them (states-albers-10m.json: already projected to a 975 by 610 frame, with Alaska and
 * Hawaii set under the lower 48). They are simplified here so the whole map is about 22 KB.
 *
 * It is run by hand, only when the outlines should change. The packages are not dependencies of
 * the site:
 *   npm i --no-save us-atlas@3.0.1 topojson-client@3.1.0 topojson-simplify@3.0.3 d3-geo@3.1.1
 *   node scripts/make-state-shapes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { geoPath } from 'd3-geo';

const require = createRequire(import.meta.url);
const FIPS = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 11: 'DC', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY' };
/** How much of the outline's detail is kept: the share of points, by their weight. */
const KEEP = 0.12;

let us = JSON.parse(readFileSync(require.resolve('us-atlas/states-albers-10m.json'), 'utf8'));
us = presimplify(us);
us = simplify(us, quantile(us, KEEP));
const path = geoPath().digits(1);

const rows = [];
for (const f of feature(us, us.objects.states).features) {
  const code = FIPS[f.id];
  if (!code) continue;
  // The code sits in the middle of the state's largest piece (Michigan's lower peninsula, Hawaii's big island).
  let main = f;
  if (f.geometry.type === 'MultiPolygon') {
    const pieces = f.geometry.coordinates.map((c) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: c } }));
    main = pieces.sort((a, b) => path.area(b) - path.area(a))[0];
  }
  const [x, y] = path.centroid(main).map((v) => Math.round(v));
  rows.push(`  ${code}: { d: '${path(f)}', at: [${x}, ${y}] },`);
}
rows.sort();

const text = `/**
 * The outline of each state and the District of Columbia, and the middle of its largest piece.
 * Written by scripts/make-state-shapes.mjs from the U.S. Census Bureau's cartographic boundary
 * files (through us-atlas 3.0.1). Do not edit by hand: run the script.
 * The frame is 975 wide and 610 high.
 */
export const SHAPE_FRAME = { width: 975, height: 610 } as const;

export const STATE_SHAPES: Readonly<Record<string, { d: string; at: readonly [number, number] }>> = {
${rows.join('\n')}
};
`;
writeFileSync(new URL('../src/lib/state-shapes.ts', import.meta.url), text);
console.log(`${rows.length} outlines, ${text.length} bytes`);
