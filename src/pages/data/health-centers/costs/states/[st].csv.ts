import type { APIRoute } from 'astro';
import { costStates, stateCsv } from '../../../../../lib/hc-cost-visits';

/** One state's file: every full report of its health centers in every year held, each figure as filed. */
export function getStaticPaths() {
  return costStates().map((s) => ({ params: { st: s.code.toLowerCase() } }));
}

export const GET: APIRoute = ({ params }) => new Response(stateCsv(params['st']!.toUpperCase()), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
