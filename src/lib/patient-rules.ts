/** "Get your plan's rules in writing": every word and source of both pages. */
import { ADVANTAGE, MEDICAID, MEDICAID_PLAN, MEDICAID_STATE, MEDICARE, ORIGINAL, OTHER, STATE_INSURANCE, cfr, insurer, job, ma, mco, otherSheet, page, state, usc } from './patient-sources';
import type { Choice, Fact, Rule, Section, Sheet, Step } from './patient-types';

const NOT_COVERED = 'military, veterans’ or government job plans, short-term plans, Medigap, CHIP, or one plan for both Medicare and Medicaid.';

const MARKET: Choice = { id: 'private', name: 'Marketplace, or bought from an insurer', staffName: 'Marketplace or bought from an insurer', hint: 'A policy you buy yourself' };
const JOB: Choice = { id: 'job', name: 'A plan from a private job', hint: 'Insured, or self-funded (the employer pays the claims)' };

const sbc = (at: string): Rule => cfr(45, 147, '200', at);
const coverage = page('Medicare.gov, what’s covered', 'https://www.medicare.gov/coverage');
const policies = page('CMS, Medicare Coverage Database', 'https://www.cms.gov/medicare-coverage-database/search.aspx');
const dolDocs = page('U.S. Labor Department, plan documents', 'https://www.dol.gov/node/70048');
const marketList = cfr(45, 156, '223', '(c)(1)');
const maList = ma('122', '(c)(1)');
const mcoList = mco('210', '(f)(1)');
const stateList = cfr(42, 440, '230', '(e)(3)(i)');
const mentalHealth = [cfr(45, 146, '136', '(d)'), cfr(45, 147, '160')];
const freeCopies = [job('(g)(1)(v)(A), (h)(2)(iii)'), insurer];

const letter = `My name is [name]. My member number is [number]. Please send me in writing:
1. The full document that sets my coverage for [year], with any changes.
2. Your current list of items and services that need approval first.
3. The criteria you use to decide on [item or service].

If you can’t send something, please tell me why. If there is a charge, tell me before you copy anything. My address is [address].

[Signature and date]`;

const send: Step = { do: 'Send the words below', say: 'Use mail or your plan’s secure website. Keep a copy.' };
const search: Step = { do: 'Search what arrives', say: 'Look for the name of your item and the words “prior authorization.”' };
const posted: Step = { do: 'Need the approval list now?', say: 'Look on the plan’s website. The posted list can be a year old, so ask for the current one too.' };

/** The same step for coverage the state runs: there is no plan and no plan’s website. */
const postedByState: Step = { do: 'Need the approval list now?', say: 'Look on the state’s website. The posted list can be a year old, so ask for the current one too.' };

const share = (lines: readonly Fact[]): NonNullable<Sheet['facts']> => ({ title: 'What they must share', lines });
const list = (rules: readonly Rule[]): Fact => ({ say: 'An approval list, posted online each year, except for drugs.', rules });
const afterNo = (rules: readonly Rule[]): Fact => ({ say: 'After a no, the rules they used, free, if you ask.', rules });

const sheet = (c: Choice, rest: Omit<Sheet, 'id' | 'picks' | 'which' | 'staffWhich'>): Sheet => ({ id: c.id, picks: [c.id], which: `${c.name}.`, staffWhich: `${c.staffName ?? c.name}.`, ...rest });

const SAY_WRITE = '“Let’s ask your plan for this in writing, not by phone.”';
const DONT_OLD = 'Don’t rely on a posted list without checking its date. It can be a year old.';
const DONT_ALL = 'Don’t tell the patient every plan must share its criteria before a decision.';

