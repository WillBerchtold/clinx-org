import type { APIRoute } from 'astro';
import { COST_FILES, costFile } from '../../../../lib/hc-cost-visits';

/** The CSV downloads of the cost per visit pages for the country: each year, the states, and the groups by size and kind. */
export function getStaticPaths() {
  return COST_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(costFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
