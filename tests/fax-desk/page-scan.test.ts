import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import page from '../../src/pages/tools/fax-desk/index.astro?raw';
import css from '../../src/styles/fax-desk.css?raw';
import notice from '../../NOTICE.md?raw';
import licenses from '../../vendor/LICENSES.txt?raw';
import vendorNotes from '../../vendor/README.md?raw';
import vendor from '../../vendor/vendor.json';

// The Fax Desk promises that a fax never leaves the computer and that nothing is kept. This scan reads the
// page, its scripts and its styles as text and looks for anything that could break that. The browser test
// (tests/browser/fax-desk.mjs) watches the page at work.
const loaded = import.meta.glob<string>(['../../src/scripts/fax-desk/*.ts', '../../src/scripts/fax-desk/engine/*.ts'], { query: '?raw', import: 'default', eager: true });
const sources = new Map<string, string>(Object.entries(loaded).map(([path, text]) => [path.replace('../../src/scripts/fax-desk/', ''), text]));
const scripts = [...sources.keys()];
sources.set('page', page);
sources.set('css', css);
const read = (f: string): string => sources.get(f) ?? '';
const onPage = ['main.ts', 'sort.ts', 'ui.ts'];

describe('Fax Desk: source scan', () => {
  it('finds the scripts', () => {
    expect(scripts.filter((f) => !f.startsWith('engine/')).sort()).toEqual(['desk.ts', 'main.ts', 'pictures.ts', 'protocol.ts', 'sort.ts', 'state.ts', 'ui.ts', 'worker.ts']);
  });

  for (const word of ['fetch' + '(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'importScripts', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'caches', 'document.title', 'pushState', 'replaceState', 'innerHTML', 'eval(', 'new Function']) {
    it(`no file uses ${word}`, () => {
      for (const [name, text] of sources) expect(text.includes(word), `${name} uses ${word}`).toBe(false);
    });
  }

  it('goes to no other address: the one use of location is to load the page anew when the Back button brings it back', () => {
    const uses = [...sources].flatMap(([name, text]) => [...text.matchAll(/.*\blocation\b.*/g)].map((m) => `${name}: ${m[0].trim()}`));
    expect(uses).toEqual(['main.ts: if (event.persisted) window.location.reload();']);
    expect(read('main.ts')).toContain("window.addEventListener('pagehide', leave);");
  });

  it('writes nothing to the console', () => {
    for (const f of scripts) for (const word of ['console.log', 'console.info', 'console.warn', 'console.error', 'console.debug']) expect(read(f).includes(word), f).toBe(false);
    // The worker turns the console off before the library is loaded.
    expect(read('worker.ts')).toContain("for (const word of ['log', 'info', 'warn', 'error', 'debug'] as const) console[word] = () => {};");
  });

  it('loads code from its own folder and from vendor/ only', () => {
    const loads = scripts.flatMap((f) => [...read(f).matchAll(/\bimport\(([^)]*)\)/g)].map((m) => `${f}: ${m[1]!.replace(/\/\*.*?\*\//, '').trim()}`));
    expect(loads.sort()).toEqual(['pictures.ts: PDFJS', 'worker.ts: PDF_LIB']);
    const workers = scripts.flatMap((f) => [...read(f).matchAll(/new Worker\(([^,]*(?:, import\.meta\.url\))?)/g)].map((m) => `${f}: ${m[1]!}`));
    expect(workers.sort()).toEqual(["main.ts: new URL('./worker.ts', import.meta.url)", 'pictures.ts: PDFJS_WORKER']);
    const vendored = scripts.flatMap((f) => [...read(f).matchAll(/vendor\/([\w.-]+)\?url/g)].map((m) => m[1]!));
    expect(vendored.sort()).toEqual(vendor.files.map((f) => f.file).sort());
  });

  it('the page has no style attribute, on* attribute or outside address', () => {
    expect(/\sstyle=/.test(page)).toBe(false);
    expect(/\son[a-z]+=/.test(page)).toBe(false);
    expect(/https?:\/\//.test(page)).toBe(false);
    for (const f of scripts) for (const address of read(f).match(/https?:\/\/[^\s'"`<]+/g) ?? []) expect(address, f).toBe('http://www.w3.org/2000/svg');
  });

  it('the styles take every color from the tokens', () => {
    expect(/#[0-9a-fA-F]{3,8}\b/.test(css)).toBe(false);
    expect(/\brgba?\(|\bhsla?\(/.test(css)).toBe(false);
    expect(/url\(/.test(css)).toBe(false);
  });

  it('every element a script asks for by id is on the page', () => {
    const asked = new Set(onPage.flatMap((f) => [...read(f).replace(/class: '[^']*'/g, '').matchAll(/'(fd-[a-z0-9-]+)'/g)].map((m) => m[1]!)));
    expect(asked.size).toBeGreaterThan(40);
    for (const id of asked) expect(page.includes(`id="${id}"`), `the page has no #${id}`).toBe(true);
    for (const f of onPage) for (const [, name] of read(f).matchAll(/icon\('([a-z-]+)'/g)) expect(page.includes(`id="fd-i-${name}"`), name).toBe(true);
  });

  it('the page never promises more than the tool does', () => {
    for (const text of [page, read('main.ts'), read('sort.ts')]) expect(/anonymi[sz]ed|de-identified|HIPAA|\bsafe\b|\bsecure\b|guarantee|virus|redact/i.test(text)).toBe(false);
    expect(page).toContain('It does not black out words');
    expect(page).toContain('It is not a medical record');
  });
});

describe('the libraries', () => {
  it('are byte for byte the files on record', () => {
    for (const file of vendor.files) {
      const bytes = readFileSync(`vendor/${file.file}`);
      expect(bytes.length, file.file).toBe(file.bytes);
      expect(createHash('sha256').update(bytes).digest('hex'), file.file).toBe(file.sha256);
    }
  });
  it('have their version and license in the notes', () => {
    for (const file of vendor.files) {
      expect(vendorNotes).toContain(`\`${file.package}\` ${file.version}`);
      expect(notice).toContain(file.version);
    }
    expect(notice).toContain('Apache License 2.0');
  });
  it('have their license texts kept with them, in full, and linked from the page', () => {
    const flat = (text: string): string => text.replace(/^> ?/gm, '').replace(/\s+/g, ' ');
    const permission = 'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND';
    for (const text of [licenses, notice]) {
      expect(flat(text)).toContain('Copyright (c) 2019 Andrew Dillon Permission is hereby granted, free of charge, to any person obtaining a copy');
      expect(flat(text)).toContain(permission);
    }
    expect(flat(licenses).split(permission).length - 1).toBe(4);
    for (const holder of ['(c) 2018 Andrew Dillon', '(c) 2017 Photopea', '(C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn', '(C) 1995-2013 Jean-loup Gailly and Mark Adler', 'Copyright 2024 Mozilla Foundation', '(c) Microsoft Corporation', '(c) 2002-2014, Universite catholique de Louvain (UCL), Belgium']) expect(licenses).toContain(holder);
    expect(licenses).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION');
    expect(licenses).toContain('END OF TERMS AND CONDITIONS');
    expect(page).toContain('href="/tools/fax-desk/licenses.txt"');
  });
});
