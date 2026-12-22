import type { APIRoute } from 'astro';
import { accountingCsv } from '../../lib/ohio-accounting';

/** The download behind /scorecard/oh/accounting/: one row for each of Ohio's filers, written at build time from the rows the page shows. */
export const GET: APIRoute = () => new Response(accountingCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
