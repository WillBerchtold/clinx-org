import type { APIRoute } from 'astro';
import { reachCsv } from '../../lib/reach';

/** The download behind /registry/reach/: one row for each state, written at build time from the counts the page shows. */
export const GET: APIRoute = () => new Response(reachCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
