import type { APIRoute } from 'astro';
import { MEDICARE_DOWNLOADS, medicareFile } from '../../../../lib/hc-medicare';

/** The CSV downloads of the Medicare part: the rate line, area factors, fee schedule, cost reports and their lines, from the copies in src/data. */
export function getStaticPaths() {
  return MEDICARE_DOWNLOADS.map((d) => ({ params: { name: d.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(medicareFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
