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

  it('draws a link to a web address, and an autolink with its angle brackets kept, as a link with the same text; any other link as its text', () => {
    expect(inlineHtml('See [the 2025 report](https://www.health.mn.gov/data/340b/docs/2025report.pdf).')).toBe('See <a href="https://www.health.mn.gov/data/340b/docs/2025report.pdf">the 2025 report</a>.');
    expect(inlineHtml('<https://gmcboard.vermont.gov/node/24841>')).toBe('&lt;<a href="https://gmcboard.vermont.gov/node/24841">https://gmcboard.vermont.gov/node/24841</a>&gt;');
    expect(inlineHtml('[a file](data/x.csv) and [mail](mailto:a@b.c) and [js](javascript:void)')).toBe('a file and mail and js');
    expect(inlineHtml('<ftp://a.example/x> <data:text/html,x>')).toBe('&lt;ftp://a.example/x&gt; &lt;data:text/html,x&gt;');
    expect(inlineHtml('`<https://a.example/x>`')).toBe('<code>&lt;https://a.example/x&gt;</code>');
  });

  it('escapes the href: an ampersand, and a quote never closes the attribute', () => {
    expect(inlineHtml('<https://a.example/x?y=1&z=2>')).toBe('&lt;<a href="https://a.example/x?y=1&amp;z=2">https://a.example/x?y=1&amp;z=2</a>&gt;');
    expect(inlineHtml('[t](https://a.example/"onmouseover="x)')).not.toMatch(/href="[^"]*"onmouseover/);
    expect(inlineHtml('<https://a.example/"x>')).not.toContain('<a ');
  });

  it('agrees with the other converter on a line whose marks do not cross', () => {
    const line = 'a <b> & `c` **d** [e](f)';
    expect(inlineHtml(line)).toBe(renderInline(line));
  });
  it('ends a link\'s address at its own closing parenthesis, inside parentheses', () => {
    expect(inlineHtml('website ([https://a.example/x](https://a.example/x)) and')).toBe('website (<a href="https://a.example/x">https://a.example/x</a>) and');
  });
});
