import { describe, expect, it, vi } from 'vitest';
import { MAINE_NOTICE, MAINE_NOTICE_LABEL, isMaineStatute, printsMaineStatutes } from '../src/lib/maine-notice';
import { getLaws, lawsOf } from '../src/lib/laws';
import { lawsCompared } from '../src/lib/laws-compared';
import { placeLaws } from '../src/lib/reach';
import { reportingLaws } from '../src/lib/reporting-laws';
import { STATES } from '../src/lib/state-map';
import { ROLES, rolePage, statesOf } from '../src/lib/your-role';

// These tests read every passage of every job in every state.
vi.setConfig({ testTimeout: 120_000 });

const sources = import.meta.glob<string>('../src/**/*.{astro,ts}', { query: '?raw', import: 'default', eager: true });
const at = (path: string): string => sources[`../src/${path}`]!;
const times = (text: string, part: string): number => text.split(part).length - 1;
const passagesOf = (role: string, code: string) => rolePage(role, code)!.moments.flatMap((m) => m.items.flatMap((i) => i.parts.flatMap((p) => p.passages)));

/** The pages that print a passage of Maine's statutes, by the file that draws them. */
const DRAWN = ['pages/your-role/[role]/[st]/index.astro', 'pages/laws/[slug]/index.astro', 'pages/scorecard/reporting-laws/index.astro', 'pages/scorecard/laws-compared/index.astro', 'pages/registry/reach/index.astro'];

describe('Maine’s notice on its statutes', () => {
  it('is the State’s own wording, and stands in one place in the code', () => {
    expect(MAINE_NOTICE).toBe('All copyrights and other rights to statutory text are reserved by the State of Maine. The text included in this publication reflects changes made through the Second Regular Session of the 132nd Maine Legislature and is current through October 1, 2026. The text is subject to change without notice. It is a version that has not been officially certified by the Secretary of State. Refer to the Maine Revised Statutes Annotated and supplements for certified text.');
    expect(Object.entries(sources).filter(([, text]) => text.includes('All copyrights and other rights')).map(([path]) => path)).toEqual(['../src/lib/maine-notice.ts']);
    expect(MAINE_NOTICE_LABEL).toBe('Maine’s notice on its statutes');
  });

  it('knows a Maine statute by its citation or its address, and nothing else', () => {
    for (const cite of ['22 M.R.S. 1728', '24-A MRSA 4304(2)', '32 MRS §20151', 'Maine law, 4303(10)', 'Maine law, §12531(1)']) expect(isMaineStatute({ cite }), cite).toBe(true);
    expect(isMaineStatute({ cite: '§ 1728', href: 'https://www.mainelegislature.org/legis/Statutes/22/title22sec1728.html' })).toBe(true);
    for (const cite of ['02-380 C.M.R. ch. 8', 'MaineCare Benefits Manual, 1.10-2', 'Mo. Rev. Stat. 376.1', 'C.R.S. § 12-30-102', 'FAQ 11']) expect(isMaineStatute({ cite, href: 'https://www.maine.gov/sos/' }), cite).toBe(false);
    expect(printsMaineStatutes([{ words: '', cite: '22 M.R.S. 1728' }])).toBe(false);
  });

  it('stands on every Maine job page, and on no other state’s', () => {
    const maine = ROLES.filter((r) => statesOf(r.slug).includes('ME') && printsMaineStatutes(passagesOf(r.slug, 'ME'))).map((r) => r.slug);
    expect(maine).toHaveLength(20);
    for (const r of ROLES) for (const code of statesOf(r.slug)) if (code !== 'ME') expect(printsMaineStatutes(passagesOf(r.slug, code)), `${r.slug} ${code}`).toBe(false);
  });

  it('stands on Maine’s laws page and the three tables that quote its laws', () => {
    for (const { code } of STATES) expect(printsMaineStatutes(lawsOf(getLaws(), code).map((l) => ({ words: l.quote, cite: l.citation }))), code).toBe(code === 'ME');
    expect(printsMaineStatutes(reportingLaws().map((l) => ({ words: l.due.words, cite: l.due.at })))).toBe(true);
    expect(printsMaineStatutes(placeLaws().map((l) => ({ words: l.words, cite: l.at })))).toBe(true);
    expect(lawsCompared().find((r) => r.state === 'ME')!.public).toMatch(/"[^"]+"/);
  });

  it('is drawn once by each of those pages, and by no other', () => {
    expect(Object.entries(sources).filter(([, text]) => text.includes('<MaineNotice ')).map(([path]) => path.replace('../src/', '')).sort()).toEqual([...DRAWN].sort());
    for (const path of DRAWN) expect(times(at(path), '<MaineNotice '), path).toBe(1);
  });

  it('stands in the Terms of use, for the data files', () => {
    expect(times(at('pages/terms/index.astro'), '{MAINE_NOTICE}')).toBe(1);
  });
});
