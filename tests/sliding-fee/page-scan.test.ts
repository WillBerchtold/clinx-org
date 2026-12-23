import { describe, expect, it } from 'vitest';
import page from '../../src/pages/tools/sliding-fee/index.astro?raw';
import css from '../../src/styles/sliding-fee.css?raw';

// Sliding Fee promises that a family's numbers are not sent and not kept. This scan reads the page, its
// scripts and its styles as text and looks for anything that could break that.
const scripts = import.meta.glob<string>('../../src/scripts/sliding-fee/*.ts', { query: '?raw', import: 'default', eager: true });
const sources = new Map<string, string>(Object.entries(scripts).map(([path, text]) => [path.replace('../../', ''), text]));

describe('Sliding Fee: source scan of the page', () => {
  it('finds the page scripts', () => {
    expect([...sources.keys()].sort()).toEqual(['clinic', 'engine', 'example', 'main', 'manual', 'words'].map((name) => `src/scripts/sliding-fee/${name}.ts`));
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

  it('says which class holds an income, and never that a family qualifies', () => {
    for (const [name, text] of [...sources, ['the page', page] as const]) {
      const words = text.replace(/\/\*[\s\S]*?\*\//g, '').replaceAll('“eligibility for services including criteria for partial payment schedules”', '');
      expect(/qualif|eligib/i.test(words), name).toBe(false);
    }
  });

  it('takes every color from the tokens', () => {
    expect(/#[0-9a-fA-F]{3,8}\b/.test(css)).toBe(false);
    expect(/\brgba?\(|\bhsla?\(|url\(/.test(css)).toBe(false);
  });
});
