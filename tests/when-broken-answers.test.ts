import { describe, expect, it } from 'vitest';
import { NO_COMPLAINT, NO_ENFORCER, aboutOf, brokenPlaces, shortName } from '../src/lib/kit-when-broken';
import { getLaws } from '../src/lib/laws';
import { FEDERAL, whenBroken } from '../src/lib/when-broken';
import { brokenAnswers, withoutSections } from '../src/lib/when-broken-answers';
import { lawsCalled } from '../worker/mcp/clinic-tools.js';

// What an assistant is told about a broken law, held to the page's own source: /data/340b-when-broken.json.
const file = brokenAnswers();
const text = JSON.stringify(file);
const all = new Map(whenBroken().map((b) => [b.law.lawId, b]));
const law = (id: string) => file.laws.find((l) => l.law_id === id)!;

describe('who can act when a law is broken, for assistants', () => {
  it('has every law of the page once, and the 50 states and the District of Columbia', () => {
    expect(file.laws.map((l) => l.law_id).sort()).toEqual([...all.keys()].sort());
    expect(file.states.map((s) => s.state)).toEqual(brokenPlaces().map((p) => p.code));
    expect(file.states).toHaveLength(51);
  });

  it('gives each law the answers, the offices, the amounts and the address the page has', () => {
    const kinds = getLaws().kinds;
    for (const l of file.laws) {
      const b = all.get(l.law_id)!, w = b.law.whoCanAct;
      expect([l.law, l.about, l.clinic_may_sue, l.pharmacy_may_sue], l.law_id).toEqual([shortName(b.law), aboutOf(b, kinds), w.clinic, w.pharmacy]);
      expect(l.agencies.map((a) => a.name), l.law_id).toEqual(w.agencies.map((a) => a.name));
      expect(l.amounts, l.law_id).toHaveLength(b.penalties.length);
      for (const [i, p] of b.penalties.entries()) expect(l.amounts[i], l.law_id).toContain(p.what);
      expect(l.complaint_page, l.law_id).toBe(w.complaint?.url ?? null);
      if (w.complaint) expect(l.complaint, l.law_id).toContain(w.complaint.to);
    }
  });

  it('finds each law by every name the table of laws has for it', () => {
    for (const l of file.laws) {
      const { bill, act, citation, title } = all.get(l.law_id)!.law;
      const inState = file.laws.filter((x) => x.state === l.state);
      for (const name of l.other_names) expect(`${bill} | ${act} | ${citation} | ${title}`, l.law_id).toContain(name);
      for (const name of [l.law, act, citation, title, ...bill.split(';')].filter((n) => n.trim())) {
        expect(lawsCalled(inState, name).map((found: { law: { law_id: string } }) => found.law.law_id), `${l.law_id}: ${name}`).toContain(l.law_id);
      }
    }
    const arkansas = file.laws.filter((l) => l.state === 'AR');
    expect(lawsCalled(arkansas, 'act 1103').map((found: { law: { law: string } }) => found.law.law)).toEqual(['HB 1881 (2021)']);
    expect(lawsCalled(arkansas, 'act 1104')).toEqual([]);
  });

  it('never turns a silence into a no', () => {
    for (const l of file.laws) {
      for (const [who, says] of [['clinic', l.clinic_may_sue], ['pharmacy', l.pharmacy_may_sue]] as const) {
        if (says === 'not said') expect(l.sue, l.law_id).toMatch(new RegExp(`does not say whether (?:the ${who}|the clinic or the pharmacy) may go to court`));
        if (says === 'no') expect(l.sue, l.law_id).toMatch(/no right to sue|neither/);
        if (says === 'not settled') expect(l.sue, l.law_id).toContain('is not settled');
      }
      if (l.agencies.length === 0) expect(l.no_enforcer, l.law_id).toBe('This law names no state agency in the words we read.');
      else expect(['', NO_ENFORCER], l.law_id).toContain(l.no_enforcer);
      expect(l.complaint || NO_COMPLAINT, l.law_id).not.toBe('');
    }
  });

  it('carries where the courts stand in the page\'s words, for every law with a ruling', () => {
    for (const l of file.laws) {
      const s = all.get(l.law_id)!.standing;
      expect(l.court, l.law_id).toEqual(s ? { lead: s.lead, says: `${s.lead} ${s.say}` } : null);
    }
    expect(file.no_ruling.says).toContain('there may be a case');
    // The hold on North Dakota's order is a report, and is told as one.
    for (const l of file.laws.filter((x) => x.state === 'ND' && x.court)) expect(l.court!.says, l.law_id).toMatch(/reported to be on hold/);
    expect(law('nd-2025-hb1473').court).not.toBeNull();
    for (const l of file.laws.filter((x) => ['WV', 'MD'].includes(x.state))) expect(JSON.stringify(l), l.law_id).not.toMatch(/upheld/i);
  });

  it('says what a law gives and not what a clinic must do, and gives no filing address of HRSA', () => {
    expect(text).not.toMatch(/\b(?:you|your clinic|the clinic) (?:must|should|has to|needs? to)\b/i);
    expect(text).not.toMatch(/hrsa\.gov|@hrsa/i);
    expect(JSON.stringify(FEDERAL).length).toBeGreaterThan(0);
    expect(text).not.toMatch(/undefined|\bnull\b(?=[ .])|NaN/);
  });

  it('leaves out only the places in the code that stand in brackets', () => {
    expect(withoutSections('Fine up to $5,000 (45.027, subd. 5a).')).toBe('Fine up to $5,000.');
    expect(withoutSections('A penalty (C.R.S. 10-3-1108(1)) for each act')).toBe('A penalty for each act');
    expect(withoutSections('A manager (of benefits) pays')).toBe('A manager (of benefits) pays');
  });
});
