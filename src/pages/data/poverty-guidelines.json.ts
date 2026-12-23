import type { APIRoute } from 'astro';
import { jsonText } from '../../lib/assistant-data';
import { tablesForScript } from '../../lib/poverty-guidelines';

/**
 * /data/poverty-guidelines.json: the federal poverty guidelines Sliding Fee works with, every year held, newest
 * first. It is written for the server that answers assistants (worker/mcp), so a new year reaches both at once.
 */
export const GET: APIRoute = () => new Response(jsonText({ page: '/tools/sliding-fee/', years: tablesForScript() }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
