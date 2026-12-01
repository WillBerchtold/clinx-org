import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MEDICARE_FILES, csvRows, medicareProblems } from '../scripts/hc/medicare.mjs';
import {
  COST_REPORT_STATES,
  MEDICAID_FIELDS,
  MEDICARE_DOWNLOADS,
  areaFactors,
  costReportsOf,
  count,
  dollars,
  feeSchedule,
  fiscalYear,
  localityName,
  measures,
  medicareJson,
  rateLine,
  signed,
  medicaidByState,
  splitQuotes,
} from '../src/lib/hc-medicare';
import moneyComponent from '../src/components/hc/MedicareCostReports.astro?raw';
import rateComponent from '../src/components/hc/MedicareRate.astro?raw';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'health-centers', 'medicare');
const copies = (): Record<string, string> => Object.fromEntries(MEDICARE_FILES.map((name) => [name, readFileSync(join(dir, name), 'utf8')]));

describe('the copy of the Medicare tables', () => {
  it('is what the pages expect', () => {
    expect(medicareProblems(copies())).toEqual([]);
  });

  it('refuses a rate its quote does not state', () => {
    const files = copies();
    files['rate.csv'] = files['rate.csv']!.replace('2024,195.99,', '2024,195.98,');
    expect(medicareProblems(files)).toContain('rate.csv 2024: the quote does not state the rate');
  });

  it('refuses a tie by grant whose grant field does not hold the grant', () => {
    const files = copies();
    const row = csvRows(files['cost-reports.csv']!).find((r) => r['tie'] === 'exact_grant')!;
    files['cost-reports.csv'] = files['cost-reports.csv']!.replace(`,${row['grant_number']},exact_grant,`, ',H80CS99999,exact_grant,');
    expect(medicareProblems(files).some((p) => p.includes('does not hold H80CS99999'))).toBe(true);
  });

  it('refuses an email address or a phone number anywhere', () => {
    const files = copies();
    files['gaf.csv'] = `${files['gaf.csv']}call 401-555-0100 or write someone@example.org\n`;
    const found = medicareProblems(files);
    expect(found).toContain('gaf.csv: holds an email address');
    expect(found).toContain('gaf.csv: holds a phone number');
  });

  it('refuses a missing file', () => {
    const files = copies();
    delete files['measures.csv'];
    expect(medicareProblems(files)).toEqual(['measures.csv is missing']);
  });
});

describe('the Medicaid fields', () => {
  it('refuses a field not confirmed that holds a value', () => {
    const files = copies();
    files['medicaid.csv'] = files['medicaid.csv']!.replace('MA,billable_visit,not_confirmed,,', 'MA,billable_visit,not_confirmed,a guess,');
    expect(medicareProblems(files)).toContain('medicaid.csv MA billable_visit: not confirmed, yet holds a value or a source');
  });

  it('shows a confirmed field with its document and quotes, and a field not confirmed with nothing at all', () => {
    for (const s of medicaidByState()) {
      expect(s.fields.map((f) => f.field)).toEqual(Object.keys(MEDICAID_FIELDS));
      for (const f of s.fields) {
        if (f.confirmed) {
          expect(f.value).not.toBe('');
          expect(f.quotes.length).toBeGreaterThan(0);
          for (const q of f.quotes) expect(q.text).not.toBe(''), expect(q.page).not.toBe('');
          expect(f.url.startsWith('https://')).toBe(true);
          expect(f.effective).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        } else {
          expect([f.value, f.document, f.url, f.effective, f.quotes.length]).toEqual(['', '', '', '', 0]);
        }
      }
    }
  });

  it('splits a stored quote at its page marks, even when a page mark holds brackets', () => {
    expect(splitQuotes('"One. Two" (page 2 (PDF page 4)) | "Three" (footer)')).toEqual([
      { text: 'One. Two', page: 'page 2 (PDF page 4)' },
      { text: 'Three', page: 'footer' },
    ]);
    expect(() => splitQuotes('no quote marks')).toThrow();
  });

  it('lists Rhode Island and Massachusetts, every field without a value until confirmed', () => {
    const doc = JSON.parse(medicareJson('medicaid')) as { states: Record<string, Record<string, string>[]> };
    expect(Object.keys(doc.states).sort()).toEqual(['MA', 'RI']);
    for (const rows of Object.values(doc.states)) {
      expect(rows.length).toBe(7);
      for (const r of rows) if (r['status'] !== 'confirmed') expect(r['value']).toBe('');
    }
  });
});

