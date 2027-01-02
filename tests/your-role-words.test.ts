import { describe, expect, it, vi } from 'vitest';
import pictures from '../src/data/your-role/pictures.json';
import { reportingLaws } from '../src/lib/reporting-laws';
import { STATES } from '../src/lib/state-map';
import { formatDay, usDays } from '../src/lib/us-days';
import { ROLES, inPoints, lowerFirst, notOurs, rolePage, sectionUrl, statesOf, type Item } from '../src/lib/your-role';
import { answerOf, PLACED } from '../src/lib/your-role-clinical';
import { MAPS } from '../src/lib/your-role-map';
import { centersOf, inFull } from '../src/lib/your-role-numbers';
import { figuresOf, payOf } from '../src/lib/your-role-pictures';
import { plansOf } from '../src/lib/your-role-plans';
import { ASKS, compare } from '../src/lib/your-role-questions';
import { leaving } from '../src/lib/your-role-work';
import { ruleOf } from '../src/lib/your-role-rules';
import { shapeOf, sitesOf } from '../src/lib/your-role-shape';
import { statusOf } from '../src/lib/hc-work-rule';
import { HAPPENINGS, PLACES } from '../src/lib/patient-happened';
import { fewerOn } from '../src/lib/patient-state-rules';

// These tests read every row of every job in every state.
vi.setConfig({ testTimeout: 120_000 });

const CODES = STATES.map((s) => s.code);
const items = (role: string, code: string): Item[] => rolePage(role, code)?.moments.flatMap((m) => m.items) ?? [];
const every = (see: (i: Item, role: string, code: string) => void): void => { for (const r of ROLES) for (const c of statesOf(r.slug)) for (const i of items(r.slug, c)) see(i, r.slug, c); };
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';

describe('a figure in a chart by plan', () => {
  // What a plain number of days may be the answer to, by the question printed over it.
  const ANSWERS: Record<string, RegExp> = {
    refused: /\bappeal|look again|another look/, unpaid: /\bappeal|look again|ask for a review/, ending: /\bappeal|keep the care going/,
    waiting: /^(?:from|to answer|after it gets|at most|usually|for the (?:plan|PACE team) to (?:answer|decide))/, rules: /\b(?:copy|handbook|Summary|documents)\b/,
    'no-one': /\b(?:answer|visit needed|schedule or arrange)/, leaving: /^at most/, switching: /^(?:at least|is the longest)/,
  };
  const NOT = /^(?:is how long an approval|of warning|to report|to return|to buy)/;
  it('answers the question printed above it', () => {
    for (const role of ['prior-auth', 'referrals', 'billing']) for (const s of plansOf(role)) for (const r of s.rows) {
      if (!/\d/.test(r.figure)) continue;
      const first = r.say.split(/(?<=[.])\s/)[0]!;
      if (r.days !== null) expect(first, `${s.id} ${r.id}: ${r.figure}`).toMatch(ANSWERS[s.id]!);
      expect(first, `${s.id} ${r.id}`).not.toMatch(NOT);
    }
  });
});

