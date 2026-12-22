import { describe, expect, it } from 'vitest';
import { CHECK_GOOD_FOR, lawFile, lawNow, type LawFile } from '../src/lib/hc-grants-law';

// Every test gives its own day, so none of them fails because of the calendar.
const base: LawFile = {
  checked: '2026-12-21',
  sources: { fiscal_year: 2026, name: 'Public Law 1-0', fund: 4600000000, yearly: 1858772000, next: { dollars: 1159452055, from: '2026-10-01', through: '2026-12-31' }, section: 'section 6', url: 'https://www.govinfo.gov/z' },
  law: { name: 'Public Law 1-1', bill: 'H.R. 1', signed: '2026-12-12', from: '2027-01-01', through: '2027-03-31', dollars: 1134246575, section: 'section 1', text_url: 'https://www.govinfo.gov/a', signed_url: 'https://www.whitehouse.gov/a' },
  budget: { name: 'Public Law 1-2', fiscal_year: 2027, through: '2027-03-19', section: 'section 1', url: 'https://www.govinfo.gov/y' },
  pending: { bill: 'H.R. 2', through: '2027-12-31', year: { fiscal_year: 2027, dollars: 4600000000, replaces: { from: '2026-10-01', through: '2027-03-31' } }, next: { dollars: 1159452055, from: '2027-10-01', through: '2027-12-31' }, house: '2026-12-14', senate: '2026-12-20', section: 'section 4', text_url: 'https://www.govinfo.gov/b', status_url: 'https://www.govinfo.gov/c' },
};

describe('the sentences on the law', () => {
  it('name the law, its days, its dollars, and where the longer extension stood on the day of the check', () => {
    const now = lawNow(base, '2026-12-22');
    expect(now.law).toBe('Public Law 1-1, signed 12 December 2026, gave health centers $1,134,246,575 from the fund for 1 January 2027 to 31 March 2027.');
    expect(now.pending).toBe('On 21 December 2026, a longer extension, H.R. 2, had passed the House (14 December 2026) and the Senate (20 December 2026). Its record on govinfo showed no signature. If it has become law since then, it gives health centers $4,600,000,000 from the fund for fiscal year 2027, in place of the amounts here for 1 October 2026 to 31 March 2027, and $1,159,452,055 for 1 October 2027 to 31 December 2027.');
    expect(now.sources).toBe('For fiscal year 2026 (October 2025 to September 2026), Public Law 1-0 gave health centers $4,600,000,000 from the fund, and gave HRSA’s primary health care programs, these grants among them, $1,858,772,000 in the yearly budget. It also gave health centers $1,159,452,055 from the fund for 1 October 2026 to 31 December 2026.');
    expect(now.budget).toBe('It also extended the short-term yearly budget for fiscal year 2027, Public Law 1-2, to 19 March 2027, unless Congress passes a full budget first.');
    expect(now.passed).toBe('');
    expect(now.old).toBe('');
  });
  it('are true on any day without a rebuild: the ones always shown never change with the day, and none says "now" or "still"', () => {
    const shown = (day: string) => { const { passed, old, ...always } = lawNow(base, day); return always; };
    for (const day of ['2026-12-21', '2027-03-31', '2027-04-01', '2030-01-01']) {
      expect(shown(day)).toEqual(shown('2026-12-21'));
      for (const text of Object.values(lawNow(base, day))) expect(text).not.toMatch(/\b(?:now|still|currently|today)\b/i);
    }
    expect(shown('2026-12-21').later).toBe('ClinX read these laws on 21 December 2026. If you are reading this more than a week later, or after 31 March 2027, open the official records linked here first.');
  });
  it('say the check is old after a week, and not before', () => {
    expect(CHECK_GOOD_FOR).toBe(7);
    expect(lawNow(base, '2026-12-28').old).toBe('');
    expect(lawNow(base, '2026-12-29').old).toContain('8 days before this page was built');
    expect(lawNow(base, '2026-12-01').old).toBe('');
  });
  it('say the date has passed the day after it, and never that the money goes on or stops', () => {
    expect(lawNow(base, '2027-03-31').passed).toBe('');
    const after = lawNow(base, '2027-04-01').passed;
    expect(after).toContain('31 March 2027 has passed');
    expect(after).toContain('cannot say');
  });
  it('fit each step of the longer extension', () => {
    const step = (house: string | null, senate: string | null) => lawNow({ ...base, pending: { ...base.pending!, house, senate } }, '2026-12-22').pending;
    expect(step('2026-12-14', null)).toContain('had passed the House (14 December 2026) and not the Senate.');
    expect(step(null, '2026-12-14')).toContain('had passed the Senate (14 December 2026) and not the House.');
    expect(step(null, null)).toContain('had passed neither the House nor the Senate.');
    expect(lawNow({ ...base, pending: null }, '2026-12-22').pending).toBe('');
  });
  it('stop on a file that does not hold together', () => {
    expect(() => lawNow({ ...base, checked: '21 December 2026' }, '2026-12-22')).toThrow();
    expect(() => lawNow({ ...base, checked: '2026-12-10' }, '2026-12-22')).toThrow();
    expect(() => lawNow({ ...base, pending: { ...base.pending!, through: '2027-03-31' } }, '2026-12-22')).toThrow();
  });
});

describe('the dated file itself', () => {
  it('reads, and links only to official records', () => {
    const doc = lawFile();
    const now = lawNow(doc, doc.checked);
    expect(now.old).toBe('');
    for (const url of [doc.sources.url, doc.law.text_url, doc.law.signed_url, doc.budget.url, ...(doc.pending ? [doc.pending.text_url, doc.pending.status_url] : [])]) expect(url).toMatch(/^https:\/\/www\.(?:govinfo|whitehouse)\.gov\//);
  });
  it('writes sentences with no banned word and no em dash', () => {
    const doc = lawFile();
    for (const day of [doc.checked, '2099-01-01']) for (const text of Object.values(lawNow(doc, day))) expect(text).not.toMatch(/—|\b(?:highest|lowest|worst|best)\b|\btop\s/i);
  });
});
