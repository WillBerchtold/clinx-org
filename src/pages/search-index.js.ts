import type { APIRoute } from 'astro';
import { searchIndexModule } from '../lib/search-index';

/**
 * /search-index.js: the site search's index, a JavaScript module of public names, numbers and the
 * pages they open, written once at build time (src/lib/search-index.ts). The search script imports
 * it from this site only when a reader opens search. No query is ever part of its address.
 */
export const GET: APIRoute = () =>
  new Response(searchIndexModule(), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
