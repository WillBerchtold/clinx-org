import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { NONE_NAMED, NONE_READ, NO_ENFORCER, ORDER_TAG, brokenCards, brokenPlaces, brokenTable, canDo, lawPassages, lawRows, looksInto, noLetter, openInFold, pagePassages, shortName } from '../src/lib/kit-when-broken';
import { lawLetter, letterFile, letterTo } from '../src/lib/law-letter';
import { places as pairPlaces } from '../src/lib/law-pairs';
import { STANDINGS, brokenIn, letterSources, takesLetter, whenBroken } from '../src/lib/when-broken';
import { readZip } from '../src/scripts/cleaner-copy/engine/zip.js';

// The answers of /laws/when-broken/ and of the states' pages, held to the dataset's own table read as text.
type Line = Record<string, string>;
const read = (file: string): Line[] => parseCsv(readFileSync(`src/data/dataset/${file}`, 'utf8')) as Line[];
const table = new Map(read('state-laws-who-can-act.csv').map((l) => [l.law_id!, l]));
const lawsTable = new Map(read('state-laws.csv').map((l) => [l.law_id!, l]));
const all = whenBroken();
const textOf = (cell: unknown): string => (cell && typeof cell === 'object' ? [(cell as { text: string }).text, (cell as { sub?: string }).sub ?? ''].join(' ') : String(cell ?? ''));
const rowsOf = (id: string): string[][] => lawRows(all.find((b) => b.law.lawId === id)!).map((r) => [textOf(r.who), textOf(r.says)]);

/** The word a line opens with, for each answer of the table. */
const OPENS: Record<string, RegExp> = { yes: /^Yes\./, no: /^No\./, 'not settled': /^Not settled\./, 'not said': /^This law does not say/ };

