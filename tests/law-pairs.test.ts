import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { formatDate } from '../src/lib/data';
import {
  COURTS_READ_ON, COURT_TAG, CSV_COLUMNS, NOTHING_FOUND, PAIRS_PATH, READ_ON, STANDINGS, bothSince, byContract, byYear, endDateBills, endingLaws, hardLaws, neitherSays, pairLaws, mapKey, pairMapSvg, pairsCsv, places, standingOf, startOf,
} from '../src/lib/law-pairs';
import { NAV } from '../src/lib/nav';
import { reportingLaws } from '../src/lib/reporting-laws';

// The figures of /laws/delivery-and-payment/ counted a second way: from the laws table as text, and from the laws' words.
type Line = Record<string, string>;
const table = parseCsv(readFileSync('src/data/dataset/state-laws.csv', 'utf8')) as Line[];
const cell = (line: Line, name: string): string => line[name] ?? '';
const kindsOf = (line: Line): string[] => cell(line, 'kinds').split(/[|;,]\s*/);
const statesWith = (kind: string): Set<string> => new Set(table.filter((l) => kindsOf(l).includes(kind)).map((l) => cell(l, 'state')));
const [delivers, pays] = [statesWith('contract-pharmacy'), statesWith('payer-nondiscrimination')];

const laws = pairLaws();
const all = places(undefined, READ_ON);
const codes = (some: readonly { code: string }[]): string => some.map((p) => p.code).sort().join(' ');

describe('the states and their two rules', () => {
  it('sorts the 51 places as the laws table does, read as text', () => {
    expect(all).toHaveLength(51);
    expect(codes(standingOf(all, 'both'))).toBe([...delivers].filter((s) => pays.has(s)).sort().join(' '));
    expect(codes(standingOf(all, 'payment'))).toBe([...pays].filter((s) => !delivers.has(s)).sort().join(' '));
    expect(codes(standingOf(all, 'delivery'))).toBe([...delivers].filter((s) => !pays.has(s)).sort().join(' '));
    expect(standingOf(all, 'neither').filter((p) => delivers.has(p.code) || pays.has(p.code))).toEqual([]);
  });

  it('prints 20, 17, 2 and 12; if a law moved one of them, read the page again with the new counts', () => {
    expect((['both', 'payment', 'delivery', 'neither'] as const).map((s) => standingOf(all, s).length)).toEqual([20, 17, 2, 12]);
    expect(codes(standingOf(all, 'delivery'))).toBe('HI WA');
    expect(codes(standingOf(all, 'neither'))).toBe('AK DC FL ID KS MA NJ NY SC TX WI WY');
  });

  it('gives each state its first law of a kind', () => {
    for (const p of all) {
      for (const [rule, kind] of [[p.delivery, 'contract-pharmacy'], [p.payment, 'payer-nondiscrimination']] as const) {
        const own = table.filter((l) => cell(l, 'state') === p.code && kindsOf(l).includes(kind));
        expect(rule?.laws.length ?? 0, p.code).toBe(own.length);
        if (rule) expect(rule.first.law.sessionYear, p.code).toBe(own.map((l) => cell(l, 'session_year')).sort()[0]);
      }
    }
  });

  it('counts the years as the table does', () => {
    const first = (kind: string, code: string): number => Math.min(...table.filter((l) => cell(l, 'state') === code && kindsOf(l).includes(kind)).map((l) => Number(cell(l, 'session_year'))));
    const both = [...delivers].filter((s) => pays.has(s)).map((s) => Math.max(first('contract-pharmacy', s), first('payer-nondiscrimination', s)));
    const years = byYear(all);
    for (const y of years) {
      expect(y.payment.length, `${y.year} payment`).toBe([...pays].filter((s) => first('payer-nondiscrimination', s) === y.year).length);
      expect(y.delivery.length, `${y.year} delivery`).toBe([...delivers].filter((s) => first('contract-pharmacy', s) === y.year).length);
      expect(y.both, `${y.year} both`).toBe(both.filter((n) => n <= y.year).length);
    }
    expect(years.map((y) => [y.year, y.both])).toEqual([[2019, 0], [2020, 0], [2021, 1], [2022, 1], [2023, 2], [2024, 6], [2025, 18], [2026, 20]]);
    expect(standingOf(all, 'both').filter((p) => bothSince(p) === 2025)).toHaveLength(12);
  });
});

