import { describe, expect, it } from 'vitest';
import { CHECK_GOOD_FOR, lawFile, lawNow, type LawFile } from '../src/lib/hc-grants-law';

// Every test gives its own day, so none of them fails because of the calendar.
const base: LawFile = {
  checked: '2026-12-21',
  sources: { fiscal_year: 2026, name: 'Public Law 1-0', fund: 4600000000, yearly: 1858772000, url: 'https://www.govinfo.gov/z' },
  law: { name: 'Public Law 1-1', bill: 'H.R. 1', signed: '2026-12-12', from: '2027-01-01', through: '2027-03-31', dollars: 1134246575, section: 'section 1', text_url: 'https://www.govinfo.gov/a', signed_url: 'https://www.whitehouse.gov/a' },
  pending: { bill: 'H.R. 2', through: '2027-12-31', house: '2026-12-14', senate: '2026-12-20', section: 'section 4', text_url: 'https://www.govinfo.gov/b', status_url: 'https://www.govinfo.gov/c' },
};

describe('the sentences on the law', () => {
  it('name the law, its days, its dollars, and where the longer extension stood on the day of the check', () => {
    const now = lawNow(base, '2026-12-22');
    expect(now.law).toBe('Public Law 1-1, signed 12 December 2026, gives the fund $1,134,246,575 for 1 January 2027 to 31 March 2027.');
    expect(now.pending).toBe('A longer extension, H.R. 2, would run the fund through 31 December 2027. When ClinX checked on 21 December 2026, the House had passed it on 14 December 2026 and the Senate on 20 December 2026. The bill’s record showed no signature.');
    expect(now.sources).toBe('For fiscal year 2026, Public Law 1-0 gave the fund $4,600,000,000, and gave HRSA’s primary health care programs, these grants among them, $1,858,772,000 in the yearly budget.');
    expect(now.passed).toBe('');
    expect(now.old).toBe('');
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
    expect(step('2026-12-14', null)).toContain('the House had passed it on 14 December 2026 and the Senate had not.');
    expect(step(null, '2026-12-14')).toContain('the Senate had passed it on 14 December 2026 and the House had not.');
    expect(step(null, null)).toContain('neither the House nor the Senate had passed it.');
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
    for (const url of [doc.sources.url, doc.law.text_url, doc.law.signed_url, ...(doc.pending ? [doc.pending.text_url, doc.pending.status_url] : [])]) expect(url).toMatch(/^https:\/\/www\.(?:govinfo|whitehouse)\.gov\//);
  });
  it('writes sentences with no banned word and no em dash', () => {
    const doc = lawFile();
    for (const day of [doc.checked, '2099-01-01']) for (const text of Object.values(lawNow(doc, day))) expect(text).not.toMatch(/—|\b(?:highest|lowest|worst|best)\b|\btop\s/i);
  });
});
