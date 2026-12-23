import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import page from '../../src/pages/tools/pharmacy-payments/index.astro?raw';

// Pharmacy Payments promises that a file never leaves the computer, that columns that look like patients are
// left out, and that nothing is kept unless the person asks. This scan reads the page, its scripts and its
// styles as text and looks for anything that could break that.
// The styles are read from the disk: the test runner gives an import of a style sheet as an empty text.
const css = readFileSync('src/styles/pharmacy-payments.css', 'utf8');
const folder = 'src/scripts/pharmacy-payments/';
const loaded = import.meta.glob<string>('../../src/scripts/pharmacy-payments/**/*.ts', { query: '?raw', import: 'default', eager: true });
const scripts = new Map(Object.entries(loaded).map(([path, text]) => [path.replace('../../', ''), text]));
const read = (name: string): string => {
  const text = scripts.get(folder + name);
  if (text === undefined) throw new Error(`not loaded: ${name}`);
  return text;
};
const files = new Map([...scripts, ['the page', page], ['the styles', css]]);

describe('Pharmacy Payments: source scan of the page', () => {
  it('finds the scripts and the styles', () => {
    expect(css.length).toBeGreaterThan(1000);
    expect([...scripts.keys()].map((path) => path.replace(folder, '')).sort()).toEqual(['engine/amounts.ts', 'engine/columns.ts', 'engine/compare.ts', 'engine/ndc.ts', 'engine/prices.ts', 'engine/sample.ts', 'engine/table.ts', 'format.ts', 'main.ts', 'protocol.ts', 'remember.ts', 'report.ts', 'selftest.ts', 'ui.ts', 'worker.ts']);
  });
  for (const word of ['fetch' + '(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'importScripts', 'sessionStorage', 'indexedDB', 'document.cookie', 'innerHTML', 'eval(', 'console.']) {
    it(`no file contains ${word}`, () => {
      for (const [name, text] of files) expect(text.includes(word), `${name} contains ${word}`).toBe(false);
    });
  }
  it('one file names the browser’s storage, once, and writes there only when the box is ticked', () => {
    for (const [name, text] of files) expect(text.includes('localStorage'), name).toBe(name === `${folder}remember.ts`);
    expect(read('remember.ts').split('localStorage')).toHaveLength(2);
    const main = read('main.ts');
    expect(main.match(/\bremember\(/g)).toHaveLength(1);
    expect(main).toMatch(/if \([^\n]*'pp-remember'\)\.checked\)[^\n]*= remember\(/);
  });
  it('the one thing loaded after the page’s own scripts is the whole price list, before any file is opened', () => {
    const uses = [...scripts].filter(([, text]) => /\bimport\(/.test(text)).map(([name]) => name);
    expect(uses).toEqual([`${folder}worker.ts`]);
    expect(read('worker.ts').match(/\bimport\([^)]*\)/g)).toEqual(['import(/* @vite-ignore */ PRICES)']);
  });
  it('the only worker is the one from this folder', () => {
    const main = read('main.ts');
    expect(main.split('new Worker(')).toHaveLength(2);
    expect(main).toContain("new Worker(new URL('./worker.ts', import.meta.url)");
  });
  it('the page has no style attribute, on* attribute or outside address', () => {
    expect(/\sstyle=/.test(page)).toBe(false);
    expect(/\son[a-z]+=/.test(page)).toBe(false);
    for (const [name, text] of files) expect((text.match(/https?:\/\/[^\s'"`<]+/g) ?? []).filter((one) => one !== 'http://www.w3.org/2000/svg'), name).toEqual([]);
  });
  it('the styles take every color from the tokens', () => {
    expect(/#[0-9a-fA-F]{3,8}\b/.test(css.replace(/#pp-[a-z-]+/g, ''))).toBe(false);
    expect(/\brgba?\(|\bhsla?\(|url\(/.test(css)).toBe(false);
  });
  it('every element a script asks for by id is on the page', () => {
    const asked = new Set([...scripts.values()].flatMap((text) => [...text.matchAll(/byId(?:<[^>]+>)?\('([a-z0-9-]+)'/g)].map((m) => m[1]!)));
    expect(asked.size).toBeGreaterThan(20);
    const made = [...[...page.matchAll(/\bid="([a-z0-9-]+)"/g)].map((m) => m[1]!), ...[...page.matchAll(/role: '([a-zA-Z]+)'/g)].map((m) => `pp-role-${m[1]!}`)];
    for (const id of asked) expect([...made, 'pp-steps', 'pp-body'].includes(id), `the page has no #${id}`).toBe(true);
    expect(new Set(made).size).toBe(made.length);
  });
  it('every column a script asks about has its question on the page, once', () => {
    const roles = [...read('remember.ts').match(/const ROLES[^\n]+/)![0].matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]!);
    expect([...page.matchAll(/role: '([a-zA-Z]+)'/g)].map((m) => m[1]!).sort()).toEqual(roles.sort());
  });
  it('step 2 says which names will be in the tables, above the lists, and none of it goes on paper', () => {
    const at = page.indexOf('These names will be in the tables, on paper and in the saved file. If one of them is a person, choose another column, or none.');
    expect(at).toBeGreaterThan(page.indexOf('id="pp-step-2"'));
    expect(page.indexOf('id="pp-names-lists"')).toBeGreaterThan(at);
    expect(page.indexOf('id="pp-step-3"')).toBeGreaterThan(page.indexOf('id="pp-names-lists"'));
    for (const id of ['pp-names-h', 'pp-look-h']) expect(page).toMatch(new RegExp(`<section [^>]*class="pp-look[ "][^>]*aria-labelledby="${id}"`));
    const print = css.slice(css.indexOf('@media print'));
    expect(print).toMatch(/\.pp-look,\s*\.pp-from\s*\{\s*display: none;/);
  });
  it('the page never promises more than the tool does', () => {
    for (const [name, text] of files) expect(/leaves? patient columns out|columns about patients are left out/i.test(text), name).toBe(false);
    for (const [name, text] of files) expect(/anonymi[sz]ed|de-identified|HIPAA|\bsafe\b|\bsecure\b|guarantee|underpaid|overpaid|\bowed\b/i.test(text), name).toBe(false);
  });
});