describe('the rows of a law', () => {
  it('has every law of the table, once', () => {
    expect(all.map((b) => b.law.lawId).sort()).toEqual([...table.keys()].sort());
  });

  it('gives the clinic and the pharmacy the answer the table gives each', () => {
    for (const b of all) {
      const line = table.get(b.law.lawId)!;
      const rows = rowsOf(b.law.lawId);
      const [clinic, pharmacy] = [line.clinic_can_sue!, line.pharmacy_can_sue!];
      if (clinic === pharmacy) {
        expect(rows[0]![0], b.law.lawId).toBe('The clinic and the pharmacy');
        expect(rows[0]![1], b.law.lawId).toMatch(OPENS[clinic]!);
      } else {
        expect(rows.slice(0, 2).map((r) => r[0]), b.law.lawId).toEqual(['The clinic', 'The pharmacy']);
        expect(rows[0]![1], b.law.lawId).toMatch(OPENS[clinic]!);
        expect(rows[1]![1], b.law.lawId).toMatch(OPENS[pharmacy]!);
      }
    }
  });

  it('names every law with its year, and gives a reason where there is no letter', () => {
    for (const b of all) expect(shortName(b.law), b.law.lawId).toContain(b.law.sessionYear);
    // A bill's own number can look like a year.
    expect(shortName(all.find((b) => b.law.lawId === 'ok-2025-hb2048')!.law)).toBe('HB 2048 (2025)');
    expect(noLetter(all.find((b) => b.law.lawId === 'il-2026-hb4327')!.law)).toBe('No letter, because this law is about reporting.');
    expect(noLetter(all.find((b) => b.law.lawId === 'mi-2022-hb4352')!.law)).toBe('No letter, because this law binds pharmacies and pharmacists.');
  });

  it('keeps the clinic and its pharmacy apart in Hawaii', () => {
    const rows = rowsOf('hi-2025-hb712');
    expect(rows[0]![1]).toMatch(/^Yes\./);
    expect(rows[1]![1]).toMatch(/^No\./);
  });

  it('prints every agency and every amount of the table, and says what an amount is counted by and who sets it', () => {
    for (const b of all) {
      const line = table.get(b.law.lawId)!;
      const said = rowsOf(b.law.lawId).map((r) => r.join(' ')).join('\n');
      for (const name of line.agency!.split(' | ').filter(Boolean)) expect(said, b.law.lawId).toContain(name);
      for (const amount of line.penalty!.split(' | ').filter(Boolean)) {
        for (const dollars of amount.match(/\$[\d,]+/g) ?? []) expect(said, `${b.law.lawId}: ${dollars}`).toContain(dollars);
      }
      const dollars = said.match(/\$[\d,]+/g) ?? [];
      for (const d of dollars) expect(line.penalty! + line.complaint_note! + line.sue_for!, `${b.law.lawId}: ${d}`).toContain(d);
      if (line.complaint_url) expect(lawRows(b).some((r) => typeof r.says === 'object' && (r.says as { href?: string }).href === line.complaint_url), b.law.lawId).toBe(true);
    }
  });

  it('opens what an office can do with the word can', () => {
    expect(canDo('Write rules that set fines.')).toBe('can write rules that set fines.');
    expect(canDo('After notice and a hearing, order a manager to stop.')).toBe('can, after notice and a hearing, order a manager to stop.');
    for (const b of all) {
      const rows = rowsOf(b.law.lawId);
      for (const a of b.law.whoCanAct.agencies) {
        const says = rows.find((r) => r[0]!.startsWith(a.name))![1]!;
        // Virginia's line says only that the powers stand in sections that were not read whole.
        if (b.law.lawId === 'va-2022-hb1162') expect(says).toMatch(/^The enforcement and license powers stand in/);
        else expect(says, b.law.lawId).toMatch(/^Can,? [a-z]/);
      }
    }
  });

  it('says that the law does not say who enforces it, where an office only writes the rules or decides what counts', () => {
    const flagged = all.filter((b) => b.part);
    expect(flagged.map((b) => b.law.lawId)).toEqual(['ar-2021-hb1881', 'ky-2020-sb50', 'tn-2025-sb1414']);
    for (const b of flagged) {
      expect(rowsOf(b.law.lawId).map((r) => r[1]).join('\n'), b.law.lawId).toContain(NO_ENFORCER);
      expect(brokenCards(brokenPlaces()).find((c) => c.code === b.law.state)!.note, b.law.lawId).toContain(NO_ENFORCER);
    }
  });

  it('names the office that may look into a complaint where no page for one was found', () => {
    expect(all.filter(looksInto).map((b) => b.law.lawId).sort()).toEqual(['co-2025-sb25-071', 'ga-2020-sb313', 'ri-2025-s114', 'wv-2024-sb325']);
    for (const b of all.filter(looksInto)) expect(rowsOf(b.law.lawId).at(-1)![1], b.law.lawId).toMatch(/^The .+ may look into one\. We found no page/);
  });

  it('never calls a crime an amount', () => {
    for (const b of all) for (const [who, says] of rowsOf(b.law.lawId)) if (/misdemeanor|felony/i.test(says!)) expect(who, b.law.lawId).toMatch(/^(A crime|Crimes)$/);
  });

  it('puts the laws on drug makers first on a state\u2019s page, then payers, and the newest first inside each', () => {
    expect(brokenIn('WV').map((b) => b.law.lawId)).toEqual(['wv-2024-sb325', 'wv-2022-hb4112', 'wv-2021-hb2263', 'wv-2019-sb489']);
    for (const code of new Set(all.map((b) => b.law.state))) {
      const keys = brokenIn(code).map((b) => `${b.letter?.maker ? 0 : b.letter?.payer ? 1 : 2} ${3000 - Number(b.law.sessionYear)}`);
      expect(keys, code).toEqual([...keys].sort());
    }
  });

  it('shows words under every law of a state that has some, and names a section once and whole', () => {
    for (const code of new Set(all.map((b) => b.law.state))) {
      const laws = brokenIn(code);
      pagePassages(laws).forEach(({ quotes }, i) => {
        if (lawPassages(laws[i]!).length > 0) expect(quotes.length, laws[i]!.law.lawId).toBeGreaterThan(0);
        for (const q of quotes) expect(q.at, laws[i]!.law.lawId).not.toMatch(/section \d*[A-Z]{2,}|section .*, section/);
      });
    }
    expect(pagePassages(brokenIn('WA')).flatMap((p) => p.quotes.map((q) => q.at)).join(' | ')).toContain('E2SSB 5981, section 4(1); section 5(4)');
  });

  it('never says of a silent law that a clinic cannot act, and never tells a clinic what it must do', () => {
    for (const b of all) {
      const said = [...rowsOf(b.law.lawId).flat(), b.standing?.lead ?? '', b.standing?.say ?? '', openInFold(b)].join('\n');
      expect(said, b.law.lawId).not.toMatch(/you cannot|clinic (cannot|must|should)|\bup to \$[\d.]+ million|—|–/i);
    }
  });

  it('shows the words of the law under every yes, every no and every amount', () => {
    for (const b of all) {
      const line = table.get(b.law.lawId)!;
      const words = lawPassages(b).map((p) => p.quote).join('\n');
      for (const quote of [...line.sue_quote!.split(' | '), ...line.penalty_quote!.split(' | ')].filter(Boolean)) expect(words, b.law.lawId).toContain(quote.slice(0, 40));
    }
  });
});

