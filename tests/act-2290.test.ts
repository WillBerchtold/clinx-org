import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ACT_CSV, CHECK_GOOD_FOR, CSV_COLUMNS, actCsv, actFile, actNow, ceilingMonths, checked, monthsAfter, quarterFrom, section, startOf, stepInTable, sum, when, type ActFile } from '../src/lib/act-2290';
import { getBills } from '../src/lib/bills';
import { lawFile } from '../src/lib/hc-grants-law';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
/** Running text: one space between words, a word broken at a line's end made whole, and the marks that open a quoted line left out. */
const flat = (text: string): string => text.replace(/-\s*\n\s*(?=[a-z])/g, '-').replace(/``|''/g, '').replace(/\s+/g, ' ');
const actText = flat(read('src/data/act-2290/act-text.txt'));
const before = flat(read('src/data/act-2290/law-before.txt'));
const page = read('src/pages/bills/119-hr-2290/index.astro');
const doc = actFile();

// The tests of the two states give their own file and day, so none of them fails when the act becomes law or as time passes.
const passed: ActFile = { ...doc, state: { ...doc.state, status: 'passed', law: null, became_law: null, checked: '2026-12-22' } };
const law: ActFile = { ...doc, state: { ...doc.state, status: 'law', law: 'Public Law 119-999', became_law: '2026-12-29', checked: '2026-12-30' } };
const words = (d: ActFile): string => [...Object.values(actNow(d, d.state.checked, null, null)), ...d.sections.flatMap((s) => [startOf(s, d).text, startOf(s, d).sub])].filter((v) => typeof v === 'string').join('\n');

