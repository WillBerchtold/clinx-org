/** Answers for the desks whose work runs on federal rules and dates: the sliding fee, who keeps Medicaid, money to apply for, the yearly report, and where clinicians are short. */
import { getState } from './hc-areas';
import { fundingFile, ahead, countText, getFunding, moneyText, opportunityPath, type Opportunity } from './hc-funding';
import { REPORT_CHANGES_PATH, DOCUMENTS, newLines, notIn2026 } from './hc-report-changes';
import { formatDay } from './us-days';
import { WORK_RULE_PATH, bites, dateSentence, isBroad, monthsFinding, ownPage, ruleStatus, signedStatementSentence, sourceOf, statusOf } from './hc-work-rule';
import { NEWEST } from './poverty-guidelines';
import { guideline, type Place } from '../scripts/sliding-fee/engine';
import type { Item, Passage } from './your-role';
import { STATES } from './state-map';

const usd = (n: number | bigint): string => `$${n.toLocaleString('en-US')}`;
const nameOf = (code: string): string => (code === 'DC' ? 'the District of Columbia' : STATES.find((s) => s.code === code)!.name);

// ---------- The sliding fee ----------
/** Alaska and Hawaii have lines of their own. */
export const placeOf = (code: string): Place => (code === 'AK' ? 'alaska' : code === 'HI' ? 'hawaii' : 'states');
export const lineFor = (code: string, people: number): number => Number(guideline(NEWEST, placeOf(code), people) / 100n);
export const FEE_YEAR = NEWEST.year;
const MANUAL = 'https://bphc.hrsa.gov/sites/default/files/bphc/hc-compliance-manual.pdf';
const manual = (pages: string) => ({ href: MANUAL, label: `HRSA’s Compliance Manual, ${pages}` });
export const sliding = (code: string): Item => ({
  id: 'sliding-fee', ask: 'Who gets the sliding fee?',
  short: `Anyone with an income up to ${usd(lineFor(code, 1) * 2)} a year, or ${usd(lineFor(code, 4) * 2)} for a family of four`,
  work: 'Ask every patient, not only those with no insurance.',
  parts: [{ say: [`That is twice the ${FEE_YEAR} poverty guideline. Up to ${usd(lineFor(code, 1))} for one person, the patient gets the full discount or pays a small set fee.`, 'Between the two, your center needs at least three classes, with a discount that changes with income.'], passages: [], read: manual('pages 32 to 36') }],
  more: { href: '/tools/sliding-fee/', label: 'Turn pay stubs into a discount class' },
});
export const slidingInsured = (): Item => ({
  id: 'sliding-insured', ask: 'Does a patient with insurance get it too?',
  short: 'Yes. If their income fits, a copay can come down to what their class pays',
  work: 'When a copay is the problem, check income before you set up a payment plan.',
  parts: [{ say: ['The patient pays no more out of pocket than others in their class, where the law and the plan’s contract allow. In the manual’s example, they pay $40 and not the $60 copay.'], passages: [], read: manual('page 35') }],
});
export const slidingProof = (): Item => ({
  id: 'sliding-proof', ask: 'What decides the class?',
  short: 'Income and family size, and nothing else',
  work: 'Your center sets what counts as proof and how often you ask again. Keep that page at the desk.',
  parts: [{ say: ['Insurance, address and immigration papers are not part of it. Your center chooses how to document income, and whether to take the patient’s own statement.'], passages: [], read: manual('pages 33 to 36') }],
});