describe('what was read in the laws', () => {
  it('was read from the texts the dataset holds now; if this fails, read the law again before changing the hash', () => {
    const of = new Map(table.map((l) => [cell(l, 'law_id'), l]));
    expect(laws).toHaveLength(66);
    for (const l of laws) expect([l.law.lawId, l.read.text, l.read.more]).toEqual([l.law.lawId, cell(of.get(l.law.lawId)!, 'source_sha256'), cell(of.get(l.law.lawId)!, 'more_sha256')]);
  });

  it('keeps the day of Vermont’s first delivery act now that a second one changes it', () => {
    const vt = all.find((p) => p.code === 'VT')!.delivery!;
    expect(vt.laws.map((l) => [l.law.lawId, startOf(l).day])).toEqual([['vt-2025-h266', '2025-06-11'], ['vt-2026-h611', '2026-06-08']]);
    expect([vt.first.law.lawId, vt.start.day]).toEqual(['vt-2025-h266', '2025-06-11']);
  });

  it('gives each end date in words that hold the same day', () => {
    const ends = endingLaws();
    expect(ends.map((l) => [l.law.state, l.ends.day, l.ends.scope])).toEqual([
      ['MN', '2027-07-01', 'rule'],
      ['MT', '2029-06-01', 'part'],
      ['VT', '2029-07-01', 'replaced'],
      ['NC', '2031-06-30', 'part'],
    ]);
    for (const l of ends) {
      const [day, month, year] = formatDate(l.ends.day).split(' ');
      expect(l.ends.words, l.law.lawId).toContain(month);
      expect(l.ends.words, l.law.lawId).toMatch(new RegExp(`\\b${day}\\b`));
      expect(l.ends.words, l.law.lawId).toContain(year);
    }
  });

  it('ends a rule for a state only on the day its law says, and counts the state again from then', () => {
    expect(all.filter((p) => p.delivery?.ends || p.payment?.ends).map((p) => p.code)).toEqual(['MN']);
    const at = (day: string) => places(undefined, day).find((p) => p.code === 'MN')!.standing;
    expect([at('2027-06-30'), at('2027-07-01')]).toEqual(['both', 'payment']);
  });

  it('gives each start in the table’s dates, or in the words of the law', () => {
    for (const l of laws) {
      const start = startOf(l);
      if (start.basis === 'act') expect(start.day).toBe(l.law.effectiveDate);
      if (start.basis === 'signed') expect([start.day, l.law.effectiveDate]).toEqual([l.law.signedDate, '']);
      if (start.basis === 'session') expect([l.law.signedDate, l.law.effectiveDate]).toEqual(['', '']);
      // No rule on the page begins later than the day the laws were read.
      if (start.basis !== 'session') expect(start.day <= READ_ON, l.law.lawId).toBe(true);
    }
  });

  it('lists fifteen laws that were hard to place, each of them counted under a kind the table gives it', () => {
    const hard = hardLaws();
    expect(hard.filter((l) => l.read.hard).map((l) => l.law.lawId).sort()).toEqual([
      'de-2024-hb383', 'ky-2020-sb50', 'mi-2022-hb4352', 'mn-2019-sf278', 'mo-2026-sb878', 'mt-2019-ch215', 'nc-2021-s257', 'nm-2025-hb78', 'or-2025-hb3409', 'pa-2024-hb1993', 'tn-2025-sb1414', 'ut-2021-sb140', 'va-2022-hb1162',
    ]);
    expect(hard).toHaveLength(15);
    for (const l of hard) expect(l.law.kinds.some((k) => k === 'contract-pharmacy' || k === 'payer-nondiscrimination')).toBe(true);
  });

  it('marks a rule that leaves much out, in each state where the first law of the rule is the only one or a later law keeps the limit', () => {
    const tagged = all.flatMap((p) => [p.delivery, p.payment].flatMap((r) => (r?.tag ? [`${p.code} ${r === p.delivery ? 'delivery' : 'payment'}: ${r.tag}`] : [])));
    expect(tagged).toEqual(['KY payment: Medicaid only', 'MO payment: Not hospitals', 'NM delivery: Health centers only', 'NC payment: Not all hospitals', 'TN delivery: Not older limits', 'VA payment: Not hospitals']);
    // A tag that the state's other laws would hide has said that they keep the limit.
    for (const l of laws) {
      const first = all.find((p) => p.code === l.law.state);
      if (l.read.hard?.tag) expect([first?.delivery?.tag, first?.payment?.tag], l.law.lawId).toContain(l.read.hard.tag);
    }
  });

  it('knows of two court orders, both on a delivery rule; look for later ones before changing the day', () => {
    expect(laws.filter((l) => l.read.court).map((l) => [l.law.lawId, l.read.court!.day])).toEqual([['ok-2025-hb2048', '2025-10-31'], ['wv-2024-sb325', '2024-12-17']]);
    expect(all.filter((p) => p.delivery?.court).map((p) => p.code)).toEqual(['OK', 'WV']);
    expect(all.filter((p) => p.payment?.court)).toEqual([]);
    // The table shows one tag for a rule, so a rule under a court order has no other.
    for (const p of all) if (p.delivery?.court) expect([p.delivery.tag, p.delivery.ends], p.code).toEqual(['', '']);
    for (const l of laws) if (l.read.court) expect(l.read.court.at, l.law.lawId).toContain(formatDate(l.read.court.day));
    expect(COURT_TAG).toBe('Court order');
    expect(COURTS_READ_ON >= READ_ON).toBe(true);
  });

  it('leaves every limit to the laws table, whose own cells say which hospitals Missouri and North Carolina leave out', () => {
    expect(readFileSync('src/data/law-pairs/law-pairs.json', 'utf8')).not.toContain('"limits"');
    const limits = (id: string): string => cell(table.find((l) => cell(l, 'law_id') === id)!, 'limits');
    expect(limits('mo-2026-sb878')).toMatch(/subparagraphs \(A\) to \(K\) of 42 U\.S\.C\. 256b\(a\)\(4\).*Hospitals, subparagraphs \(L\) to \(O\), are outside it\./);
    expect(limits('nc-2021-s257')).toMatch(/\(N\) and \(O\) of 42 U\.S\.C\. 256b\(a\)\(4\), among them critical access hospitals, rural referral centers and sole community hospitals\. Disproportionate share, children's and cancer hospitals are outside it\./);
    for (const id of ['mo-2026-sb878', 'nc-2021-s257']) expect(laws.find((l) => l.law.lawId === id)!.law.limits, id).toBe(limits(id));
  });

  it('counts 25 of the 48 payment laws whose limits mention Medicaid', () => {
    const paid = laws.filter((l) => l.law.kinds.includes('payer-nondiscrimination'));
    const text = table.filter((l) => kindsOf(l).includes('payer-nondiscrimination') && /medicaid/i.test(cell(l, 'limits')));
    expect([paid.length, paid.filter((l) => /medicaid/i.test(l.law.limits)).length, text.length]).toEqual([48, 25, 25]);
  });

  it('says what is known of each of the 12 with neither, and never that a state has none', () => {
    const rows = neitherSays(all);
    expect(rows.filter((r) => r.say === NOTHING_FOUND).map((r) => r.place.code).sort()).toEqual(['DC', 'MA', 'NJ', 'WI', 'WY']);
    for (const r of rows) expect(r.say).not.toMatch(/has no (340B )?law/i);
  });

  it('finds 13 first payment laws that go by the day of a contract, by the words of each', () => {
    const dated = all.filter((p) => p.payment && byContract(p.payment.first));
    expect(codes(dated)).toBe('AL AZ CT DE IL IN NC NE OR PA UT VT WV');
    // Each quoted clause holds the day itself, except the two that point to the day the act took effect (North Carolina's and Nebraska's).
    for (const { payment } of dated) {
      const { contracts } = payment!.first.read;
      if (!contracts || /that date|the operative date/.test(contracts.words)) continue;
      const [day, month, year] = formatDate(contracts.day).split(' ');
      expect(contracts.words, payment!.first.law.lawId).toContain(`${month} ${day}, ${year}`);
    }
  });

  it('has two reporting laws with an end date, which the page names as reports and not as rules', () => {
    expect(reportingLaws().filter((l) => l.ends).map((l) => [l.state, l.ends!.day]).sort()).toEqual([['IL', '2032-07-01'], ['VT', '2031-01-01']]);
  });

  it('names the Minnesota bills on the end date only while none of them is law', () => {
    const bills = endDateBills();
    if (bills) expect(bills.furthest.stage).not.toMatch(/law/i);
  });
});

describe('the map and the file', () => {
  it('draws every place once, and links the 41 with a page', () => {
    const svg = pairMapSvg(all, 'x');
    expect((svg.match(/href="\/laws\/[a-z]{2}\/"/g) ?? []).length).toBe(new Set(table.map((l) => cell(l, 'state'))).size);
  });

  it('stripes the states under a court order, and says so in the key, the description and each label', () => {
    const svg = pairMapSvg(all, 'x');
    const struck = [...svg.matchAll(/class="[^"]*shade-stripes[^"]*\bt-([a-z]{2})\b[^"]*"[^>]*aria-label="([^"]*)"/g)];
    expect(struck.map((m) => m[1]!.toUpperCase()).sort()).toEqual(all.filter((p) => p.delivery?.court).map((p) => p.code).sort());
    for (const [, , label] of struck) expect(label).toContain('a court has blocked the delivery rule for some drug makers');
    expect(svg).toContain('a court has blocked the delivery rule for some drug makers: Oklahoma and West Virginia.</desc>');
    expect(mapKey(all)).toHaveLength(5);
    // Each of their codes stands on a clear plate, and no other code does.
    expect([...svg.matchAll(/class="plate"[^>]*\/><text[^>]*>([A-Z]{2})</g)].map((m) => m[1]).sort()).toEqual(['OK', 'WV']);
    // With no order there are no stripes, in the map or in its key.
    const free = all.map((p) => (p.delivery ? { ...p, delivery: { ...p.delivery, court: '' } } : p));
    expect(pairMapSvg(free, 'x')).not.toMatch(/stripes|blocked/i);
    expect(mapKey(free)).toHaveLength(4);
  });

  it('writes one row for each place, and every column has its line on the page', () => {
    const rows = parseCsv(pairsCsv()) as Line[];
    expect(rows).toHaveLength(51);
    expect(Object.keys(rows[0]!)).toEqual(CSV_COLUMNS.map((c) => c.key));
    expect(rows.filter((r) => cell(r, 'rules') === STANDINGS.neither.toLowerCase())).toHaveLength(12);
    expect(rows.filter((r) => cell(r, 'court_order')).map((r) => [cell(r, 'state'), cell(r, 'court_order')])).toEqual([['OK', '2025-10-31'], ['WV', '2024-12-17']]);
    expect(new Set(rows.flatMap((r) => cell(r, 'delivery_laws').split('|')).filter(Boolean)).size).toBe(table.filter((l) => kindsOf(l).includes('contract-pharmacy')).length);
    expect(new Set(rows.flatMap((r) => cell(r, 'payment_laws').split('|')).filter(Boolean)).size).toBe(table.filter((l) => kindsOf(l).includes('payer-nondiscrimination')).length);
  });

  it('is in the menu', () => {
    expect(JSON.stringify(NAV)).toContain(PAIRS_PATH);
  });
});