describe('a short label', () => {
  it('names the limit that stands in the state’s own answer', () => {
    const say = (code: string, slug: string): string => { const f = figuresOf(code).find((x) => x.slug === slug); return f ? `${f.big} ${f.say}` : ''; };
    for (const [code, slug, limit] of [
      ['NV', 'nurse-practitioner', /Schedule II/], ['CO', 'nurse-practitioner', /three years of clinical work/], ['FL', 'nurse-practitioner', /primary care only/], ['NJ', 'nurse-practitioner', /primary or behavioral/], ['CA', 'nurse-practitioner', /listed settings/],
      ['WI', 'nurse-practitioner', /as a nurse and 3,840/], ['VT', 'nurse-practitioner', /2,400 hours/], ['UT', 'nurse-practitioner', /psychiatric/], ['MA', 'nurse-practitioner', /prescribe and order tests/], ['ME', 'nurse-practitioner', /not practiced/],
      ['NH', 'physician-assistant', /only where no New Hampshire physician is in the group, practice or health system/], ['DE', 'physician-assistant', /6,000 clinical hours/], ['HI', 'medical-assistant', /informal opinions/], ['IL', 'physician-assistant', /except with/], ['NC', 'physician-assistant', /unless/],
      ['CT', 'medical-assistant', /other than vaccines/], ['MA', 'medical-assistant', /other than vaccines/], ['MI', 'behavioral-health', /each examination/], ['DE', 'medical-records', /complete/], ['AZ', 'medical-records', /10 or 15 business days/],
      ['KY', 'pharmacy', /Medicaid managed care only/], ['OK', 'pharmacy', /court has blocked/], ['WV', 'pharmacy', /court has blocked/], ['ND', 'pharmacy', /court ruled against/], ['SD', 'finance', /alternative rate moves on July 1/],
    ] as const) expect(say(code, slug), `${code} ${slug}`).toMatch(limit);
    for (const c of CODES) for (const f of figuresOf(c)) {
      if (f.slug === 'doctor' && /\d/.test(f.big)) expect(f.say, c).toMatch(/with exceptions|Elsewhere the law sets no number/);
      if (f.slug === 'behavioral-health' && /\d/.test(f.big)) expect(f.say, c).toMatch(/can extend it|confirms it within 48 hours|examines within 72 hours/);
      if (f.slug === 'pharmacy' && /^(?:Both|Delivery|Payment)$/.test(f.big)) expect(f.say, c).toMatch(/with limits|only/);
      if (f.slug === 'leadership' && /\d/.test(f.big)) expect(f.say, c).toMatch(/that names? 340B/);
    }
  });
  it('says what a law says, and nothing of how it was read', () => {
    const READING = /read whole|read in full|search pages|provision found|no number in any|no occurrence of the term|searched|saved as|whole text|whole of|no number named|no such course named|automated reading|opened for this check|so we read|we cannot tell/i;
    const clean = (text: string | undefined, where: string): void => { if (text) expect(text, where).not.toMatch(READING); };
    every((i, role, code) => {
      const at = `${role} ${code} ${i.id}`;
      for (const t of [i.ask, i.short, i.work, ...(i.plain ?? [])]) clean(t, at);
      for (const p of i.parts) { clean(p.name, at); clean(p.read?.label, at); for (const s of p.say) clean(s, at); for (const q of p.passages) { clean(q.cite, at); clean(q.dated, at); } }
    });
    for (const c of CODES) for (const f of figuresOf(c)) clean(`${f.big} ${f.say}`, `${c} ${f.slug}`);
    for (const a of ASKS) for (const p of compare(a.slug).parts) for (const l of p.lines) clean(`${p.label} ${l.say}`, `${a.slug} ${l.code}`);
    // The data itself, for the rows that reach the patient pages by another way. A law's own words may hold any of these.
    const walk = (x: unknown, key: string, where: string): void => { if (typeof x === 'string') { if (key !== 'words' && key !== 'href') clean(x, where); if (key === 'words') expect(x, where).not.toMatch(/no occurrence of|(?:was|were) (?:not )?found in (?:the )?(?:title|chapter|file|text)/i); } else if (Array.isArray(x)) x.forEach((v) => walk(v, key, where)); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k, `${where} ${k}`); };
    for (const [file, mod] of Object.entries(import.meta.glob('../src/data/your-role/{state-answers,behavioral,rules-*,pictures,plain-words}.json', { eager: true, import: 'default' }))) walk(mod, '', file);
  });
  it('caps a doctor’s physician assistants only where the cap reaches', () => {
    for (const [code, words] of Object.entries(pictures.paCap as Record<string, unknown>)) expect(answerOf(code, 'pa_number'), `${code} ${JSON.stringify(words)}`).toBeTruthy();
    expect(JSON.stringify((pictures.paCap as Record<string, unknown>)['GA'])).toMatch(/health center/);
    expect(JSON.stringify((pictures.paCap as Record<string, unknown>)['TX'])).toMatch(/health center/);
  });
  it('has no default that stands in for a missing answer', () => {
    const pay = compare('insurer-days-to-pay');
    for (const part of pay.parts) for (const l of part.lines) if (/^(?:Under 30|30 days)/.test(part.label) && !pictures.payOther['working days'].includes(l.code)) expect(payOf(l.code)?.days, `${l.code} in "${part.label}"`).toBeTypeOf('number');
    expect(payOf('MO'), 'Missouri’s answer gives no number of days').toBeUndefined();
    // Each state sits in the one group its own code puts it in, and every group is asked for by name.
    for (const a of ASKS) expect(compare(a.slug).parts.length, a.slug).toBeGreaterThan(1);
    for (const r of ROLES) for (const c of CODES) { const at = MAPS[r.slug]!.at(c); expect(at.say, `${r.slug} ${c}`).not.toMatch(/NaN|undefined|null/); }
  });
});

