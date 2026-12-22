import type { APIRoute } from 'astro';
import { OPIOID_FILES, opioidFile } from '../../../../lib/hc-opioid';

/** The CSV downloads of the page on opioid use disorder: each year with HRSA's question, and the latest year by setting, size and state. */
export function getStaticPaths() {
  return OPIOID_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(opioidFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
