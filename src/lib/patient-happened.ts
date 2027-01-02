/**
 * "What happened?": the patient pages' sheets, reached by what the patient would say. Each happening opens the
 * sheets another section already holds, so the steps, the deadlines and their sources are written once.
 * The state fills in names: whose Medicaid agency to call, and the health centers there.
 */
import { listByState } from './hc-records';
import { CARE } from './patient-care';
import { DOCTOR } from './patient-doctor';
import { EQUIPMENT } from './patient-equipment';
import { INSURER } from './patient-insurer';
import type { Choice, Rule, Section, Sheet } from './patient-types';
import { STATES } from './state-map';

export const HAPPENED_PATH = '/patients/what-happened/';
export interface Happening {
  slug: string;
  /** What the patient would say: the door, and the page's title. */
  say: string;
  hint: string;
  from: Section;
  /** The section's own answer to its first question, where it asks two. */
  pick?: string;
  /** What the page says first. */
  lead: string;
  next?: { href: string; label: string };
}
/** The one happening that is not about a plan's answer: its page is its own, src/pages/patients/what-happened/cant-get-there/. */
export const FROM_HOME = { slug: 'cant-get-there', say: 'I can’t get to the clinic', hint: 'No ride, too far, too sick or no time off.', lead: 'You may not have to. See what a video visit or a phone call can do.' } as const;
const SURPRISE = 'Is it a surprise bill?';
export const HAPPENINGS: readonly Happening[] = [
  { slug: 'claim-denied', say: 'My claim was denied', hint: 'I got the care. My plan won’t pay.', from: INSURER, pick: 'after', lead: 'You can usually ask your plan to look again. That is called an appeal.' },
  { slug: 'surprise-bill', say: 'I got a surprise bill', hint: 'I thought it was covered, or it cost far more than I expected.', from: INSURER, pick: 'after', lead: 'Before you pay, check if the bill is right and if you owe it.' },
  { slug: 'care-refused', say: 'My plan won’t approve my care', hint: 'A visit, test, drug or surgery I still need.', from: INSURER, pick: 'before', lead: 'A no is not the end. You can ask your plan to look again, and fast if you can’t wait.' },
  { slug: 'equipment', say: 'My equipment isn’t here', hint: 'A wheelchair, oxygen, a CPAP or supplies: not approved, or stuck.', from: EQUIPMENT, lead: 'Find out who is holding it up. See who to call and what to say.' },
  { slug: 'out-of-network', say: 'The doctor I need is out of network', hint: 'No one in my plan can see me soon enough.', from: DOCTOR, lead: 'Your plan may agree to pay a doctor outside its network. Ask before you go.' },
  { slug: 'doctor-leaving', say: 'My doctor is leaving my plan', hint: 'I’m in the middle of treatment.', from: CARE, pick: 'left', lead: 'You may be able to keep your doctor for a while.', next: { href: '/patients/care-interrupted/', label: 'Changing plans yourself?' } },
  { slug: 'care-ending', say: 'My care is being cut or stopped', hint: 'Home care, a hospital stay or therapy I get now.', from: INSURER, pick: 'ending', lead: 'Act today. If you ask in time, your care may go on while your plan looks again.' },
];

