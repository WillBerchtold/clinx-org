import type { APIRoute } from 'astro';
import { scriptFile } from '../../../lib/script-file';
import { ROLE_VERSION, type MapsFile } from '../../../lib/your-role-shared';
import { STATES } from '../../../lib/state-map';
import { ROLES, nameOf, statesOf } from '../../../lib/your-role';
import { MAPS, mapTitle } from '../../../lib/your-role-map';

/** Every job's map, so the map on the page can change its shades when another job is picked. */
export const GET: APIRoute = () => scriptFile({
  v: ROLE_VERSION,
  names: Object.fromEntries(STATES.map((s) => [s.code, nameOf(s.code)])),
  jobs: Object.fromEntries(ROLES.map((r) => {
    const j = MAPS[r.slug]!, open = new Set(statesOf(r.slug));
    return [r.slug, { title: mapTitle(r.name), phrase: r.phrase, q: j.q, key: j.key, at: Object.fromEntries(STATES.map((s) => { const { tone, say } = j.at(s.code); return [s.code, [tone, say, open.has(s.code) ? 1 : 0]]; })) }];
  })),
} satisfies MapsFile);
