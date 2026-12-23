import type { APIRoute } from 'astro';
import { REPORT_CHANGE_FILES, reportChangeFile } from '../../../../lib/hc-report-changes';

/** The CSV downloads of the report changes page: every change of every line, and every line with the years it was in. */
export function getStaticPaths() {
  return REPORT_CHANGE_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(reportChangeFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