/** A sheet may send the reader to another answer of the page it was written for. Here that answer is a page of its own. */
const ELSEWHERE: readonly { was: string; slug: string }[] = [{ was: 'Care I still need', slug: 'care-refused' }, { was: 'Care I already had', slug: 'claim-denied' }];
/** A fact that sends the reader back names both pages it could mean: a claim not paid, and a bill. */
const BACK = 'Go back and pick “Care I already had.”';
function here(sheet: Sheet): Sheet {
  const facts = sheet.facts && { ...sheet.facts, lines: sheet.facts.lines.map((f) => ({ ...f, say: f.say.replace(BACK, 'Go back to “What happened?” and pick “My claim was denied” or “I got a surprise bill.”') })) };
  return { ...sheet, ...(facts ? { facts } : {}), steps: sheet.steps.map((step) => {
    const to = ELSEWHERE.find((e) => step.say.includes(`“${e.was}`));
    if (!to) return step;
    const say = HAPPENINGS.find((h) => h.slug === to.slug)!.say;
    return { ...step, say: step.say.replace(`“${to.was}`, `“${say}`), link: step.link ?? { href: `${HAPPENED_PATH}${to.slug}/`, label: 'Go there now' } };
  }) };
}
/** Who said no, where it is not "your plan". */
const NO: Record<string, string> = { medicare: 'If Medicare said no,', medigap: 'If Medicare said no,', 'medicaid-state': 'If Medicaid said no,', tricare: 'If TRICARE said no,', 'tricare-life': 'If TRICARE said no,', champva: 'If CHAMPVA said no,' };
const DESK = INSURER.sheets.find((s) => s.id === 'government-after')!.calls.find((c) => c.who === 'No Surprises Help Desk')!;
/** A bill in hand, and no idea which insurance: hold the bill first, then find the plan and its letter. */
function unsure(sheet: Sheet): Sheet {
  return { ...sheet,
    clock: { ...sheet.clock, figure: 'Don’t pay yet', say: 'First find out if the bill is right and if you owe it. Do you have a letter that says no? Your deadline to appeal is on it.' },
    steps: [
      { do: 'Call the billing office', say: 'Say: “Please check this bill, and hold it while I find out what my insurance covers.”' },
      { do: 'Think it’s a surprise bill?', say: `Call the No Surprises Help Desk: ${DESK.tel}.` },
      ...sheet.steps,
    ],
    calls: [DESK, ...sheet.calls] };
}
/** No insurance at all. The steps are the ones the sheets for people who count as uninsured already give. */
function uninsured(): Sheet {
  const from = (id: string, what: string): Sheet['steps'][number] => INSURER.sheets.find((s) => s.id === id)!.steps.find((s) => s.do === what)!;
  const big = from('sharing-after', 'Compare the bill with your estimate'), base = INSURER.sheets.find((s) => s.id === 'sharing-after')!;
  return { id: 'none-after', picks: ['after', 'none'], which: 'No insurance. Care you already had.', staffWhich: 'No insurance. Care they already had.',
    clock: { figure: '$400 over?', say: 'If your bill is $400 or more above the good faith estimate you were given, you can dispute it within 120 days of getting it.', staff: 'If the bill is $400 or more above the good faith estimate, the patient can dispute it within 120 days of getting it.', rules: base.clock.rules ?? [] },
    steps: [
      { do: 'Call the billing office', say: 'Say: “I don’t have insurance. Please check this bill for mistakes.”' },
      big, from('sharing-before', 'Ask for a lower price'), from('sharing-before', 'Look for other coverage'),
    ],
    calls: [DESK], staff: base.staff };
}
/** A bill comes before any letter: first is it right and is it owed, and only then the days to appeal. */
function billFirst(sheet: Sheet): Sheet {
  const check = (s: { do: string }): boolean => s.do === 'Ask the clinic to check the claim';
  const steps = [...sheet.steps.slice(0, 1).filter((s) => !check(s) && s.do !== 'Read the letter' && s.do !== 'Read the notice'), ...sheet.steps.filter(check)];
  const kind = sheet.id.replace(/-after$/, '');
  if (kind === 'other') return unsure(sheet);
  // The drug sheet has no step that checks a bill, so its own deadline stays in front.
  if (kind === 'medicare-drugs') return sheet;
  const no = NO[kind] ?? 'If your plan refused to pay, or paid too little,', { figure, say } = sheet.clock;
  const then = kind === 'church' ? `Your letter gives your deadline to appeal. It’s ${figure} ${say.replace(/^to appeal, /, '').replace(', in a church', ' if you’re in a church').replace('grandfathered or an', 'grandfathered, or in an').replace(', so read the letter today', '')}` : `${no} you have ${figure} ${say.replace('to appeal if Medicare said no', 'to appeal')}`;
  const clock = /^(?:to appeal|to ask|from the decision)/.test(say) ? { ...sheet.clock, figure: 'Check the bill first', say: `Is it right, and do you owe it? ${then}` } : sheet.clock;
  return { ...sheet, clock, steps: [...steps, ...sheet.steps.filter((s) => !steps.includes(s))] };
}

/** A deadline that runs from a day the patient knows, so the page can name the date. Null where the days run from something else, or a state may set fewer. */
export interface Due { count: number; unit: 'day' | 'month' | 'year'; ask: string; say: [string, string, string] }
export function dueOf(sheet: Sheet): Due | null {
  const span = /^(\d+) (day|month|year)s?$/.exec(sheet.clock.figure);
  const from = /^to (?:appeal|ask)\b[^.]*?from the (day you get|date (?:printed )?on|date of) (?:the |its |your )?([^.,]+)/.exec(sheet.clock.say);
  if (!span || !from || sheet.clock.say.includes('church plan')) return null;
  // Once the date is named, "from the day you get the letter" has done its job and steps aside.
  const at = sheet.clock.say.search(/,? from the (?:day you get|date (?:printed )?on|date of)/);
  const end = at + from[0].slice(at).length;
  const say: Due['say'] = [sheet.clock.say.slice(0, at), sheet.clock.say.slice(at, end), sheet.clock.say.slice(end)];
  const paper = /notice/.test(from[2]!) ? 'notice' : /explanation/.test(from[2]!) ? 'explanation of benefits' : /decision/.test(from[2]!) ? 'decision' : 'letter';
  return { count: Number(span[1]), unit: span[2] as Due['unit'], ask: from[1] === 'day you get' ? `When did you get the ${paper}?` : `What date is on the ${paper}?`, say };
}

