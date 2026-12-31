import type { APIRoute } from 'astro';
import { MEDICAID_DOWNLOADS, medicaidFile } from '../../../../lib/hc-medicaid';

/** The downloads of the Medicaid pages: the table and the same in JSON, from the copy in src/data. */
export function getStaticPaths() {
  return MEDICAID_DOWNLOADS.map((d) => ({ params: { name: d.name } }));
}

export const GET: APIRoute = ({ params }) =>
  new Response(medicaidFile(params['name']!), { headers: { 'Content-Type': params['name']!.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8' } });
