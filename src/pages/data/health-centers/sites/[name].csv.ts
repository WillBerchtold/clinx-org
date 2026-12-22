import type { APIRoute } from 'astro';
import { SITE_FILES, siteFile } from '../../../../lib/hc-sites';

/** The CSV downloads of the pages on sites and hours: every health center, the states, and the yearly lists. */
export function getStaticPaths() {
  return SITE_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(siteFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