// ---------- The work rule, for whoever helps people keep Medicaid ----------
const applies = (code: string): boolean => isBroad(statusOf(code).group);
const cfr = (): { href: string; label: string } => { const s = sourceOf('cfr'); return { href: s.url, label: s.label }; };
export const mustShow = (code: string): Item | null => (!applies(code) ? null : {
  id: 'must-show', ask: 'What does a patient have to show?',
  short: `${ruleStatus().hours} hours in the month, or ${usd(ruleStatus().income_usd)} in income, or half-time school`,
  work: 'Help people save pay stubs and class schedules now, before the letter comes.',
  parts: [{ say: [`Any one of these is enough. The ${ruleStatus().hours} hours can mix work, community service and a work program.`, 'Seasonal workers can average their income over six months.'], passages: [], read: cfr() }],
  more: { href: `${WORK_RULE_PATH}${code.toLowerCase()}/#who`, label: 'All the ways to meet it' },
});
export const leftOut = (code: string): Item | null => (!applies(code) ? null : {
  id: 'left-out', ask: 'Who does not have to?',
  short: 'Parents of a child 13 or younger, people who are pregnant or medically frail, and more',
  work: 'If the state cannot tell, it sends a letter. Tell these patients to answer it too.',
  parts: [{ say: ['Family caregivers of a child 13 or younger, or of a person with a disability.', 'People who are pregnant, or have Medicaid after a birth.', 'People who are medically frail: blindness, disability, a substance use disorder, a disabling mental disorder, or a serious or complex condition.', 'American Indians and Alaska Natives, and others who can use the Indian Health Service.', 'Veterans with a disability rated as total, and people under 26 who were in foster care at 18.'], passages: [], read: cfr() }],
  more: { href: `${WORK_RULE_PATH}${code.toLowerCase()}/#who`, label: 'The whole list' },
});
export function whichMonths(code: string): Item | null {
  const s = statusOf(code), found = monthsFinding(s), page = ownPage(s);
  if (!applies(code) || !found) return null;
  return { id: 'which-months', ask: 'Which months does the state look at?', short: `${found.figure} the person applies`, parts: [{ say: [found.say.replace(/^(?:is|are) what the state checks when someone applies/, `The state checks ${/^are/.test(found.say) ? 'these months' : 'that month'} when someone applies`)], passages: [], ...(page ? { read: { href: page.url, label: page.label } } : {}) }] };
}
export function firstLoss(code: string): Item | null {
  const s = statusOf(code);
  if (!applies(code)) return null;
  const signed = signedStatementSentence(s);
  return { id: 'first-loss', ask: 'When could someone first lose Medicaid over it?', short: bites(s), work: 'Work back from this date when you plan outreach.', parts: [{ say: [`${bites(s)} ${dateSentence(s)}`, ...(signed ? [signed] : [])], passages: [], read: { href: sourceOf('letter').url, label: sourceOf('letter').label } }] };
}

// ---------- Money to apply for ----------
/** Federal money a clinic itself could apply for, and what it is for in plain words. HRSA's file holds the dates and the sums. */
const FOR: Record<string, { what: string; who: string; rural?: true }> = {
  363421: { what: 'The base health center grant, for service areas now up for renewal', who: 'Health centers and other nonprofit or public clinics in the areas listed' },
  363777: { what: 'The base health center grant, for the second group of service areas', who: 'Health centers and other nonprofit or public clinics in the areas listed' },
  363533: { what: 'A project that helps children get preventive care', who: 'Community groups and public or nonprofit clinics' },
  363415: { what: 'HIV care for women, infants, children and youth', who: 'Clinics with a Ryan White Part D grant, and new ones offering that care' },
  363392: { what: 'Help other health centers in a region offer better nutrition services', who: 'Nonprofits, public bodies and tribes' },
  363166: { what: 'Build up a clinic’s HIV care', who: 'Community clinics and public bodies' },
  363580: { what: 'Build a network of rural care providers', who: 'Public or private groups, health centers among them', rural: true },
  363508: { what: 'Start a residency program in a rural place', who: 'Public or private groups based in the United States', rural: true },
  363581: { what: 'Plan a network of rural care providers', who: 'Public or private groups with experience serving rural people', rural: true },
  363582: { what: 'Keep maternity care going in rural places', who: 'Networks of public or private groups', rural: true },
  363686: { what: 'Answer overdoses in rural places', who: 'Public or private groups serving rural counties', rural: true },
  363277: { what: 'Nutrition care by telehealth', who: 'Public or private telehealth networks' },
  363687: { what: 'Help rural families affected by substance use', who: 'Public or private groups based in the United States', rural: true },
  363601: { what: 'A network for rural addiction and mental health care', who: 'Public or private groups serving rural counties', rural: true },
};
export interface Fund { id: string; day: string; expected: boolean; title: string; what: string; who: string; rural: boolean; total: string; awards: string; most: string; href: string }
let funds: Fund[] | undefined;
export function fundsAhead(): Fund[] {
  if (funds) return funds;
  const data = getFunding();
  return (funds = ahead(data).filter((e) => e.kind === 'application due' && FOR[e.sourceId]).map((e) => {
    const o = data.opportunities.find((x) => x.id === e.sourceId) as Opportunity, f = FOR[e.sourceId]!;
    return { id: o.id, day: e.day, expected: e.estimated, title: o.title.replace(/^Fiscal Year (?:\(FY\) )?2027 /, '').replace(/ \((?:RWHAP|SAC|HTPCP)\)/, '').replace('HIV/AIDS Program ', ''), what: f.what, who: f.who, rural: f.rural === true, total: moneyText(o.estimatedFunding), awards: countText(o.numberOfAwards), most: moneyText(o.awardCeiling), href: opportunityPath(o.id) };
  }));
}
export const fundItems = (rural: boolean): ((code: string) => Item | null)[] => fundsAhead().filter((f) => f.rural === rural).map((f) => () => ({
  id: `fund-${f.id}`, ask: f.what, short: `${f.expected ? 'Expected to be due' : 'Due'} ${formatDay(f.day)}`,
  parts: [{ name: f.title, say: [`Who can apply: ${f.who.charAt(0).toLowerCase()}${f.who.slice(1)}.`, [/^\$/.test(f.total) ? `About ${f.total} in all` : '', /^\d/.test(f.awards) ? `${f.awards} awards` : '', /^\$/.test(f.most) ? `up to ${f.most} each` : ''].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()).replace(/$/, '.')], passages: [] }],
  more: { href: f.href, label: 'Dates, sums and the full notice' },
}));
export const fundingDay = (): string => formatDay((JSON.parse(fundingFile('index.json')) as { snapshot_day?: string }).snapshot_day ?? getFunding().day);

