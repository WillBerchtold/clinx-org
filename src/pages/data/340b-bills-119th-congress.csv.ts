import type { APIRoute } from 'astro';
import { congressCsv } from '../../lib/congress-bills';

/** The download behind /bills/congress-119/: one row for each federal 340B bill of the 119th Congress, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(congressCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
