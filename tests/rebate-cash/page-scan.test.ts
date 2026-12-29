import { describe, expect, it } from 'vitest';
import page from '../../src/pages/tools/rebate-cash/index.astro?raw';
import css from '../../src/styles/rebate-cash.css?raw';

// Rebate Cash promises that the figures typed into it are not sent and not kept. This scan reads the page, its
// scripts and its styles as text and looks for anything that could break that.
const scripts = import.meta.glob<string>('../../src/scripts/rebate-cash/*.ts', { query: '?raw', import: 'default', eager: true });
const sources = new Map<string, string>(Object.entries(scripts).map(([path, text]) => [path.replace('../../', ''), text]));

describe('Rebate Cash: source scan of the page', () => {
  it('finds the page scripts', () => {
    expect([...sources.keys()].sort()).toEqual(['src/scripts/rebate-cash/engine.ts', 'src/scripts/rebate-cash/link.ts', 'src/scripts/rebate-cash/main.ts', 'src/scripts/rebate-cash/pass-on.ts', 'src/scripts/rebate-cash/words.ts']);
  });

  for (const word of ['fetch' + '(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'importScripts', 'import(', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'eval(']) {
    it(`no file contains ${word}`, () => {
      for (const [name, text] of [...sources, ['the page', page] as const, ['the styles', css] as const]) expect(text.includes(word), `${name} contains ${word}`).toBe(false);
    });
  }

  it('has no form to send, no style or on* attribute, and no outside address in its scripts', () => {
    expect(/<form\b/.test(page)).toBe(false);
    expect(/\sstyle=/.test(page)).toBe(false);
    expect(/\son[a-z]+=/.test(page)).toBe(false);
    for (const [name, text] of sources) expect(/https?:\/\//.test(text), name).toBe(false);
  });

  it('takes every color from the tokens', () => {
    expect(/#[0-9a-fA-F]{3,8}\b/.test(css)).toBe(false);
    expect(/\brgba?\(|\bhsla?\(|url\(/.test(css)).toBe(false);
  });
});
