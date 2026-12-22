import { describe, expect, it } from 'vitest';
import { claimsCell, codeSpellings, escapeHtml, filedNameCell, hiddenWords, typedName } from '../src/lib/drug-cells';
import { LEFT_OUT_SORT } from '../src/lib/drugs';
import { typedHtml } from '../src/lib/workbook';

/** The words a search reads in a cell: its text and what it carries without drawing it. */
const read = (cell: { marked?: string; sub?: string }): string => `${cell.marked ?? ''} ${cell.sub ?? ''}`.replace(/<[^>]*>/g, ' ').toLowerCase();

describe('the cells of a drug row', () => {
  it('let a search find a code with its dashes or without them, whole or in part', () => {
    expect(codeSpellings('00169-4132-12')).toEqual(['00169413212']);
    expect(codeSpellings('00169413212')).toEqual(['00169-4132-12']);
    const words = read(filedNameCell('INSULIN LISPRO', '00002-1434-80'));
    for (const typed of ['00002-1434-80', '00002143480', '000021434', '1434-80', 'insulin']) expect(words, typed).toContain(typed);
    expect(words).not.toContain('00003');
  });

  it('read every code of a cell that lists several, and guess none that is short', () => {
    expect(codeSpellings('00006027731, 6027754')).toEqual(['00006-0277-31']);
    expect(codeSpellings('')).toEqual([]);
  });

  it('keep a name as typed for the search when the page draws it another way', () => {
    expect(typedName('')).toEqual([]);
    const name = 'OZEMPIC 2MG/3ML';
    const cell = filedNameCell(name, '');
    expect(read(cell)).toContain(name.toLowerCase());
  });

  it('print a filer\'s text as text, never as markup', () => {
    expect(escapeHtml('<b>"A" & B</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; B&lt;/b&gt;');
    expect(hiddenWords(['<i>'])).not.toContain('<i>');
    expect(filedNameCell('<script>x</script>', '1').marked).not.toContain('<script>');
    expect(typedHtml(' <b>One</b>\n  two & "three" ')).toBe('&lt;b&gt;One&lt;/b&gt;<br>two &amp; &quot;three&quot;');
  });

  it('give a count that is left out its words and one value to sort by', () => {
    expect(claimsCell({ claims: null, claimsStatus: 'fewer_than_6', claimsAsFiled: '' })).toEqual({ text: 'fewer than 6', value: Number(LEFT_OUT_SORT) });
    expect(claimsCell({ claims: null, claimsStatus: 'beside_small', claimsAsFiled: '' })).toEqual({ text: 'not shown', value: Number(LEFT_OUT_SORT) });
    expect(claimsCell({ claims: 1204, claimsStatus: 'count', claimsAsFiled: '1204' })).toEqual({ text: '1,204', value: 1204 });
  });
});
