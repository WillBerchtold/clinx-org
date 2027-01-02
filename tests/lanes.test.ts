import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { whyFull } from '../scripts/deploy/lane.mjs';
import { RECORD_FOLDERS, joinRecords, reached } from '../scripts/deploy/record-pages.mjs';

/** The fast lane (docs/publishing.md, "The two lanes"): which changes may skip building the record pages. */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reach = reached(root);
const same = (path: string): string => readFileSync(join(root, path), 'utf8');
const lane = (...changes: [string, string][]): string => (whyFull(changes, reach, same) ? 'full' : 'small');

describe('which lane a change takes', () => {
  it('sends a change of the main pages, a picture or a review record down the small lane', () => {
    expect(lane(['M', 'src/pages/ai/index.astro'], ['M', 'public/brand/share/ai.png'], ['A', 'reviews/records/a.json'], ['M', 'src/lib/ai-who-pays.ts'])).toBe('small');
  });

  it('builds every page when a record page is made from what changed', () => {
    for (const path of [
      'src/pages/health-centers/records/[key]/index.astro',
      'src/components/hc/RecordsCenterPage.astro',
      'src/layouts/Base.astro',
      'src/styles/tokens.css',
      'src/lib/hc-records.ts',
      'src/data/health-centers/records/centers/010030.json',
      'src/data/health-centers/picture/sites.csv',
      'package-lock.json',
      'astro.config.mjs',
      'scripts/deploy/lane.mjs',
    ]) expect(lane(['M', path]), path).toBe('full');
  });

  it('builds every page when a page or a public file is taken away', () => {
    expect(lane(['D', 'src/pages/ai/policy/index.astro'])).toBe('full');
    expect(lane(['D', 'public/brand/share/ai.png'])).toBe('full');
    expect(lane(['D', 'tests/old.test.ts'])).toBe('small');
  });

  it('looks at the share card list one card at a time', () => {
    const path = 'scripts/brand/share-cards.json';
    const edited = (id: string) => {
      const list = JSON.parse(same(path));
      list.cards.find((c: { id: string }) => c.id === id).alt += ' More.';
      return JSON.stringify(list);
    };
    const why = (id: string) => whyFull([['M', path]], reach, (p: string, old: boolean) => (old ? same(p) : edited(id)));
    expect(why('ai')).toBe('');
    expect(why('health-centers')).not.toBe('');
  });
});

describe('the record pages of the last publish', () => {
  it('fill a build of the main pages, and never replace a file it made', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lanes-'));
    const put = (path: string, text: string): void => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
    for (const folder of RECORD_FOLDERS) put(`kept/${folder}one/index.html`, '<script src="/_astro/a.js"></script>');
    put('kept/_astro/a.js', 'import"./b.js";');
    put('kept/_astro/b.js', '');
    put('kept/_astro/of-another-page.js', '');
    put('kept/health-centers/peers/index.html', 'old list');
    put('kept/ai/index.html', 'old');
    put('dist/health-centers/peers/index.html', 'new list');
    expect(joinRecords(join(dir, 'kept'), join(dir, 'dist'))).toBe(RECORD_FOLDERS.length + 2);
    expect(readFileSync(join(dir, 'dist/health-centers/records/one/index.html'), 'utf8')).toContain('a.js');
    expect(() => readFileSync(join(dir, 'dist/_astro/of-another-page.js'))).toThrow();
    expect(readFileSync(join(dir, 'dist/health-centers/peers/index.html'), 'utf8')).toBe('new list');
    expect(() => readFileSync(join(dir, 'dist/ai/index.html'))).toThrow();
    rmSync(dir, { recursive: true });
  });
});
