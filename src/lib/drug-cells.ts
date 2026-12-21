import { formatDate, type DrugRow } from './data';
import { ndcKey, formatNdc } from './drug-groups';
import { CLAIMS_WORDS, claimsSortValue } from './drugs';
import { fdaNameForCell, fdaShown, type FdaName, type FdaNames } from './fda-names';
import { filedDrugShown } from './filed-drug-display';
import type { Cell } from './kit';
import { drawFigure } from './money';

/**
 * The cells of a drug row, drawn one way on the page of one filing and on the page of all filers. A claim
 * count of 1 to 5 is never held (see drugs.ts), so none can reach a cell: a row whose count is left out says
 * so in words and sorts by one fixed value.
 */

export const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Each code of an NDC cell in its other spelling: `00169413212` for `00169-4132-12`, and the other way round. */
export function codeSpellings(ndcAsFiled: string): string[] {
  return ndcAsFiled.split(',').flatMap((part) => {
    const code = part.trim();
    const key = ndcKey(code);
    if (key !== null) return [code === key ? formatNdc(key) : key];
    return /^[0-9][0-9-]*-[0-9]+$/.test(code) ? [code.replaceAll('-', '')] : [];
  });
}

/** A filer's name for a drug as typed, when the page draws it another way (capitals aside: a search ignores them). */
export function typedName(nameAsFiled: string): string[] {
  return nameAsFiled === '' || nameAsFiled.toLowerCase() === filedDrugShown(nameAsFiled).toLowerCase() ? [] : [nameAsFiled];
}

/** Words a search should find in a row that the row does not show. They are in the page, not drawn and not read aloud. */
export function hiddenWords(words: readonly string[]): string {
  return words.length === 0 ? '' : `<span hidden> ${escapeHtml(words.join(' '))}</span>`;
}

/** The name as filed, its code as filed under it. */
export function filedNameCell(nameAsFiled: string, ndcAsFiled: string): Exclude<Cell, string> {
  const shown = nameAsFiled === '' ? '' : filedDrugShown(nameAsFiled);
  return {
    text: shown,
    marked: `${shown === '' ? '(no name printed)' : escapeHtml(shown)}${hiddenWords([...typedName(nameAsFiled), ...codeSpellings(ndcAsFiled)])}`,
    sub: ndcAsFiled.trim(),
  };
}

/** What the FDA's directory lists for a code, in one line under the listed name: ingredient, strength, form, labeler. */
export function fdaListing(name: FdaName): { title: string; line: string } {
  const s = fdaShown(name);
  const line = [
    s.generic,
    s.strength,
    s.form,
    s.labeler,
    name.match === 'product' ? 'the product is listed, not this package' : '',
    name.kept ? `no longer in the directory; as listed on ${formatDate(name.listedOn)}` : '',
  ].filter((part) => part !== '');
  return { title: s.title, line: line.join(' · ') };
}

/** The FDA's listing for a row's code; "None" when the code is not one 11-digit code or was never listed. */
export function fdaCell(names: FdaNames, ndcAsFiled: string): Cell {
  const name = fdaNameForCell(names, ndcAsFiled);
  if (name === null) return 'None';
  const { title, line } = fdaListing(name);
  return { text: title, ...(line === '' ? {} : { sub: line }) };
}

/** A claims cell: the count as filed, or the words for a count that is left out. */
export function claimsCell(r: Pick<DrugRow, 'claims' | 'claimsStatus' | 'claimsAsFiled'>): Exclude<Cell, string> {
  const value = Number(claimsSortValue(r.claimsStatus, r.claims));
  return r.claimsStatus === 'count' ? { text: drawFigure(r.claimsAsFiled), value } : { text: CLAIMS_WORDS[r.claimsStatus], value };
}
