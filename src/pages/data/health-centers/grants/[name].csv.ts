import type { APIRoute } from 'astro';
import { GRANT_FILES, grantFile } from '../../../../lib/hc-grants';

/** The CSV downloads of the federal grants pages: by health center and year, by year, and by state. */
export function getStaticPaths() {
  return GRANT_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(grantFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
