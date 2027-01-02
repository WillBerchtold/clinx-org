/**
 * Clinics near a ZIP code: for each health center, its closest clinic that is open to all comers all year, and how many
 * of its patients came from that ZIP code in HRSA's latest file. A count HRSA withholds stays null.
 */
import { plainName } from './clinic-picture';
import { parseCsv } from './csv';
import { byFirstTwo, lookupFile } from './hc-zips';
import { NEAR_VERSION, type NearFile, type NearRow, type NearSite } from './near-shared';
import { plainTown } from '../scripts/clinic-picture/draft/names';
import { peerCenters } from './hc-peers';
import sitesFile from '../data/health-centers/picture/sites.csv?raw';
import areasFile from '../data/health-centers/picture/zip-areas.csv?raw';

/** Past this many miles from the middle of a center's clinics, a clinic counts only where the center has patients from the clinic's own ZIP code: a few are filed under a far-off office's address. */
const AWAY = 150;
/** How many clinics a ZIP code gets, and how far one may be. */
const MOST = 5, FARTHEST = 100;
interface Place { key: string; zip: string; site: NearSite; lon: number; lat: number }
let held: { places: Place[]; points: Map<string, [number, number]> } | undefined;
function read(): NonNullable<typeof held> {
  if (held) return held;
  const names = new Map(peerCenters().map((c) => [c.key, plainName(c.row.name)]));
  const places = parseCsv(sitesFile)
    .filter((r) => names.has(r['health_center']!) && r['role'] !== 'Administrative' && r['location_type'] === 'Permanent' && r['setting'] === 'All Other Clinic Types' && r['lon'] !== '' && r['point_note'] === '')
    .map((r): Place => {
      const center = names.get(r['health_center']!)!, own = plainName(r['name']!);
      return { key: r['health_center']!, zip: r['zip']!.slice(0, 5), lon: Number(r['lon']), lat: Number(r['lat']), site: [center, own.toLowerCase() === center.toLowerCase() ? '' : own, r['address']!, `${plainTown(r['city']!)}, ${r['state']}`, Number(r['hours_a_week']) || null] };
    });
  const middle = (v: number[]): number => v.sort((a, b) => a - b)[v.length >> 1]!;
  const homes = new Map([...Map.groupBy(places, (p) => p.key)].map(([key, own]) => [key, [middle(own.map((p) => p.lon)), middle(own.map((p) => p.lat))] as const]));
  const seen = (p: Place): boolean => { const file = lookupFile(p.zip.slice(0, 2)); return (file.zips[p.zip] ?? []).some((r) => file.centers[r[0]]![0] === p.key); };
  const real = places.filter((p) => { const [lon, lat] = homes.get(p.key)!; return miles(lon, lat, p.lon, p.lat) <= AWAY || seen(p); });
  const points = new Map(parseCsv(areasFile).filter((r) => r['label_lon'] !== '').map((r): [string, [number, number]] => [r['zip_area']!, [Number(r['label_lon']), Number(r['label_lat'])]]));
  return (held = { places: real, points });
}
export function miles(lon: number, lat: number, lon2: number, lat2: number): number {
  const rad = Math.PI / 180, a = Math.sin(((lat2 - lat) * rad) / 2) ** 2 + Math.cos(lat * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon) * rad) / 2) ** 2;
  return 7917.5 * Math.asin(Math.sqrt(a));
}
export function nearFile(first: string): NearFile {
  const { places, points } = read(), looked = lookupFile(first), last = looked.years.length - 1;
  const sites: NearSite[] = [], at = new Map<Place, number>(), zips: Record<string, NearRow[]> = {};
  for (const [zip, [lon, lat]] of points) {
    if (!zip.startsWith(first)) continue;
    const best = new Map<string, [number, Place]>();
    for (const p of places) {
      if (Math.abs(p.lat - lat) > FARTHEST / 69) continue;
      const far = miles(lon, lat, p.lon, p.lat);
      if (far <= FARTHEST && far < (best.get(p.key)?.[0] ?? Infinity)) best.set(p.key, [far, p]);
    }
    const from = new Map((looked.zips[zip] ?? []).map((r) => [looked.centers[r[0]]![0], r]));
    const number = (v: unknown): number | null => (typeof v === 'number' ? v : null);
    const rows = [...best.values()].sort((a, b) => a[0] - b[0]).slice(0, MOST).map(([far, p]): NearRow => {
      if (!at.has(p)) at.set(p, sites.push(p.site) - 1);
      const row = from.get(p.key);
      return [at.get(p)!, Math.max(0.1, Math.round(far * 10) / 10), number(row?.[1][last]), row?.[2] ? row[2].map(number) : null];
    });
    if (rows.length > 0) zips[zip] = rows;
  }
  return { v: NEAR_VERSION, year: looked.years[last]!, sites, zips };
}
export const nearFirsts = (): string[] => [...byFirstTwo().keys()];
