import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { newPages } from '../scripts/indexnow.mjs';
import { dated } from '../scripts/sitemap-dates.mjs';
import { PAGES, RECORDS, SITE, builtMaps, comparable, entriesOf, indexText, isRecord, liveMaps, mapText, mapsNamed, markOf } from '../scripts/sitemap-files.mjs';
import bills from '../.github/workflows/bills-refresh.yml?raw';
import publish from '../.github/workflows/publish.yml?raw';
import refresh from '../.github/workflows/refresh.yml?raw';
import { dayText, getFunding } from '../src/lib/hc-funding';
import { openMeans } from '../src/lib/kit-funding';

/** The site map: an index, a map of the main pages and a map of single records, each page with a true date or none. */
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = (path: string, main: string, more = ''): string =>
  `<html><head><link rel="canonical" href="${SITE}${path}">${more}</head><body><header>Menu</header><main>${main}</main><footer>Foot</footer></body></html>`;

describe('the two maps', () => {
  it('put a health center’s record, peer and picture pages and single 340B filings with the records', () => {
    for (const p of ['/health-centers/records/010030/', '/health-centers/records/11e01386/2024/', '/health-centers/peers/010030/', '/health-centers/picture/010030/', '/scorecard/ri/wellone/', '/scorecard/ri/wellone/drugs/', '/scorecard/oh/tb45840/', '/scorecard/vt/copley/'])
      expect(isRecord(`${SITE}${p}`), p).toBe(true);
  });

  it('keep every other page with the main pages', () => {
    for (const p of ['/', '/laws/mn/', '/bills/119-hr-2290/', '/health-centers/records/', '/health-centers/records/ma/', '/health-centers/peers/', '/health-centers/picture/', '/health-centers/funding/364392/', '/scorecard/', '/scorecard/ri/', '/scorecard/ri/drugs/', '/scorecard/mn/2023/', '/scorecard/mn/two-years/', '/scorecard/oh/money/', '/scorecard/reporting-laws/'])
      expect(isRecord(`${SITE}${p}`), p).toBe(false);
  });

  it('read back as they were written, with & as XML writes it', () => {
    const entries = [{ address: `${SITE}/a/?x=1&y=2`, date: '2026-12-01', mark: '1.ab' }, { address: `${SITE}/b/`, date: undefined, mark: '1.cd' }, { address: `${SITE}/c/`, date: undefined, mark: undefined }];
    expect(entriesOf(mapText(entries))).toEqual(entries);
  });

  it('are named by the index, and the index names nothing else', () => {
    expect(mapsNamed(indexText([PAGES, RECORDS]))).toEqual([PAGES, RECORDS]);
    expect(mapsNamed(mapText([{ address: `${SITE}/` }]))).toBeNull();
    expect(() => mapsNamed(indexText([PAGES]).replace(SITE, 'https://example.com'))).toThrow(/not one of this site/);
  });
});

describe('the live maps', () => {
  const live = (files: Record<string, string>) => (address: string) => {
    const text = files[address.slice(SITE.length + 1)];
    return Promise.resolve({ ok: text !== undefined, status: text === undefined ? 404 : 200, text: () => Promise.resolve(text ?? '') });
  };
  const flat = '<urlset><url><loc>https://clinx.org/</loc></url>\n  <url><loc>https://clinx.org/gone/</loc></url></urlset>';

  it('are read through the index, all of them or none', async () => {
    const files = { 'sitemap.xml': indexText([PAGES, RECORDS]), [PAGES]: mapText([{ address: `${SITE}/` }]), [RECORDS]: mapText([{ address: `${SITE}/health-centers/peers/010030/` }]) };
    expect(entriesOf(await liveMaps(live(files))).map((e) => e.address)).toEqual([`${SITE}/`, `${SITE}/health-centers/peers/010030/`]);
    await expect(liveMaps(live({ 'sitemap.xml': files['sitemap.xml'], [PAGES]: files[PAGES]! }))).rejects.toThrow(/sitemap-records\.xml answered 404/);
  });

  it('are an error when something else comes back in the place of one, so no date is made from it', async () => {
    const error = '<!doctype html><html lang="en"><main>Try again in a minute.</main></html>';
    const index = indexText([PAGES, RECORDS]);
    await expect(liveMaps(live({ 'sitemap.xml': index, [PAGES]: mapText([{ address: `${SITE}/` }]), [RECORDS]: error }))).rejects.toThrow(/sitemap-records\.xml lists no page/);
    await expect(liveMaps(live({ 'sitemap.xml': error }))).rejects.toThrow(/sitemap\.xml lists no page/);
    await expect(liveMaps(live({ 'sitemap.xml': indexText([]) }))).rejects.toThrow(/sitemap\.xml names no map/);
  });

  it('are read when sitemap.xml is itself the list of pages, as it was before the split', async () => {
    const text = await liveMaps(live({ 'sitemap.xml': flat }));
    expect(newPages(mapText([{ address: `${SITE}/`, mark: '1.ab' }, { address: `${SITE}/new/`, mark: '1.cd' }]), text)).toEqual([`${SITE}/new/`]);
  });
});

