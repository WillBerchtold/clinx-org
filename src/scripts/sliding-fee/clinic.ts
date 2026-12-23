/**
 * The clinic's own schedule, as it is typed once and saved to a file the clinic keeps. The page opens the
 * file again and holds it only while it is open. A file that is not whole is refused with what is wrong,
 * and never half read: a wrong limit would put a family in the wrong class.
 */
import { PLACES, readLimit, type Place } from './engine';

export const KIND = 'clinx-sliding-fee';
const VERSION = 1;
export const MOST_CLASSES = 10;
export const MOST_BYTES = 100_000;
/** How long each part may be, so that the sheet stays on one page. */
export const LONGEST = { clinic: 80, name: 40, pays: 120, family: 400, income: 400, sheet: 700 } as const;

export interface DiscountClass {
  name: string;
  /** Up to and including this limit, in tenths of a percent of the guideline. */
  upTo: bigint;
  /** What the patient pays, in the clinic's words. */
  pays: string;
}
export interface Clinic {
  clinic: string;
  place: Place;
  classes: readonly DiscountClass[];
  /** Above the last limit. */
  above: { name: string; pays: string };
  family: string;
  income: string;
  /** The day the clinic began to use each year's guidelines, by year. A year this page does not hold is kept. */
  guidelines: Readonly<Record<string, string>>;
  /** The clinic's own wording for the printed sheet. */
  sheet: string;
  saved: string;
}

export const limitText = (tenths: bigint): string => `${tenths / 10n}${tenths % 10n === 0n ? '' : `.${tenths % 10n}`}`;

/** A day of the calendar written "2026-03-01". */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const day = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
}