describe('the state of the act', () => {
  it('turns every sentence and start date from one field', () => {
    expect(actNow(passed, '2026-12-22', null, null).stands).toBe('The House agreed to its text on 14 December 2026 and the Senate on 20 December 2026. It was not shown as law on 22 December 2026.');
    expect(actNow(law, '2026-12-30', null, null).stands).toBe('The House agreed to its text on 14 December 2026 and the Senate on 20 December 2026. It became law on 29 December 2026, as Public Law 119-999.');
    expect(actNow(passed, '2026-12-22', null, null).later).toContain('It showed no step after the Senate\'s vote, and a bill at that point can fail to become law.');
    expect(words(passed)).not.toMatch(/became law|Public Law/);
    expect(words(law)).not.toMatch(/not shown as law|becomes law|not before/i);
  });
  it('agrees with the words of the file as it is', () => {
    const said = words(doc);
    if (doc.state.status === 'law') {
      expect(said).toContain(doc.state.law!);
      expect(said).not.toMatch(/not shown as law/i);
    } else {
      expect(said).toMatch(/not shown as law/i);
      expect(said).not.toMatch(/became law/);
    }
  });
  it('is typed nowhere on the page or in the rows of the file', () => {
    for (const text of [page, JSON.stringify(doc.sections)]) expect(text).not.toMatch(/not shown as law|became law|\bsigned\b|not (?:yet|before)|20 June 2028|1 July 202\d/i);
  });
  it('stops on a file whose field does not hold together', () => {
    const bad = (state: Partial<ActFile['state']>) => () => checked({ ...passed, state: { ...passed.state, ...state } });
    expect(bad({ status: 'law' })).toThrow();
    expect(bad({ law: 'Public Law 119-999' })).toThrow();
    expect(bad({ became_law: '2026-12-21' })).toThrow();
    expect(bad({ status: 'signed' })).toThrow();
    expect(bad({ status: 'law', law: 'Public Law 119-999', became_law: '2026-12-19' })).toThrow();
    expect(bad({ status: 'law', law: 'Public Law 119-999', became_law: '2026-12-23' })).toThrow();
    expect(bad({ checked: '2026-12-19' })).toThrow();
    expect(() => checked(doc)).not.toThrow();
  });
  it('says so when the check is old, and when the daily bills table is ahead of the file', () => {
    expect(CHECK_GOOD_FOR).toBe(7);
    expect(actNow(passed, '2026-12-29', null, null).old).toBe('');
    expect(actNow(passed, '2026-12-30', null, null).old).toContain('8 days before this page was built');
    expect(actNow(passed, '2026-12-22', null, null).ahead).toBe('');
    expect(actNow(passed, '2026-12-22', 'Public Law 119-999', null).ahead).toContain('has since shown the bill as law, Public Law 119-999.');
    expect(actNow(passed, '2026-12-22', 'Public Law 119-999', null).stands).toMatch(/It was not shown as law on 22 December 2026\. This site's bills table has since shown it as law, Public Law 119-999\.$/);
    expect(actNow(passed, '2026-12-22', '', null).stands).toMatch(/has since shown it as law\.$/);
    expect(actNow(law, '2026-12-30', 'Public Law 119-999', null).ahead).toBe('');
    expect(actNow(law, '2026-12-30', 'Public Law 119-999', null).stands).toBe(actNow(law, '2026-12-30', null, null).stands);
  });
  it('gives the step after both votes that the daily bills table shows, with the day the table was read', () => {
    const sent = { stage: 'Sent to the President', date: '2026-12-22', read: '2026-12-24', since: '' } as const;
    const said = actNow(passed, '2026-12-24', null, sent);
    expect(said.stands).toMatch(/It was sent to the President on 22 December 2026\. It was not shown as law on 24 December 2026\.$/);
    expect(said.short).toBe('Sent to the President on 22 December 2026; not shown as law on 24 December 2026');
    expect(said.later).toContain("On 24 December 2026 ClinX's bills table showed no step after that one, and a bill at that point can fail to become law.");
    expect(said.later).not.toContain('Senate\'s vote');
    expect(actNow(passed, '2027-01-02', null, { ...sent, read: '2027-01-01' }).old).toBe('');
    expect(actNow(passed, '2027-01-04', null, sent).old).toContain('11 days before this page was built');
    expect(actNow(passed, '2026-12-31', null, { ...sent, stage: 'Vetoed', date: '2026-12-30', read: '2026-12-31' }).stands).toContain('The President vetoed it on 30 December 2026.');
    // Once the table or the file shows it as law, the step before that is no longer told.
    expect(actNow(passed, '2026-12-31', 'Public Law 119-999', sent)).toEqual(actNow(passed, '2026-12-31', 'Public Law 119-999', null));
    expect(actNow(law, '2026-12-31', null, sent)).toEqual(actNow(law, '2026-12-31', null, null));
    expect(Object.values(said).join(' ')).not.toMatch(/\b(?:now|still|currently|today)\b|—/i);
  });
  it('reads that step from the table, with any later one, and none from before both votes', () => {
    const row = getBills().bills.find((b) => b.billId === doc.bill.id)!;
    const table = (change: Partial<typeof row>) => ({ bills: [{ ...row, ...change }], retrieved: '2027-01-02' });
    const sent = { stage: 'Sent to the President', stageDate: '2026-12-22', latestActionDate: '2026-12-22' } as const;
    expect(stepInTable(doc, table(sent))).toEqual({ stage: 'Sent to the President', date: '2026-12-22', read: '2027-01-02', since: '' });
    const vetoed = stepInTable(doc, table({ stage: 'Vetoed', stageDate: '2026-12-30', latestActionDate: '2027-01-02' }));
    expect(vetoed).toEqual({ stage: 'Vetoed', date: '2026-12-30', read: '2027-01-02', since: '2027-01-02' });
    expect(actNow(passed, '2027-01-02', null, vetoed).later).toMatch(/^On 2 January 2027 ClinX's bills table showed a later step, of 2 January 2027, and a bill at that point can fail to become law\. Each step shows on /);
    expect(stepInTable(doc, table({ stage: 'Passed both chambers', stageDate: '2026-12-20' }))).toBeNull();
    expect(stepInTable(doc, table({ ...sent, stageDate: '2026-12-01' }))).toBeNull();
    expect(stepInTable(doc, { bills: [], retrieved: '2027-01-02' })).toBeNull();
  });
  it('gives the file to download the day of its own check, which the pages print beside it', () => {
    const state = CSV_COLUMNS.find((c) => c.key === 'state')!;
    expect(state.value(passed.sections[0]!, passed)).toBe('Not shown as law on 22 December 2026');
    expect(actCsv(passed)).not.toContain('Sent to the President');
  });
  it('is true whenever it is read', () => {
    for (const d of [passed, law, doc]) expect(words(d)).not.toMatch(/\b(?:now|still|currently|today)\b|—|\b(?:highest|lowest|worst|best)\b|\btop\s/i);
  });
});

describe('the start dates', () => {
  it('count months and quarters', () => {
    expect(monthsAfter('2026-12-20', 6)).toBe('2027-06-20');
    expect(monthsAfter('2026-12-20', 18)).toBe('2028-06-20');
    expect(monthsAfter('2026-12-31', 18)).toBe('2028-06-30');
    expect(monthsAfter('2026-08-31', 6)).toBe('2027-02-28');
    expect(quarterFrom('2027-06-20')).toBe('2027-07-01');
    expect(quarterFrom('2027-07-01')).toBe('2027-07-01');
    expect(quarterFrom('2027-07-02')).toBe('2027-10-01');
    expect(quarterFrom('2027-11-15')).toBe('2028-01-01');
  });
  it('give the earliest day while the bill is not law, and the day once it is', () => {
    const survey = section('113(a)').starts;
    const plans = section('113(b)').starts;
    expect(when(survey, passed).sub).toBe('Not before 1 July 2027, and 1 July 2028');
    expect(when(plans, passed)).toEqual({ text: 'Contracts that take effect 18 months or more after the act becomes law', sub: 'Not before 20 June 2028', day: '2028-06-20' });
    expect(when(survey, law).text).toBe('1 July 2027; 1 July 2028 for non-retail pharmacies');
    expect(when(plans, law).text).toBe('Contracts that take effect on or after 29 June 2028');
    expect(when({ rule: 'none' }, law).text).toBe('29 December 2026');
    // A later signature moves the survey by a quarter.
    expect(when(survey, { ...law, state: { ...law.state, became_law: '2027-01-02', checked: '2027-01-03' } }).day).toBe('2027-10-01');
  });
  it('are the ones the text sets', () => {
    expect(actText).toContain('the first day of the first quarter that begins on or after the date that is 6 months after the date of enactment of this Act');
    expect(actText).toContain('until the first day of the first quarter that begins on or after the date that is 18 months after the date of enactment of this Act');
    expect(actText).toContain('that have an effective date beginning on or after the date that is 18 months after the date of enactment of this Act');
    expect(actText).toContain('Not later than 2 years after the date of enactment of this subsection, the Secretary shall promulgate regulations');
    expect(actText).toContain('not later than the 1st day of the 1st fiscal year that begins on or after the date that is 2 years after the date such final regulations take effect');
    expect(when(section('110').starts, passed).sub).toBe('States must show they comply by the first fiscal year that starts 2 years or more after the rules take effect');
    expect(ceilingMonths()).toBe(18);
  });
});

describe('the words and amounts', () => {
  it('quotes the act exactly', () => {
    for (const s of doc.sections) expect(actText, s.section).toContain(s.quote);
    const quoted = /const ON_340B = \[\s*'([^']+)',\s*'([^']+)',/.exec(page)!;
    expect(actText).toContain(`${quoted[1]!.replace(/\.$/, '')}.--${quoted[2]}`);
    expect(actText.match(/340B/g)).toHaveLength(doc.text.times_340b);
    for (const word of doc.text.absent) expect(actText.toLowerCase(), word).not.toContain(word);
  });
  it('holds every amount of sections 401 and 405, counted a second way from the text', () => {
    const from = (start: string, end: string): number[] => {
      const part = actText.slice(actText.indexOf(start), end ? actText.indexOf(end) : undefined);
      return [...part.matchAll(/\$([\d,]+) for (?:fiscal year|the period)/g)].map((m) => Number(m[1]!.replaceAll(',', '')));
    };
    const money = (n: string): number[] => section(n).money!.map((p) => p.dollars);
    expect([...money('401(a)'), ...money('401(b)')]).toEqual(from('SEC. 401.', 'SEC. 403.'));
    expect([...money('405, new paragraph (3)'), ...money('405, new paragraph (4)')]).toEqual(from('SEC. 405.', 'SEC. 406.'));
    expect(sum(section('405, new paragraph (3)').money)).toBe(375_000_000);
    expect(sum(section('405, new paragraph (4)').money)).toBe(125_000_000);
  });
  it('adds up what section 401 takes the place of from the amounts of the two earlier laws', () => {
    const { earlier } = doc;
    expect(earlier.fund.map((p) => p.dollars)).toEqual([1_159_452_055, 1_134_246_575]);
    expect(sum(earlier.fund)).toBe(2_293_698_630);
    expect(earlier.corps.map((p) => p.dollars)).toEqual([88_219_178, 86_301_370]);
    expect(sum(earlier.corps)).toBe(174_520_548);
    for (const p of [...earlier.fund, ...earlier.corps]) {
      expect(before).toContain(p.words);
      expect(p.words.startsWith(`$${p.dollars.toLocaleString('en-US')} for the period beginning on `)).toBe(true);
    }
    // The page's "October 2026 to March 2027": two periods, one after the other, inside the act's fiscal year.
    for (const [first, second] of [earlier.fund, earlier.corps]) expect([first!.from, first!.through, second!.from, second!.through]).toEqual(['2026-10-01', '2026-12-31', '2027-01-01', '2027-03-31']);
    // The act strikes the subparagraphs that hold them.
    expect(before).toMatch(/\(K\) \$1,159,452,055/);
    expect(before).toMatch(/\(L\) \$1,134,246,575/);
    expect(before).toMatch(/\(L\) \$88,219,178/);
    expect(before).toMatch(/\(M\) \$86,301,370/);
    expect(actText).toContain('(42 U.S.C. 254b-2(b)(1)) is amended by striking subparagraphs (K) and (L) and inserting');
    expect(actText).toContain('(42 U.S.C. 254b-2(b)(2)) is amended by striking subparagraphs (L) and (M) and inserting');
  });
  it('gives the fund the amounts the page on federal grants gives', () => {
    const { pending, sources, law: inForce } = lawFile();
    const [year, next] = section('401(a)').money!;
    if (pending?.bill === doc.bill.number) {
      expect(year!.dollars).toBe(pending.year.dollars);
      expect(next).toEqual(pending.next);
      expect(doc.earlier.fund.map((p) => p.dollars)).toEqual([sources.next.dollars, inForce.dollars]);
      expect(doc.earlier.law).toBe(inForce.name);
      expect([doc.bill.house, doc.bill.senate]).toEqual([pending.house, pending.senate]);
    }
    // "the same as the year before"
    expect(sources.fiscal_year).toBe(2026);
    expect(year!.dollars).toBe(sources.fund);
  });
  it('says what the law was before the act as the law had it', () => {
    expect(before).toContain('Such term may include— (A) behavioral and mental health and substance use disorder services;');
    expect(before).toContain('referrals to providers of medical services (including specialty referral when medically indicated) and other health-related services (including substance use disorder and mental health services)');
    expect(before).toContain('either through the staff and supporting resources of the center or through contracts or cooperative arrangements');
    expect(before).toContain('shall be required to provide substance abuse services as a condition of such grant');
    expect(before).toContain('waive the requirement that the center provide all required primary health services');
    expect(before).toContain('Covered outpatient drugs are not subject to the requirements of this section if such drugs are— (A) dispensed by health maintenance organizations, including Medicaid managed care organizations');
    for (const text of [before, actText]) expect(text).toMatch(/hospital pharmacies, clinics, charitable or not-for-profit pharmacies, government pharmacies/);
  });
  it('says who is left out, what is checked and what stays open as the texts have it', () => {
    expect(actText).toContain('a State shall require that any retail community pharmacy or applicable non-retail pharmacy in the State');
    expect(actText).toContain('shall be an amount that does not exceed the wholesale acquisition cost');
    expect(actText).toContain('subject to subparagraphs (B) and (D) of this paragraph');
    expect(actText).toContain('are not a retail community pharmacy, as defined in subsection (k)(10), or an applicable non-retail pharmacy, as defined in subsection (k)(12)');
    expect(actText).toContain('the entity shall comply with the requirements of section 1927(e)(6)');
    expect(before).toContain('other than covered outpatient drugs that under subsection (j)(1) of section 1396r–8 of this title are not subject to the requirements of that section');
    expect(before).toContain('the Secretary may not approve an application for a grant');
    expect(before).toContain('(A) the required primary health services of the center will be available and accessible');
    expect(before).toContain('for a period of not to exceed 1 year');
    expect(before).toContain('an implementation plan to meet the requirements of subsection (k)(3)');
    expect(before).toContain('is determined by the Secretary to meet the requirements for receiving such a grant');
    for (const text of [before, actText]) expect(text).toMatch(/shall be subject to the requirements contained in Public Law 119-75 for funds for programs/);
  });
  it('writes rows with no banned word and no dash', () => {
    for (const s of doc.sections) for (const text of [s.topic, s.does, s.who]) expect(text).not.toMatch(/[—–]|\b(?:highest|lowest|worst|best|now|still|currently|today)\b|\btop\s/i);
  });
});

describe('the file and the links', () => {
  it('has one row for each part, and a first day only where one can be given', () => {
    const lines = actCsv().trimEnd().split('\n');
    expect(lines).toHaveLength(doc.sections.length + 1);
    expect(lines[0]!.split(',')).toEqual(CSV_COLUMNS.map((c) => c.key));
    expect(ACT_CSV).toBe('/data/hr-2290-sections.csv');
    for (const s of doc.sections) expect(startOf(s, passed).day, s.section).toMatch(/^(?:\d{4}-\d{2}-\d{2})?$/);
  });
  it('opens official records only', () => {
    for (const url of [doc.state.url, doc.bill.url, doc.text.url, doc.text.record_url, doc.before.services, doc.before.fund, doc.before.drugs, doc.before.contracts, doc.earlier.url, ...[...doc.earlier.fund, ...doc.earlier.corps].map((p) => p.url)]) expect(url).toMatch(/^https:\/\/(?:www\.govinfo|www\.congress|uscode\.house)\.gov\//);
  });
  it('names the bill as the bills table does', () => {
    const row = getBills().bills.find((b) => b.billId === doc.bill.id);
    if (!row) return; // The table drops a bill some time after its Congress ends.
    expect([row.bill, row.title, row.billUrl]).toEqual([doc.bill.number, doc.bill.title, doc.bill.url]);
  });
});
