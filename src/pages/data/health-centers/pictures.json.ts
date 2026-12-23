import type { APIRoute } from 'astro';
import { jsonText } from '../../../lib/assistant-data';
import { pictureAnswers } from '../../../lib/clinic-picture-answers';

/**
 * /data/health-centers/pictures.json: a few lines about every health center's clinic picture, in one file. It is
 * written for the server that answers assistants (worker/mcp); a person reads the pages.
 */
export const GET: APIRoute = () => new Response(jsonText(pictureAnswers()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
