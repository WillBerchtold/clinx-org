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

  it('draws a link to a web address as a link, and any other link as its text', () => {
    expect(inlineHtml('See [the 2025 report](https://www.health.mn.gov/data/340b/docs/2025report.pdf).')).toBe('See <a href="https://www.health.mn.gov/data/340b/docs/2025report.pdf">the 2025 report.</a>');
    expect(inlineHtml('[t](https://a.example/x), or [t](https://a.example/y) and')).toBe('<a href="https://a.example/x">t</a>, or <a href="https://a.example/y">t</a> and');
    expect(inlineHtml('[a file](data/x.csv), [mail](mailto:a@b.c) and [js](javascript:void)')).toBe('a file, mail and js');
    expect(inlineHtml('`[t](https://a.example/x)`')).toBe('<code>[t](https://a.example/x)</code>');
  });

  it('ends the address at its own closing parenthesis, inside parentheses', () => {
    expect(inlineHtml('website ([https://a.example/x](https://a.example/x)) and')).toBe('website (<a href="https://a.example/x">https://a.example/x</a>) and');
  });

  it('escapes the address: an ampersand is written out, and a quote never closes the attribute', () => {
    expect(inlineHtml('[t](https://a.example/x?y=1&z=2)')).toBe('<a href="https://a.example/x?y=1&amp;z=2">t</a>');
    expect(inlineHtml('[t](https://a.example/"onmouseover="x)')).toBe('t');
  });

  it('agrees with the other converter on a line whose marks do not cross', () => {
    const line = 'a <b> & `c` **d** [e](f)';
    expect(inlineHtml(line)).toBe(renderInline(line));
  });
});
