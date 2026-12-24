import type { APIRoute } from 'astro';
import { jsonText, pilotFacts } from '../../lib/assistant-data';

/** /data/rebate-pilot.json: the rebate pilot's days, drugs, approved plans and court case, for the server that answers assistants (worker/mcp). */
export const GET: APIRoute = () => new Response(jsonText(pilotFacts()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
