import type { APIRoute } from 'astro';
import { PEER_FILES, peerFile } from '../../../../lib/hc-peers';

/** The CSV download of the peers pages: one row for each health center, with its figures and the middle half of its peers. */
export function getStaticPaths() {
  return PEER_FILES.map((f) => ({ params: { name: f.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(peerFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
