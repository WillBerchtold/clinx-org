import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { foot } from '../src/lib/nav';
import { REPOSITORIES } from '../src/lib/site';
import log from '../src/data/corrections/log.json';
import base from '../src/layouts/Base.astro?raw';

/**
 * The corrections log (/corrections/). Corrections go in the log, never on the page (STANDARD.md), so
 * these tests hold the log's entries together and keep correction notes off the pages.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// A folder that is not there holds no files: the last article kept in src/content now lives in its page.
const walk = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])) : [];

describe('the corrections log', () => {
  it('ties every entry to a listed page, and every page to a listed section', () => {
    const paths = new Set(log.pages.map((p) => p.path));
    const sections = new Set(log.sections.map((s) => s.id));
    for (const e of log.entries) expect(paths.has(e.page), e.id).toBe(true);
    for (const p of log.pages) expect(sections.has(p.section), p.path).toBe(true);
  });

  it('gives each entry a day, a unique id, both texts and a source', () => {
    const ids = log.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of log.entries) {
      expect(e.date, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.said.trim(), e.id).not.toBe('');
      expect(e.now.trim(), e.id).not.toBe('');
      expect(e.source.href.trim(), e.id).not.toBe('');
      expect(e.source.label.trim(), e.id).not.toBe('');
    }
  });

  it('links only to sources a reader can open: the public repositories, never the site’s own', () => {
    for (const e of log.entries) {
      const m = /^repo:([a-z]+)/.exec(e.source.href);
      if (!m) continue;
      expect(Object.keys(REPOSITORIES), e.id).toContain(m[1]);
      expect(['site', 'assistants'], e.id).not.toContain(m[1]);
    }
  });

  it('is linked from the foot of every page', () => {
    expect(foot().maker).toContainEqual({ href: '/corrections/', label: 'Corrections' });
    expect(base).toContain('footer.maker.map(');
  });

  it('leaves no correction note on a page', () => {
    const files = [...walk(join(root, 'src/pages')), ...walk(join(root, 'src/content'))].filter((f) => /\.(astro|md)$/.test(f));
    for (const f of files) {
      if (f.endsWith(join('corrections', 'index.astro'))) continue;
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/KCorrection|^## Corrections|>Corrections, \d/m);
    }
  });
});
