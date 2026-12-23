/** The delivery and payment rules by state, as a file (src/lib/law-pairs.ts). */
import type { APIRoute } from 'astro';
import { pairsCsv } from '../../lib/law-pairs';

export const GET: APIRoute = () => new Response(pairsCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
