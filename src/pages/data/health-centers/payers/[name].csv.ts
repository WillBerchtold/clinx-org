import type { APIRoute } from 'astro';
import { PAYERS_FILES, payersFile } from '../../../../lib/hc-payers';

/** The CSV downloads of the pages on charges and payments: who is published, the payers, the states, and each health center. */
export function getStaticPaths() {
  return PAYERS_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(payersFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
