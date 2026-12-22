import type { APIRoute } from 'astro';
import { CARE_FILES, careFile } from '../../../../lib/hc-care';

/** The CSV downloads of the care pages: by health center and year, by year, by state, and the health centers that changed. */
export function getStaticPaths() {
  return CARE_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(careFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
