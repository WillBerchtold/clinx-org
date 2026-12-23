/** The agent file for Microsoft 365 Copilot (src/lib/copilot-agent.ts), made at build time. */
import type { APIRoute } from 'astro';
import { agentZip } from '../../lib/copilot-agent';

export const GET: APIRoute = () => new Response(Uint8Array.from(agentZip()), { headers: { 'Content-Type': 'application/zip' } });
