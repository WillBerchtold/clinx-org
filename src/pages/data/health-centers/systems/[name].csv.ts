import type { APIRoute } from 'astro';
import { SYSTEM_FILES, systemFile } from '../../../../lib/hc-systems';

/** The CSV downloads of the record systems pages: by health center and year, by year, by state, the moves, and the names. */
export function getStaticPaths() {
  return SYSTEM_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(systemFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
