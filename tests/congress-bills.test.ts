import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getBills, type Bill, type BillsData } from '../src/lib/bills';
import { CONGRESS_ENDS, CONGRESS_SESSION, CSV_KEYS, REACHES, WORD_TOPICS, closeTextsApart, congressCsv, congressNow, congressTable, inBothChambers, lawsAnd340B, plainTitle, reachOf, savedCongress, unfinished, withReach } from '../src/lib/congress-bills';
import { parseCsv } from '../src/lib/csv';

// Every test of a sentence gives its own day, so none of them fails because of the calendar.
const data = getBills();
const sample = savedCongress().bills[0]!;
const bill = (number: string, more: Partial<Bill> = {}): Bill => ({
  ...sample,
  billId: `us-119-${number.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
  bill: number,
  title: `The ${number} Act of 2025`,
  session: CONGRESS_SESSION,
  sessionEnd: CONGRESS_ENDS,
  stage: 'Introduced',
  latestAction: 'Referred to the House Committee on Energy and Commerce.',
  sameAs: [],
  law: '',
  ...more,
});
const table = (bills: Bill[], retrieved = '2026-12-31') => congressTable({ ...data, retrieved, bills } as BillsData);
const law = bill('H.R. 1', { stage: 'Became law', latestAction: 'Became Public Law No: 119-21.', law: 'Public Law 119-21' });
const both = bill('H.R. 5', { stage: 'Passed both chambers', latestAction: 'Presented to President.' });
const DAYS = ['2026-12-22', '2027-01-02', '2027-01-03', '2027-01-04', '2027-02-01', '2030-01-01'];

describe('the figures, counted a second time from the file', () => {
  const rowsIn = (file: string) => (JSON.parse(readFileSync(file, 'utf8')).bills as Record<string, any>[]).filter((b) => b.jurisdiction === 'US' && /^us-119-/.test(b.bill_id));
  // The daily table, or the saved copy on the day the daily table holds none of these bills.
  const daily = rowsIn('src/data/bills/340b-bills.json');
  const raw = daily.length > 0 ? daily : rowsIn('src/data/congress-119/bills.json');
  const real = congressTable(data);
  it('every federal bill of the Congress is in the table once', () => {
    expect(real.bills.map((b) => b.bill.billId).sort()).toEqual(raw.map((b) => b.bill_id).sort());
    expect(real.proposals.flatMap((p) => p.bills)).toHaveLength(raw.length);
  });
  it('the furthest steps add up and match the official words', () => {
    const became = raw.filter((b) => /^Became Public Law/.test(b.latest_action) || b.law);
    expect(withReach(real, 'law').map((b) => b.bill.bill).sort()).toEqual(became.map((b) => b.bill).sort());
    expect(REACHES.reduce((n, r) => n + withReach(real, r).length, 0)).toBe(raw.length);
    expect(withReach(real, 'sent').every((b) => /referred to/i.test(b.bill.latestAction))).toBe(true);
    const ordered = raw.filter((b) => b.stage === 'Introduced' && b.latest_action.startsWith('Ordered to be Reported'));
    for (const b of ordered) expect(withReach(real, 'voted').map((x) => x.bill.bill)).toContain(b.bill);
  });
  it('proposals are the groups that House and Senate pairs make', () => {
    const key = (t: string) => t.toLowerCase().replace(/ of \d{4}$/, '');
    const house = raw.filter((b) => b.bill.startsWith('H.'));
    const pairs = raw.filter((b) => b.bill.startsWith('S.')).flatMap((s) => house.filter((h) => key(h.title) === key(s.title) || h.same_as === s.bill || s.same_as === h.bill).map((h) => [s.bill as string, h.bill as string] as const));
    // Each pair gives both bills the smaller of their two marks, until nothing changes; the marks left are the proposals.
    const mark = new Map(raw.map((b, i) => [b.bill as string, i]));
    for (let pass = 0; pass < raw.length; pass++) for (const [s, h] of pairs) for (const x of [s, h]) mark.set(x, Math.min(mark.get(s)!, mark.get(h)!));
    expect(real.proposals).toHaveLength(new Set(mark.values()).size);
    expect(inBothChambers(real)).toHaveLength(new Set(pairs.map(([s]) => mark.get(s))).size);
  });
  it('the subjects found by words are the ones a plain search finds', () => {
    for (const topic of WORD_TOPICS) {
      const found = raw.filter((b) => topic.words.test(b.title) || topic.words.test(b.summary)).map((b) => b.bill).sort();
      expect(real.bills.filter((b) => b.topics.includes(topic.topic)).map((b) => b.bill.bill).sort()).toEqual(found);
    }
    // Medicare's inflation rebates are another subject.
    expect(WORD_TOPICS[0]!.words.test('would keep 340B drugs out of the Medicare inflation rebates')).toBe(false);
  });
});

describe('how far a bill got', () => {
  it('reads each step from the stage, and a committee vote from the latest step', () => {
    expect(reachOf(law)).toBe('law');
    expect(reachOf(both)).toBe('both');
    expect(reachOf(bill('H.R. 6', { stage: 'Passed the House' }))).toBe('one');
    expect(reachOf(bill('H.R. 7', { latestAction: 'Ordered to be Reported by the Yeas and Nays: 25 - 15.' }))).toBe('voted');
    expect(reachOf(bill('H.R. 8', { stage: 'Vetoed', latestAction: 'Vetoed by President.' }))).toBe('vetoed');
    expect(reachOf(bill('H.R. 9'))).toBe('sent');
    expect(reachOf(bill('S. 9', { latestAction: 'Read twice and referred to the Committee on Finance.' }))).toBe('sent');
    expect(reachOf(bill('H.R. 10', { latestAction: 'Motion to discharge filed.' }))).toBe('other');
  });
});

describe('twins', () => {
  it('are a House and a Senate bill with one title, or that the record calls identical, and never two bills of one chamber', () => {
    expect(plainTitle('340B Rebate Act of 2026')).toBe(plainTitle('340B REBATE Act'));
    const t = table([bill('H.R. 20', { title: 'A Act of 2025' }), bill('S. 20', { title: 'A Act of 2026' }), bill('H.R. 21', { title: 'A Act' }), bill('H.R. 30', { sameAs: ['S. 31'] }), bill('S. 31'), bill('S. 32')]);
    expect(t.proposals.map((p) => p.bills.map((b) => b.bill.bill).sort())).toHaveLength(3);
    expect(t.bills.find((b) => b.bill.bill === 'S. 31')!.twins).toEqual([{ number: 'H.R. 30', by: 'record' }]);
    expect(t.bills.find((b) => b.bill.bill === 'S. 32')!.twins).toEqual([]);
  });
  it('a proposal stands where its furthest bill stands', () => {
    const t = table([bill('H.R. 20', { title: 'A Act', stage: 'Passed the House' }), bill('S. 20', { title: 'A Act' })]);
    expect(t.proposals).toHaveLength(1);
    expect(t.proposals[0]!.reach).toBe('one');
  });
});

describe('the last day', () => {
  const now = (day: string, retrieved = day, bills = [law, bill('H.R. 2')]) => congressNow(table(bills, retrieved), day);
  it('is ahead on 2 and 3 January 2027 and behind on 4 January', () => {
    for (const day of ['2026-12-22', '2027-01-02', '2027-01-03']) {
      expect(now(day).over).toBe(false);
      expect(now(day).rule).toContain('ends at noon on 3 January 2027');
      expect(now(day).bills).toContain('have not passed Congress. They end on 3 January 2027 unless Congress passes them first.');
      expect(now(day).next).toContain('follows');
    }
    const after = now('2027-01-04');
    expect(after.over).toBe(true);
    expect(after.rule).toContain('ended at noon on 3 January 2027');
    expect(after.bills).toBe('federal bills that touch the 340B drug program did not pass Congress. They ended on 3 January 2027.');
    expect(after.next).toContain('followed');
  });
  it('says so when the table was read before the Congress ended', () => {
    const late = now('2027-01-04', '2027-01-02');
    expect(late.bills).toContain('had not passed Congress on 2 January 2027');
    expect(late.bills).toContain('They ended on 3 January 2027 unless Congress had passed them first.');
    expect(late.lag).toContain('A step taken after that day is not here.');
    expect(now('2027-01-04').lag).toBe('');
    expect(now('2027-01-02').lag).toBe('');
  });
  it('never ends a bill that both chambers passed and that waits for a signature', () => {
    for (const day of DAYS) {
      const t = table([law, both, bill('H.R. 2')], day);
      expect(unfinished(t).map((b) => b.bill.bill)).toEqual(['H.R. 2']);
      const said = congressNow(t, day).waiting;
      expect(said).toContain('H.R. 5 passed both chambers');
      expect(said).toContain('ten days to sign a bill or send it back, not counting Sundays, from the day it arrives');
      expect(said).toContain('the bill becomes law unsigned; if Congress has adjourned for good, it does not. Those days can run past the end of the Congress');
    }
    // Signed on 8 January: the table shows it as law, and the sentence goes away.
    const signed = table([law, { ...both, stage: 'Became law', law: 'Public Law 119-999' }, bill('H.R. 2')], '2027-01-09');
    expect(withReach(signed, 'law')).toHaveLength(2);
    expect(congressNow(signed, '2027-01-09').waiting).toBe('');
  });
  it('writes no banned word, no dash and no "dead" on any day', () => {
    for (const day of DAYS) for (const text of Object.values(congressNow(table([law, both, bill('H.R. 2')], '2027-01-02'), day))) expect(String(text)).not.toMatch(/[—–]|\b(?:highest|lowest|worst|best|dead|died|killed|today|currently)\b|\btop\s/i);
  });
});

describe('the first screen and the rule on titles', () => {
  const lawOf = (number: string, more: Partial<Bill>) => ({ ...law, bill: number, role: 'part', textVersion: 'Enrolled Bill', ...more }) as Bill;
  const said = (...laws: Bill[]) => lawsAnd340B(withReach(table(laws), 'law'));
  it('says how the two laws name 340B, and falls back when the laws are others', () => {
    const named = lawOf('H.R. 7148', { textMentions: 1, introducedDate: '2026-01-20' });
    const dropped = lawOf('H.R. 1', { textMentions: 0, introducedDate: '2025-05-20' });
    expect(said(named, dropped)).toBe('The first names 340B once, and the final text of the second does not name it.');
    expect(said({ ...named, textMentions: 3 }, dropped)).toContain('names 340B three times');
    expect(said(named, { ...dropped, textMentions: 2 })).toBe('340B is not the main subject of either.');
    expect(said(named, dropped, lawOf('S. 2', {}))).toBe('340B is not the main subject of any of them.');
    expect(said(named, lawOf('S. 2', { role: 'main' }))).toBe('');
    expect(lawsAnd340B([])).toBe('');
  });
  it('gives its example of close texts only while the two bills stand apart', () => {
    const [a, b] = [bill('H.R. 1768', { title: 'One Act' }), bill('S. 891', { title: 'Another Act' })];
    expect(closeTextsApart(table([a, b]))).toBe(true);
    expect(closeTextsApart(table([a, { ...b, title: 'One Act' }]))).toBe(false);
    expect(closeTextsApart(table([a]))).toBe(false);
  });
});

describe('a table without the 119th Congress', () => {
  const next = bill('H.R. 1', { billId: 'us-120-hr1', session: '120th Congress', sessionEnd: '2029-01-03' });
  it('leaves out the next Congress, and does not stop at another end date', () => {
    expect(table([law, next]).bills).toHaveLength(1);
    expect(table([law, next]).saved).toBe(false);
    expect(table([bill('H.R. 2', { sessionEnd: '2027-01-05' })]).bills).toHaveLength(1);
  });
  it('gives the saved copy, with the day of the copy and not of the table', () => {
    const copy = JSON.parse(readFileSync('src/data/congress-119/bills.json', 'utf8'));
    for (const t of [table([next], '2027-01-20'), table([], '2027-01-20')]) {
      expect(t.saved).toBe(true);
      expect(t.retrieved).toBe(copy.retrieved);
      expect(t.bills.map((b) => b.bill.billId).sort()).toEqual(copy.bills.map((b: { bill_id: string }) => b.bill_id).sort());
      expect(t.bills.every((b) => b.bill.session === CONGRESS_SESSION)).toBe(true);
      expect(t.from.roleLabels.size).toBeGreaterThan(0);
      expect(parseCsv(congressCsv(t)).every((r) => r['table_read_on'] === copy.retrieved)).toBe(true);
    }
  });
  it('says that the rows are a copy, on every day', () => {
    const t = table([next], '2027-01-20');
    for (const day of DAYS) {
      const now = congressNow(t, day);
      expect(now.lag).toContain('a saved copy of our bills table as of ');
      expect(now.lag).toContain('The table no longer holds this Congress');
      expect(now.bills).toContain(day > CONGRESS_ENDS ? 'They ended on 3 January 2027' : 'They end on 3 January 2027 unless Congress passes them first.');
      for (const text of Object.values(now)) expect(String(text)).not.toMatch(/[—–]/);
    }
  });
});

describe('the file', () => {
  it('has a row for each bill, in the page’s order, with nothing empty that the table holds', () => {
    const t = congressTable(data);
    const text = congressCsv(t);
    const rows = parseCsv(text);
    expect(text.split('\n')[0]).toBe(CSV_KEYS.join(','));
    expect(rows.map((r) => r['bill'])).toEqual(t.bills.map((b) => b.bill.bill));
    expect(new Set(rows.map((r) => r['proposal'])).size).toBe(t.proposals.length);
    for (const row of rows) for (const key of ['title', 'sponsor', 'introduced', 'last_step', 'last_step_date', 'official_page']) expect(row[key], `${row['bill']} ${key}`).not.toBe('');
  });
});