describe('a page’s mark', () => {
  const mark = markOf(page('/a/', '<h1>One</h1><p>Two &amp; three</p>'));

  it('changes with the words inside <main>', () => {
    expect(markOf(page('/a/', '<h1>One</h1><p>Two &amp; four</p>'))).not.toBe(mark);
  });

  it('does not change with the header, the footer, styles, scripts, attributes or spaces', () => {
    const other = page('/a/', '<h1 class="x">One</h1>\n <style>p{}</style><script src="/_astro/b.js"></script><!-- note --><p>Two  &#38; three</p>', '<title>New</title>').replace('Menu', 'Other menu').replace('Foot', 'Other foot');
    expect(markOf(other)).toBe(mark);
  });

  it('does not change with the side panel, which links to other pages', () => {
    const side = (label: string): string => `<h1>One</h1><p>Two &amp; three</p><aside class="k-side" aria-label="In this section" data-k-part="side"><nav><a href="/b/">${label}</a></nav></aside>`;
    expect(markOf(page('/a/', side('Bills')))).toBe(mark);
    expect(markOf(page('/a/', side('Laws and bills')))).toBe(mark);
    expect(markOf(page('/a/', side('Bills').replace('k-side', 'card'))), 'any other aside is the page’s own').not.toBe(mark);
  });

  it('does not change when the data is read again and nothing in it is new', () => {
    const read = (day: string, bills = 'Two bills', signed = '3 May 2026') => markOf(page('/a/', `<h1>One</h1><ul class="k-meta"><li><b>Data as of</b> ${day}</li><li><b>Source</b> <a href="/data/">The table</a>, ${day}</li></ul><p>${bills}, last checked ${day}. Signed ${signed}.</p>`));
    expect(read('24 December 2026')).toBe(read('23 December 2026'));
    expect(read('23 December 2026', 'Three bills')).not.toBe(read('23 December 2026'));
    expect(read('23 December 2026', 'Two bills', '4 May 2026'), 'any other day on the page counts').not.toBe(read('23 December 2026'));
  });

  it('does not change when a row of a table has the same day as the data did', () => {
    const read = (day: string, row = '23 December 2026') => markOf(page('/a/', `<ul class="k-meta"><li><b>Data as of</b> ${day}</li></ul><table><tr><td>Updated ${row}</td></tr></table><p>Read ${day}.</p>`));
    expect(read('24 December 2026')).toBe(read('23 December 2026'));
    expect(read('24 December 2026', '24 December 2026'), 'a row with another day is new').not.toBe(read('24 December 2026'));
  });

  it('does not change with the day of the build', () => {
    const data = getFunding();
    // Every sentence of the funding page that prints the day its dates are measured from.
    const lines = readFileSync(join(root, 'src/pages/health-centers/funding/index.astro'), 'utf8').split('\n').filter((line) => line.includes('${fromText}'));
    expect(lines.length).toBeGreaterThan(3);
    const built = (iso: string) => page('/a/', `${lines.join(' ').replace(/[<>]/g, ' ').replaceAll('${fromText}', dayText(iso))}<p>${openMeans(iso, data)}</p>`);
    expect(built('2027-01-04')).not.toBe(built('2027-01-05'));
    expect(markOf(built('2027-01-04'))).toBe(markOf(built('2027-01-05')));
    const old = (days: number) => markOf(page('/a/', `<p>That was ${days} days before this page was built.</p><b>${days} days</b><p>is how old these files are.</p>`));
    expect(old(40)).toBe(old(41));
  });

  it('is made the way its number says: if this fails, raise MARK_KIND in scripts/sitemap-files.mjs and put the new mark here', () => {
    expect(mark).toBe('1.83a51aea04806a00');
  });

  it('is compared only with a mark made the same way', () => {
    expect(comparable('1.ab', '1.cd')).toBe(true);
    expect(comparable('1.ab', '2.ab')).toBe(false);
    expect(comparable(undefined, '1.ab')).toBe(false);
  });
});

