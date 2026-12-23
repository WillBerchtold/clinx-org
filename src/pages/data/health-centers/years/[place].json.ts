/**
 * /data/health-centers/years/<state>.json and us.json: the figures by year of the grants, insurance, care and opioid
 * pages, one file for each state or territory and one for the country, as JSON for the server that answers assistants
 * (src/lib/assistant-data.ts).
 */
import type { APIRoute } from 'astro';
import { COUNTRY, countryYears, jsonText, stateYears, yearsStates } from '../../../../lib/assistant-data';

export function getStaticPaths() {
  return [COUNTRY, ...yearsStates().map((code) => code.toLowerCase())].map((place) => ({ params: { place } }));
}
export const GET: APIRoute = ({ params }) =>
  new Response(jsonText(params.place === COUNTRY ? countryYears() : stateYears(params.place!.toUpperCase())), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
