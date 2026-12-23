/**
 * What a typed schedule shows when it is laid beside HRSA's Health Center Program Compliance Manual, chapter 9
 * (technical revision of 20 November 2025, printed pages 32 to 36), and page 62 of chapter 16.
 *
 * In plain words: four points of the manual can be seen in a schedule, and each gets a note where the two
 * differ. A note stops nothing and judges no clinic. What cannot be read for certain gets no note: a percentage
 * cannot be set against dollars without the fee, and two amounts are compared only when they are for the same
 * thing. So a schedule with no note has not been found to meet the manual, and the page says so.
 */
import { FEDERAL_ENDS, limitText, scheduleProblems } from './clinic';
import { readLimit } from './engine';

/** What a patient pays, where the clinic's words say it plainly: nothing, a share of the charge, or dollars for one thing. */
export type Pay = { kind: 'nothing' } | { kind: 'share'; value: number } | { kind: 'dollars'; value: number; per: string };

const CHARGE = '(?: of)?(?: the| our| your)?(?: full| usual| regular| standard)? (?:charge|fee|price|cost|bill)s?';
const NOTHING = /^(?:no charge|no fee|nothing|free|free of charge|full discount)$/;
const FULL = /^(?:the )?(?:full|usual|regular|standard) (?:charge|fee|price|cost)s?$|^no discount$/;
const SHARE = new RegExp(`^(?:patient )?(?:pays )?(\\d{1,3}(?:\\.\\d+)?) ?(?:%|percent)(?:${CHARGE})?$`);
const OFF = new RegExp(`^(\\d{1,3}(?:\\.\\d+)?) ?(?:%|percent) (?:discount|off|reduction)(?:(?: on| from)?${CHARGE})?$`);
const DOLLARS = /^([^\d$%]*)\$ ?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?([^\d$%]*)$/;
/** Words after which one amount is not what the patient pays, or not all of it. */
const NOT_PLAIN = /\b(?:off|discount|less|reduction|up to|or|to|least|most|minimum|maximum|min|max|from|plus|and|over|under)\b|\+/;

const share = (value: number): Pay | null => (value > 100 ? null : value === 0 ? { kind: 'nothing' } : { kind: 'share', value });

export function readPay(text: string): Pay | null {
  const t = text.toLowerCase().replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  if (NOTHING.test(t)) return { kind: 'nothing' };
  if (FULL.test(t)) return { kind: 'share', value: 100 };
  const part = SHARE.exec(t);
  if (part) return share(Number(part[1]));
  const off = OFF.exec(t);
  if (off) return share(100 - Number(off[1]));
  const dollars = DOLLARS.exec(t);
  if (!dollars || NOT_PLAIN.test(t)) return null;
  const value = Math.round(Number(`${dollars[2]!.replaceAll(',', '')}${dollars[3] ?? ''}`) * 100);
  // "$20 a visit", "$20 per visit" and "$20/visit" are for the same thing.
  const per = `${dollars[1]} | ${dollars[4]}`.replace(/\/|\b(?:for each|for a|per|each|an|a)\b/g, ' per ').replace(/[^a-z|]+/g, ' ').trim();
  return value === 0 ? { kind: 'nothing' } : { kind: 'dollars', value, per };
}

/** Whether the first is as much as the second, or more. Null where the two cannot be compared. */
export function asMuch(a: Pay | null, b: Pay | null): boolean | null {
  if (!a || !b) return null;
  if (b.kind === 'nothing') return true;
  if (a.kind === 'nothing') return false;
  if (a.kind === 'share' && b.kind === 'share') return a.value >= b.value;
  if (a.kind === 'dollars' && b.kind === 'dollars' && a.per === b.per) return a.value >= b.value;
  return null;
}

export const NOTES_TITLE = 'Beside HRSA’s manual';
export const NOTES_FOR = 'The manual is for health centers in HRSA’s program. Other clinics may follow other rules, and National Health Service Corps sites have their own. You can save the schedule as it is.';
const COUNT = ['none', 'one', 'two'] as const;
const [FULL_UP_TO, NONE_OVER] = FEDERAL_ENDS;

/** The notes for a schedule as it stands in the boxes. None until every class has a limit and the limits rise. */
export function manualNotes(typed: readonly { name: string; upTo: string; pays: string }[], over: { name: string; pays: string }): string[] {
  if (scheduleProblems(typed, over).some((p) => p.part === 'upTo')) return [];
  let from = 0n;
  const classes = typed.map((k, i) => {
    const limit = readLimit(k.upTo);
    const upTo = limit.kind === 'ok' ? limit.value : 0n;
    const row = { name: k.name || `Class ${i + 1}`, from, upTo, words: k.pays, pay: readPay(k.pays) };
    from = upTo;
    return row;
  });
  const last = { name: over.name || 'The last row', words: over.pays, pay: readPay(over.pays) };
  const inWords = (rows: readonly { name: string; words: string }[]): string => `${rows.map((r) => `${r.name} “${r.words}”`).join(', ')}.`;
  const notes: string[] = [];

  // A class counts when any part of it lies over 100% and up to 200%, so a doubtful one is counted, not left out.
  const between = classes.filter((k) => k.upTo > FULL_UP_TO && k.from < NONE_OVER);
  const few = COUNT[between.length];
  if (few !== undefined) notes.push(`HRSA’s manual asks for at least three classes above 100% and up to 200% (page 34). This schedule has ${few}.`);

  const firstOver = between[0];
  const nominal = classes.find((k) => k.upTo <= FULL_UP_TO && k.pay?.kind !== 'nothing' && asMuch(k.pay, firstOver?.pay ?? null) === true);
  if (nominal && firstOver) notes.push(`HRSA’s manual asks for a nominal charge that is less than what the first class above 100% pays (page 33). Here it is not less: ${inWords([nominal, firstOver])}`);

  const steps = [...classes.filter((k) => k.upTo > FULL_UP_TO), last];
  const flat = steps.filter((_, i) => {
    const stays = (at: number): boolean => at >= 0 && at + 1 < steps.length && between.some((b) => b === steps[at]) && asMuch(steps[at]!.pay, steps[at + 1]!.pay) === true;
    return stays(i) || stays(i - 1);
  });
  if (flat.length > 0) notes.push(`HRSA’s manual asks for discounts that change with income between 100% and 200% (page 34). Here the patient’s share does not rise: ${inWords(flat)}`);

  // A class past 200% is no discount when it reads as the full charge, or as the row over the last limit does.
  const same = (words: string): boolean => words !== '' && words.toLowerCase() === last.words.toLowerCase();
  const past = classes.findLast((k) => k.upTo > NONE_OVER && !(k.pay?.kind === 'share' && k.pay.value === 100) && !same(k.words));
  const cut = last.pay?.kind === 'nothing' || (last.pay?.kind === 'share' && last.pay.value < 100);
  if (past || cut) notes.push(`HRSA’s manual asks for no discount above 200% (page 34). ${past ? `${past.name} goes up to ${limitText(past.upTo)}%.` : `Here there is one: ${inWords([last])}`} Another grant or subsidy may support more (page 62).`);
  return notes;
}
