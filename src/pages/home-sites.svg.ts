import type { APIRoute } from 'astro';
import { sitesSvg } from '../lib/home-pictures';

/** The dots on the home page's map: each place where a health center on HRSA's list gives care. */
export const GET: APIRoute = () => new Response(sitesSvg(), { headers: { 'Content-Type': 'image/svg+xml' } });
