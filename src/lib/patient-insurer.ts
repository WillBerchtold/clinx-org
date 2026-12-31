/** "If an insurer says no" in the shape every patient section is drawn from. Its words are in insurer-no.ts. */
import { moreSheets } from './coverage';
import { everyKind } from './coverage/kinds';
import { COVERS, HARD, TOLD_CLINIC, WHENS, hasLetter, letter } from './insurer-no';
import type { Section, Sheet } from './patient-types';

const staffWhen = { before: 'Care they still need', after: 'Care they already had', ending: 'Care they’re getting now' } as const;

const theirs = (hint: string): string =>
  hint.replace('Your card', 'The card').replace('your card', 'the card').replace('your drug plan', 'their drug plan').replace('your Medicaid', 'their Medicaid');

const sheets: Sheet[] = COVERS.flatMap((c) => WHENS.map((w): Sheet => {
  const s = c.sheets[w.id];
  const told = w.id === 'before' ? TOLD_CLINIC[c.id] : undefined;
  const reason = told && {
    ask: 'The reason',
    can: c.id === 'private'
      ? 'Check your portal or fax. HealthCare.gov plans must give your clinic a specific reason, except for drugs. This rule doesn’t cover job plans.'
      : `Check your portal or fax. ${c.id === 'medicaid-state' ? 'The state' : 'The plan'} must give your clinic a specific reason, except for drugs.`,
    rules: told,
  };
  return {
    id: `${c.id}-${w.id}`,
    picks: [w.id, c.id],
    which: `${c.id === 'other' ? 'Not sure what you have' : c.name}. ${w.name.replace('I’m', 'you’re').replace('I ', 'you ')}.`,
    staffWhich: `${c.id === 'other' ? 'Not sure what they have' : c.name}. ${w.name.replace('I’m', 'they’re').replace('I ', 'they ')}.`,
    clock: s.clock,
    steps: s.steps,
    calls: c.calls,
    ...(hasLetter(c, w.id) ? { letter: letter(c, w.id) } : {}),
    staff: { ...s.staff, who: reason ? [...s.staff.who, reason] : s.staff.who },
  };
}));

export const INSURER: Section = {
  slug: 'insurer-says-no',
  title: 'If an insurer says no',
  staffTitle: 'When a patient’s insurer says no',
  description: 'What to do when a health plan refuses care or a bill: your deadline, the steps and who to call, for your kind of coverage.',
  staffDescription: 'For clinic staff: what to say to a patient whose plan refused care, who may file the appeal, and a sheet to print for them.',
  lead: 'You can usually appeal. Answer two questions to see your deadline and what to do next.',
  staffLead: 'What to say, what your clinic can do, and a sheet to hand over. Start with the letter: who sent it, and the date on it.',
  urgent: { strong: 'In an emergency, call 911.', rest: 'Don’t wait for your plan.' },
  questions: [
    { legend: 'What was refused?', staffLegend: 'What was refused?', choices: WHENS.map((w) => ({ ...w, staffName: staffWhen[w.id] })) },
    { legend: 'What’s your coverage?', staffLegend: 'What’s their coverage?', choices: everyKind(COVERS.map((c) => ({ id: c.id, name: c.name, hint: c.hint, ...(c.id === 'other' ? { staffName: 'They’re not sure' } : {}), staffHint: theirs(c.hint) }))) },
  ],
  sheets: [...sheets, ...moreSheets('insurer-says-no')],
  leave: ['Copy the letter, front and back.', 'Agree who sends the appeal, and by what date.', 'Get a signature if your clinic will act for them.', 'Give them a name and number to call here.'],
  hard: HARD,
};
