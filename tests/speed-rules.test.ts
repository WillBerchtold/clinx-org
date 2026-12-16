import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { budgetFor, cachingProblems, fetchedAhead, linkTo, readPattern, speculationProblems } from '../scripts/speed-rules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const headers = readFileSync(join(root, 'public', '_headers'), 'utf8');
const rules = JSON.parse(readFileSync(join(root, 'public', 'speculation-rules.json'), 'utf8'));

describe('caching', () => {
  it('passes the rules as written', () => {
    expect(cachingProblems(headers, ['Base.BWC9vl0h.css', 'worker-B6FBLamR.js', 'bricolage-grotesque-latin-opsz-normal.Cre6nC2_.woff2'])).toEqual([]);
  });
  it('fails when the year-long rule is missing or changed', () => {
    expect(cachingProblems(headers.replace('max-age=31536000, immutable', 'max-age=0, must-revalidate'), [])).toHaveLength(1);
    expect(cachingProblems(headers.replace('/_astro/*\n', '/_astro/old/*\n'), [])).not.toEqual([]);
  });
  it('fails when a page rule or the whole site would be kept', () => {
    // The host joins two rules' values, so a Cache-Control on /* would reach the named files too.
    expect(cachingProblems(headers.replace('Cross-Origin-Opener-Policy: same-origin\n', 'Cross-Origin-Opener-Policy: same-origin\n  Cache-Control: public, max-age=600\n'), [])).not.toEqual([]);
    expect(cachingProblems(`${headers}\n/data/*\n  Cache-Control: public, max-age=86400\n`, [])).not.toEqual([]);
  });
  it('fails when the search index could be kept without asking', () => {
    expect(cachingProblems(headers.replace('/search-index.js\n  Cache-Control: no-cache\n', ''), [])).toHaveLength(1);
    expect(cachingProblems(headers.replace('Cache-Control: no-cache', 'Cache-Control: public, max-age=86400'), [])).toHaveLength(1);
  });
  it('fails for a file in /_astro/ that is not named after its contents', () => {
    expect(cachingProblems(headers, ['logo.svg'])).toHaveLength(1);
  });
});

describe('fetching ahead', () => {
  it('passes the rules as written', () => {
    expect(speculationProblems(rules, headers)).toEqual([]);
  });
  it('reads the address patterns the rules use', () => {
    const tools = readPattern('/tools{/*}?');
    for (const p of ['/tools', '/tools/', '/tools/file-check/']) expect(tools(linkTo(p)), p).toBe(true);
    expect(tools(linkTo('/toolset/'))).toBe(false);
    expect(readPattern('/*\\?')(linkTo('/laws/?a=1'))).toBe(false);
    expect(readPattern('/*.*')(linkTo('/data/x.csv'))).toBe(true);
    expect(readPattern('/*.*')(linkTo('/laws/ri/'))).toBe(false);
    const out = readPattern('/(tools|contact)(/.*)?');
    for (const p of ['/tools', '/contact/sent/']) expect(out(linkTo(p)), p).toBe(true);
    expect(out(linkTo('/toolset/'))).toBe(false);
    expect(readPattern('/([^.]*)\\?')(linkTo('/data/x.csv'))).toBe(false);
    expect(() => readPattern('/:id')).toThrow();
  });
  it('fetches ordinary pages and nothing that is left out', () => {
    expect(fetchedAhead(rules, linkTo('/registry/'))).toBe(true);
    expect(fetchedAhead(rules, linkTo('/methods/#all-differences'))).toBe(true);
    for (const p of ['/tools/cleaner-copy/', '/writing/no-phi/demo/', '/writing/check-a-page/', '/contact/sent/', '/data/340b.ics', '/mcp', 'https://example.org/']) {
      expect(fetchedAhead(rules, linkTo(p)), p).toBe(false);
    }
    expect(fetchedAhead(rules, linkTo('/laws/', { download: true }))).toBe(false);
    expect(fetchedAhead(rules, linkTo('/laws/', { onUnlistedPage: true }))).toBe(false);
  });
  it('fails when a left-out page comes back into reach', () => {
    const loose = JSON.parse(JSON.stringify(rules));
    loose.prefetch[0].where.and[1].not.href_matches = loose.prefetch[0].where.and[1].not.href_matches.replace('tools|', '');
    expect(speculationProblems(loose, headers).join(' ')).toContain('/tools/');
  });
  it('fails on prerender and on eager fetching', () => {
    expect(speculationProblems({ ...rules, prerender: rules.prefetch }, headers)).not.toEqual([]);
    expect(speculationProblems({ prefetch: [{ ...rules.prefetch[0], eagerness: 'immediate' }] }, headers)).not.toEqual([]);
  });
  it('fails when a page that promises no requests would start fetching', () => {
    expect(speculationProblems(rules, headers.replace('/tools/*\n  ! Speculation-Rules\n', ''))).toHaveLength(1);
    expect(speculationProblems(rules, headers.replace('  Speculation-Rules: "/speculation-rules.json"\n', ''))).toHaveLength(1);
  });
});

describe('page ceilings', () => {
  it('reads a page as its section and depth', () => {
    expect(budgetFor('/registry/').kb).toBeGreaterThan(600);
    expect(budgetFor('/scorecard/ri/').kb).toBeLessThan(budgetFor('/scorecard/ri/drugs/').kb);
    expect(budgetFor('/nowhere/').kb).toBe(200);
  });
});
