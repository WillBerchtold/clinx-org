/** How the yearly report changed, as JSON for the server that answers assistants (src/lib/assistant-data.ts). */
import type { APIRoute } from 'astro';
import { reportChanges, jsonText } from '../../../../lib/assistant-data';

export const GET: APIRoute = () => new Response(jsonText(reportChanges()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