const sheets: readonly Sheet[] = [
  sheet(MARKET, {
    clock: {
      figure: '7 business days',
      say: 'for the short “Summary of Benefits and Coverage,” after the insurer gets your request. It’s free. We found no deadline for the full policy.',
      staff: 'for the short “Summary of Benefits and Coverage,” after the insurer gets the request. It’s free. We found no deadline for the full policy.',
      rules: [sbc('(a)(1)')],
    },
    facts: share([
      { say: 'The summary must give a web address for your full policy.', rules: [sbc('(a)(2)(i)(J)')] },
      { say: 'HealthCare.gov plans post an approval list each year, except for drugs.', rules: [marketList] },
      { say: 'Criteria for mental health and addiction care, if you ask.', rules: mentalHealth },
      { say: 'Other care: it may not share criteria until it decides.' },
      afterNo(freeCopies),
    ]),
    steps: [{ do: 'Ask the insurer for the policy', say: 'Ask for the full policy as well as the summary.' }, send, posted, search],
    calls: [{ who: 'Your insurer', say: 'The number on your card' }, STATE_INSURANCE],
    letter,
    staff: {
      say: [SAY_WRITE, '“The summary is short. We’ll ask for the full policy too.”'],
      who: [
        { ask: 'Mental health and addiction criteria', can: 'A contracting provider can ask for them too.', rules: mentalHealth },
        { ask: 'The patient', can: 'Asks the insurer for the policy, the approval list and the criteria.', rules: [sbc('(a)(2)(i)(J)'), marketList] },
      ],
      dont: [DONT_OLD, DONT_ALL],
    },
  }),
  sheet(JOB, {
    clock: {
      figure: '30 days',
      say: 'for the plan documents to be mailed, after you ask the plan administrator in writing. If they aren’t, a court may order a penalty, but doesn’t have to.',
      staff: 'for the plan documents to be mailed, after the patient asks the administrator in writing. If they aren’t, a court may order a penalty, but doesn’t have to.',
      rules: [usc(29, '1024', '(b)(4)'), usc(29, '1132', '(c)(1)')],
    },
    facts: share([
      { say: 'The plan document and the “summary plan description.” Copies cost up to 25 cents a page.', rules: [usc(29, '1024', '(b)(4)'), cfr(29, 2520, '104b-30', '(b)')] },
      { say: 'The short “Summary of Benefits and Coverage,” free, within 7 business days.', rules: [cfr(29, 2590, '715-2715', '(a)(1)(ii)(F)')] },
      { say: 'Mental health, addiction criteria; not all small plans.', rules: [cfr(29, 2590, '712', '(d)(1)')] },
      { say: 'We found no rule that job plans post an approval list.' },
      afterNo(freeCopies),
      { say: 'Government job plans, and many church plans, are outside the 30-day rule and the 25-cent limit. Ask the plan what applies.', rules: [usc(29, '1003', '(b)')] },
    ]),
    steps: [
      { do: 'Find the plan administrator', say: 'That may not be the insurance company. HR can say who it is.' },
      send, search,
      { do: 'Won’t send the summary plan description?', say: 'The U.S. Labor Department can ask for you. It may take 30 to 60 days and costs 15 cents a page.', rules: [dolDocs] },
    ],
    calls: [{ who: 'Ask for plan documents', tel: '1-202-693-8673', say: 'U.S. Labor Department' }, { who: 'Plan administrator', say: 'HR can say who that is' }],
    letter,
    staff: {
      say: [SAY_WRITE, '“Ask HR who the plan administrator is. That’s who gets the letter.”'],
      who: [
        { ask: 'Mental health and addiction criteria', can: 'A plan provider can too. Some small plans are exempt.', rules: [cfr(29, 2590, '712', '(d)(1), (f)(1)')] },
        { ask: 'Plan documents', can: 'A participant or beneficiary, in writing to the administrator.', rules: [usc(29, '1024', '(b)(4)')] },
      ],
      dont: [DONT_ALL, 'Don’t promise the documents in 30 days, or a penalty. A court decides.'],
    },
  }),
  sheet(ADVANTAGE, {
    clock: {
      figure: '3 business days',
      say: 'to send a paper copy after you ask. Next year’s “Evidence of Coverage” is due by October 15.',
      staff: 'to send a paper copy after the patient asks. Next year’s “Evidence of Coverage” is due by October 15.',
      rules: [ma('2267', '(d)(2)(i)(F), (e)(1)')],
    },
    facts: share([
      { say: 'Its “Evidence of Coverage,” also on its website. The rule names no charge.', rules: [ma('111', '(h)'), ma('2267', '(d)(2)(i)(F)')] },
      { say: 'How it controls use of services, such as approval rules, if you ask.', rules: [ma('111', '(c)')] },
      list([maList]),
      { say: 'Any coverage criteria the plan wrote itself, made public.', rules: [ma('101', '(b)(6)(ii)')] },
    ]),
    steps: [send, posted, search],
    calls: [{ who: 'Your plan', say: 'The number on your card' }, MEDICARE],
    letter,
    staff: {
      say: [SAY_WRITE],
      who: [
        { ask: 'Criteria the plan wrote', can: 'Anyone can read them: they must be public, with a summary of the evidence.', rules: [ma('101', '(b)(6)(ii)')] },
        { ask: 'The approval list', can: 'Posted on the plan’s website by March 31, about the year before.', rules: [maList] },
      ],
      dont: [DONT_OLD],
    },
  }),
  sheet(ORIGINAL, {
    clock: { figure: 'Online now', say: 'Look up your item on Medicare.gov’s coverage page, or call 1-800-MEDICARE. It’s free.', staff: 'Look up the item on Medicare.gov’s coverage page, or call 1-800-MEDICARE. It’s free.', rules: [coverage] },
    facts: share([{ say: 'There’s no plan document of your own. The detailed rules are public national and local coverage policies.', rules: [policies] }]),
    steps: [
      { do: 'Look up your item', say: 'Start with Medicare’s coverage page.', link: { href: 'https://www.medicare.gov/coverage', label: 'Medicare.gov coverage' } },
      { do: 'Ask the supplier or office', say: 'Ask which coverage policy they’re using for your item.' },
      { do: 'Print what you find', say: 'Keep it with the date you read it.' },
    ],
    calls: [MEDICARE],
    staff: {
      say: ['“Let’s look up the coverage page for your item together.”'],
      who: [{ ask: 'The rules', can: 'Public: national and local coverage policies.', rules: [policies] }],
      dont: ['Don’t send this patient the plan letter. There’s no plan to send it to.'],
    },
  }),
  sheet(MEDICAID_PLAN, {
    clock: {
      figure: '5 business days',
      say: 'for a paper copy of the member handbook, after you ask. It’s free.',
      staff: 'for a paper copy of the member handbook, after the patient asks. It’s free.',
      rules: [mco('10', '(c)(6)(v), (g)(1)')],
    },
    facts: share([
      list([mcoList]),
      { say: 'Its treatment guidelines, if you ask.', rules: [mco('236', '(c)')] },
      afterNo([mco('404', '(b)(2)')]),
    ]),
    steps: [send, posted, search],
    calls: [{ who: 'Your plan', say: 'The number on your card' }, MEDICAID],
    letter,
    staff: {
      say: [SAY_WRITE, '“Ask for the member handbook. It’s free on paper.”'],
      who: [
        { ask: 'Practice guidelines', can: 'The plan sends them to affected providers, and to members on request.', rules: [mco('236', '(c)')] },
        { ask: 'What a denial must offer', can: 'Copies of the documents and criteria used, free, on request.', rules: [mco('404', '(b)(2)')] },
      ],
      dont: [DONT_OLD],
    },
  }),
  sheet(MEDICAID_STATE, {
    clock: {
      figure: 'No set time',
      say: 'We found no federal deadline. Ask for the state’s written policy on your item. Copies are free, or cost what it costs to copy.',
      staff: 'We found no federal deadline. Ask for the state’s written policy on the item. Copies are free, or cost what it costs to copy.',
      rules: [state('18', '(c), (g)')],
    },
    facts: share([
      { say: 'Its written program policies, for you to read and copy.', rules: [state('18', '(c)')] },
      list([stateList]),
    ]),
    steps: [send, postedByState, search],
    calls: [MEDICAID],
    letter,
    staff: {
      say: [SAY_WRITE],
      who: [{ ask: 'Policy materials', can: 'Open to individuals to study and copy during the agency’s working hours.', rules: [state('18', '(c)')] }],
      dont: [DONT_OLD],
    },
  }),
  otherSheet('other', ['other'], { which: 'Something else, or not sure.', staffWhich: 'Something else, or not sure.' }, 'Ask for the document that sets your coverage, the list of things that need approval, and the rules for your item.', NOT_COVERED),
];

export const PLAN_RULES: Section = {
  slug: 'plan-rules',
  title: 'Get your plan’s rules in writing',
  staffTitle: 'Getting a plan’s rules in writing',
  description: 'How to get your health plan’s rules in writing: the document that sets your coverage, its approval list and its criteria, and words you can send.',
  staffDescription: 'For clinic staff: how a patient can get their plan’s rules in writing, what a clinic can ask for, and a sheet to print.',
  lead: 'Don’t rely on a phone answer. Ask for the full document, the approval list and the rules for your item (“criteria”).',
  staffLead: 'What a patient can get on paper, what your clinic can ask for, and a sheet to hand over.',
  notCovered: NOT_COVERED,
  urgent: { strong: 'In an emergency, call 911.', rest: 'Don’t wait for your plan.' },
  questions: [{ legend: 'What’s your coverage?', staffLegend: 'What’s their coverage?', choices: [MARKET, JOB, ADVANTAGE, ORIGINAL, MEDICAID_PLAN, MEDICAID_STATE, OTHER] }],
  sheets,
  leave: ['Help them fill in the item and the year.', 'Note the day it was sent.', 'Agree when you’ll look at what arrives.', 'Give them a name and number to call here.'],
  hard: [],
};
