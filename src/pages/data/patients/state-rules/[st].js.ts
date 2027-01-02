import type { APIRoute } from 'astro';
import { scriptFile } from '../../../../lib/script-file';
import { ROLE_VERSION, type RulesFile } from '../../../../lib/your-role-shared';
import { PLACES } from '../../../../lib/patient-happened';
import { setsForFile } from '../../../../lib/patient-state-rules';

/** One state's own insurance rules, for the patient pages once that state is picked. */
export const getStaticPaths = () => PLACES.map((p) => ({ params: { st: p.code } }));
export const GET: APIRoute = ({ params }) => { const p = PLACES.find((x) => x.code === params['st'])!; return scriptFile({ v: ROLE_VERSION, name: p.name, sets: setsForFile(p.code.toUpperCase()) } satisfies RulesFile); };
