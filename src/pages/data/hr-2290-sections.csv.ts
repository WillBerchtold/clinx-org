import type { APIRoute } from 'astro';
import { actCsv } from '../../lib/act-2290';

/** The download behind /bills/119-hr-2290/: one row for each part of the act the page reads, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(actCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
