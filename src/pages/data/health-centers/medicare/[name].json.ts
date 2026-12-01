import type { APIRoute } from 'astro';
import { MEDICARE_JSON, medicareJson } from '../../../../lib/hc-medicare';

/** The JSON files of the Medicare part for the ClinX assistant server: rate.json, cost-reports.json and medicaid.json, built from the copies in src/data. */
export function getStaticPaths() {
  return MEDICARE_JSON.map((name) => ({ params: { name } }));
}

export const GET: APIRoute = ({ params }) => new Response(medicareJson(params['name'] as (typeof MEDICARE_JSON)[number]), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
