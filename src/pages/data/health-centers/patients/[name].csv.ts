import type { APIRoute } from 'astro';
import { PATIENT_FILES, patientFile } from '../../../../lib/hc-patients';

/** The CSV downloads of the patients page: each group of patients year by year, and the latest two years by state. */
export function getStaticPaths() {
  return PATIENT_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(patientFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
