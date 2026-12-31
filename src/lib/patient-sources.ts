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
/** The Medicare Advantage rules. One section has no page at the Publishing Office's link service, so it opens in the eCFR. */
export const ma = (section: string, at = ''): Rule =>
  section === '2267' ? page(`42 CFR 422.2267${at}`, 'https://www.ecfr.gov/current/title-42/section-422.2267') : cfr(42, 422, section, at);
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
export const OTHER: Choice = { id: 'other', name: 'I’m not sure', staffName: 'They’re not sure', hint: 'We’ll help you find out', staffHint: 'How to find out' };

export const APPEAL = '/patients/insurer-says-no/';
export const appeal = (sheet: string, label = 'How to appeal'): { href: string; label: string } => ({ href: `${APPEAL}#${sheet}`, label });

/** For a reader who is not sure what coverage they have: how to find out, then come back and pick it. */
export function unsureSheet(id: string, picks: Sheet['picks'], which: { which: string; staffWhich: string }, ask: string): Sheet {
  return {
    id, picks, ...which,
    clock: { figure: 'Find your card', say: 'or any letter about your coverage. It says who runs your plan, and that decides which rules you have.', staff: 'or any letter about the coverage. It says who runs the plan, and that decides which rules apply.' },
    steps: [
      { do: 'Read the card', say: 'A red, white and blue card is Original Medicare. Look for the words Medicare, Medicaid, CHIP, TRICARE, VA or your state’s program name. More than one card? Bring them all.' },
      { do: 'Call the number on it', say: 'Ask: “What kind of plan do I have? Who runs it, and does an employer pay for it?” Write down the answer, then pick it above.' },
      { do: 'No card?', say: 'If it came from a job, ask HR. If you applied through your state, call your state Medicaid agency. If you’re 65 or older or have a disability, call 1-800-MEDICARE.' },
      { do: 'While you’re on the phone', say: ask },
    ],
    calls: [CARD, MEDICAID, MEDICARE],
    staff: {
      say: ['“Let’s look at your card together, then call the number on it.”'],
      who: [{ ask: 'What to look up', can: 'Your eligibility check shows the payer and the plan type. Check for a second coverage too, such as Medicaid with Medicare.' }],
      dont: ['Don’t quote a deadline until you know the plan.'],
    },
  };
}
