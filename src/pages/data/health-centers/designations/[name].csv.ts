import type { APIRoute } from 'astro';
import { CHANGE_FILES, changeFile } from '../../../../lib/hc-area-changes';

/** The CSV downloads of the page on shortage area changes: by county, by area, by health center, and the own designations withdrawn. */
export function getStaticPaths() {
  return CHANGE_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(changeFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