describe('a question asked of every state', () => {
  const inPart = (slug: string, label: string): string[] => compare(slug).parts.find((p) => p.label === label)?.lines.map((l) => l.code) ?? [];
  it('sorts a state by what its answer says', () => {
    for (const c of inPart('reporting-child-abuse', 'Right away')) expect(ruleOf(c, 'C4.child')!.say, c).toMatch(/immediate|at once|right away|forthwith|as soon as/i);
    for (const c of inPart('reporting-child-abuse', 'Promptly')) expect(ruleOf(c, 'C4.child')!.say, c).toMatch(/promptly/);
    for (const c of inPart('controlled-drug-training', 'Yes')) expect(answerOf(c, 'training')!.say, c).toMatch(/\d|hour|course/);
    expect(inPart('controlled-drug-training', 'For some prescribers').sort()).toEqual(['CO', 'KS', 'MO', 'MS', 'OH', 'SC']);
    for (const c of inPart('insurer-days-to-pay', '30 days')) expect(ruleOf(c, 'B1.pay')!.say, c).toMatch(/\b30\b|thirty/i);
    expect(inPart('insurer-days-to-pay', '30 days')).not.toContain('AZ');
  });
  it('puts a state where its whole answer puts it, on the page and on the map', () => {
    for (const [slug, put] of Object.entries(PLACED)) for (const [c, label] of Object.entries(put)) expect(inPart(slug, label), `${slug} ${c}`).toContain(c);
    for (const c of inPart('phone-visits', 'No, with exceptions')) expect(answerOf(c, 'audio_only')!.say, c).toMatch(/not count (?:a )?phone|does not name phone visits/);
    for (const c of inPart('phone-visits', 'The law does not say')) expect(answerOf(c, 'audio_only')!.say, c).not.toMatch(/must cover audio-only|does not count/);
    for (const c of inPart('first-opioid', '7 days')) expect(answerOf(c, 'first_opioid')!.say, c).not.toMatch(/Elsewhere, the lowest/);
    for (const [label, tone] of [['Yes', 3], ['Yes, with limits', 2], ['No', 1]] as const) for (const c of inPart('same-pay-for-telehealth', label)) expect(MAPS.telehealth!.at(c).tone, c).toBe(tone);
    for (const job of ['nurse-practitioner', 'physician-assistant']) for (const [label, tone] of [['No', 3], ['For a time, or for some drugs', 2], ['Yes', 1]] as const) for (const c of inPart(`${job}-agreement`, label)) expect(MAPS[job]!.at(c).tone, `${job} ${c}`).toBe(tone);
  });
});

