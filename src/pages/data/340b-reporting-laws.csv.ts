import type { APIRoute } from 'astro';
import { reportingLawsCsv } from '../../lib/reporting-laws';

/** The download behind /scorecard/reporting-laws/: one row for each state reporting law, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(reportingLawsCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
