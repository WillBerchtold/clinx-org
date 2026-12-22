import type { APIRoute } from 'astro';
import { zipFile, zipFileNames } from '../../../../lib/hc-zips';

/** The CSV downloads of the ZIP code page: the whole country's two files, and one for each state and territory. */
export function getStaticPaths() {
  return zipFileNames().map((name) => ({ params: { name: name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(zipFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
