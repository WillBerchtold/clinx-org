/**
 * The words of the state 340B laws and of the bills that name 340B, for the wording search in the server for
 * assistants (worker/mcp/wording.js) and for anyone who wants the texts: one file, served as it stands.
 *
 * In plain words: the official text of each law, of each bill in the bills table and of the sections of state codes
 * the laws lean on, with the menus, page numbers and printed summaries of the saved pages taken out by rule. clinx-mcp writes it
 * (scripts/make-wording.mjs); docs/publishing.md says when to make it again. scripts/check-data.mjs fails when a law
 * in the table is missing from it, and says when the bills table has moved past it.
 */
export const WORDING_JSON = '/data/340b-wording.json';
/** The table behind /bills/family/, which the server for assistants also reads. */
export const FAMILY_JSON = '/data/340b-bill-family.json';

export interface WordingText {
  id: string;
  of: 'law' | 'section' | 'bill';
  /** Other numbers with the very same words, each with its own link. */
  same_text_as?: { id: string; url: string }[];
}
export interface Wording {
  laws_version: string;
  bills_retrieved: string;
  not_held: { id: string; why: string }[];
  texts: WordingText[];
}

function raw(modules: Record<string, string>, name: string): string {
  const text = Object.values(modules)[0];
  if (text === undefined) throw new Error(`${name} is missing`);
  return text;
}

export const wordingText = (): string =>
  raw(import.meta.glob('../data/wording/340b-wording.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>, 'src/data/wording/340b-wording.json');
export const familyText = (): string =>
  raw(import.meta.glob('../data/bill-family/340b-bill-family.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>, 'src/data/bill-family/340b-bill-family.json');

let held: Wording | undefined;
export const wording = (): Wording => (held ??= JSON.parse(wordingText()) as Wording);

/** How many texts of each kind the file holds: laws and bills by their ids, sections one by one. */
export function wordingCounts(): { laws: number; bills: number; sections: number } {
  const ids = (of: WordingText['of']): number => new Set(wording().texts.filter((t) => t.of === of).flatMap((t) => [t.id, ...(t.same_text_as ?? []).map((twin) => twin.id)])).size;
  return { laws: ids('law'), bills: ids('bill'), sections: wording().texts.filter((t) => t.of === 'section').length };
}
