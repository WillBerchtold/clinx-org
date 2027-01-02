import { describe, expect, it } from 'vitest';
import { buildSearchIndex } from '../src/lib/search-index';
import { FROM_HOME, HAPPENED_PATH, HAPPENINGS, PLACES } from '../src/lib/patient-happened';
import { ruleSets } from '../src/lib/patient-state-rules';
import { placeCodes, prepare, search } from '../src/lib/search-match';
import { ROLES, ROLE_HOME } from '../src/lib/your-role';
import { ASKS, QUESTIONS_PATH } from '../src/lib/your-role-questions';
import { laterOf } from '../src/lib/your-role-rules';

/** The pages by job, by state and by what happened to a patient, as the site's search finds them. */
const { rows } = buildSearchIndex();
const items = prepare(rows), places = placeCodes(items);
const hits = (q: string) => search(items, q, places).flatMap((g) => g.hits.map((h) => h.item.row));
const opens = (q: string): string[] => hits(q).map((r) => r[2]);

describe('search finds the pages by job and by what happened', () => {
  it('has a row for every job, question and happening', () => {
    const all = new Set(rows.map((r) => r[2]));
    for (const href of [ROLE_HOME, HAPPENED_PATH, ...ROLES.map((r) => `${ROLE_HOME}${r.slug}/`), ...ASKS.map((a) => `${QUESTIONS_PATH}${a.slug}/`), ...[...HAPPENINGS, FROM_HOME].map((h) => `${HAPPENED_PATH}${h.slug}/`)]) expect(all.has(href), href).toBe(true);
  });

  it('opens both of a state’s pages from the state', () => {
    for (const p of PLACES) {
      const links = rows.find((r) => r[0] === 0 && r[5] === p.code.toUpperCase())![8]!.map((l) => l[1]);
      expect(links).toContain(`/your-role/states/${p.code}/`);
      expect(links).toContain(`/patients/what-happened/state-rules/${p.code}/`);
    }
  });

  it('puts a job first when it is typed, by its name or another word for it', () => {
    for (const [q, job] of [['nurse', 'nurse'], ['RN', 'nurse'], ['medical assistant', 'medical-assistant'], ['biller', 'billing'], ['hygienist', 'dental'], ['receptionist', 'front-desk'], ['telehealth', 'telehealth'], ['doula', 'community-health-worker']] as const) expect([q, opens(q).slice(0, 3).includes(`${ROLE_HOME}${job}/`)]).toEqual([q, true]);
  });

  it('gives the state and the job for the two together', () => {
    for (const [q, state, job] of [['nurse in Ohio', 'Ohio', 'nurse'], ['billing Texas', 'Texas', 'billing'], ['medical assistant California', 'California', 'medical-assistant']] as const) {
      expect([q, hits(q).some((r) => r[0] === 0 && r[1] === state)]).toEqual([q, true]);
      expect([q, opens(q).includes(`${ROLE_HOME}${job}/`)]).toEqual([q, true]);
    }
  });

  it('finds what happened to a patient in plain words', () => {
    for (const [q, what] of [['surprise bill', 'surprise-bill'], ['my claim was denied', 'claim-denied'], ['insurance said no', 'care-refused'], ['wheelchair', 'equipment'], ['my doctor is leaving my plan', 'doctor-leaving'], ['no ride', 'cant-get-there'], ['out of network', 'out-of-network'], ['home care cut', 'care-ending'], ['I can’t pay my hospital bill', 'surprise-bill']] as const) expect([q, opens(q).slice(0, 5).includes(`${HAPPENED_PATH}${what}/`)]).toEqual([q, true]);
  });
});

describe('the dates on a state’s plan rules', () => {
  it('are whole lines, as the data has them', () => {
    let lines = 0;
    for (const p of PLACES) for (const set of ['P1', 'P2', 'P3'] as const) {
      const code = p.code.toUpperCase(), line = laterOf(code, set);
      expect(ruleSets(code)[set].later).toEqual(line ? [line] : []);
      lines += line ? 1 : 0;
    }
    expect(lines).toBeGreaterThan(0);
  });
});