describe('a page’s date', () => {
  const today = '2026-12-23';
  const a = `${SITE}/a/`;
  const one = (now: string, live: Parameters<typeof dated>[1], old: Parameters<typeof dated>[2] = []) => dated([{ address: a, mark: now }], live, old, today)[0]!.date;

  it('stays while the words stay', () => {
    expect(one('1.ab', [{ address: a, date: '2026-11-02', mark: '1.ab' }])).toBe('2026-11-02');
    expect(one('1.ab', [{ address: a, mark: '1.ab' }]), 'no date before, none now').toBeUndefined();
  });

  it('is today when the words changed or the page is new', () => {
    expect(one('1.ab', [{ address: a, date: '2026-11-02', mark: '1.cd' }])).toBe(today);
    expect(one('1.ab', [{ address: `${SITE}/`, mark: '1.ab' }])).toBe(today);
  });

  it('comes from the site as last published when the live map has no mark to compare', () => {
    const live = [{ address: a, date: '2026-11-02' }];
    expect(one('1.ab', live, [{ address: a, mark: '1.ab' }])).toBe('2026-11-02');
    expect(one('1.ab', live, [{ address: a, mark: '1.cd' }])).toBe(today);
    expect(one('2.ab', [{ address: a, date: '2026-11-02', mark: '1.ab' }], [{ address: a, mark: '2.ab' }])).toBe('2026-11-02');
  });

  it('is left out when nothing says whether the words changed', () => {
    expect(one('1.ab', [{ address: a, date: '2026-11-02' }])).toBeUndefined();
    expect(one('2.ab', [{ address: a, date: '2026-11-02', mark: '1.ab' }], [{ address: a, mark: '1.ab' }])).toBeUndefined();
  });

  it('is never a day still to come, and never something that is not a day', () => {
    for (const date of ['2027-01-01', 'soon']) expect(one('1.ab', [{ address: a, date, mark: '1.ab' }])).toBeUndefined();
  });
});

describe('scripts/sitemap.mjs', () => {
  const build = (pages: Record<string, string>): string => {
    const dir = mkdtempSync(join(tmpdir(), 'clinx-sitemap-'));
    for (const [path, html] of Object.entries(pages)) {
      mkdirSync(join(dir, path), { recursive: true });
      writeFileSync(join(dir, path, 'index.html'), html);
    }
    execFileSync('node', [join(root, 'scripts', 'sitemap.mjs'), dir], { encoding: 'utf8' });
    return dir;
  };

  it('writes the index and both maps, without the pages that ask not to be listed, and without dates', () => {
    const dir = build({
      '/': page('/', 'Home'),
      '/laws/mn/': page('/laws/mn/', 'Minnesota'),
      '/health-centers/peers/010030/': page('/health-centers/peers/010030/', 'Peers'),
      '/contact/sent/': page('/contact/sent/', 'Sent', '<meta name="robots" content="noindex">'),
    });
    expect(mapsNamed(readFileSync(join(dir, 'sitemap.xml'), 'utf8'))).toEqual([PAGES, RECORDS]);
    const entries = entriesOf(builtMaps(dir)!);
    expect(entries.map((e) => e.address)).toEqual([`${SITE}/`, `${SITE}/laws/mn/`, `${SITE}/health-centers/peers/010030/`]);
    expect(entries.every((e) => e.date === undefined && /^\d+\.[0-9a-f]{16}$/.test(e.mark ?? ''))).toBe(true);
    rmSync(dir, { recursive: true });
  });

  it('writes no file for the private preview', () => {
    const dir = build({ '/': page('/', 'Home', '<meta name="robots" content="noindex">') });
    expect(readdirSync(dir)).toEqual(['index.html']);
    expect(builtMaps(dir)).toBeNull();
    rmSync(dir, { recursive: true });
  });
});

describe('the jobs that publish', () => {
  it('date the pages after every check, and go on if that fails', () => {
    for (const [name, job] of Object.entries({ publish, refresh, bills })) {
      const step = job.indexOf('Date the pages in the site map');
      const checks = Math.max(job.indexOf('npm run check:changes -- --old'), job.indexOf('run: |\n          scripts/deploy/prepare.sh'));
      expect(checks, name).toBeGreaterThan(0);
      expect(step, name).toBeGreaterThan(checks);
      expect(step, name).toBeLessThan(job.indexOf('run: scripts/deploy/publish.sh'));
      expect(job.slice(step, step + 260), name).toContain('continue-on-error: true');
    }
  });
});
