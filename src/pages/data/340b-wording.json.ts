import type { APIRoute } from 'astro';
import { wordingText } from '../../lib/wording';

/** /data/340b-wording.json: the words of the state 340B laws and of the bills that name 340B. The server that answers assistants (worker/mcp) reads it too. */
export const GET: APIRoute = () => new Response(wordingText(), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
