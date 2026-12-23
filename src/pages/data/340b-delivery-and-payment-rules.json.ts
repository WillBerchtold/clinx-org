/** The delivery and payment rules by state, as JSON for the server that answers assistants (src/lib/assistant-data.ts). */
import type { APIRoute } from 'astro';
import { rulesFile, jsonText } from '../../lib/assistant-data';

export const GET: APIRoute = () => new Response(jsonText(rulesFile()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
