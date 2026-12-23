import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import page from '../../src/pages/tools/record-reader/index.astro?raw';

// Record Reader promises that a record never leaves the computer, that nothing of it is kept, and that
// nothing in it is loaded or run. This scan reads the page, its scripts and its styles as text and looks
// for anything that could break that. (The test runner gives an imported style sheet as an empty text.)
const css = readFileSync('src/styles/record-reader.css', 'utf8');
const folder = 'src/scripts/record-reader/';
const loaded = import.meta.glob<string>('../../src/scripts/record-reader/**/*.ts', { query: '?raw', import: 'default', eager: true });
const scripts = new Map(Object.entries(loaded).map(([path, text]) => [path.replace('../../', ''), text]));
const read = (name: string): string => {
  const text = scripts.get(folder + name);
  if (text === undefined) throw new Error(`not loaded: ${name}`);
  return text;
};
const files = new Map([...scripts, ['the page', page], ['the styles', css]]);

describe('Record Reader: source scan of the page', () => {
  it('finds the scripts and the styles', () => {
    expect(css.length).toBeGreaterThan(1000);
    expect([...scripts.keys()].map((path) => path.replace(folder, '')).sort()).toEqual(['draw.ts', 'engine/decode.ts', 'engine/entries.ts', 'engine/header.ts', 'engine/kind.ts', 'engine/match.ts', 'engine/narrative.ts', 'engine/record.ts', 'engine/sample.ts', 'engine/time.ts', 'engine/unzip.ts', 'engine/words.ts', 'engine/xml.ts', 'format.ts', 'limits.ts', 'main.ts', 'open.ts', 'paper.ts', 'protocol.ts', 'second.ts', 'selftest.ts', 'ui.ts', 'view.ts', 'worker.ts']);
  });
  for (const word of ['fetch' + '(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'importScripts', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'document.title', 'history.', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'importNode', 'eval(', 'console.', 'import(', 'location.href', 'window.open', '.assign(document']) {
    it(`no file contains ${word}`, () => {
      for (const [name, text] of files) expect(text.includes(word), `${name} contains ${word}`).toBe(false);
    });
  }
  it('the only worker is the one from this folder', () => {
    const main = read('main.ts');
    expect([...scripts.values()].join('\n').split('new Worker(')).toHaveLength(2);
    expect(main).toContain("new Worker(new URL('./worker.ts', import.meta.url)");
  });
  it('the browser’s own XML reader only checks: one file uses it, and it draws nothing', () => {
    expect([...scripts].filter(([, text]) => text.includes('DOMParser(')).map(([name]) => name)).toEqual([`${folder}second.ts`]);
    expect(read('second.ts')).not.toMatch(/append|replaceChildren|replaceWith|createElement|adoptNode/);
  });
  it('no script sets an address, a source or a style from the record', () => {
    // The one link is the attachment a person asks to save. Its name holds a number and a known ending.
    const links = [...scripts].flatMap(([name, text]) => [...text.matchAll(/\b(?:href|src|srcset|action|cssText)\b\s*[:=][^\n]*|\.style\b[^\n]*/g)].map((m) => `${name.replace(folder, '')}: ${m[0]}`));
    expect(links).toEqual(["main.ts: href: url, download: `attachment-${n}.${kind ?? 'bin'}` });"]);
    expect(read('ui.ts')).toContain("setAttribute('href', `#rr-i-${name}`)");
  });
  it('the page has no style attribute, on* attribute or outside address but the rules it names', () => {
    expect(/\sstyle=/.test(page)).toBe(false);
    expect(/\son[a-z]+=/.test(page)).toBe(false);
    // The scripts name namespaces of the standard, which are names and never opened.
    const names = ['http://www.w3.org/2000/svg', 'http://www.w3.org/2000/xmlns/', 'http://www.w3.org/2001/XMLSchema-instance', 'http://www.w3.org/XML/1998/namespace'];
    for (const [name, text] of files) {
      const found = (text.match(/https?:\/\/[^\s'"`<]+/g) ?? []).filter((one) => !names.includes(one));
      if (name === 'the page') expect(found.every((one) => /^https:\/\/((terminology\.)?hl7\.org|healthit\.gov)\//.test(one)), name).toBe(true);
      else expect(found, name).toEqual([]);
    }
  });
  it('the styles take every color from the tokens', () => {
    expect(/#[0-9a-fA-F]{3,8}\b/.test(css.replace(/#rr-[a-z0-9-]+/g, ''))).toBe(false);
    expect(/\brgba?\(|\bhsla?\(|url\(/.test(css)).toBe(false);
  });
  it('every element a script asks for by id is on the page, or made by the scripts', () => {
    const asked = new Set([...scripts.values()].flatMap((text) => [...text.matchAll(/byId(?:<[^>]+>)?\('([a-z0-9-]+)'/g)].map((m) => m[1]!)));
    expect(asked.size).toBeGreaterThan(15);
    const made = [...page.matchAll(/\b(?:id|heading)="([a-z0-9-]+)"/g)].map((m) => m[1]!);
    for (const id of asked) expect([...made, 'rr-verdict'].includes(id), `the page has no #${id}`).toBe(true);
    expect(new Set(made).size).toBe(made.length);
  });
  it('the page never promises more than the tool does, and never judges for the sender', () => {
    for (const [name, text] of files) {
      expect(/HIPAA|\bsafely\b|\bsecure\b|guarantee|you should take|\bdiagnos(?!\[)/i.test(name.includes('sample') ? '' : text), name).toBe(false);
    }
    for (const name of ['view.ts', 'engine/record.ts', 'engine/entries.ts']) expect(read(name), name).not.toMatch(/['"`][^'"`]*\b(too high|too low|out of range|dangerous|interaction)\b/i);
  });
  it('every sentence the scripts write has a row in the claims table, and no row is about a sentence that is gone', () => {
    // The rows named "written" are about words no built page holds, so the check of the built pages leaves them to this test.
    const table = JSON.parse(readFileSync('reviews/claims-tables/tools-record-reader.json', 'utf8')) as { written: { id: string; text: string; source: string }[] };
    const parts = (text: string): string[] => text.split('…').map((part) => part.trim()).filter((part) => /\p{L}{2}/u.test(part));
    for (const { id, text, source } of table.written) {
      const files_ = [...source.matchAll(/src\/scripts\/record-reader\/[\w/]+\.ts/g)].map((m) => scripts.get(m[0]) ?? '').join('\n');
      for (const part of parts(text)) expect(files_.includes(part), `${id}: no script says "${part}"`).toBe(true);
    }
    const covered = table.written.flatMap(({ text }) => parts(text)).filter((part) => part.length > 12);
    const said = ['engine/record.ts', 'view.ts'].flatMap((name) => read(name).split('\n').filter((line) => /\b(say|foot)\(['"`]|\bline\(.*[A-Z][a-z]+ /.test(line) && !/, (warn|words)\);$/.test(line)));
    expect(said.length).toBeGreaterThan(25);
    for (const line of said) expect(covered.some((part) => line.includes(part)), `no row for: ${line.trim().slice(0, 140)}`).toBe(true);
  });
});
