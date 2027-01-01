import type { APIRoute } from 'astro';
import { scriptFile } from '../../../../lib/script-file';
import { ROLE_VERSION, type CentersFile } from '../../../../lib/your-role-shared';
import { centersOf, rulesOf, stateOf } from '../../../../lib/your-role-numbers';
import { PLACES } from '../../../../lib/patient-happened';

/** One state's health centers, for the role pages' picker. */
export const getStaticPaths = () => PLACES.filter((p) => centersOf(p.code.toUpperCase()).length > 0).map((p) => ({ params: { st: p.code } }));
export const GET: APIRoute = ({ params }) => { const code = params['st']!.toUpperCase(); return scriptFile({ v: ROLE_VERSION, centers: centersOf(code), state: stateOf(code), rules: rulesOf(code) } satisfies CentersFile); };
