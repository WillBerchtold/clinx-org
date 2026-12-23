/** The sections of H.R. 2290 and where the bill stands, as JSON for the server that answers assistants (src/lib/assistant-data.ts). */
import type { APIRoute } from 'astro';
import { actSections, jsonText } from '../../lib/assistant-data';

export const GET: APIRoute = () => new Response(jsonText(actSections()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