describe('where the courts stand', () => {
  it('names each kind of standing, and tags only a law under an order', () => {
    const { rows } = brokenTable();
    expect(rows).toHaveLength(table.size);
    for (const b of all.filter((x) => x.standing)) expect(Object.keys(STANDINGS)).toContain(b.standing!.kind);
    const tagged = rows.filter((r) => JSON.stringify(r.courts).includes(ORDER_TAG)).length;
    expect(tagged).toBe(all.filter((b) => b.standing?.kind === 'ordered').length);
  });

  it('has the same laws under an order as the page on delivery and payment rules', () => {
    const there = pairPlaces().filter((p) => p.delivery?.court).map((p) => p.code).sort();
    expect(there).toEqual([...new Set(all.filter((b) => b.standing?.kind === 'ordered').map((b) => b.law.state))].sort());
  });

  it('never calls North Dakota stopped without the reported hold, nor West Virginia or Maryland upheld', () => {
    const nd = brokenIn('ND').find((b) => b.standing)!.standing!;
    expect(nd.cell).toMatch(/on hold/);
    expect(nd.say).toContain('17 August 2026');
    for (const b of [...brokenIn('WV'), ...brokenIn('MD')]) if (b.standing) expect(`${b.standing.cell} ${b.standing.lead} ${b.standing.say}`).not.toMatch(/upheld/i);
  });

  it('gives a day and at least one paper for every ruling', () => {
    for (const b of all.filter((x) => x.standing)) {
      expect(b.standing!.papers.length, b.law.lawId).toBeGreaterThan(0);
      for (const p of b.standing!.papers) expect(p.href).toMatch(/^https:\/\//);
      expect(b.standing!.say, b.law.lawId).toMatch(/\d{1,2} [A-Z][a-z]+ 20\d\d|[A-Z][a-z]+ 20\d\d/);
    }
  });
});

describe('the table and the map', () => {
  it('counts each answer as the table does', () => {
    const { facets } = brokenTable();
    for (const answer of ['yes', 'no', 'not settled', 'not said']) {
      const inTable = [...table.values()].filter((l) => l.clinic_can_sue === answer).length;
      expect(facets.filter((f) => f.clinic === answer.replace(' ', '-')), answer).toHaveLength(inTable);
    }
    const { rows } = brokenTable();
    expect(rows.filter((r) => textOf(r.agency).includes(NONE_NAMED)).length).toBe([...table.values()].filter((l) => !l.agency).length);
    expect(rows.filter((r) => textOf(r.courts).startsWith(NONE_READ)).length).toBe(all.filter((b) => !b.standing).length);
  });

  it('gives North Dakota its hold, and a complaint office where a state\u2019s laws name nobody to enforce them', () => {
    const note = (code: string): string => brokenCards(brokenPlaces()).find((c) => c.code === code)!.note!;
    expect(note('ND')).toContain('A court has ruled against a law here. The order is reported to be on hold.');
    for (const code of ['AR', 'NM', 'OH', 'UT']) expect(note(code), code).toMatch(/Complaints go to: .*Insurance/);
    for (const p of brokenPlaces().filter((x) => x.reach === 'none')) expect(note(p.code), p.code).toMatch(/^No 340B law in our table\./);
  });

  it('sends a state with no law to the federal part, and every other state to its own', () => {
    const withLaw = new Set([...lawsTable.values()].map((l) => l.state));
    const places = brokenPlaces();
    expect(places).toHaveLength(51);
    for (const p of places) expect(p.href, p.code).toBe(withLaw.has(p.code) ? `/laws/${p.code.toLowerCase()}/#when-broken` : '#federal');
  });
});

describe('the letters', () => {
  const letters = all.filter((b) => b.letter);

  it('makes one for every law with a rule on delivery or on payment, and for no other', () => {
    for (const b of all) expect(Boolean(b.letter), b.law.lawId).toBe(takesLetter(b.law));
  });

  it('quotes passages from the saved text the dataset names today', () => {
    for (const s of letterSources()) {
      const line = lawsTable.get(s.id)!;
      const known = [[line.source_text, line.source_sha256], [line.more_text, line.more_sha256]].find(([file]) => file === s.file);
      if (known) expect(s.sha256, `${s.id}: ${s.file}`).toBe(known[1]);
      else expect(s.file, s.id).toMatch(new RegExp(`^sources/laws/${line.state!.toLowerCase()}/code/`));
    }
  });

  it('accuses nobody, says what a court has stopped before anything else, and marks what the clinic fills in', () => {
    for (const b of letters) {
      const doc = lawLetter(b);
      const words = doc.blocks.map((x) => ('text' in x ? x.text : 'pieces' in x ? x.pieces.join('') : '')).join('\n');
      // The law's own words, and the powers it gives an office, may name a violation; a gap is a note to the clinic. The letter's own sentences do not.
      const sent = doc.blocks.filter((x) => x.kind !== 'gap').map((x) => ('text' in x ? x.text : 'pieces' in x ? x.pieces.join('') : '')).join('\n');
      const own = sent.replace(/“[^”]*”/g, '').replace(/^As we read the law.*$/m, '');
      expect(own, b.law.lawId).not.toMatch(/violat|illegal|unlawful|broke the law|—|–/i);
      const touched = b.standing?.kind === 'ordered' || b.standing?.kind === 'hold';
      expect(doc.blocks[1]!.kind === 'gap' && /^read this first/.test((doc.blocks[1] as { text: string }).text), b.law.lawId).toBe(touched);
      expect(doc.blocks.filter((x) => x.kind === 'gap').length, b.law.lawId).toBeGreaterThanOrEqual(3);
      expect(words, b.law.lawId).toContain('Take out patient names');
      expect(words.split(/\s+/).length, `${b.law.lawId} fits on a page and a half`).toBeLessThan(480);
    }
  });

  it('gives the section of every passage beside it', () => {
    for (const b of letters) {
      const said = lawLetter(b).blocks.map((x) => ('pieces' in x ? x.pieces.join('') : '')).join('\n');
      for (const rule of [b.letter!.maker, b.letter!.payer]) if (rule) expect(said, b.law.lawId).toContain(`” (${rule.at})`);
    }
  });

  it('marks every gap in yellow, those inside the table too', () => {
    for (const b of letters) {
      const xml = new TextDecoder().decode(readZip(letterFile(b)).find((p) => p.name === 'word/document.xml')!.packed);
      const runs = xml.match(/<w:r>(?:(?!<\/w:r>).)*\[Your clinic: (?:(?!<\/w:r>).)*<\/w:r>/gs) ?? [];
      expect(runs.length, b.law.lawId).toBe(xml.split('[Your clinic: ').length - 1);
      for (const run of runs) expect(run, b.law.lawId).toContain('<w:highlight w:val="yellow"/>');
    }
  });

  it('is about Medicaid in Kentucky and about a refused network place in North Carolina\u2019s S 479', () => {
    const said = (id: string): string => JSON.stringify(lawLetter(letters.find((b) => b.law.lawId === id)!));
    expect(said('ky-2020-sb50')).toContain('We write about what Medicaid paid for 340B drugs.');
    expect(said('nc-2025-s479')).toContain('refused a place in a health plan’s network');
    expect(said('nc-2025-s479')).not.toMatch(/What was paid|remittance/);
  });

  // Four laws go another way than the table's office alone would send them.
  // Kentucky and Tennessee (SB 1414): the office has a part in the law, and the law does not say who enforces it: a gap.
  // Missouri (SB 751): the complaint office acts only on those it licenses, and the Attorney General sues for the amount: the clinic chooses.
  // Washington: one of its two offices only fines late reports, so the letter goes to the other.
  const OTHERWISE: Record<string, RegExp> = { 'ky-2020-sb50': /^$/, 'tn-2025-sb1414': /^$/, 'mo-2024-sb751': /^$/, 'wa-2026-sb5981': /^Attorney General, Washington$/ };
  it('goes to the office that takes complaints, else to the only office the law names, else leaves a gap', () => {
    for (const [id, to] of Object.entries(OTHERWISE)) expect(letterTo(letters.find((b) => b.law.lawId === id)!), id).toMatch(to);
    const gapOf = (id: string): string => lawLetter(letters.find((b) => b.law.lawId === id)!).blocks.map((x) => (x.kind === 'gap' ? x.text : '')).join('\n');
    for (const id of ['ky-2020-sb50', 'tn-2025-sb1414']) expect(gapOf(id), id).toContain('do not say who enforces it');
    expect(gapOf('mo-2024-sb751')).toMatch(/Attorney General.*State Board of Pharmacy/);
    for (const b of letters.filter((x) => !(x.law.lawId in OTHERWISE))) {
      const line = table.get(b.law.lawId)!;
      const agencies = line.agency!.split(' | ').filter(Boolean);
      const to = letterTo(b);
      if (line.complaint_to) expect(to, b.law.lawId).toContain(line.complaint_to);
      else if (agencies.length === 1) expect(to, b.law.lawId).toContain(agencies[0]!);
      else expect(to, b.law.lawId).toBe('');
    }
  });

  it('is the same file every time it is made', () => {
    const file = (): string => createHash('sha256').update(letterFile(letters[0]!)).digest('hex');
    expect(file()).toBe(file());
  });
});

describe('the page', () => {
  it('has no address for a filing at HRSA, and types no count', () => {
    const page = 'src/pages/laws/when-broken/index.astro';
    expect(existsSync(page)).toBe(true);
    const text = readFileSync(page, 'utf8');
    expect(text).not.toMatch(/@hrsa\.gov|Fishers Lane/);
    expect(text).not.toMatch(/\b(78|52|49|42|26|21|56|58) (laws|name|agenc)/);
  });
});
