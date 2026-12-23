// Whether the text has a line for what a coded entry names. A code can point to the wrong line, and a flag
// on the wrong line turns one allergy into another. So a line counts only when it holds a word of the name.
// For allergies and medicines two more rules hold: one line counts for one entry, and a line that says
// there are no allergies never counts for a named one.
import { type El, tidy, under, wordsIn } from './xml';

/** Words that stand in many names and say nothing about one of them. */
export const COMMON = new Set('disorder finding procedure observation status assertion problem concern active inactive completed information unknown other sender value oral tablet code given range normal patient'.split(' '));
const COMMON_HERE = new Set([...COMMON, ...'capsule allergy allergic allergies propensity adverse reaction reactions substance known extended release solution injection intolerance medication medications medicine problems actuat hydrochloride sodium product unspecified chronic drug food for and the not none with'.split(' ')]);

/** The words that tell one name from another: those of four letters or more, or of three when it has no longer one ("Egg"). */
export function telling(names: readonly string[]): string[] {
  const words = names.flatMap((name) => name.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((word) => !COMMON_HERE.has(word) && !/^\d+$/.test(word));
  const long = words.filter((word) => word.length > 3);
  return long.length ? long : words;
}

/** A line that says there are no allergies, and names no exception. */
export const noAllergies = (line: string): boolean => /\b(no|nil|denies)( \w+){0,4}? allerg|^(none|nil)( \w+){0,2}\.?$|\bnk[df]?a\b/i.test(line) && !/\b(except|other than|apart from|besides|but)\b/i.test(line);

/** The lines of a text as a reader takes them in, without the headings of its tables. */
export function linesOf(text: El): string[] {
  const line = (el: El): boolean => ['tr', 'item', 'paragraph'].includes(el.name);
  return [...under(text)].filter((el) => line(el) && el.up?.name !== 'thead' && ![...under(el)].some(line)).map((el) => tidy(wordsIn(el, ' ')).toLowerCase());
}

export interface Wanted {
  /** The telling words of its names. */
  words: string[];
  allergy: boolean;
  /** The lines its codes point to. */
  points: string[];
}

/** For each allergy or medicine, whether the text has a line for it. */
export function match(wanted: readonly Wanted[], lines: readonly string[], whole: string): boolean[] {
  const taken = new Set<string>();
  const inLine = (line: string, one: Wanted): string[] => (one.allergy && noAllergies(line) ? [] : one.words.filter((word) => line.includes(word)));
  const take = (at: number, one: Wanted): void => inLine(lines[at] ?? '', one).forEach((word) => taken.add(`${at} ${word}`));
  const pointed = wanted.map((one) => one.points.find((line) => inLine(line, one).length > 0));
  pointed.forEach((line, i) => line !== undefined && take(lines.indexOf(line), wanted[i]!));
  return wanted.map((one, i) => {
    if (one.points.length) return pointed[i] !== undefined;
    const at = lines.findIndex((line, n) => inLine(line, one).some((word) => !taken.has(`${n} ${word}`)));
    take(at, one);
    // Words that stand outside every table, list and paragraph have no lines to count.
    return at >= 0 || (!lines.some((line) => one.words.some((word) => line.includes(word))) && inLine(whole, one).length > 0);
  });
}
