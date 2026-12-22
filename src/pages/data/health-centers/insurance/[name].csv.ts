import type { APIRoute } from 'astro';
import { INSURANCE_FILES, insuranceFile } from '../../../../lib/hc-insurance';

/** The CSV downloads of the insurance pages: the country, the same health centers, the states, and each health center. */
export function getStaticPaths() {
  return INSURANCE_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(insuranceFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
