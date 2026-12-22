import type { APIRoute } from 'astro';
import { moneyCsv } from '../../lib/ohio-ways';

/** The download behind /scorecard/oh/money/: one row for each of Ohio's filers, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(moneyCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
