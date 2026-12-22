import type { APIRoute } from 'astro';
import texts from '../../../../vendor/LICENSES.txt?raw';

/** The license texts of the libraries in vendor/, served beside the page that loads them. */
export const GET: APIRoute = () => new Response(texts, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