describe('the JSON files for the assistant server', () => {
  it('carry the rate line and every cost report, as in the CSV copies', () => {
    const rate = JSON.parse(medicareJson('rate')) as { rates: Record<string, string>[] };
    expect(rate.rates.map((r) => r['base_rate_usd'])).toEqual(rateLine().map((r) => r.rate));
    const reports = JSON.parse(medicareJson('cost-reports')) as { columns: string[]; reports: string[][] };
    expect(reports.reports.length).toBe(csvRows(copies()['cost-reports.csv']!).length);
    expect(reports.columns[0]).toBe('rpt_rec_num');
    for (const row of reports.reports) expect(row.length).toBe(reports.columns.length);
  });
});

describe('the rate line', () => {
  const rates = rateLine();
  it('runs year after year from 2020, each stated in its quote', () => {
    expect(rates[0]!.year).toBe(2020);
    rates.forEach((r, i) => {
      if (i > 0) expect(r.year).toBe(rates[i - 1]!.year + 1);
      expect(r.quote).toContain(r.rate);
    });
  });

  it('agrees with the update CMS states, to a tenth of a point', () => {
    for (const r of rates.slice(1)) expect(Math.abs(Number(r.change) - Number(r.stated))).toBeLessThanOrEqual(0.1);
  });

  it('has area factors for every Rhode Island and Massachusetts locality in both years', () => {
    const f = areaFactors();
    expect(new Set(f.map((x) => x.state))).toEqual(new Set(COST_REPORT_STATES));
    expect(localityName('99 REST OF MASSACHUSETTS')).toBe('Rest of Massachusetts');
    expect(localityName('01 METROPOLITAN BOSTON')).toBe('Metropolitan Boston');
  });

  it('quotes each fee schedule factor', () => {
    for (const f of feeSchedule()) expect(f.quote).toContain(f.factor);
  });
});

describe('the cost reports', () => {
  it('prints figures as filed', () => {
    expect(dollars('1098121')).toBe('$1,098,121');
    expect(dollars('-512')).toBe('−$512');
    expect(dollars('12.5')).toBe('$12.50');
    expect(dollars('')).toBe('');
    expect(count('193661')).toBe('193,661');
    expect(signed('2.6')).toBe('+2.6%');
    expect(signed('-2.31')).toBe('−2.31%');
    expect(fiscalYear('2022-07-01', '2023-06-30')).toBe('Jul 2022 to Jun 2023');
  });

  it('lists only tied reports, newest first, and none for a center with none', () => {
    const tied = csvRows(copies()['cost-reports.csv']!).filter((r) => r['health_center'] !== '');
    const key = tied[0]!['health_center']!;
    const reports = costReportsOf(key);
    expect(reports.length).toBe(tied.filter((r) => r['health_center'] === key).length);
    for (let i = 1; i < reports.length; i++) expect(reports[i - 1]!.fyEnd >= reports[i]!.fyEnd).toBe(true);
    for (const r of reports) expect(['exact_grant', 'hand_checked']).toContain(r.tie);
    expect(costReportsOf('no-such-center')).toEqual([]);
  });

  it('keeps every measure with its place in the form', () => {
    for (const m of measures()) expect(m.where).toMatch(/^Worksheet (A|E|F-1|S-3 Part I), line [\d.]+, column \d+$/);
  });

  it('offers each download once', () => {
    expect(new Set(MEDICARE_DOWNLOADS.map((d) => d.name)).size).toBe(MEDICARE_DOWNLOADS.length);
  });
});

describe('the pages', () => {
  it('never rank, compare or add', () => {
    for (const source of [moneyComponent, rateComponent]) {
      expect(source).not.toMatch(/\b(rank|best|worst|top|leading|highest|lowest)\b/i);
      expect(source).not.toMatch(/reduce\(|\.sum\(/);
      expect(source).not.toContain('—');
    }
  });

  it('say the fiscal year is not the HRSA year, and cite CMS', () => {
    expect(moneyComponent).toContain('They are not the same year.');
    expect(moneyComponent).toContain('CMS_FILE_PAGE');
  });
});