describe('a 340B report', () => {
  const names = (who: string): boolean => /every 340B covered entity|federally qualified|health centers? start/i.test(who);
  it('is asked of a health center only where the law reaches one', () => {
    for (const code of new Set(reportingLaws().map((l) => l.state))) {
      const first = items('yearly-report', code).find((i) => i.id === 'reporting')!, reaches = reportingLaws().some((l) => l.state === code && names(l.who));
      expect(first.short.startsWith('Yes') || !/^No/.test(first.short), code).toBe(reaches);
      if (notOurs(code)) for (const r of ['pharmacy', 'yearly-report', 'leadership']) expect(rolePage(r, code)?.dates.some((d) => /340B report/.test(d.say)) ?? false, `${code} ${r}`).toBe(false);
    }
  });
  it('is due before the day where the law says before', () => {
    const line = rolePage('pharmacy', 'ID')!.dates.find((d) => /340B report/.test(d.say))!;
    expect(line.before).toBe(true);
  });
});

describe('the words of a role page', () => {
  it('writes a date one way', () => {
    expect(usDays('From 1 January 2027, or 21 December 2026 for 8 states')).toBe('From January 1, 2027, or December 21, 2026 for 8 states');
    expect(formatDay('2027-06-30')).toBe('June 30, 2027');
    expect(['Pause to 30 June 2027', 'The pause ends 30 June 2027 in most places.', 'Due 1 May 2027.'].map(usDays)).toEqual(['Pause to June 30, 2027', 'The pause ends June 30, 2027, in most places.', 'Due May 1, 2027.']);
    for (const j of ROLES) for (const s of STATES) for (const i of rolePage(j.slug, s.code)?.moments.flatMap((m) => m.items) ?? []) for (const t of [i.ask, i.short, ...(i.plain ?? []), ...i.parts.flatMap((p) => p.say)]) expect(t, `${j.slug} ${s.code} ${i.id}`).not.toMatch(/,\s*$|,[,.;]/);
    const wrong = new RegExp(`\\b\\d{1,2} (?:${MONTHS})\\b`);
    every((i, r, c) => { for (const s of [i.ask, i.short, ...(i.plain ?? []), ...i.parts.flatMap((p) => [p.name ?? '', ...p.say])]) expect(s, `${r} ${c} ${i.id}`).not.toMatch(wrong); });
    for (const c of CODES) for (const f of figuresOf(c)) expect(`${f.big} ${f.say}`, c).not.toMatch(wrong);
  });
  it('keeps names as they are written, and the District of Columbia its "the"', () => {
    for (const r of ROLES) expect(lowerFirst(r.hint), r.slug).not.toMatch(/\b(?:medicaid|medicare|hrsa|dea|rn|lpn|340b)\b/);
    for (const p of PLACES) if (p.code === 'dc') expect([p.the, p.head]).toEqual(['the District of Columbia', 'The District of Columbia']);
    every((i, r, c) => { if (c === 'DC') for (const p of i.parts) for (const s of p.say) expect(s, `${r} ${i.id}`).not.toMatch(/\b(?:in|of) District of Columbia/); });
  });
  it('counts one line as one line', () => { for (const r of leaving()) { expect(r.what, r.table).toMatch(/[.]$/); expect(r.lines).toBeGreaterThan(0); } });
  it('cuts no citation in two', () => {
    every((i, r, c) => { for (const p of i.parts) for (const s of p.say) for (const piece of inPoints(s).slice(1)) expect(piece, `${r} ${c} ${i.id}`).not.toMatch(/^(?:Code|Laws|Stat|Occ|Ann|Admin|Comp|Rev)\b\.?(?= (?:§|Ann|Code|\d|tit|ch))/); });
  });
  it('names the document on every link', () => {
    every((i, r, c) => { for (const p of i.parts) for (const q of p.passages) expect(q.cite, `${r} ${c} ${i.id}`).not.toMatch(/^(?:§|ss?[.] ?\d|c[.] ?\d|[Ss]ec(?:tions?|s?[.]) |Ch[.] ?\d|[HWB]&[SIP] |r[.] ?\d|R ?\d|\d{3}—|(?!.*NMAC)[\d.,:-]+[A-Z]?(?:$|[(;]| to ))/); });
  });
  it('opens the section it cites', () => {
    expect(sectionUrl('https://codes.ohio.gov/ohio-revised-code/section-3902.71', 'R.C. 3901.16')).toBe('https://codes.ohio.gov/ohio-revised-code/section-3901.16');
    expect(sectionUrl('https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=WIC&sectionNum=14124.48.', 'section 14124.45(e)(1)')).toMatch(/sectionNum=14124\.45\.$/);
    expect(sectionUrl('https://example.gov/act.pdf', 'section 20')).toBe('https://example.gov/act.pdf');
  });
  it('speaks of the work rule as coming only where it reaches', () => {
    for (const role of ['enrollment', 'finance', 'leadership']) for (const c of statesOf(role)) {
      const i = items(role, c).find((x) => x.id === 'work-rule');
      if (i && ['not_required', 'outside', 'waiver'].includes(statusOf(c).group)) expect(i.work ?? '', `${role} ${c}`).not.toMatch(/which papers|become uninsured|count of the adults/);
    }
  });
  it('names an office once where two laws name it', () => {
    for (const c of statesOf('pharmacy')) { const short = items('pharmacy', c).find((i) => i.id === 'who-acts')?.short ?? ''; for (const office of ['Attorney General', 'Insurance Commissioner', 'Board of Pharmacy', 'district attorney']) expect(short.split(office).length, `${c} ${office}: ${short}`).toBeLessThan(3); }
  });
  it('writes a town’s name in full', () => {
    expect(inFull('Defuniak Spgs')).toBe('DeFuniak Springs');
    for (const c of CODES) for (const x of centersOf(c)) expect(`${x.n}, ${x.c}`, c).not.toMatch(/\b(?:Spgs|Cty|Flds|Ctr|Blfs|Sq|Hbr|Twp|Bch|Jct|Cpe|Hts|Gly|Sta)\b|, (?:[NSEW]|Ft|Mt|Gt|Sn) /);
  }, 180_000);
});

describe('a patient’s page', () => {
  const slug = (s: string) => HAPPENINGS.find((h) => h.slug === s)!;
  it('warns of fewer days only where the state’s law reaches that letter', () => {
    expect(fewerOn(slug('care-refused'))).toContain('TX');
    expect(fewerOn(slug('claim-denied'))).not.toContain('TX');
  });
});

describe('a state’s own figure', () => {
  const ringsOf = (d: string): [number, number][][] => d.split('M').slice(1).map((r) => { const n = (r.match(/-?\d+/g) ?? []).map(Number); let [x, y] = [n[0]!, n[1]!]; const out: [number, number][] = [[x, y]]; for (let i = 2; i + 1 < n.length; i += 2) { x += n[i]!; y += n[i + 1]!; out.push([x, y]); } return out; });
  const inside = (rings: [number, number][][], x: number, y: number): boolean => rings.reduce((hit, r) => { let h = hit; for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) { const [a, b] = r[i]!, [c, d] = r[j]!; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) h = !h; } return h; }, false);
  const near = (rings: [number, number][][], x: number, y: number): number => Math.min(...rings.flatMap((r) => r.map(([a, b], i) => { const [c, d] = r[(i + 1) % r.length]!, [u, v] = [c - a, d - b], t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - t * u, y - b - t * v); })));
  it('is drawn for every state, with every clinic on it or at its shore', () => {
    for (const s of STATES) {
      const f = shapeOf(s.code), rings = ringsOf(f.land), dots = [...f.dots.matchAll(/M(-?\d+) (-?\d+)h0/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      expect(f.land.length, s.code).toBeGreaterThan(40);
      expect([dots.length, dots.length <= sitesOf(s.code).length], s.code).toEqual([f.count, true]);
      for (const [x, y] of dots) if (!inside(rings, x, y)) expect(near(rings, x, y), `${s.code} ${x} ${y}`).toBeLessThan(25);
    }
  });
});
