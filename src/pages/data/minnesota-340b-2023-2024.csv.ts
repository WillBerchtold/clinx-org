import type { APIRoute } from 'astro';
import { twoYearsCsv } from '../../lib/minnesota-two-years';

/** The download behind /scorecard/mn/two-years/: a row for each entity and each year its report names it, and the state's own groups and totals. */
export const GET: APIRoute = () => new Response(twoYearsCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
