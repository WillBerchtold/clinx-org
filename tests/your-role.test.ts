import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pictures from '../src/data/your-role/pictures.json';
import behavioral from '../src/data/your-role/behavioral.json';
import { shortOf } from '../src/lib/hc-medicaid';
import { HAPPENINGS, PLACES, dueOf, groupsOf, stateCall } from '../src/lib/patient-happened';
import { aloneOf, figuresOf, itemOf, linkOf } from '../src/lib/your-role-pictures';
import { EMPTY, answerOf, compactsOf, needOf, sentences, signsOf, tasksOf, teamOf } from '../src/lib/your-role-clinical';
import { MAPS } from '../src/lib/your-role-map';
import { ASKS, compare, everyState } from '../src/lib/your-role-questions';
import { FEWER, NO_DAYS, NO_RIGHT, OWN, RULE_PARTS, stateRules } from '../src/lib/patient-state-rules';
import { telHref } from '../src/lib/patient-types';
import { PLANS_PAY, WAYS } from '../src/lib/patient-from-home';
import { FEDERAL_RULES, RULE_IDS, keyOfRow, laterOf, ruleOf } from '../src/lib/your-role-rules';
import { ROLES, inPoints, rolePage, rolesIn, statesOf } from '../src/lib/your-role';

const CARE = new Set([...RULE_IDS, ...Object.values(FEDERAL_RULES).map((f) => f().id), 'agreement', 'np-agreement', 'pa-agreement', 'partner', 'controlled', 'np-drugs', 'pa-drugs', 'many', 'rn', 'lpn', 'delegation', 'injections', 'vaccines', 'presence', 'prescribe', 'practice', 'registration', 'exam', 'consent', 'audio-only', 'out-of-state', 'compacts', 'telehealth-medicaid', 'telehealth-private', 'telehealth-pay', 'database', 'first-opioid', 'training', 'buprenorphine', 'own-license', 'supervised', 'bh-own', 'bh-super', 'np-terms', 'pa-terms', 'hold', 'threat', 'records', 'changes']);
const WORD: Record<string, string> = { 2: 'two', 3: 'three|36', 4: 'four', 6: 'six', 24: 'twenty-four|two years' };
const words = (role: string, code: string, id: string): string => { const i = itemOf(role, code, id)!; return [i.short, ...(i.plain ?? []), ...i.parts.flatMap((p) => [...p.say, ...p.passages.map((q) => q.words)])].join(' '); };
const pages = ROLES.flatMap((r) => statesOf(r.slug).map((c) => rolePage(r.slug, c)!));

