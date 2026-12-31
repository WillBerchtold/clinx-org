/** The sources, phone numbers and kinds of coverage the patient sections share. */
import type { Call, Choice, Rule, Sheet } from './patient-types';

/** A federal rule, opened as printed by the Government Publishing Office. */
export const cfr = (title: 29 | 42 | 45, part: number, section: string, at = ''): Rule => ({
  label: `${title} CFR ${part}.${section}${at}`,
  href: `https://www.govinfo.gov/link/cfr/${title}/${part}?sectionnum=${section}&year=mostrecent&link-type=pdf`,
});
/** The United States Code, as printed by the Government Publishing Office. */
export const usc = (title: 29 | 42, section: string, at = ''): Rule => ({
  label: `${title} U.S.C. ${section}${at}`,
  href: `https://www.govinfo.gov/link/uscode/${title}/${section}?link-type=html`,
});
export const page = (label: string, href: string): Rule => ({ label, href });

export const job = (at: string): Rule => cfr(29, 2560, '503-1', at);
export const ma = (section: string, at = ''): Rule => cfr(42, 422, section, at);
export const mco = (section: string, at = ''): Rule => cfr(42, 438, section, at);
export const state = (section: string, at = ''): Rule => cfr(42, 431, section, at);
/** The rule that carries the job plan claim rules over to insurers. */
export const insurer: Rule = cfr(45, 147, '136', '(b)');

export const MEDICARE: Call = { who: 'Medicare', tel: '1-800-633-4227' };
export const SHIP: Call = { who: 'Free Medicare counseling (SHIP)', href: 'https://www.shiphelp.org/', say: 'A counselor in your state' };
export const MEDICAID: Call = { who: 'Your state Medicaid agency', href: 'https://www.medicaid.gov/about-us/where-can-people-get-help-medicaid-chip', say: 'Find the number' };
export const STATE_INSURANCE: Call = { who: 'Your state insurance department', href: 'https://content.naic.org/state-insurance-departments', say: 'Find yours' };
export const LABOR: Call = { who: 'Plan from a private job', tel: '1-866-444-3272', say: 'U.S. Labor Department' };
export const GOVERNMENT_JOB: Call = { who: 'Government job', say: 'Ask HR who oversees the plan' };
export const CARD: Call = { who: 'Your plan', say: 'The number on your insurance card' };

/** Coverage as the sections that ask about it name it. */
export const INSURED: Choice = { id: 'private', name: 'Private insurance', hint: 'From the marketplace, an insurer, or a job plan bought from an insurer', staffHint: 'From the marketplace, an insurer, or an insured job plan' };
export const SELF_FUNDED: Choice = { id: 'self-funded', name: 'A job plan your employer pays for itself', staffName: 'A self-funded job plan', hint: 'Also called “self-funded.” HR can tell you.', staffHint: 'The employer pays the claims' };
export const ADVANTAGE: Choice = { id: 'medicare-advantage', name: 'Medicare Advantage', hint: 'Medicare through a private plan' };
export const ORIGINAL: Choice = { id: 'medicare', name: 'Original Medicare', hint: 'Medicare run by the government, not a private plan' };
export const MEDICAID_PLAN: Choice = { id: 'medicaid-plan', name: 'Medicaid through a health plan', hint: 'Your card has a plan’s name on it', staffHint: 'The card has a plan’s name on it' };
export const MEDICAID_STATE: Choice = { id: 'medicaid-state', name: 'Medicaid run by the state', hint: 'No health plan’s name on your card', staffHint: 'No health plan’s name on the card' };
export const OTHER: Choice = { id: 'other', name: 'Something else, or not sure', hint: 'We’ll help you find out' };

export const APPEAL = '/patients/insurer-says-no/';
export const appeal = (sheet: string, label = 'How to appeal'): { href: string; label: string } => ({ href: `${APPEAL}#${sheet}`, label });

/** A sheet for coverage a section does not cover: find out what the plan is, and ask it. */
export function otherSheet(id: string, picks: readonly string[], which: { which: string; staffWhich: string }, ask: string, notCovered: string): Sheet {
  return {
    id, picks, ...which,
    clock: { figure: 'Ask your plan', say: 'We can’t give you a rule or a deadline here, because yours may be different.', staff: 'We can’t give a rule or a deadline here, because it may be different.' },
    steps: [
      { do: 'Not sure what you have?', say: 'Call the number on your insurance card and ask, “What kind of plan do I have?” Then come back and pick it.' },
      { do: 'Ask your plan', say: ask },
      { do: 'Get it in writing', say: 'Ask for the answer on paper or in your online account. Keep it.' },
    ],
    calls: [CARD],
    staff: {
      say: ['“Let’s call the number on your card together and ask what kind of plan this is.”'],
      who: [{ ask: 'Any request', can: `Ask the plan who may ask and which form it wants. We don’t cover these rules: ${notCovered}` }],
      dont: ['Don’t guess a rule or a deadline. Use what the plan puts in writing.'],
    },
  };
}