export interface Kind { choice: Choice; sheet: Sheet; at: string }
export interface Group { name: string; hint: string; at: string; kinds: Kind[] }
const GROUPS: Record<string, [string, string]> = {
  'From a job, or bought yourself': ['A job, or I bought it', 'Also the marketplace'],
  Medicare: ['Medicare', 'With or without Medicaid'],
  'Medicaid and CHIP': ['Medicaid or CHIP', 'Coverage through the state'],
  'Military, veterans and tribal': ['Military, VA or tribal', 'TRICARE, CHAMPVA, IHS'],
  'Not sure?': ['I’m not sure', 'Start with your card'],
};

export const NONE = 'I don’t have insurance';
/** The plan kinds the surprise bill law covers, and whose sheet leaves the question out. */
const ASKS_TOO = ['private'];
function surprise(sheet: Sheet, kind: string): Sheet {
  const written = INSURER.sheets.find((s) => s.id === 'government-after')!;
  const step = sheet.steps.find((s) => s.do === SURPRISE) ?? (ASKS_TOO.includes(kind) ? written.steps.find((s) => s.do === SURPRISE)! : undefined);
  // Where the sheet asks no such question, what it says about a bill comes first.
  const bill = (s: { do: string }): boolean => /^Got a bill(?:\?| from a provider in your plan)/.test(s.do);
  if (!step) return { ...sheet, steps: [...sheet.steps.filter(bill), ...sheet.steps.filter((s) => !bill(s))] };
  return { ...sheet, steps: [step, ...sheet.steps.filter((s) => s.do !== SURPRISE)], calls: sheet.calls.some((c) => c.who === DESK.who) ? sheet.calls : [DESK, ...sheet.calls] };
}

export function groupsOf(h: Happening): Group[] {
  const ask = h.from.questions.at(-1)!;
  const groups: Group[] = [];
  for (const choice of ask.choices) {
    const sheet = h.from.sheets.find((s) => [s.picks.at(-1)].flat().includes(choice.id) && (h.pick === undefined || [s.picks[0]].flat().includes(h.pick)));
    if (!sheet) throw new Error(`${h.slug}: no sheet for ${choice.id}`);
    let group = groups.find((g) => g.name === GROUPS[choice.group!]![0]);
    if (!group) { group = { name: GROUPS[choice.group!]![0], hint: GROUPS[choice.group!]![1], at: `g${groups.length + 1}`, kinds: [] }; groups.push(group); }
    if (h.slug === 'surprise-bill' && choice.id === 'other') {
      const at = `g${groups.length}`;
      groups.splice(-1, 0, { name: NONE, hint: 'I pay for care myself', at, kinds: [{ choice: { id: 'none', name: NONE, hint: '' }, sheet: uninsured(), at: `${at}k1` }] });
      group.at = `g${groups.length}`;
    }
    group.kinds.push({ choice, sheet: here(h.slug === 'surprise-bill' ? billFirst(surprise(sheet, choice.id)) : sheet), at: `${group.at}k${group.kinds.length + 1}` });
  }
  return groups;
}

/** Every rule a sheet rests on, beside the line it stands for. */
export function sourcesOf(sheet: Sheet): { what: string; rules: readonly Rule[] }[] {
  return [
    { what: sheet.clock.figure, rules: sheet.clock.rules ?? [] },
    ...(sheet.facts?.lines.map((f) => ({ what: sheet.facts!.title, rules: f.rules ?? [] })) ?? []),
    ...sheet.steps.map((s) => ({ what: s.do, rules: s.rules ?? [] })),
  ].filter((x) => x.rules.length > 0);
}

export interface Place { code: string; name: string; /** The name inside a sentence, and at the start of one. */ the: string; head: string; centers: number; href: string }
export const PLACES: readonly Place[] = STATES.map((s) => {
  const here = listByState().find((g) => g.code === s.code);
  return { code: s.code.toLowerCase(), name: s.name, the: s.code === 'DC' ? 'the District of Columbia' : s.name, head: s.code === 'DC' ? 'The District of Columbia' : s.name, centers: here?.rows.length ?? 0, href: `/health-centers/records/${s.code.toLowerCase()}/` };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));
/** "Your state insurance department" in two parts, where a call names the state's office. */
export const stateCall = (who: string): string | null => /^Your state(?:’s)? (.+)$/.exec(who)?.[1] ?? null;
