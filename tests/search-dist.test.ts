/**
 * The site search against the built site: every address and #fragment in the index is a page and a
 * place on it, the index stays within its size, and the pages that keep search a plain link load
 * nothing for it. Run after `npm run build`; without a build in dist/ these tests are skipped.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { brotliCompressSync, constants } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { SearchIndex } from '../src/lib/search-match';

const dist = join(cwd(), 'dist');
const indexFile = join(dist, 'search-index.js');
const built = existsSync(indexFile);

const html = new Map<string, string>();
function page(path: string): string | null {
  if (!html.has(path)) {
    const file = join(dist, path, 'index.html');
    html.set(path, existsSync(file) ? readFileSync(file, 'utf8') : '');
  }
  return html.get(path) || null;
}

/** The script files a page loads, and every file they import, followed to the end. */
function scriptsOf(source: string): string[] {
  const seen = new Set<string>();
  const queue = [...source.matchAll(/<script\b[^>]*\bsrc="(\/[^"]+)"/g)].map((m) => m[1]!);
  while (queue.length > 0) {
    const src = queue.pop()!;
    if (seen.has(src)) continue;
    seen.add(src);
    const file = join(dist, src);
    if (!existsSync(file)) continue;
    const js = readFileSync(file, 'utf8');
    for (const m of js.matchAll(/(?:from|import)\s*\(?\s*["'`](\.{0,2}\/[^"'`]+\.js)["'`]/g)) {
      const target = m[1]!.startsWith('/') ? m[1]! : join(src, '..', m[1]!);
      queue.push(target);
    }
  }
  return [...seen];
}

describe.skipIf(!built)('the search index in the build', () => {
  const text = built ? readFileSync(indexFile, 'utf8') : '';
  const index = (built ? JSON.parse(text.replace(/^export default /, '').replace(/;\n$/, '')) : { v: 0, rows: [] }) as SearchIndex;

  it('is within 80 KiB with Brotli', () => {
    const size = brotliCompressSync(new TextEncoder().encode(text), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length;
    expect(size).toBeLessThanOrEqual(80 * 1024);
  });

  it('opens only pages the build has, and every #fragment is on its page', () => {
    const missing: string[] = [];
    const targets = index.rows.flatMap((r) => [r[2], ...(r[8] ?? []).map((l) => l[1])]).filter(Boolean);
    for (const href of new Set(targets)) {
      const [path, fragment] = href.split('#') as [string, string | undefined];
      const source = page(path);
      if (source === null) missing.push(`${href}: no page`);
      else if (fragment !== undefined && !new RegExp(`\\sid="${fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(source)) missing.push(`${href}: no #${fragment} on the page`);
    }
    expect(missing).toEqual([]);
    expect(targets.length).toBeGreaterThan(2000);
  });

  it('is imported by one script, by its fixed address, and preloaded by no page', () => {
    const users = readdirSync(join(dist, '_astro')).filter((n) => n.endsWith('.js') && readFileSync(join(dist, '_astro', n), 'utf8').includes('/search-index.js'));
    expect(users.length).toBe(1);
    for (const path of ['', 'search', 'scorecard/ri', 'health-centers/records']) expect(page(path)).not.toMatch(/search-index/);
  });

  it('keeps search a plain link on the tools, the demo and the contact pages', () => {
    const quiet = ['tools', 'tools/fax-desk', 'tools/rebate-cash', 'tools/file-check', 'tools/cleaner-copy', 'tools/pharmacy-payments', 'tools/record-reader', 'tools/sliding-fee', 'tools/schedule-designer', 'writing/no-phi/demo', 'contact', 'contact/sent', 'contact/problem'];
    for (const path of quiet) {
      const source = page(path);
      expect([path, source !== null]).toEqual([path, true]);
      expect(source).toMatch(/<a class="site-search" href="\/search\/"/);
      expect(source).not.toMatch(/data-search-open/);
      for (const src of scriptsOf(source!)) expect([path, src, readFileSync(join(dist, src), 'utf8').includes('search-index')]).toEqual([path, src, false]);
    }
    for (const path of ['', 'scorecard/ri', 'writing/no-phi', 'search']) expect(page(path)).toMatch(/<a class="site-search" href="\/search\/" data-search-open/);
  });

  it('leaves the saved copies of the tools as they were', () => {
    for (const file of ['tools/schedule-designer/clinx-schedule-designer.html', 'tools/file-check/clinx-file-check.html.bin']) {
      const path = join(dist, file);
      if (existsSync(path)) expect(readFileSync(path, 'utf8')).not.toMatch(/search-index|data-search-open|site-search/);
    }
  });
});