describe('what is your role', () => {
  it('offers a role only where the state has an answer of its own', () => {
    expect(statesOf('billing')).toHaveLength(51);
    for (const r of ROLES) expect(statesOf(r.slug).length, r.slug).toBeGreaterThanOrEqual(25);
    for (const r of ['nurse-practitioner', 'physician-assistant', 'nurse', 'medical-assistant', 'telehealth', 'behavioral-health', 'doctor']) expect(statesOf(r), r).toHaveLength(51);
    // Where the answer is held back, the question is not on the page.
    const ROWS = [['nurse-practitioner', 'np_drugs', 'controlled'], ['physician-assistant', 'pa_drugs', 'controlled'], ['physician-assistant', 'pa_number', 'many'], ['nurse', 'lpn', 'lpn'], ['medical-assistant', 'ma_injections', 'injections'], ['medical-assistant', 'ma_vaccines', 'vaccines'], ['telehealth', 'consent', 'consent'], ['telehealth', 'exam', 'exam'], ['telehealth', 'audio_only', 'audio-only'], ['telehealth', 'private_coverage', 'telehealth-private'], ['telehealth', 'private_same_pay', 'telehealth-pay']] as const;
    for (const [r, item, id] of ROWS) for (const c of statesOf(r)) expect(Boolean(itemOf(r, c, id)), `${r} ${c} ${id}`).toBe(Boolean(answerOf(c, item)));
    for (const [r, k] of [['nurse-practitioner', 'np'], ['physician-assistant', 'pa']] as const) for (const c of statesOf(r)) if (!answerOf(c, `${k}_practice`) && !answerOf(c, `${k}_prescribe`)) expect(itemOf(r, c, 'agreement'), `${r} ${c}`).toBeUndefined();
    for (const p of pages) expect(p.count, `${p.role.slug} ${p.code}`).toBeGreaterThanOrEqual(['referrals', 'medical-assistant'].includes(p.role.slug) ? 1 : 2);
    expect(new Set(ROLES.map((r) => r.job)).size).toBe(ROLES.length);
  });
  it('gives every row a question, a short answer and something to read', () => {
    for (const p of pages) for (const i of p.moments.flatMap((m) => m.items)) {
      const at = `${p.role.slug} ${p.code} ${i.id}`;
      expect(i.short.trim(), at).not.toBe('');
      expect(i.short, at).not.toMatch(/undefined|null|NaN/);
      expect(i.parts.length, at).toBeGreaterThan(0);
      for (const part of i.parts) { expect(part.say.join(' ').trim() || part.passages[0]?.words || (CARE.has(i.id) && part.passages[0]?.cite), at).toBeTruthy(); for (const q of part.passages) { expect(q.cite, at).not.toBe(''); if (!CARE.has(i.id)) expect(q.words, at).not.toBe(''); expect(q.href, at).toMatch(CARE.has(i.id) ? /^(https?:|\/|$)/ : /^(https?:|\/)/); } }
    }
  });
  it('shows no word about how the laws were read', () => {
    for (const p of pages.filter((x) => ['care', 'whole'].includes(x.role.group))) for (const i of p.moments.flatMap((m) => m.items)) if (CARE.has(i.id)) expect([i.short, ...(i.plain ?? []), ...i.parts.flatMap((x) => x.say)].join(' '), `${p.role.slug} ${p.code} ${i.id}`).not.toMatch(EMPTY);
    for (const c of statesOf('manager')) for (const m of teamOf(c)) expect(m.say, `${c} ${m.who}`).not.toMatch(EMPTY);
  });
  it('names no file or folder in an answer, a passage or a citation', () => {
    const texts = (x: unknown): string[] => typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(texts) : [];
    for (const f of readdirSync('src/data/your-role')) for (const t of texts(JSON.parse(readFileSync(`src/data/your-role/${f}`, 'utf8')))) if (!t.startsWith('http') && f !== 'pictures.json') expect(t, f).not.toMatch(/\.(?:txt|json|csv|html?)\b|\b(?:library|check|planning)\/|\/[a-z][\w-]+\/[\w-]+\.pdf/);
  });
  it('gives a prescriber only the lines that speak to them', () => {
    for (const [role, only] of [['nurse-practitioner', /^Physicians?(?: and physician assistants?)? (?:must|need)/], ['physician-assistant', /^(?:Physicians? (?:must|need)|Advanced practice nurses|Nurse practitioners (?:must|need))/]] as const)
      for (const c of statesOf(role)) for (const id of ['database', 'first-opioid', 'training', 'buprenorphine']) { const line = itemOf(role, c, id)?.short ?? ''; if (!(role === 'nurse-practitioner' ? /nurse practitioner|\bNPs?\b|APRN|ARNP|advanced practice/i : /physician a|\bPAs?\b/i).test(line)) expect(line, `${role} ${c} ${id}`).not.toMatch(only); }
  });
  it('gives the length of an agreement only where the law ends it', () => {
    for (const role of ['nurse-practitioner', 'physician-assistant']) for (const c of statesOf(role)) {
      const n = needOf(role, c);
      if (!n) continue;
      const { need } = n, first = aloneOf(role, c)!.first;
      expect(first, `${role} ${c}`).toMatch(need === 'for a time' ? /^[\d,]+ (?:hours|years|months)$/ : need === 'no' ? /^none$/ : /^$/);
      if (need === 'for a time') expect(`${words(role, c, 'agreement')} ${words(role, c, 'partner')}`.replace(/(\d),(\d)/g, '$1$2').toLowerCase(), `${role} ${c}`).toMatch(new RegExp(`${first.split(' ')[0]!.replace(',', '')}|${WORD[first.split(' ')[0]!] ?? '#'}`));
    }
  });
  it('never turns silence into permission', () => {
    for (const c of statesOf('nurse')) for (const id of ['first_opioid', 'pa_number', 'private_same_pay', 'private_coverage', 'training']) { const a = answerOf(c, id); if (a && /none found|not found/.test(a.code)) expect(a.say, `${c} ${id}`).not.toMatch(/(?<!neither says |not say )there is no limit|no limit applies|unlimited|any number of (?:PAs|days)/i); }
  });
  it('compares every state that has an answer, once, and leads to its row', () => {
    for (const a of ASKS) {
      const c = compare(a.slug), lines = c.parts.flatMap((p) => p.lines);
      if (a.about === 'For patients') { expect(lines, a.slug).toHaveLength(51); continue; }
      const has = statesOf('billing').filter((s) => (a.item === 'np' || a.item === 'pa' ? needOf(a.roles[0]!, s) : a.roles.some((r) => itemOf(r, s, a.row))));
      expect(lines.map((l) => l.code).sort(), a.slug).toEqual([...has].sort());
      for (const l of lines) { const [, , role, st, id] = l.href.split(/[/#]+/); expect(l.say, `${a.slug} ${l.code}`).not.toMatch(EMPTY); expect(itemOf(role!, st!.toUpperCase(), id!), `${a.slug} ${l.href}`).toBeDefined(); }
      for (const r of a.roles) expect(everyState(r, a.row), a.slug).toContain(a.slug);
    }
  });
  it('tells a patient about a visit from home only where there is a checked answer', () => {
    const KEYS: Record<string, string> = { video: 'medicaid', phone: 'audio_only', medicine: 'exam' };
    for (const w of WAYS) {
      const told = w.verdicts.flatMap((v) => v.states);
      expect(new Set(told).size, w.id).toBe(told.length);
      expect([...told].sort(), w.id).toEqual(statesOf('billing').filter((s) => answerOf(s, KEYS[w.id]!)).sort());
    }
    // States placed by hand: if the answer changes, place them again.
    for (const [s, k, has] of [['MA', 'audio_only', 'must cover audio-only'], ['IA', 'audio_only', 'insurance rules do not count a phone call alone as telehealth'], ['MS', 'audio_only', 'Medicaid does not count telephone calls'], ['LA', 'audio_only', 'require live audio and video'], ['LA', 'exam', 'No in-person exam is needed before telehealth care'], ['IN', 'exam', 'older medical board rule']] as const) expect(answerOf(s, k)!.say, `${s} ${k}`).toContain(has);
    for (const s of WAYS[0]!.verdicts[0]!.states) expect(answerOf(s, 'medicaid')!.say, s).toMatch(/video|telehealth|telemedicine|modifier GT/i);
    for (const s of ['LA', 'NE', 'WY', 'AL', 'FL', 'NC']) expect(PLANS_PAY).not.toContain(s);
  });
  it('says what federal law adds wherever a visit by video can end in a prescription, until the rule runs out', () => {
    for (const r of ['telehealth', 'nurse-practitioner', 'physician-assistant', 'doctor']) for (const c of statesOf(r)) for (const id of ['federal-video', 'federal-buprenorphine']) expect(itemOf(r, c, id), `${r} ${c}`).toBeDefined();
    expect(new Date().toISOString().slice(0, 10) <= '2027-08-15', 'the federal video rule has run out: read the new one').toBe(true);
  });
  it('keeps the day a rule changes beside the answer, and says nothing twice', () => {
    for (const k of ['agreement', 'prescribe']) expect(words('physician-assistant', 'DE', k)).toContain('May 12, 2027');
    expect(compare('physician-assistant-agreement').parts.flatMap((p) => p.lines).find((l) => l.code === 'DE')!.say).toContain('May 12, 2027');
    expect(tasksOf('CT')!.say).toContain('informal advice, not a binding ruling');
    expect(tasksOf('HI')!.say).toContain('nonbinding');
    expect(needOf('physician-assistant', 'RI')!.say).toMatch(/no written agreement\. But a PA must always practice in collaboration/);
    for (const a of ASKS) for (const l of compare(a.slug).parts.flatMap((p) => p.lines)) { expect(l.say, `${a.slug} ${l.code}`).toMatch(/[.?!:]$/); expect((l.say.match(/\(/g) ?? []).length, `${a.slug} ${l.code}: ${l.say}`).toBe((l.say.match(/\)/g) ?? []).length); }
    expect(compactsOf('NY')!.more).toContain('February 18, 2027');
    expect(compactsOf('CT')).toMatchObject({ now: expect.arrayContaining(['Nurses (RN and LPN)']), more: 'The law joining the nurse compact runs until January 1, 2028.' });
    for (const r of ['nurse-practitioner', 'physician-assistant']) for (const c of statesOf(r)) for (const id of ['first-opioid', 'database', 'training', 'registration', 'buprenorphine']) { const i = itemOf(r, c, id); if (i && i.parts[0]!.passages.length > 0) expect(i.parts[0]!.say.join(' '), `${r} ${c} ${id}`).not.toContain(i.short); }
    for (const id of ['federal-video', 'federal-buprenorphine']) { const i = itemOf('telehealth', 'OH', id)!; expect(i.federal).toBe(true); expect(i.short).toContain('State law may be stricter'); }
    for (const s of ['August 15, 2027', 'A phone call alone is not enough']) expect(itemOf('telehealth', 'OH', 'federal-video')!.short).toContain(s);
  });
  it('marks no rule as expired: none is confirmed', () => {
    for (const p of pages) for (const i of p.moments.flatMap((m) => m.items)) expect(i.expired, `${p.role.slug} ${p.code} ${i.id}`).toBeUndefined();
    for (const id of ['first-opioid', 'database', 'buprenorphine']) for (const r of ['physician-assistant', 'nurse-practitioner']) expect(itemOf(r, 'NH', id), `${r} ${id}`).toBeDefined();
    expect(itemOf('physician-assistant', 'NH', 'buprenorphine')!.short).toMatch(/physician associates/);
  });
  it('asks every job’s question of every state on the map', () => {
    for (const r of ROLES) { const map = MAPS[r.slug]!, tones = map.key.map(([t]) => t); for (const c of statesOf('billing')) { const { tone, say } = map.at(c); if (tone !== 0) expect(tones, `${r.slug} ${c}`).toContain(tone); if (statesOf(r.slug).includes(c)) expect(say, `${r.slug} ${c}`).not.toBe(''); } }
  }, 90_000);
  it('uses an id once on a page', () => {
    for (const p of pages) { const ids = p.moments.flatMap((m) => [m.id, ...m.items.map((i) => i.id)]); expect(new Set(ids).size, `${p.role.slug} ${p.code} ${ids}`).toBe(ids.length); }
  });
  it('shows all of Illinois’s Medicaid answers across the roles', () => {
    const shown = new Set(['billing', 'finance'].flatMap((r) => rolePage(r, 'IL')!.moments.flatMap((m) => m.items.map((i) => i.short))));
    for (const f of ['billable_visit', 'managed_care', 'method', 'yearly_update', 'published_rates', 'scope_change', 'base_rate']) expect(shown).toContain(shortOf('IL', f));
  });
  it('splits a long answer without losing a word', () => {
    for (const p of pages) for (const line of p.moments.flatMap((m) => m.items.flatMap((i) => i.parts.flatMap((x) => x.say)))) expect(inPoints(line).join(' ')).toBe(line.length < 240 ? line : line.replace(/^Both[.] /, '').replace(/([.]) +/g, '$1 '));
  });
});

describe('the rules of the work around the visit', () => {
  // Three states say who must be credentialed and give no time limit: that answer stands in the row itself.
  const answerIn = (code: string, key: string) => ruleOf(code, key) ?? (key === 'B6.time' ? ruleOf(code, 'B6.covered') : undefined);
  const items = pages.flatMap((p) => p.moments.flatMap((m) => m.items.map((i) => ({ p, m, i, at: `${p.role.slug} ${p.code} ${i.id}` }))));
  it('asks a question only where the state has a settled answer, with its citation', () => {
    for (const { p, i, at } of items) {
      const key = keyOfRow(i.id);
      if (!key) continue;
      expect(answerIn(p.code, key), at).toBeDefined();
      expect(i.parts[0]!.passages.length, at).toBeGreaterThan(0);
      for (const q of i.parts.flatMap((x) => x.passages)) { expect(q.cite, at).not.toBe(''); expect(q.cite, at).not.toMatch(/library\/|\.(?:html?|pdf|txt)\b/); }
    }
  });
  it('sends the reader to the office that decides wherever there is more to a rule', () => {
    for (const { p, i, at } of items) { const key = keyOfRow(i.id); if (key && answerIn(p.code, key)!.part) expect(i.work, at).toMatch(key === 'C1.license' ? /^Ask the state health department whether your clinic needs a license/ : /^There is more to this rule\. Ask (?:the|your) .+ before you rely on it\.$/); }
  });
  it('prints an abortion rule for five states, and sends everyone else to a lawyer', () => {
    expect([...new Set(items.filter(({ i }) => i.id === 'minor-abortion').map(({ p }) => p.code))].sort()).toEqual(['IL', 'NC', 'ND', 'NJ', 'PA']);
    for (const p of pages) for (const m of p.moments.filter((x) => x.id === 'young')) { expect(m.end![0], p.code).toContain('ask your clinic’s lawyer before you treat without a parent'); expect(m.end!.length, p.code).toBe(['IL', 'NC', 'ND', 'NJ', 'PA'].includes(p.code) ? 1 : 2); }
    expect(ASKS.some((a) => a.item.startsWith('A7')), 'no question about minors is compared across states').toBe(false);
  });
  it('puts the federal rule first where it must be', () => {
    for (const p of pages) for (const m of p.moments) { const at = (id: string): number => m.items.findIndex((i) => i.id === id); for (const [fed, own] of [['federal-interpreter', 'interpreter'], ['federal-breach-people', 'breach-people'], ['federal-breach-hhs', 'breach-state']] as const) if (at(own) >= 0) { expect(at(fed), `${p.role.slug} ${p.code} ${fed}`).toBeGreaterThanOrEqual(0); expect(at(fed)).toBeLessThan(at(own)); } if (at('copies') >= 0) { expect(at('federal-copies')).toBeGreaterThanOrEqual(0); expect(at('federal-copies') < at('copies'), p.code).toBe(p.code === 'DE'); } if (at('copy-price') >= 0) expect(at('federal-price')).toBeGreaterThanOrEqual(0); }
  });
  it('says the dates to know once for a set of laws, and prints a federal rule for minors once', () => {
    for (const p of pages) {
      const later = p.moments.flatMap((m) => m.later ?? []), fed = p.moments.flatMap((m) => m.items.flatMap((i) => i.parts.flatMap((x) => x.federal ?? []))), at = `${p.role.slug} ${p.code}`;
      expect(new Set(later).size, at).toBe(later.length); expect(new Set(fed).size, at).toBe(fed.length);
      for (const s of new Set(p.moments.flatMap((m) => m.items.flatMap((i) => i.set ?? [])))) { const say = laterOf(p.code, s); if (say) expect(later, at).toContain(say); }
      const keep = ['keep-adults', 'keep-children'].map((id) => p.moments.flatMap((m) => m.items).find((i) => i.id === id)?.short); if (keep[1]) expect(keep[0], at).not.toBe(keep[1]);
    }
    expect(itemOf('community-health-worker', 'KY', 'peers')!.parts.flatMap((x) => x.say).concat(itemOf('community-health-worker', 'KY', 'peers')!.short).join(' ')).toContain('January 3, 2027');
  });
  it('says what the clinic may charge for copies today, and after July 19, 2027', () => {
    const fee = itemOf('medical-records', 'OH', 'federal-price')!;
    expect(fee.parts.map((x) => x.name)).toEqual(['Until July 19, 2027', 'From July 19, 2027']); for (const x of fee.parts) expect(x.passages[0]!.cite).toContain('164.524(c)(4)');
  });
  it('opens the disease row on a time wherever the answer gives one, and names the plan in Texas', () => {
    const time = /\b(?:immediate(?:ly)?|at once|hours?|days?|weeks?)\b/i;
    for (const c of statesOf('doctor')) { const i = itemOf('doctor', c, 'report-disease'); if (i && time.test(ruleOf(c, 'C4.disease')!.say)) expect(i.short, c).toMatch(time); }
    expect(itemOf('prior-auth', 'TX', 'step-therapy')!.short).toMatch(/^The plan must grant an exception/);
  });
  it('prints every answer about the work on some page, also where the question it belongs to has none', () => {
    const shown: Record<string, string> = {};
    for (const { p, i } of items) shown[p.code] = `${shown[p.code] ?? ''} ${i.short} ${(i.plain ?? []).join(' ')} ${i.parts.flatMap((x) => x.say).join(' ')}`;
    // Texas's line on skipping a drug opens on a full sentence of the page's own in place of the answer's short list.
    const answers = ['money', 'clinic', 'jobs', 'minors'].flatMap((f) => Object.entries((JSON.parse(readFileSync(`src/data/your-role/rules-${f}.json`, 'utf8')) as { states: Record<string, Record<string, { say: string }>> }).states)).flatMap(([c, a]) => Object.entries(a).map(([k, v]) => ({ c, k, say: v.say })));
    expect(answers.length).toBeGreaterThan(3000);
    expect(answers.filter(({ c, k, say }) => `${c} ${k}` !== 'TX B2.step_therapy' && !sentences(say).every((s) => shown[c]?.includes(s))).map(({ c, k }) => `${c} ${k}`)).toEqual([]);
  });
  it('quotes a passage of law once in a row', () => {
    for (const { i, at } of items) { if (!keyOfRow(i.id)) continue; const words = i.parts.flatMap((x) => x.passages.map((l) => l.words)).filter(Boolean); expect(new Set(words).size, at).toBe(words.length); }
  });
  it('opens each answer on a line that answers the question, and loses none of it', () => {
    for (const c of statesOf('billing')) expect(itemOf('billing', c, 'pay-days')!.short, c).toMatch(/\bpa(?:y|id|yment)\b|den(?:y|ied)|adjudicat/i);
    for (const { p, i, at } of items) { const key = keyOfRow(i.id); if (!key) continue; const shown = [i.short, ...i.parts[0]!.say].join(' '); for (const s of sentences(answerIn(p.code, key)!.say)) expect(shown, at).toContain(s); }
  });
  it('groups a state by words its own answer prints', () => {
    for (const [c, x] of Object.entries(pictures.copies)) expect(ruleOf(c, 'C2.copy_time')!.say, c).toContain(`${x.days} ${'work' in x ? 'working' : c === 'AZ' ? 'calendar' : ''}`.trim());
    for (const l of compare('reporting-child-abuse').parts.find((x) => x.label.includes('hours') && !x.label.includes('no hours'))!.lines) expect(ruleOf(l.code, 'C4.child')!.say, l.code).toMatch(/(?:12|24|48) hours/);
    for (const c of pictures.shots['3']) expect(ruleOf(c, 'D1.vaccines')!.say, c).toMatch(/(?:ages?|from|and older|under) ?(?:of )?(?:3|three)|ages 3 to 17|age three/i);
  });
});

describe('what happened', () => {
  it('has a sheet for every kind of insurance', () => {
    for (const h of HAPPENINGS) { const groups = groupsOf(h); expect(groups).toHaveLength(h.slug === 'surprise-bill' ? 6 : 5); expect(new Set(groups.map((g) => g.at)).size).toBe(groups.length); for (const g of groups) expect(g.kinds.length).toBeLessThanOrEqual(8); }
  });
  it('asks about a surprise bill first where the law covers the plan', () => {
    const job = groupsOf(HAPPENINGS.find((h) => h.slug === 'surprise-bill')!)[0]!.kinds;
    for (const id of ['private', 'government', 'federal', 'church']) expect(job.find((k) => k.choice.id === id)!.sheet.steps[0]!.do, id).toBe('Is it a surprise bill?');
    for (const k of job.slice(0, 1)) { expect(k.sheet.clock.figure).toBe('Check the bill first'); expect(k.sheet.steps[1]!.do).toBe('Ask the clinic to check the claim'); expect(k.sheet.clock.say).toContain('180 days to appeal'); }
    for (const id of ['short-term', 'sharing']) expect(job.find((k) => k.choice.id === id)!.sheet.steps[0]!.do, id).not.toBe('Is it a surprise bill?');
  });
  it('sends no one to an answer the page does not have', () => {
    for (const h of HAPPENINGS) for (const g of groupsOf(h)) for (const k of g.kinds) for (const s of [...k.sheet.steps, ...(k.sheet.facts?.lines ?? []), k.sheet.clock]) expect(s.say, `${h.slug} ${k.sheet.id}`).not.toMatch(/“Care I (?:still need|already had|’m getting)/);
  });
  it('helps with a bill when there is no insurance, or the patient is not sure', () => {
    const groups = groupsOf(HAPPENINGS.find((h) => h.slug === 'surprise-bill')!), [none, unsure] = groups.slice(-2).map((g) => g.kinds[0]!.sheet);
    expect(none!.clock.say).toContain('within 120 days'); expect(none!.steps.map((s) => s.do)).toContain('Ask for a lower price');
    expect(unsure!.clock.figure).toBe('Don’t pay yet'); expect(unsure!.steps[0]!.do).toBe('Call the billing office');
    for (const s of [none!, unsure!]) expect(s.calls[0]!.tel).toBe('1-800-985-3059');
    for (const g of groups) for (const k of g.kinds) expect(k.sheet.clock.say, k.sheet.id).not.toMatch(/If Medicare said no[^.]*if Medicare said no|undefined/);
  });
  it('adds the state’s rules to a plan they can reach, and to no other', () => {
    for (const h of HAPPENINGS) for (const g of groupsOf(h)) for (const k of g.kinds) if (/medicare|medicaid|tricare|champva|ihs|va\b/i.test(k.choice.id)) expect(OWN).not.toContain(k.choice.id);
    for (const id of ['federal', 'self-funded', 'short-term', 'sharing']) expect(OWN).not.toContain(id);
    // The stylesheet and the script look for the mark itself, so a plan the rules do not reach must not carry it at all.
    expect(readFileSync('src/pages/patients/what-happened/[what]/index.astro', 'utf8')).toContain("OWN.includes(k.choice.id) ? '' : undefined}");
    for (const h of HAPPENINGS) for (const p of PLACES) {
      const code = p.code.toUpperCase(), r = stateRules(h, code), at = (ask: string): number => r.told.findIndex((t) => t.ask === ask);
      expect(new Set(r.told.map((t) => t.say)).size, `${h.slug} ${code}`).toBe(r.told.length); expect(r.laws.length, `${h.slug} ${code}`).toBeGreaterThan(0);
      for (const t of r.told) expect(t.say, `${h.slug} ${code}`).not.toMatch(/—|undefined/);
      if (at('Ask your plan to look again') >= 0) expect(at('How long you have to appeal') < at('Ask your plan to look again'), code).toBe(NO_DAYS.includes(code));
      if (at('When your doctor leaves the plan') >= 0) expect(at('Keeping a doctor who leaves') < at('When your doctor leaves the plan'), code).toBe(NO_RIGHT.includes(code));
      for (const c of r.told.flatMap((t) => t.tel ?? [])) expect(c.n, code).toMatch(/^(?:1-)?\d{3}-\d{3}-\d{4}$/);
    }
    for (const [code, days] of Object.entries(FEWER)) expect(ruleOf(code, 'P1.internal')!.say, code).toContain(`${days} days`);
  });
  it('sends a reader to the state’s own page, and dials a number in this country', () => {
    const ids = RULE_PARTS.map((p) => p.id);
    expect(compare('outside-review')!.parts.flatMap((p) => p.lines).every((l) => l.href === `/patients/what-happened/state-rules/${l.code.toLowerCase()}/#${ids[0]}`)).toBe(true);
    expect(telHref('651-201-5100')).toBe('tel:+16512015100'); expect(telHref('1-888-466-2219')).toBe('tel:+18884662219');
    for (const h of HAPPENINGS) expect(RULE_PARTS.some((p) => p.steps.includes(h.slug)), h.slug).toBe(true);
  });
  it('names the state in the calls that need it', () => {
    expect(PLACES).toHaveLength(51);
    expect(stateCall('Your state insurance department')).toBe('insurance department');
    expect(stateCall('Medicare')).toBeNull();
  });
});

describe('the pictures', () => {
  it('draws only numbers that stand in the answer on the same page', () => {
    for (const [code, pay] of Object.entries(pictures.pay)) {
      const page = rolePage('billing', code)!, all = page.moments.flatMap((m) => m.items.flatMap((i) => [i.short, ...i.parts.flatMap((p) => [...p.say, ...p.passages.map((q) => q.words)])])).join(' ');
      for (const n of [pay.days, 'then' in pay ? pay.then : null, 'late' in pay ? pay.late.replace('%', '') : null]) if (n !== null && n !== undefined) expect(all, `${code} ${n}`).toContain(String(n));
    }
    for (const code of ['ME', 'SD']) expect(words('nurse-practitioner', code, 'agreement')).toContain(aloneOf('nurse-practitioner', code)!.first.split(' ')[0]);
  });
  it('puts a state in one group of visits', () => {
    const all = Object.values(pictures.day).flat();
    expect(new Set(all).size).toBe(all.length);
    // One visit in all is drawn only where no answer on the page pays for a second kind that day.
    for (const c of pictures.day.medical) expect(itemOf('billing', c, 'same-day')?.parts.flatMap((p) => p.say).join(' ') ?? '', c).not.toMatch(/both a medical visit and|one medical[,\s]|up to (?:two|three|four)/i);
  });
  it('says the rule each 340B link is about', () => {
    for (const code of statesOf('pharmacy')) for (const id of ['delivery', 'payment'] as const) {
      const link = linkOf(code, id);
      if (link.on === 'no') continue;
      expect(link.say, `${code} ${id}`).not.toBe('');
      if (id === 'delivery') expect(link.say, code).not.toMatch(/^(?:Insurers|An insurer|A pharmacy benefit)/);
    }
  });
  it('gives every state a figure for each job it offers', () => {
    for (const p of PLACES) { const code = p.code.toUpperCase(); const f = figuresOf(code); expect(f, code).toHaveLength(rolesIn(code).length); for (const x of f) expect(`${x.big} ${x.say}`, code).not.toMatch(/undefined|null|NaN/); }
  });
  it('names a last day only where the days run from the letter', () => {
    const due = (slug: string, id: string) => dueOf(groupsOf(HAPPENINGS.find((h) => h.slug === slug)!).flatMap((g) => g.kinds).find((k) => k.choice.id === id)!.sheet);
    expect(due('claim-denied', 'private')).toMatchObject({ count: 180, unit: 'day' });
    expect(due('claim-denied', 'church')).toBeNull();
    for (const k of groupsOf(HAPPENINGS.find((h) => h.slug === 'no-equipment') ?? HAPPENINGS[3]!).flatMap((g) => g.kinds)) expect(dueOf(k.sheet), k.sheet.id).toBeNull();
  });

  it('shows a behavioral health answer only where one is settled, and never a silence as an answer', () => {
    const table = behavioral.states as unknown as Record<string, Record<string, { code: string; say: string; who?: string[]; long?: string; laws: { cite: string; href: string }[] }>>;
    const ROWS = [['bh_own', 'own-license'], ['bh_super', 'supervised'], ['bh_hold', 'hold'], ['bh_warn', 'threat'], ['bh_privacy', 'records'], ['bh_next', 'changes']] as const;
    for (const c of statesOf('behavioral-health')) for (const [key, id] of ROWS) expect(Boolean(itemOf('behavioral-health', c, id)), `${c} ${id}`).toBe(Boolean(table[c]?.[key]));
    for (const [c, answers] of Object.entries(table)) for (const [key, a] of Object.entries(answers)) {
      const text = [a.say, a.long ?? '', ...(a.who ?? [])].join(' ');
      expect(text, `${c} ${key}`).not.toMatch(/\bsaved\b|does not settle|have not been read|not known|compared here/i);
      if (key !== 'bh_next') expect(a.laws.length, `${c} ${key}`).toBeGreaterThan(0);
      for (const l of a.laws) { expect(l.cite, `${c} ${key}`).not.toMatch(/^$|\.(?:html?|pdf|txt)\b/); if (l.href) expect(l.href).toMatch(/^https?:\/\/\S+$/); }
      // Minors and consent are a question of their own.
      if (key === 'bh_privacy') expect(JSON.stringify(a), c).not.toMatch(/\bminors?\b|\bparents?\b|1[2-7] or older/i);
      if (key === 'bh_warn') expect(a.code, c).toMatch(/^(?:must act|may disclose|no duty, by court decision)/);
    }
    for (const c of ['SC', 'TX']) expect(itemOf('behavioral-health', c, 'threat')!.short.split('. ').length, c).toBeGreaterThan(1);
    expect(ASKS.some((a) => a.item === 'bh_warn'), 'a blank on a map of the duty to warn would read as no duty').toBe(false);
  });

  it('puts a court ruling that widens a duty to warn beside the statute, and prints it once', () => {
    expect(itemOf('behavioral-health', 'MD', 'threat')!.short).toContain('2026 appeals ruling, under state Supreme Court review');
    expect(itemOf('behavioral-health', 'DE', 'threat')!.short).toContain('Statute now limits liability');
    expect(itemOf('behavioral-health', 'NY', 'threat')!.short).toContain('limited duty to protect');
    for (const [c, name] of [['AL', 'Morton'], ['CA', 'Tarasoff'], ['DE', 'Naidu'], ['MO', 'Bradley'], ['NE', 'Munstermann'], ['WI', 'Schuster']] as const) expect(itemOf('behavioral-health', c, 'threat')!.parts.flatMap((p) => p.passages)[0], c).toMatchObject({ cite: expect.stringContaining(name), href: expect.stringMatching(/^https:/) });
    // An answer that changed late still carries the words of the law it changed on.
    for (const [c, id, cite] of [['AL', 'hold', '45-3-172'], ['LA', 'own-license', '37:1360.52(7)'], ['MS', 'hold', '41-21-139(5)'], ['WY', 'records', 'Rule 5.6'], ['MD', 'threat', 'Supreme Court of Maryland']] as const) expect(itemOf('behavioral-health', c, id)!.parts.flatMap((p) => p.passages).map((p) => p.cite).join(' | '), `${c} ${id}`).toContain(cite);
    for (const p of pages) for (const i of p.moments.flatMap((m) => m.items)) if (i.id === 'threat') for (const s of i.parts[0]?.say ?? []) expect(i.short, `${p.role.slug} ${p.code} ${i.id}`).not.toContain(s);
  });
  it('links a law only where the address opens it, never a zip file or a front page', () => {
    for (const p of pages) for (const i of p.moments.flatMap((m) => m.items)) for (const q of i.parts.flatMap((part) => part.passages)) expect(q.href, `${p.role.slug} ${p.code} ${i.id}`).not.toMatch(/\.zip$|advance\.lexis\.com|^https?:\/\/[^/]+\/?$/);
  });
  it('never lets a first line stand without the "But" that changes it', () => {
    for (const p of pages) for (const i of p.moments.flatMap((m) => m.items)) for (const s of i.parts[0]?.say.slice(0, 1) ?? []) if (/^(?:But|Yet) /.test(s)) expect(i.short, `${p.role.slug} ${p.code} ${i.id}`).toBe('');
    expect(itemOf('doctor', 'HI', 'database')!.short).toContain('before prescribing a controlled substance to a Medicaid member');
    for (const c of ['KS', 'MO', 'NE', 'OR', 'SD']) expect(itemOf('doctor', c, 'database')!.short, c).toMatch(/Medicaid/);
  });
  it('never opens a nurse practitioner’s or physician assistant’s telehealth row on a rule for doctors alone', () => {
    for (const [r, own] of [['nurse-practitioner', /nurse|\bA?PRNs?\b|\bNPs?\b|practitioner|clinician|prescriber/i], ['physician-assistant', /physician (?:assistant|associate)|\bPAs?\b|practitioner|clinician|prescriber/i]] as const) for (const c of statesOf(r)) for (const id of ['exam', 'out-of-state']) { const s = itemOf(r, c, id)?.short ?? ''; if (/^(?:For |An? )?(?:physicians?|doctors?)\b/i.test(s)) expect(s, `${r} ${c} ${id}`).toMatch(own); }
    expect(itemOf('nurse-practitioner', 'ND', 'exam')!.short).toMatch(/^Nurse practitioners: nursing board guidance requires an actual exam/);
    expect(itemOf('physician-assistant', 'TX', 'out-of-state')).toBeUndefined();
    // A multistate nursing license covers RNs and LPNs, not nurse practitioners.
    for (const c of ['MN', 'OK', 'TX']) expect(itemOf('nurse-practitioner', c, 'out-of-state'), c).toBeUndefined();
    for (const r of ['nurse-practitioner', 'physician-assistant']) expect(itemOf(r, 'OH', 'out-of-state')!.short, r).toMatch(/^An Ohio license is needed/);
    expect(itemOf('physician-assistant', 'VT', 'out-of-state')!.short).toMatch(/^MDs and PAs go through the Board of Medical Practice/);
  });
  it('gives a doctor the doctor’s line, not one written for someone else', () => {
    for (const c of statesOf('doctor')) for (const id of ['first-opioid', 'database', 'training', 'registration', 'buprenorphine']) expect(itemOf('doctor', c, id)?.short ?? '', `${c} ${id}`).not.toMatch(/^(?:An? )?(?:NPs?|PAs?|ARNPs?|APRNs?|Nurse practitioners?|Dentists?)\b/);
    expect(itemOf('doctor', 'WA', 'database')!.short).toMatch(/^Physicians and PAs check/);
    expect(itemOf('doctor', 'SC', 'training')).toBeUndefined();
    for (const c of statesOf('doctor')) for (const s of signsOf(c)) { expect(itemOf('doctor', c, s.at), `${c} ${s.at}`).toBeDefined(); if (/^No .*limit/.test(s.big)) expect(answerOf(c, 'pa_number')!.code, c).toMatch(/^no (?:overall )?limit/); }
    for (const p of pages) expect(JSON.stringify(p.moments.filter((m) => m.id !== 'young')), `${p.role.slug} ${p.code}`).not.toMatch(/may consent to (?:drug|outpatient)/);
  });
});
