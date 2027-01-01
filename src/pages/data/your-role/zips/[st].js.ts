import type { APIRoute } from 'astro';
import { scriptFile } from '../../../../lib/script-file';
import { ROLE_VERSION, type ZipsFile } from '../../../../lib/your-role-shared';
import { centersOf } from '../../../../lib/your-role-numbers';
import { centerZips } from '../../../../lib/your-role-zips';
import { PLACES } from '../../../../lib/patient-happened';

/** Where each health center's patients live, for the outreach pages. */
export const getStaticPaths = () => PLACES.filter((p) => centersOf(p.code.toUpperCase()).length > 0).map((p) => ({ params: { st: p.code } }));
export const GET: APIRoute = ({ params }) => scriptFile({ v: ROLE_VERSION, zips: centerZips(centersOf(params['st']!.toUpperCase()).map((c) => c.k)) } satisfies ZipsFile);
