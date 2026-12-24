import type { APIRoute } from 'astro';
import { familyText } from '../../lib/wording';

/** /data/340b-bill-family.json: which contract pharmacy bills and laws share their wording, the table behind /bills/family/. The server that answers assistants (worker/mcp) reads it too. */
export const GET: APIRoute = () => new Response(familyText(), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
