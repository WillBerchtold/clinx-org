import type { APIRoute } from 'astro';
import { healthCentersCsv } from '../../lib/ohio-grants';

/** The download behind /scorecard/oh/health-centers/: one row for each of Ohio's health center workbooks, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(healthCentersCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
