import type { APIRoute } from 'astro';
import { jsonText } from '../../lib/assistant-data';
import { brokenAnswers } from '../../lib/when-broken-answers';

/**
 * /data/340b-when-broken.json: who can act when a state's 340B law is broken, and where the courts stand, one entry
 * for each law. It is written for the server that answers assistants (worker/mcp), from the same source as the pages.
 */
export const GET: APIRoute = () => new Response(jsonText(brokenAnswers()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
