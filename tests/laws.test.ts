import { describe, expect, it } from 'vitest';
import { CHECK_DAYS, KIND_PAGES, LAW_KINDS, SUE_ANSWERS, buildDay, checkIsOld, checkLine, checkSentence, checksSummary, kindCounts, kindOpening, kindPath, lawName, lawsDay, lawsMapSvg, lawsOf, lawsOfKind, lawsPath, ownerOf, parseLaws, savedTextUrl, statesByLaws } from '../src/lib/laws';
import { NOT_NOTED, billsAndLawsLinks, kindRows, lawCite, lawEntries, lawLinkLabel, lawsInWords, lawsSource, limitRows } from '../src/lib/kit-laws';
import { formatDate } from '../src/lib/data';
import { BUILD_DAY } from '../src/lib/freshness';
import { KNOWN_LAW_KINDS, KNOWN_SUE_ANSWERS } from '../scripts/dataset-shape.mjs';
import { STATES, STATE_REGISTRY } from '../src/lib/states';
import { brokenId, whenBroken } from '../src/lib/when-broken';
import { TITLE_LIMIT, fitTitle, numberWord, numberWordCap } from '../src/lib/site';

/** The laws table of the copy of the dataset in this site. */
function load() {
  const modules = import.meta.glob('../src/data/dataset/340b-state-laws.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const checked = import.meta.glob('../src/data/dataset/state-laws-checked.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  return parseLaws(Object.values(modules)[0]!, Object.values(checked)[0]!);
}

describe('state laws', () => {
  const data = load();

  it('knows the same kinds as the check that guards the copy of the dataset', () => {
    expect([...LAW_KINDS]).toEqual(KNOWN_LAW_KINDS);
    expect(data.kinds.map((k) => k.kind)).toEqual([...LAW_KINDS]);
  });

  it('gives every law a name, a kind, a quote that names the program and an https link', () => {
    expect(data.laws.length).toBeGreaterThan(0);
    for (const law of data.laws) {
      expect(lawName(law)).not.toBe('');
      expect(law.kinds.length).toBeGreaterThan(0);
      expect(law.quote).toMatch(/340\s?\(?b\)?|256b/i); // Pennsylvania's law prints it as 340(b)
      expect(law.sourceUrl).toMatch(/^https:\/\//);
      expect(law.lawId.slice(0, 2).toUpperCase()).toBe(law.state);
    }
    expect(new Set(data.laws.map((l) => l.lawId)).size).toBe(data.laws.length);
  });

  it('can name the office behind every link it shows', () => {
    for (const law of data.laws) {
      expect(ownerOf(data, law.state, law.sourceUrl)).not.toBe('');
      if (law.moreUrl) expect(ownerOf(data, law.state, law.moreUrl)).not.toBe('');
    }
    expect(() => ownerOf(data, 'RI', 'https://example.com/a')).toThrow();
  });

  it('puts every state in one of two lists, and every law under its state and its kinds', () => {
    const { withLaws, without } = statesByLaws(data);
    expect(withLaws.length + without.length).toBe(STATES.length);
    expect(withLaws.reduce((n, s) => n + lawsOf(data, s.code).length, 0)).toBe(data.laws.length);
    for (const s of without) expect(lawsOf(data, s.code)).toEqual([]);
    const underKinds = LAW_KINDS.reduce((n, k) => n + lawsOfKind(data, k).length, 0);
    expect(underKinds).toBe(data.laws.reduce((n, l) => n + l.kinds.length, 0));
  });

  it('draws a map where a state with a law opens its page and a state with none is plain', () => {
    const { withLaws, without } = statesByLaws(data);
    const svg = lawsMapSvg(data, 't', { current: 'RI' });
    expect(svg.split('<a ').length - 1).toBe(withLaws.length);
    expect(svg.split('class="tile-g has').length - 1).toBe(withLaws.length);
    expect(svg.split('class="tile-g none').length - 1).toBe(without.length);
    expect(withLaws.length + without.length).toBe(STATES.length);
    expect(svg).toContain(`href="${lawsPath('RI')}"`);
    for (const s of without) expect(svg).not.toContain(`href="${lawsPath(s.code)}"`);
    expect(svg.split('aria-current="page"').length - 1).toBe(1);
    expect(svg).not.toMatch(/\sstyle=/);
  });

  it('fills only the states with a law of one kind on that kind\'s map', () => {
    const reporting = new Set(lawsOfKind(data, 'reporting').map((l) => l.state));
    const svg = lawsMapSvg(data, 't', { kind: 'reporting' });
    expect(svg.split('<a ').length - 1).toBe(reporting.size);
    for (const code of reporting) expect(svg).toContain(`href="${lawsPath(code)}"`);
  });

  it('gives every kind a page of its own, with a heading and an opening line that stands alone', () => {
    for (const info of data.kinds) {
      expect(kindPath(info.kind)).toBe(`/laws/${info.kind}/`);
      expect(KIND_PAGES[info.kind].heading).not.toBe('');
      expect(kindOpening(info)).toMatch(/^[A-Z].*\.$/);
      expect(kindOpening(info)).not.toMatch(/kinds above/);
    }
    expect(lawsPath('RI')).toBe('/laws/ri/');
  });

  it('points a saved text at the dataset repository, at the version of the data', () => {
    const law = data.laws[0]!;
    expect(savedTextUrl(data, law.sourceText)).toBe(`https://github.com/WillBerchtold/clinx-340b/blob/v${data.version}/${law.sourceText}`);
  });

  it('has a reporting law in the table for every state the scorecard says has one', () => {
    const reporting = new Set(lawsOfKind(data, 'reporting').map((l) => l.state));
    for (const [code, entry] of Object.entries(STATE_REGISTRY)) {
      if (entry.status === 'law') expect(reporting.has(code), code).toBe(true);
    }
  });

  it('refuses a file with a kind it has no label for', () => {
    const bad = JSON.stringify({ dataset_version: '0', kinds: [{ kind: 'made-up', label: 'x', description: 'y' }], laws: [], not_listed: [], sites: [] });
    expect(() => parseLaws(bad)).toThrow(/unknown kind/);
  });

  it('knows when each law\'s text was last checked, and by whom', () => {
    for (const law of data.laws) {
      expect(law.textChecked >= law.retrieved).toBe(true);
      expect(['machine', 'by hand']).toContain(law.checkedBy);
    }
  });

  it('says plainly when a check is old or was done by a person', () => {
    const law = { ...data.laws[0]!, textChecked: '2026-12-17', checkedBy: 'machine' as const };
    expect(checkSentence(law, '2027-01-31')).toBe('Text last checked 17 December 2026.');
    expect(checkIsOld(law, '2027-01-31')).toBe(false);
    expect(checkIsOld(law, '2027-02-01')).toBe(true);
    expect(CHECK_DAYS).toBe(45);
    expect(checkSentence(law, '2027-02-01')).toBe('Text last checked 17 December 2026, more than 45 days ago, so it may have changed since.');
    const hand = { ...law, checkedBy: 'by hand' as const };
    expect(checkSentence(hand, '2026-12-20')).toBe("Text last checked by hand 17 December 2026; the state's site does not allow automated checks, so a person compares the text.");
    expect(checkLine(hand, '2027-02-01')).toBe('Text checked by hand 17 December 2026, more than 45 days ago.');
    expect(buildDay()).toBe(BUILD_DAY);
    const summary = checksSummary({ ...data, laws: [law, hand] }, '2026-12-20');
    expect(summary).toBe("Each law's text was last checked against its official page on 17 December 2026. 1 law is on a site that does not allow automated checks and is checked by a person.");
  });

  it('counts the laws and the states of each kind, and dates the table by the last day a law was read', () => {
    for (const k of kindCounts(data)) {
      const own = data.laws.filter((l) => l.kinds.includes(k.kind));
      expect(k.laws).toBe(own.length);
      expect(k.states).toBe(new Set(own.map((l) => l.state)).size);
    }
    expect(kindCounts(data).map((k) => k.kind)).toEqual(data.kinds.map((k) => k.kind).filter((k) => lawsOfKind(data, k).length > 0));
    expect(data.laws.every((l) => l.retrieved <= lawsDay(data))).toBe(true);
    expect(lawsSource(data).date).toBe(formatDate(lawsDay(data)));
  });

  it('says everything the table holds about a law in its entry and its rows', () => {
    const labels = new Map(data.kinds.map((k) => [k.kind, k.label]));
    for (const { code } of statesByLaws(data).withLaws) {
      const own = lawsOf(data, code);
      const entries = lawEntries(own, data, '2026-12-18');
      const limits = limitRows(own);
      expect(entries.map((e) => e.id)).toEqual(own.map((l) => l.lawId));
      own.forEach((law, i) => {
        const e = entries[i]!;
        const facts = Object.fromEntries(e.facts.map((f) => [f.label, f.value]));
        expect(e.title).toBe(lawName(law));
        expect(e.ours).toBe(law.summary);
        expect(e.passage?.text).toBe(law.quote);
        expect(e.passage?.open).toBe(true);
        expect(e.passage?.meta).toBe(`From the law’s text. ${checkSentence(law, '2026-12-18')}`);
        expect(facts['Applies to']).toBe(law.binds);
        expect(facts['Kind of law']).toBe(law.kinds.map((k) => labels.get(k)).join(', '));
        expect(e.facts.length).toBeLessThanOrEqual(4);
        // Each name of the law is in the heading, the title or a fact.
        const said = [e.cite, e.title, ...e.facts.filter((f) => f.label.startsWith('Act') || f.label === 'In the code').map((f) => f.value)];
        for (const name of [law.title, law.bill, law.act, law.citation].filter(Boolean)) expect(said.some((s) => s.includes(name)), `${law.lawId}: ${name}`).toBe(true);
        expect(e.cite).not.toBe(e.title);
        const dates = facts['Session and dates'] ?? facts['Session'] ?? '';
        expect(dates.startsWith(law.sessionYear)).toBe(true);
        expect(dates.includes('signed ')).toBe(law.signedDate !== '');
        expect(dates.includes('in effect ')).toBe(law.effectiveDate !== '');
        if (law.signedDate) expect(dates).toContain(`signed ${formatDate(law.signedDate)}`);
        if (law.effectiveDate) expect(dates).toContain(`in effect ${formatDate(law.effectiveDate)}`);
        expect(dates.endsWith(', before it was signed')).toBe(law.signedDate !== '' && law.effectiveDate !== '' && law.effectiveDate < law.signedDate);
        // The official pages first, each naming who publishes it, then who can act when it is broken, lower on the page.
        const official = [law.sourceUrl, law.moreUrl].filter(Boolean);
        expect(e.links.map((l) => l.href)).toEqual([...official, `#${brokenId(law.lawId)}`]);
        for (const l of e.links.slice(0, official.length)) expect(l.label).toContain(ownerOf(data, law.state, l.href));
        expect(e.passage?.summary).toBe('Where it names the program');
        expect(limits[i]).toMatchObject({ limits: law.limits || NOT_NOTED });
      });
    }
  });

  it('heads a law with no bill by its act, its code or its session, never by its own name', () => {
    const law = data.laws.find((l) => l.bill !== '' && l.title !== '')!;
    expect(lawCite(law)).toBe(law.bill);
    expect(lawCite({ ...law, bill: '' })).toBe(law.act || law.citation || `${law.sessionYear} session`);
    expect(lawCite({ ...law, bill: '', title: '', citation: '', act: 'Acts 2026, ch. 887' })).toBe(`${law.sessionYear} session`);
  });

  it('counts the laws of each kind in the rows of links, and marks the page a side panel is on', () => {
    expect(kindRows(data).map((r) => r.href)).toEqual(kindCounts(data).map((k) => kindPath(k.kind)));
    expect(kindRows(data, (k) => k !== 'reporting').some((r) => r.href === kindPath('reporting'))).toBe(false);
    expect(kindRows(data).find((r) => r.href === kindPath('reporting'))?.meta).toBe(`${lawsOfKind(data, 'reporting').length} laws`);
    for (const r of kindRows(data, (k) => k === 'other')) expect(r.say).not.toMatch(/kinds above/);
    expect(billsAndLawsLinks('/laws/').filter((l) => l.current).map((l) => l.href)).toEqual(['/laws/']);
    expect(billsAndLawsLinks('/laws/ri/').some((l) => l.current)).toBe(false);
  });

  it('says at the head of a state page how many laws there are, and each law once with its session and its kinds', () => {
    // One phrase for each kind, in full or short, that no other kind has.
    const SAYS: Partial<Record<(typeof LAW_KINDS)[number], RegExp>> = {
      'contract-pharmacy': /drug makers/,
      'payer-nondiscrimination': /insurers, pharmacy benefit managers|\bpayers\b/,
      reporting: /340B figures to be reported|340B reports/,
      medicaid: /340B drugs in Medicaid|Medicaid rules/,
      'use-of-savings': /savings are (to be )?used/,
      study: /a study/,
    };
    const states = [...new Set(data.laws.map((l) => l.state))];
    expect(states.length).toBeGreaterThan(30);
    for (const code of states) {
      const own = lawsOf(data, code);
      const head = lawsInWords(data, code);
      expect(head.count, code).toContain(` has ${numberWord(own.length)} 340B ${own.length === 1 ? 'law' : 'laws'} in this table.`);
      const sentences = head.laws.split(/(?<=\.) (?=[A-Z])/);
      // How many laws each sentence is about: the number it opens with, or one.
      const numbers = sentences.map((s) => own.map((_, i) => i + 1).find((n) => n > 1 && s.startsWith(`${numberWordCap(n)} `)) ?? 1);
      expect(numbers.reduce((a, b) => a + b, 0), `${code}: ${head.laws}`).toBe(own.length);
      for (const law of own) expect(head.laws, code).toContain(law.sessionYear);
      for (const [kind, says] of Object.entries(SAYS)) expect(says.test(head.laws), `${code} ${kind}: ${head.laws}`).toBe(own.some((l) => (l.kinds as string[]).includes(kind)));
      expect(head.laws, code).not.toMatch(/undefined|\s{2}|\bno law\b/);
    }
  });

  it('puts a court order, a ruling or an end date beside a state’s law on contract pharmacies', () => {
    const limited = [...new Set(data.laws.map((l) => l.state))].filter((code) => lawsInWords(data, code).limits !== '');
    expect(limited.sort()).toEqual(['MN', 'ND', 'OK', 'WV']);
    for (const code of ['OK', 'WV']) expect(lawsInWords(data, code).limits).toBe('A federal court has told the state not to enforce its contract pharmacy law against some drug makers.');
    // A ruling that is reported to be on hold is told with its month and its hold, and never as an order that stands.
    expect(lawsInWords(data, 'ND').limits).toBe('A federal court ruled against its contract pharmacy law for some drug makers in April 2026, and that order is reported to be on hold.');
    for (const code of limited) expect(lawsInWords(data, code).brief, code).not.toBe('');
    expect(lawsInWords(data, 'ND').brief).toMatch(/reported to be on hold\.$/);
    // Every law on drug makers with an order against it, or with a ruling on hold, is told at the head of its state's page.
    for (const b of whenBroken(data)) if (b.letter?.maker && (b.standing?.kind === 'ordered' || b.standing?.kind === 'hold')) expect(limited, b.law.lawId).toContain(b.law.state);
    expect(lawsInWords(data, 'MN').limits).toMatch(/^Its contract pharmacy law end(s|ed) on 1 July 2027\.$/);
  });

  it('drops the last part of a title that a long place name leaves no room for', () => {
    expect(fitTitle('Medicaid work requirements in Georgia', ': whether they apply')).toBe('Medicaid work requirements in Georgia: whether they apply');
    expect(fitTitle('x'.repeat(TITLE_LIMIT), ': more')).toBe('x'.repeat(TITLE_LIMIT));
  });

  it('gives every law in the list of one kind a link name of its own', () => {
    for (const { kind } of kindCounts(data)) {
      const names = lawsOfKind(data, kind).map(lawLinkLabel);
      expect(new Set(names).size, kind).toBe(names.length);
    }
  });

  it('has a left-out law to point to for a state on the list of places with none', () => {
    const without = new Set(statesByLaws(data).without.map((s) => s.code));
    expect(data.notListed.filter((n) => without.has(n.state)).length).toBeGreaterThan(1);
  });

  it('refuses a check record that leaves a law out', () => {
    const one = JSON.stringify({ dataset_version: '0', kinds: [], laws: [], not_listed: [], sites: [] });
    expect(() => parseLaws(one, 'law_id,checked,how,last_tried,last_result\nxx-2025-a,2026-12-17,machine,2026-12-17,unchanged\n')).toThrow(/one row for each law/);
    expect(() => parseLaws(one, 'law_id,checked,how,last_tried,last_result\nxx-2025-a,2026-12-17,guess,2026-12-17,unchanged\n')).toThrow(/method/);
  });

  describe('who can act when a law is broken', () => {
    const modules = import.meta.glob('../src/data/dataset/340b-state-laws.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    /** One law of the table with a cell of who_can_act changed, read again. */
    const changed = (id: string, cells: Record<string, unknown>) => {
      const document = JSON.parse(Object.values(modules)[0]!) as { laws: { law_id: string; who_can_act: Record<string, unknown> }[] };
      const law = document.laws.find((l) => l.law_id === id)!;
      Object.assign(law.who_can_act, cells);
      return () => parseLaws(JSON.stringify({ ...document, laws: [law] }));
    };

    it('knows the same answers as the check that guards the copy of the dataset', () => {
      expect([...SUE_ANSWERS]).toEqual(KNOWN_SUE_ANSWERS);
    });

    it('gives every "yes" and "no" the words of the law, and every "yes" for a clinic what it may ask for', () => {
      for (const law of data.laws) {
        const w = law.whoCanAct;
        if ([w.clinic, w.pharmacy].some((a) => a === 'yes' || a === 'no')) expect(w.sue.length, law.lawId).toBeGreaterThan(0);
        expect(w.sueFor !== '', law.lawId).toBe(w.clinic === 'yes');
        for (const p of [...w.sue, ...w.penalties]) expect(p.text, law.lawId).toMatch(new RegExp(`^sources/laws/${law.state.toLowerCase()}/.+\\.txt$`));
      }
    });

    it('stops on an answer it does not know, a missing answer, cells that do not match and a link that is not https', () => {
      expect(changed('hi-2025-hb712', {})).not.toThrow();
      expect(changed('hi-2025-hb712', { clinic_can_sue: 'maybe' })).toThrow(/unknown answer "maybe"/);
      expect(changed('hi-2025-hb712', { pharmacy_can_sue: null })).toThrow(/not text/);
      expect(changed('hi-2025-hb712', { agency: 'One | Two' })).toThrow(/same number of entries/);
      expect(changed('hi-2025-hb712', { sue_section: '', sue_quote: '', sue_text: '' })).toThrow(/no words of the law/);
      expect(changed('hi-2025-hb712', { sue_for: '' })).toThrow(/belongs with the answer/);
      expect(changed('hi-2025-hb712', { complaint_to: 'An office', complaint_url: 'http://example.gov/' })).toThrow(/not https/);
      expect(changed('hi-2025-hb712', { complaint_to: 'An office', complaint_url: '' })).toThrow(/an office and an address/);
      expect(changed('hi-2025-hb712', { read_on: 'today' })).toThrow(/no day/);
    });
  });
});
