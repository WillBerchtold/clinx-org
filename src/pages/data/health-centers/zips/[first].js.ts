import type { APIRoute } from 'astro';
import { byFirstTwo, lookupModule } from '../../../../lib/hc-zips';

/**
 * The files the ZIP code page looks things up in: one for each first two digits, a JavaScript module of public counts.
 * The page's script imports the ones it needs from this site. The site's rules let a page open no other connection.
 */
export function getStaticPaths() {
  return [...byFirstTwo().keys()].map((first) => ({ params: { first } }));
}

export const GET: APIRoute = ({ params }) => new Response(lookupModule(params['first']!), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
