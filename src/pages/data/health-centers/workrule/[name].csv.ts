import type { APIRoute } from 'astro';
import { WORK_RULE_DOWNLOADS, workRuleFile } from '../../../../lib/hc-work-rule';

/** The CSV downloads of the pages on Medicaid's work rule: by health center, by state, and by insurance. */
export function getStaticPaths() {
  return WORK_RULE_DOWNLOADS.map((d) => ({ params: { name: d.name.replace(/\.csv$/, '') } }));
}

export const GET: APIRoute = ({ params }) => new Response(workRuleFile(`${params['name']}.csv`), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
