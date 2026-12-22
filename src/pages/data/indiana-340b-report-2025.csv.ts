import type { APIRoute } from 'astro';
import { indianaCsv } from '../../lib/indiana-report';

/** The download behind /scorecard/in/: one row for each figure Indiana's report prints, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(indianaCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
