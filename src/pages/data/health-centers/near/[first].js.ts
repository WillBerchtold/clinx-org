import type { APIRoute } from 'astro';
import { nearFile, nearFirsts } from '../../../../lib/near';

/** Clinics near each ZIP code, one module for each first two digits, so a page asks for a file and never names the ZIP code. */
export const getStaticPaths = () => nearFirsts().map((first) => ({ params: { first } }));
export const GET: APIRoute = ({ params }) => new Response(`export default ${JSON.stringify(nearFile(params['first']!))};\n`, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
