import { describe, expect, it } from 'vitest';
import { inlineHtml, parseSections } from '../src/lib/doc-blocks';
import { renderInline, renderSections } from '../src/lib/markdown';

describe('an outside document as blocks', () => {
  const file = '# Title\n\nIntro.\n\n## One\n\nShort lead:\n\n| A | B |\n|---|---|\n| `x` | y |\n\n### Sub\n\n- item\n  carried on\n';

  it('gives each section its blocks, with the text as the document wrote it', () => {
    const [, one] = parseSections(file);
    expect(one!.blocks).toEqual([
      { kind: 'p', text: 'Short lead:' },
      { kind: 'table', caption: 'One: Short lead', head: ['A', 'B'], rows: [['`x`', 'y']] },
      { kind: 'h3', id: 'sub', text: 'Sub' },
      { kind: 'list', items: ['item carried on'] },
    ]);
  });

  it('cuts a document into the same sections as the converter for the other pages', () => {
    expect(parseSections(file).map((s) => [s.id, s.title])).toEqual(renderSections(file).map((s) => [s.id, s.title]));
  });
});

describe('inlineHtml', () => {
  it('escapes the text, and never lets a mark cross a code span', () => {
    expect(inlineHtml('a **b** `c` <d>')).toBe('a <strong>b</strong> <code>c</code> &lt;d&gt;');
    expect(inlineHtml('**a `b** c`')).toBe('**a <code>b** c</code>');
  });

  it('agrees with the other converter on a line whose marks do not cross', () => {
    const line = 'a <b> & `c` **d** [e](f)';
    expect(inlineHtml(line)).toBe(renderInline(line));
  });
});