// ---------- The yearly report ----------
/** Two of the groups, said so that each stands alone. */
const GONE: Record<string, (n: string) => string> = {
  'Table 6A': (n) => `${n} diagnosis and service lines, among them mammograms, Pap tests, sealants, oral surgery and two COVID-19 tests.`,
  'Table 8A': () => 'Each kind of enabling service, now folded into line 11. Also gone: other direct medical costs, quality improvement and donations.',
};
const NUMBER: Record<number, string> = { 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen' };
export const leaving = (): { what: string; table: string; lines: number }[] => notIn2026().map((d) => ({ what: GONE[d.table]?.(NUMBER[d.lines.length] ?? String(d.lines.length)) ?? d.what.replace(/\.?$/, '.'), table: d.table, lines: d.lines.length }));
const doc = (id: 'manual' | 'manual2024'): { href: string; label: string } => ({ href: DOCUMENTS[id].href, label: DOCUMENTS[id].title });
export const reportLeaving = (): Item => {
  const rows = leaving(), lines = rows.reduce((n, r) => n + r.lines, 0);
  return { id: 'leaving', ask: 'What can you stop collecting for 2026?', short: `${lines} lines of the 2025 report are not in the 2026 form`, work: 'Turn off the reports and prompts that only fed these lines, unless a grant or a payer still wants them.', parts: rows.map((r) => ({ name: r.table === 'ODE' ? 'Other data elements' : r.table, say: [r.what], passages: [] })), more: { href: REPORT_CHANGES_PATH, label: 'Every line that changed since 2021' } };
};
export const reportNew = (): Item => {
  const fresh = newLines().filter((n) => n.year >= 2024);
  return { id: 'new-lines', ask: 'What is new in the report?', short: `New in ${[...new Set(fresh.map((n) => n.year))].sort().join(' and ')}: medicines to quit tobacco and for opioid use disorder, dementia screening, and more`, work: 'Check how your system will count each of these. Test the count for each new line early.', parts: [...fresh].reverse().map((n) => ({ name: `${n.year}, ${n.table === 'ODE' ? 'Other data elements' : n.table}`, say: [n.what.replace(/\.?$/, '.')], passages: [] })), more: { href: REPORT_CHANGES_PATH, label: 'What changed, line by line' } };
};
export const reportDue = (): Item => ({ id: 'report-due', ask: 'When is the HRSA report due?', short: 'February 15', work: 'Close the year’s charts in January, so the counts stop moving.', parts: [{ say: ['HRSA’s manual for the 2025 report set 15 February 2026, and the one for 2024 set 15 February 2025.'], passages: [], read: doc('manual') }] });

// ---------- Where clinicians are short ----------
export const FIELDS = [['hpsa-pc', 'Primary care', 25], ['hpsa-mh', 'Mental health', 25], ['hpsa-dh', 'Dental', 26]] as const;
export const shortageOf = (code: string): { name: string; n: number }[] => { const d = getState(code).counts.designations; return FIELDS.map(([id, name]) => ({ name, n: d[id].Designated.designations })); };
export function shortage(code: string): Item {
  const [pc, mh, dh] = shortageOf(code).map((x) => x.n.toLocaleString('en-US'));
  return { id: 'shortage', ask: 'Where are clinicians short in this state?', short: `${pc} shortage designations for primary care, ${mh} for mental health, ${dh} for dental`, work: 'Look up your sites before you post the job. Public and nonprofit clinics in a shortage area can apply for National Health Service Corps clinicians.', parts: [{ say: [`A designation can be an area, a group of people or one clinic. These are the ones in force in ${nameOf(code)} in HRSA’s file.`], passages: [] as Passage[] }], more: { href: `/health-centers/shortage-areas/${code.toLowerCase()}/`, label: 'Every designation in the state' } };
}
