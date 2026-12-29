import { describe, expect, it } from 'vitest';
import { BILL_ROLES, CONGRESS, billInWords, didNotPass, isFinished, NAMED_IN, STEPS, billHref, billsMapSvg, billsPath, hostOf, inPageOrder, latestSteps, namedInWords, parseBills, placeName, sessionOver, sessionsOf, statesWithBills, stepOf, type Bill } from '../src/lib/bills';
import { allOver, billEntries, outcome } from '../src/lib/kit-bills';
import { LAW_KINDS } from '../src/lib/laws';
import { BILL_COLUMNS, BILL_FILES, BILL_ROLES as SHAPE_ROLES, NAMED_IN as SHAPE_NAMED_IN, billsProblems } from '../scripts/bills-shape.mjs';
import { STATES } from '../src/lib/states';

/** The copy of the bills table in this site, as text. */
function texts(): Record<string, string> {
  const modules = import.meta.glob('../src/data/bills/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  return Object.fromEntries(Object.entries(modules).map(([path, text]) => [path.split('/').pop()!, text]));
}

describe('bills', () => {
  const files = texts();
  const data = parseBills(files['340b-bills.json']!);

  it('says how the bills of a place ended, and says so on every page with a finished bill', () => {
    const base = data.bills[0]!;
    const at = (stage: string, sessionEnd: string): Bill => ({ ...base, place: 'PA', stage, sessionEnd, session: sessionEnd });
    const [law, dead, open] = [at('Became law', '2025-05-02'), at('Introduced', '2025-05-02'), at('Introduced', '2999-01-01')];
    expect(outcome(data, [dead])).toBe('It did not become law, and the session ended on 2 May 2025.');
    expect(outcome(data, [dead, dead])).toBe('Neither became law, and the session ended on 2 May 2025.');
    expect(outcome(data, [dead, dead, at('Did not pass', '2024-05-02')])).toBe('None became law, and both sessions have ended.');
    expect(outcome(data, [law, dead])).toBe('One became law. The other did not, and the session ended on 2 May 2025.');
    expect(outcome(data, [law, open, dead])).toBe('One became law, one is still in progress and one did not become law.');
    expect(outcome(data, [at('Did not pass', '2999-01-01')])).toBe('It did not become law.');
    expect([outcome(data, [law]), outcome(data, [open])]).toEqual(['It became law.', '']);
    expect([[law], [open], [open, dead], [law, dead], [dead]].map((l) => allOver(data, l))).toEqual([false, false, false, true, true]);
    for (const place of new Set(data.bills.map((b) => b.place))) {
      const bills = data.bills.filter((b) => b.place === place);
      expect([place, outcome(data, bills) !== '']).toEqual([place, bills.some((b) => isFinished(data, b))]);
    }
  });

  it('knows the same roles and places-named as the check that guards the copy of the table', () => {
    expect([...BILL_ROLES]).toEqual(SHAPE_ROLES);
    expect([...NAMED_IN]).toEqual(SHAPE_NAMED_IN);
    expect([...data.roleLabels.keys()]).toEqual([...BILL_ROLES]);
    expect(JSON.parse(files['340b-bills.json']!).kinds).toEqual([...LAW_KINDS]);
  });

  it('holds a copy the shape check accepts, and the check refuses a changed one', () => {
    expect(billsProblems(files)).toEqual([]);
    expect(BILL_FILES.every((name) => name in files)).toBe(true);
    const document = JSON.parse(files['340b-bills.json']!);
    document.bills[0].role = 'sponsor';
    document.bills[1].bill_url = 'ftp://example.com/a b';
    document.bills[2].session_end = 'next year';
    const problems = billsProblems({ ...files, '340b-bills.json': JSON.stringify(document) });
    expect(problems.join('\n')).toMatch(/unknown role sponsor/);
    expect(problems.join('\n')).toMatch(/no official page/);
    expect(problems.join('\n')).toMatch(/session_end is not a date/);
    expect(billsProblems({ ...files, 'bills.csv': files['bills.csv']!.replace('bill_id,', 'id,') }).join('\n')).toMatch(/columns/);
    expect(billsProblems({ 'bills.csv': files['bills.csv']! })).toEqual(['340b-bills.json: missing', 'notices.csv: missing', '340b-notices.json: missing', 'events.csv: missing', '340b-events.json: missing']);
    expect(files['bills.csv']!.split('\n', 1)[0]).toBe(BILL_COLUMNS.join(','));
  });

  it('gives every bill a number, a title, a place, an official page and a place where it names the program', () => {
    expect(data.bills.length).toBeGreaterThan(0);
    for (const bill of data.bills) {
      expect(bill.bill).not.toBe('');
      expect(bill.title).not.toBe('');
      expect(bill.billUrl).toMatch(/^https?:\/\/\S+$/);
      expect(bill.namedIn.length).toBeGreaterThan(0);
      expect(bill.billId.slice(0, 2).toUpperCase()).toBe(bill.place);
      expect(placeName(bill.place)).not.toBe('');
      // A bill whose text was read and names the program carries the passage that does.
      if (bill.namedIn.includes('text')) expect(bill.quote).toMatch(/340\s?-?B|256b/i);
      // What a person adds comes together or not at all.
      if (bill.role === '') expect(bill.summary === '' && bill.kinds.length === 0).toBe(true);
      else expect(bill.summary).not.toBe('');
      if (bill.role === 'mention') expect(bill.kinds).toEqual([]);
      expect(namedInWords(bill)).not.toBe('');
    }
    expect(new Set(data.bills.map((b) => b.billId)).size).toBe(data.bills.length);
  });

  it('puts every bill on exactly one page, in one session, once', () => {
    const places = [CONGRESS, ...statesWithBills(data).map((s) => s.code)];
    const shown: string[] = [];
    for (const place of places) {
      const sessions = sessionsOf(data, place);
      // Early in a new Congress the table may hold no federal bill yet.
      if (place !== CONGRESS) expect(sessions.length).toBeGreaterThan(0);
      for (let i = 1; i < sessions.length; i++) expect(sessions[i - 1]!.sessionEnd >= sessions[i]!.sessionEnd).toBe(true);
      for (const session of sessions) {
        expect(session.mentions.every((b) => b.role === 'mention')).toBe(true);
        expect(session.bills.every((b) => b.role !== 'mention')).toBe(true);
        shown.push(...session.bills.map((b) => b.billId), ...session.mentions.map((b) => b.billId));
      }
    }
    expect(shown.sort()).toEqual(data.bills.map((b) => b.billId).sort());
    expect(billsPath(CONGRESS)).toBe('/bills/congress/');
    expect(billsPath('RI')).toBe('/bills/ri/');
    expect(billHref(data.bills[0]!)).toBe(`${billsPath(data.bills[0]!.place)}#${data.bills[0]!.billId}`);
  });

  it('measures how far a bill has got on five steps', () => {
    const at = (stage: string): number => stepOf({ ...data.bills[0]!, stage });
    expect(STEPS.length).toBe(5);
    expect([at(''), at('Introduced'), at('Reported by committee'), at('Passed the Senate'), at('Passed the Assembly')]).toEqual([0, 1, 2, 3, 3]);
    expect([at('Passed both chambers'), at('Passed the legislature'), at('Sent to the governor'), at('Sent to the President'), at('Vetoed'), at('Became law')]).toEqual([4, 4, 4, 4, 4, 5]);
    expect(() => at('Tabled')).toThrow();
    for (const bill of data.bills) expect(stepOf(bill)).toBeGreaterThanOrEqual(0);
  });

  it('says a session is over only for a bill that did not become law in a session that has ended', () => {
    const bill = data.bills[0]!;
    const made = (changes: Partial<Bill>): Bill => ({ ...bill, ...changes });
    expect(sessionOver(data, made({ sessionEnd: '2025-05-02', stage: 'Introduced' }))).toBe(true);
    expect(sessionOver(data, made({ sessionEnd: '2025-05-02', stage: 'Became law' }))).toBe(false);
    expect(sessionOver(data, made({ sessionEnd: '2999-01-01', stage: 'Introduced' }))).toBe(false);
  });

  it('leaves a bill both chambers of Congress passed open for 30 days after the last day, because it can still be signed', () => {
    const base = data.bills[0]!;
    const on = (retrieved: string, over: Partial<typeof base>) => sessionOver({ ...data, retrieved }, { ...base, place: CONGRESS, session: '119th Congress', sessionEnd: '2027-01-03', stage: 'Passed both chambers', ...over });
    expect(on('2027-01-04', {})).toBe(false);
    expect(on('2027-01-13', { stage: 'Sent to the President' })).toBe(false);
    expect(on('2027-02-02', {})).toBe(false);
    expect(on('2027-02-03', {})).toBe(true);
    // A bill only one chamber passed, a vetoed bill and a state's bill end with their session.
    expect(on('2027-01-03', { stage: 'Passed the House' })).toBe(false);
    expect(on('2027-01-04', { stage: 'Passed the House' })).toBe(true);
    expect(on('2027-01-04', { stage: 'Vetoed' })).toBe(true);
    expect(on('2027-01-04', { place: 'RI' })).toBe(true);
    expect(on('2027-03-01', { stage: 'Became law' })).toBe(false);
  });

  it('names a bill with its session only where the page holds more than one', () => {
    const bill = { ...data.bills[0]!, bill: 'H.R. 1', session: '119th Congress' };
    expect(billInWords(bill, false)).toBe('H.R. 1');
    expect(billInWords(bill, true)).toBe('H.R. 1 of the 119th Congress');
    // Two entries with one number tell their links apart for a screen reader; a number that stands once stays as it is.
    const next = { ...bill, billId: 'us-120-hr1', session: '120th Congress' };
    const two = [{ ...bill, place: CONGRESS }, { ...next, place: CONGRESS }, { ...bill, billId: 'us-119-hr2', place: CONGRESS, bill: 'H.R. 2' }];
    expect(billEntries(two, { ...data, bills: two }, new Map()).map((e) => [e.cite, e.of])).toEqual([['H.R. 1', 'of the 119th Congress'], ['H.R. 1', 'of the 120th Congress'], ['H.R. 2', undefined]]);
  });

  it('reads the stage "Did not pass" as a finished bill, and the shape check accepts it', () => {
    const bill = data.bills[0]!;
    const made = (changes: Partial<Bill>): Bill => ({ ...bill, ...changes });
    const failed = made({ stage: 'Did not pass', sessionEnd: '2999-01-01' });
    expect(didNotPass(failed)).toBe(true);
    expect(stepOf(failed)).toBe(0);
    expect(isFinished(data, failed)).toBe(true);
    // A bill that did not pass in a session that is still open is finished, and says nothing about the session ending.
    expect(sessionOver(data, failed)).toBe(false);
    expect(isFinished(data, made({ stage: 'Introduced', sessionEnd: '2999-01-01' }))).toBe(false);
    expect(isFinished(data, made({ stage: 'Introduced', sessionEnd: '2025-05-02' }))).toBe(true);
    expect(isFinished(data, made({ stage: 'Became law', sessionEnd: '2999-01-01' }))).toBe(true);
    const document = JSON.parse(files['340b-bills.json']!);
    document.bills[0].stage = 'Did not pass';
    expect(billsProblems({ ...files, '340b-bills.json': JSON.stringify(document) }).filter((p) => /stage/.test(p))).toEqual([]);
    expect(parseBills(JSON.stringify(document)).bills[0]!.stage).toBe('Did not pass');
  });

  it('orders a page: about 340B, then a part on it, then named in the title, then named in the text', () => {
    const bill = data.bills[0]!;
    const made = (billId: string, changes: Partial<Bill>): Bill => ({ ...bill, billId, role: '', namedIn: ['text'], stage: 'Introduced', latestActionDate: '2026-01-01', ...changes });
    const ordered = inPageOrder([
      made('text', {}),
      made('title', { namedIn: ['title', 'text'] }),
      made('part', { role: 'part' }),
      made('main-early', { role: 'main' }),
      made('main-further', { role: 'main', stage: 'Passed the Senate' }),
      made('main-newer', { role: 'main', latestActionDate: '2026-06-01' }),
    ]);
    expect(ordered.map((b) => b.billId)).toEqual(['main-further', 'main-newer', 'main-early', 'part', 'title', 'text']);
  });

  it('lists the newest steps of bills about 340B, newest first', () => {
    const newest = latestSteps(data, 6);
    expect(newest.length).toBe(6);
    for (let i = 1; i < newest.length; i++) expect(newest[i - 1]!.latestActionDate >= newest[i]!.latestActionDate).toBe(true);
    for (const bill of newest) expect(bill.role === 'main' || bill.role === 'part' || bill.namedIn.includes('title')).toBe(true);
  });

  it('draws a map that links each state with a bill to its page, and no other', () => {
    const svg = billsMapSvg(data, 'm', { current: statesWithBills(data)[0]!.code });
    const withBills = statesWithBills(data);
    expect(svg.match(/<a class="tile-g has/g)?.length).toBe(withBills.length);
    expect(svg.match(/class="tile-g none/g)?.length).toBe(STATES.length - withBills.length);
    for (const state of withBills) expect(svg).toContain(`href="${billsPath(state.code)}"`);
    expect(svg.match(/aria-current="page"/g)?.length).toBe(1);
    expect(svg).not.toContain('style=');
  });

  it('names the site a link goes to', () => {
    expect(hostOf('https://www.congress.gov/bill/119th-congress/house-bill/44')).toBe('congress.gov');
    expect(hostOf('http://webserver.rilegislature.gov/BillText25/a.pdf')).toBe('webserver.rilegislature.gov');
  });

  it('refuses a file it does not understand', () => {
    const document = JSON.parse(files['340b-bills.json']!);
    const broken = (change: (d: typeof document) => void): string => {
      const copy = structuredClone(document);
      change(copy);
      return JSON.stringify(copy);
    };
    expect(() => parseBills(broken((d) => (d.bills[0].jurisdiction = 'ZZ')))).toThrow();
    expect(() => parseBills(broken((d) => (d.bills[0].kinds = ['tax'])))).toThrow();
    expect(() => parseBills(broken((d) => (d.bills[0].bill_url = '')))).toThrow();
    expect(() => parseBills(broken((d) => (d.bills[0].text_mentions = '3')))).toThrow();
  });
});