export function fileText(c: Clinic): string {
  const file = {
    kind: KIND,
    version: VERSION,
    note: 'A clinic’s own sliding fee schedule, for Sliding Fee at clinx.org/tools/sliding-fee/. Open it there to use or change it. It holds no patient information.',
    clinic: c.clinic,
    place: c.place,
    classes: c.classes.map((k) => ({ name: k.name, upToPercent: limitText(k.upTo), pays: k.pays })),
    above: c.above,
    family: c.family,
    income: c.income,
    guidelines: c.guidelines,
    sheet: c.sheet,
    saved: c.saved,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** "river-town-dental-sliding-fee-schedule.json": the whole name of the clinic and its schedule, never a patient's. */
export function fileName(clinic: string): string {
  const own = clinic.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, LONGEST.clinic).replace(/-+$/, '');
  return `${own === '' ? '' : `${own}-`}sliding-fee-schedule.json`;
}

/** What is wrong with a schedule, by the part it is in. The set-up and the opened file are held to the same rules. */
export function scheduleProblems(classes: readonly { name: string; upTo: string; pays: string }[], above: { name: string }): readonly { at: number; part: 'name' | 'upTo'; say: string }[] {
  const problems: { at: number; part: 'name' | 'upTo'; say: string }[] = [];
  const names = new Map<string, number>();
  let last = 0n;
  const name = (at: number, text: string): void => {
    const key = text.trim().toLowerCase();
    if (key === '') problems.push({ at, part: 'name', say: 'Give the class a name.' });
    else if (names.has(key)) problems.push({ at, part: 'name', say: 'Another class has this name.' });
    else names.set(key, at);
  };
  classes.forEach((k, at) => {
    name(at, k.name);
    const limit = readLimit(k.upTo);
    if (limit.kind === 'blank') problems.push({ at, part: 'upTo', say: 'Type where the class ends, in percent.' });
    else if (limit.kind === 'bad') problems.push({ at, part: 'upTo', say: limit.say });
    else if (limit.value <= last) problems.push({ at, part: 'upTo', say: `Type more than ${limitText(last)}, where the class before it ends.` });
    else last = limit.value;
  });
  name(classes.length, above.name);
  return problems;
}

/** The two limits of the federal rule for health centers, 42 CFR 51c.303(f), in tenths of a percent of the guideline. */
export const FEDERAL_ENDS = [1000n, 2000n] as const;

/**
 * What looks like a slip in a schedule that is whole: 10 typed for 100, where a class starts and not where it
 * ends, dollars for percents. It is said once, when the schedule is saved or opened, and it stops nothing: a
 * clinic that is not under the federal rule may have other limits.
 */
export function limitsDoubt(classes: readonly { upTo: bigint }[]): string | null {
  const last = classes.at(-1)!.upTo;
  const found = [classes.every((k) => k.upTo !== FEDERAL_ENDS[0]) && 'No class ends at 100%.', last !== FEDERAL_ENDS[1] && `The last class ends at ${limitText(last)}%.`].filter((s) => s !== false);
  return found.length === 0 ? null : `${found.join(' ')} The federal rule for health centers sets limits at 100% and 200%. A clinic outside that rule may use others. Check this schedule against your policy.`;
}

/** "foreign": not a file of this page at all, so the reader may still have to type the schedule. */
export type Opened = { kind: 'ok'; clinic: Clinic } | { kind: 'bad'; say: string; foreign?: true };
const refuse = (say: string): Opened => ({ kind: 'bad', say });
const foreign = (): Opened => ({ kind: 'bad', say: NOT_OURS, foreign: true });
const NOT_OURS = 'This is not a schedule saved by this page. Look for a file whose name ends in “sliding-fee-schedule.json”.';
const damaged = (what: string): Opened => refuse(`This schedule file is damaged or was changed by hand: ${what}. Nothing was taken from it. Use another copy, or set the schedule up again.`);

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function openFile(text: string): Opened {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return text.includes(`"${KIND}"`) ? damaged('part of it is missing') : foreign();
  }
  if (!record(file) || file.kind !== KIND) return foreign();
  if (typeof file.version === 'number' && Number.isInteger(file.version) && file.version > VERSION) return refuse('This file was saved by a newer copy of this page. Load the page again and open it once more.');
  if (file.version !== VERSION) return damaged('it does not say which version it is');

  const texts: Record<string, string> = {};
  for (const part of ['clinic', 'family', 'income', 'sheet'] as const) {
    const value = file[part];
    if (typeof value !== 'string' || value.length > LONGEST[part]) return damaged(`the part called “${part}” is missing or too long`);
    texts[part] = value;
  }
  const place = PLACES.find((p) => p === file.place);
  if (place === undefined) return damaged('it does not say which guidelines the clinic uses');

  const rows: { name: string; upTo: string; pays: string }[] = [];
  if (!Array.isArray(file.classes) || file.classes.length === 0 || file.classes.length > MOST_CLASSES) return damaged(`it needs 1 to ${MOST_CLASSES} classes with a limit`);
  for (const [i, k] of (file.classes as unknown[]).entries()) {
    if (!record(k) || typeof k.name !== 'string' || typeof k.upToPercent !== 'string' || typeof k.pays !== 'string' || k.name.length > LONGEST.name || k.pays.length > LONGEST.pays) return damaged(`class ${i + 1} is not whole`);
    rows.push({ name: k.name, upTo: k.upToPercent, pays: k.pays });
  }
  const above = file.above;
  if (!record(above) || typeof above.name !== 'string' || typeof above.pays !== 'string' || above.name.length > LONGEST.name || above.pays.length > LONGEST.pays) return damaged('the class above the last limit is not whole');
  const [problem] = scheduleProblems(rows, { name: above.name });
  if (problem) return damaged(`${problem.at < rows.length ? `class ${problem.at + 1}` : 'the class above the last limit'} has a wrong ${problem.part === 'name' ? 'name' : 'limit'}`);

  if (!record(file.guidelines)) return damaged('the days for the guidelines are missing');
  const guidelines: Record<string, string> = {};
  for (const [year, day] of Object.entries(file.guidelines)) {
    if (!/^20\d{2}$/.test(year) || typeof day !== 'string' || !isDay(day)) return damaged('a day for the guidelines is not a date');
    guidelines[year] = day;
  }
  if (typeof file.saved !== 'string' || !isDay(file.saved)) return damaged('the day it was saved is missing');

  return {
    kind: 'ok',
    clinic: {
      clinic: texts.clinic!,
      place,
      classes: rows.map((k) => {
        const limit = readLimit(k.upTo);
        return { name: k.name, upTo: limit.kind === 'ok' ? limit.value : 0n, pays: k.pays };
      }),
      above: { name: above.name, pays: above.pays },
      family: texts.family!,
      income: texts.income!,
      guidelines,
      sheet: texts.sheet!,
      saved: file.saved,
    },
  };
}
