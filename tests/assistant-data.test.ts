import { describe, expect, it } from 'vitest';
import { ACT_CSV, actCsv, actFile } from '../src/lib/act-2290';
import {
  ASSISTANT_DATA, COURT_NOTES, TOPICS, actSections, pilotFacts, countryYears, inClinxsName, jsonText, reachFile, reportChanges, rulesFile, schoolTitle, stateYears, topicWords, yearsFacts, yearsFile, yearsStates, type Block,
} from '../src/lib/assistant-data';
import { CLOCKS, PILOT_STATUS, pilotInCourt } from '../src/lib/pilot';
import { parseCsv } from '../src/lib/csv';
import { ASSISTANT_FILES, recordsIndex, setsIndex } from '../src/lib/hc-assistant';
import { careFile, careYears, schoolsFrom } from '../src/lib/hc-care';
import { centerAnchor, comparedYears, dollars, grantFile, grantsCenterPath } from '../src/lib/hc-grants';
import { AGE_FROM, insuranceCenterPath, insuranceFile } from '../src/lib/hc-insurance';
import { opioidFile } from '../src/lib/hc-opioid';
import { reportChangeFile } from '../src/lib/hc-report-changes';
import { pairsCsv } from '../src/lib/law-pairs';
import { reachCsv } from '../src/lib/reach';
import billPage from '../src/pages/bills/119-hr-2290/index.astro?raw';
import carePage from '../src/pages/health-centers/care/index.astro?raw';
import rulesPage from '../src/pages/laws/delivery-and-payment/index.astro?raw';
import stateLaws from '../src/data/dataset/state-laws.csv?raw';
import { whenBroken } from '../src/lib/when-broken';

/**
 * The JSON the assistants' server reads, checked row by row against the downloads that the pages offer. The downloads
 * are read here as text, so a figure that is in a JSON file and not in a download fails.
 */
type Line = Record<string, string>;
const csv = (text: string): Line[] => parseCsv(text) as Line[];
const places = yearsStates();
const states = new Map(places.map((code) => [code, stateYears(code)]));
const country = countryYears();

/** A cell of a download as the JSON should give it. */
const said = (v: string): string | null => (v === '' ? null : v === '-' ? 'no entry' : v);
const same = (block: Block, rows: Line[], what: string): void => {
  expect(block.rows.length, what).toBe(rows.length);
  block.rows.forEach((row, i) => {
    const want = block.columns.map((c) => said(rows[i]![c]!));
    const got = row.map((v) => (v === null ? null : String(v)));
    // A number loses only the zeros at its end: 91.0 is 91.
    const plain = (v: string | null): string | null => (v !== null && /^-?\d+\.\d+$/.test(v) ? String(Number(v)) : v);
    if (got.join('|') !== want.map(plain).join('|')) expect(got, `${what} row ${i}`).toEqual(want.map(plain));
  });
};
const of = (rows: Line[], code: string): Line[] => rows.filter((r) => r['state'] === code);

describe('the figures by year, for each state and for the country', () => {
  const files = {
    grants: csv(grantFile('centers.csv')), grantStates: csv(grantFile('states.csv')),
    insurance: csv(insuranceFile('centers.csv')), insuranceStates: csv(insuranceFile('states.csv')), insuranceChanges: csv(insuranceFile('state-changes.csv')),
    care: csv(careFile('centers.csv')), careStates: csv(careFile('states.csv')), opioidStates: csv(opioidFile('states.csv')),
  };

  it('gives each row of the four pages\' downloads, and adds none', () => {
    for (const [code, { topics }] of states) {
      same(topics.grants.centers, of(files.grants, code), `${code} grants`);
      same(topics.insurance.centers, of(files.insurance, code), `${code} insurance`);
      same(topics.insurance.state, of(files.insuranceStates, code), `${code} insurance, state`);
      same(topics.insurance.changes, of(files.insuranceChanges, code), `${code} insurance, changes`);
      same(topics.care.centers, of(files.care, code), `${code} care`);
      same(topics.care.state, of(files.careStates, code), `${code} care, state`);
      same(topics.opioid.centers, of(files.care, code), `${code} opioid`);
      const own = of(files.grantStates, code);
      if (topics.grants.state) same(topics.grants.state, own, `${code} grants, state`);
      else expect(own.every((r) => Number(r['health_centers_in_both_years']) < 2), code).toBe(true);
      const opioid = of(files.opioidStates, code);
      expect(opioid[0]!['shown'] === 'yes', code).toBe(topics.opioid.state !== null);
      if (topics.opioid.state) same(topics.opioid.state, opioid, `${code} opioid, state`);
    }
    same(country.topics.grants.state, csv(grantFile('years.csv')), 'country grants');
    same(country.topics.insurance.state, csv(insuranceFile('national.csv')), 'country insurance');
    same(country.topics.insurance.same_health_centers, csv(insuranceFile('same-centers.csv')), 'country insurance, same centers');
    same(country.topics.care.state, csv(careFile('years.csv')), 'country care');
    same(country.topics.opioid.state, csv(opioidFile('years.csv')), 'country opioid');
    // No row of a download is left out because its state has no file.
    expect([...states.values()].reduce((n, s) => n + s.topics.care.centers.rows.length, 0)).toBe(files.care.length);
  }, 60_000);

  it('prints no count of patients from 1 to 15 anywhere, and says of a withheld count that it is withheld', () => {
    const patients = /patients|^adults_|^children_|^oral_exam/;
    let [counted, withheld] = [0, 0];
    const look = (block: Block | null, what: string): void => {
      for (const row of block?.rows ?? []) {
        block!.columns.forEach((name, i) => {
          if (!patients.test(name) || /percent|millions/.test(name)) return;
          const v = row[i];
          if (typeof v === 'number') {
            counted += 1;
            if (v > 0 && v < 16) expect(v, `${what} ${name}`).toBe(0);
          } else if (/withheld/.test(String(v))) withheld += 1;
          else expect(['no entry', 'not shown', 'null'], `${what} ${name}`).toContain(String(v));
        });
      }
    };
    for (const [code, { topics }] of states) for (const topic of TOPICS) {
      look(topics[topic].centers, `${code} ${topic}`);
      look(topics[topic].state, `${code} ${topic}, state`);
    }
    for (const topic of TOPICS) look(country.topics[topic].state, `country ${topic}`);
    expect(counted).toBeGreaterThan(50_000);
    // As many withheld marks as the two downloads of health centers hold (the care file has the opioid column in it).
    const marks = [insuranceFile('centers.csv'), careFile('centers.csv')].map((text) => text.split('withheld').length - 1);
    expect(withheld).toBe(marks[0]! + marks[1]!);
    expect(withheld).toBeGreaterThan(1000);
  });

  it('leaves out the columns that the files do not carry', () => {
    for (const [code, { topics }] of states) {
      for (const block of [topics.grants.centers, topics.grants.state, topics.insurance.state, topics.insurance.centers]) {
        expect(block?.columns.filter((c) => c === 'patients' || /per_patient|patients_all/.test(c)) ?? [], code).toEqual([]);
      }
    }
    // A state's total of a kind of insurance is the sum of the printed counts under it, or it is not shown.
    for (const [code, { topics }] of states) {
      const { columns, rows } = topics.insurance.centers;
      for (const total of topics.insurance.state.rows) {
        topics.insurance.state.columns.forEach((name, i) => {
          const at = columns.indexOf(name);
          if (at < 2 || typeof total[i] !== 'number') return;
          expect(total[i], `${code} ${total[0]} ${name}`).toBe(rows.filter((r) => r[1] === total[0]).reduce<number>((n, r) => n + (typeof r[at] === 'number' ? r[at] : 0), 0));
        });
      }
    }
    // A state's percents are checked too.
    for (const [code, { topics }] of states) {
      const { columns, rows } = topics.insurance.centers;
      for (const year of recordsIndex().years) {
        const mine = rows.filter((r) => r[1] === year);
        const seen = mine.flatMap((r) => r.slice(2)).reduce<number>((n, v) => n + (typeof v === 'number' ? v : 0), 0);
        for (const kind of ['no_insurance', 'medicaid', 'medicare', 'other_public', 'private']) {
          const at = columns.flatMap((c, i) => (c.endsWith(`_${kind}`) ? [i] : []));
          expect(at.length, kind).toBeGreaterThan(0);
          const hidden = mine.flatMap((r) => at.map((i) => r[i])).filter((v) => /withheld/.test(String(v))).length;
          if (hidden > 0) expect(seen / 200, `${code} ${year} ${kind}`).toBeGreaterThan(15 * hidden);
        }
      }
    }
  });

  it('holds every health center in the file of its own state, and leads to its row on the page', () => {
    for (const { key, state } of recordsIndex().health_centers) {
      const file = states.get(state)!;
      for (const topic of TOPICS) expect(file.topics[topic].centers.rows.some((r) => r[0] === key), `${key} ${topic}`).toBe(true);
      expect(`${file.topics.grants.page}#c-${key.toLowerCase()}`).toBe(grantsCenterPath(key));
      expect(`${file.topics.insurance.page}#c-${key.toLowerCase()}`).toBe(insuranceCenterPath(key));
      expect(centerAnchor(key)).toBe(`c-${key.toLowerCase()}`);
    }
  });

  it('says of each year whose patients HRSA asked for, and from which year a line can be compared', () => {
    const words = topicWords();
    expect(words.insurance.limits.join(' ')).toContain(`from ${AGE_FROM} on`);
    expect(words.care.limits.join(' ')).toContain(`from ${schoolsFrom()} on`);
    expect(schoolTitle(schoolsFrom())).not.toBe(schoolTitle(schoolsFrom() - 1));
    expect(country.topics.grants.state.rows.map((r) => r[1])).toEqual(expect.arrayContaining(Object.values(comparedYears()).filter((v) => typeof v === 'number')));
    // The limits name the years in which the page says that whose patients count is another than the year before.
    // tests/hc-opioid.test.ts checks those words against HRSA's two questions.
    const whose = country.topics.opioid.whose_patients;
    const changed = country.years.slice(1).filter((y) => whose[y] !== whose[y - 1]);
    expect(topicWords().opioid.limits[0]).toContain(`in ${changed.slice(0, -1).join(', ')} and ${changed.at(-1)}.`);
    const rows = csv(opioidFile('years.csv'));
    expect(Object.values(country.topics.opioid.questions)).toEqual(rows.map((r) => r['question_1b_patients']));
    // The question on providers changed in the year that the limit names, and the opioid page reads it the same way.
    expect(rows.find((r) => r['year'] === '2025')!['question_1a_providers']).toContain('eligible to treat');
    expect(rows.find((r) => r['year'] === '2024')!['question_1a_providers']).not.toContain('eligible to treat');
    expect(words.opioid.limits.join(' ')).toContain('The 2025 question counts providers who are eligible to treat, not those who treat');
    expect(words.insurance.limits.join(' ')).toContain(`a patient's age in ${AGE_FROM - 1}.`);
    expect(words.care.limits.join(' ')).toContain(`In ${careYears().from}, a pandemic year, a dental clinic may have been closed for a while. Some patients after a 0 may mean that it opened again.`);
    expect(carePage).toContain('In {from.year}, a pandemic year, a dental clinic may have been closed for a while. Some patients after a 0 may mean that it opened again.');
    // The column that the grants limit names is in the rows of the country, and in no others.
    expect(country.topics.grants.state.columns).toEqual(expect.arrayContaining(['all_health_center_grants_1', 'other_federal_grants_5']));
    for (const [code, { topics }] of states) expect(topics.grants.centers.columns.includes('other_federal_grants_5') || topics.grants.state?.columns.includes('other_federal_grants_5'), code).toBeFalsy();
  });

  it('says what a column of the care rows counts, for columns that are there, and explains every word used for dental care', () => {
    const { what_the_columns_are: meanings } = topicWords().care;
    const { centers } = states.get('RI')!.topics.care;
    const held = new Set([...centers.columns, ...country.topics.care.state.columns]);
    for (const name of Object.keys(meanings!)) expect(held, name).toContain(name);
    const used = new Set([...states.values()].flatMap(({ topics }) => topics.care.centers.rows.map((r) => String(r[topics.care.centers.columns.indexOf('dental_care')]))));
    expect(used.size).toBeGreaterThan(3);
    for (const word of used) expect(meanings!['dental_care'], word).toContain(`"${word}": `);
  });

  it('is small enough to be read for one question', () => {
    for (const [code, file] of states) expect(jsonText(file).length, code).toBeLessThan(250_000);
    expect(jsonText(country).length).toBeLessThan(30_000);
  });
});

describe('the state rules on delivery and payment', () => {
  const file = rulesFile();
  const rows = csv(pairsCsv());

  it('gives the states, the dates, the laws and the court orders of the page\'s download', () => {
    expect(file.states.map((s) => s.state)).toEqual(rows.map((r) => r['state']));
    file.states.forEach((s, i) => {
      const r = rows[i]!;
      expect(s.rules).toBe(r['rules']);
      expect([s.delivery?.since ?? '', s.delivery?.since_is ?? '', s.delivery?.ends ?? '']).toEqual([r['delivery_since'], r['delivery_since_is'], r['delivery_ends']]);
      expect([s.payment?.since ?? '', s.payment?.since_is ?? '']).toEqual([r['payment_since'], r['payment_since_is']]);
      for (const id of [...(s.delivery?.laws ?? []), ...(s.payment?.laws ?? [])]) expect(`${r['delivery_laws']} ${r['payment_laws']}`).toContain(id);
      expect(Boolean(s.delivery?.court_order ?? s.payment?.court_order), s.state).toBe(r['court_order'] !== '');
      expect(Boolean(s.delivery?.covers_less ?? s.payment?.covers_less), s.state).toBe(r['covers_less'] !== '');
      // The table's tag is a few words. An answer gives the sentence that the page has under the table.
      for (const rule of [s.delivery, s.payment]) if (rule?.covers_less) expect(s.hard_to_place?.map((h) => h.why), s.state).toContain(rule.covers_less);
      const ends = (s.other_end_dates ?? []).map((e) => [e.day, e.rule, e.law_id]);
      const printed = r['other_end_dates'] ? r['other_end_dates'].split('|').map((text) => /^(\S+): .* of the (\w+) rule \((.+)\)$/.exec(text)!.slice(1)) : [];
      expect(ends, s.state).toEqual(printed);
      for (const e of s.other_end_dates ?? []) expect(s[e.rule]?.laws, s.state).toContain(e.law_id);
    });
  });

  it('speaks of ClinX by name, since an answer is read away from the page', () => {
    for (const s of file.states) {
      const own = [s.known, s.court_note, s.delivery?.covers_less, s.payment?.covers_less, s.delivery?.about_the_date, s.payment?.about_the_date, ...(s.hard_to_place ?? []).map((h) => h.why), ...(s.other_end_dates ?? []).map((e) => e.what)];
      for (const text of own) expect(text ?? '', s.state).not.toMatch(/\b(?:[Ww]e|[Oo]urs?|us)\b/);
    }
    for (const s of reachFile().states) expect(s.law_on_place?.note ?? '', s.state).not.toMatch(/\b(?:[Ww]e|[Oo]urs?|us)\b/);
    expect(file.states.find((s) => s.state === 'AK')!.known).toMatch(/^A 2024 act \(HB 226\) sets rules for pharmacy benefit managers\./);
    expect(inClinxsName('We have no copy, so we count it and it is not in our table.')).toBe("ClinX has no copy, so ClinX counts it and it is not in ClinX's table.");
    expect(() => inClinxsName('We guess.')).toThrow(/ClinX's name/);
  });

  it('says of a court no more than the page, and says it of every state with a court tag', () => {
    // The page prints the court papers from one file (src/data/when-broken/when-broken.json).
    expect(rulesPage).toContain('{standing!.say}');
    const says = (state: string): string => whenBroken().find((b) => b.law.state === state && b.letter?.maker && b.standing)!.standing!.say;
    expect(says('WV')).toContain('against Novartis, AbbVie and PhRMA, a trade group of drug makers, while their cases are open.');
    expect(says('WV')).toContain('on 28 May 2026 the full appeals court decided to hear the case again');
    expect(says('OK')).toContain('told the attorney general not to enforce the drug maker rule against AbbVie, Novartis and AstraZeneca while their cases are open.');
    expect(says('ND')).toContain('barred the state from enforcing it against AbbVie and the members of PhRMA');
    expect(says('ND')).toContain('says in a filing that an appeals court put that order on hold on 17 August 2026.');
    for (const words of [/covers Novartis, AbbVie and PhRMA, a trade group of drug makers, while their cases are open\./, /On 28 May 2026 the full appeals court decided to hear the case again/]) expect(COURT_NOTES['WV']).toMatch(words);
    expect(COURT_NOTES['OK']).toContain('binds the attorney general. It covers AbbVie, Novartis and AstraZeneca, while their cases are open.');
    expect(COURT_NOTES['ND']).toContain('barred the state from enforcing its delivery rule against AbbVie and the members of PhRMA.');
    for (const s of file.states.filter((x) => x.delivery?.court_order ?? x.payment?.court_order)) expect(COURT_NOTES[s.state], s.state).toBeTruthy();
    for (const code of Object.keys(COURT_NOTES)) expect(file.states.find((s) => s.state === code)?.court_note, code).toBe(COURT_NOTES[code]);
  });

  it('covers places that the tables of laws and bills do not, so the server may say that those tables hold no rows for them', () => {
    const inLaws = new Set(csv(stateLaws).map((r) => r['state']));
    const bills = JSON.parse(import.meta.glob('../public/data/340b-bills.json', { query: '?raw', import: 'default', eager: true })['../public/data/340b-bills.json'] as string) as { bills: { state: string }[] };
    const inBills = new Set(bills.bills.map((b) => b.state));
    for (const code of ['DC', 'PR', 'VI', 'GU', 'MP', 'AS']) expect([inLaws.has(code), inBills.has(code)], code).toEqual([false, false]);
  });
});

describe('where contract pharmacies are, and H.R. 2290', () => {
  it('gives the counts of the page\'s download for each state, and they add up to the country', () => {
    const file = reachFile();
    const rows = csv(reachCsv());
    expect(file.states.map((s) => s.state)).toEqual(rows.map((r) => r['state']));
    const numbers = ['arrangements', 'same_zip_area', 'elsewhere_in_state', 'state_next_door', 'farther', 'insurer_owned', 'insurer_owned_in_state', 'sites', 'sites_one_in_state', 'sites_one_in_zip_area', 'sites_none_in_state'] as const;
    for (const name of numbers) {
      expect(file.states.map((s) => String(s[name])), name).toEqual(rows.map((r) => r[name]));
      expect(file.states.reduce((n, s) => n + s[name], 0), name).toBe(file.country[name]);
    }
    for (const s of file.states) expect(s.same_zip_area + s.elsewhere_in_state + s.state_next_door + s.farther, s.state).toBe(s.arrangements);
    file.states.forEach((s, i) => expect([s.law_on_place?.law_id ?? '', s.law_on_place?.words ?? '']).toEqual([rows[i]!['law_id'], rows[i]!['law_words']]));
    expect(file.day).toBe(rows[0]!['day']);
    // Each count that an answer explains is a count that it gives.
    for (const name of Object.keys(file.what_the_counts_are)) expect(numbers as readonly string[]).toContain(name);
  });

  it('gives the parts of the bill as the page\'s download has them', () => {
    const file = actSections();
    const rows = csv(actCsv());
    expect(file.file).toBe(ACT_CSV);
    expect(file.sections.map((s) => [String(s.section), s.topic, s.what_it_does, s.who_it_reaches, s.starts, s.words])).toEqual(rows.map((r) => [r['section'], r['topic'], r['what_it_does'], r['who_it_reaches'], r['starts'], r['words']]));
    file.sections.forEach((s, i) => expect(s.dollars_in_all === undefined ? '' : String(s.dollars_in_all)).toBe(rows[i]!['dollars']!.replace(/[^\d]/g, '')));
    for (const s of file.sections) if (s.amounts) expect(s.amounts.reduce((n, a) => n + a.dollars, 0)).toBe(s.dollars_in_all);
  });

  it('says of the bill what keeps its parts from being read as more than they are', () => {
    const file = actSections();
    const { earlier, state } = actFile();
    const limits = file.limits.join(' ');
    expect(file.is_law_when_checked).toBe(state.status === 'law');
    expect(limits.includes('this was a bill, not a law.')).toBe(state.status !== 'law');
    // The amounts of earlier laws, added up here from the data's own words and not by the code that writes the sentence.
    const [fund, corps] = [earlier.fund, earlier.corps].map((parts) => parts.reduce((n, p) => n + Number(/^\$([\d,]+)/.exec(p.words)![1]!.replace(/,/g, '')), 0));
    expect(limits).toContain(`and is not added to it: ${dollars(fund!)} for health centers and ${dollars(corps!)} for the corps. The money in section 405 is new.`);
    expect(limits).toContain('each amount to 30 September 2027 takes the place of what earlier laws gave for October 2026 to March 2027');
    expect(billPage).toContain('the amount to 30 September 2027 takes the place of what earlier laws gave for October 2026 to March 2027, and is not added to it:');
    expect(billPage).toContain('The last two rows are new.');
    expect(file.sections.slice(-3).map((s) => s.section.slice(0, 3))).toEqual(['405', '405', '406']);
    expect(limits).toContain('Section 113(b) covers two kinds of pharmacy, and both definitions leave out pharmacies of clinics, hospitals, governments and not-for-profit groups.');
    expect(billPage).toContain('Both definitions leave out clinics and hospital, not-for-profit and government pharmacies.');
  });
});

describe('the lines of the yearly report', () => {
  const file = reportChanges();

  it('gives each change of the page\'s download, with HRSA\'s words before and after', () => {
    const rows = csv(reportChangeFile('changes.csv'));
    // The download has a row for each line, the page and the JSON a row for lines that changed together.
    const lines = new Set(rows.map((r) => [r['report_year'], r['table'], r['line']].join('|')));
    const held = new Set(file.changes.flatMap((c) => (c.lines.length > 0 ? c.lines : ['']).map((l) => [c.report_year, c.table, l].join('|'))));
    expect([...lines].filter((l) => !held.has(l))).toEqual([]);
    expect([...held].filter((l) => !lines.has(l))).toEqual([]);
    const readings = new Map<string, Set<string>>();
    for (const r of rows) {
      const line = [r['report_year'], r['table'], r['line']].join('|');
      readings.set(line, (readings.get(line) ?? new Set()).add(r['clinx_reading']!));
    }
    // The download reads new words only. A line or an answer box that starts or ends has no reading there, and says so here.
    const read = Object.values(file.readings) as string[];
    expect(file.changes.filter((c) => read.includes(c.reading)).length).toBeGreaterThan(100);
    for (const c of file.changes) {
      if (!read.includes(c.reading)) expect(c.reading, c.where).toMatch(/^(?:New answer box|Answer box ended|Starts in \d{4}|Ended|Last in \d{4}|New number)/);
      for (const l of c.lines) expect(readings.get([c.report_year, c.table, l].join('|')), `${c.report_year} ${c.where}`).toContain(read.includes(c.reading) ? c.reading : '');
    }
  });

  it('counts the lines of the first year as the page\'s list of lines does', () => {
    const lines = csv(reportChangeFile('lines.csv'));
    const first = String(file.years[0]);
    const { year, lines: all, new_lines_since, ...fates } = file.lines_of_the_first_year;
    expect(String(year)).toBe(first);
    const old = lines.filter((l) => l['first_report'] === first);
    expect(all).toBe(old.length);
    // A line that only got another number is not a new line.
    const moved = csv(reportChangeFile('changes.csv')).filter((r) => r['what_changed'] === 'line moved').length;
    expect(new_lines_since).toBe(lines.filter((l) => l['first_report'] !== first && l['last_report'] === String(file.latest_year)).length - moved);
    expect(Object.values(fates).reduce((n, v) => n + v, 0)).toBe(all);
    expect(fates.same_words).toBe(old.filter((l) => l['since_2021'] === 'Same words in every year').length);
    expect(fates.ended).toBe(old.filter((l) => l['last_report'] !== String(file.latest_year)).length);
  });
});

describe('the rebate pilot', () => {
  const pilot = pilotFacts();
  it('gives the page\'s own days, drugs, plans and court case', () => {
    expect(pilot.starts).toBe('2027-01-01');
    expect(Object.values(pilot.calendar_days)).toEqual([CLOCKS.notice, CLOCKS.claim, CLOCKS.pay, CLOCKS.grace]);
    expect(pilot.drug_list.list).toHaveLength(pilot.drug_list.drugs);
    expect(pilot.approved_plans.plans).toHaveLength(pilot.approved_plans.makers);
    // Each drug of a plan is on the pilot's list, and no drug is in two plans.
    expect(pilot.drug_list.list.filter((d) => d.in_an_approved_plan)).toHaveLength(pilot.approved_plans.drugs);
    expect(pilot.approved_plans.plans.flatMap((p) => p.drugs)).toHaveLength(pilot.approved_plans.drugs);
    expect(pilot.in_court).toBe(pilotInCourt());
    expect(pilot.checked).toBe(PILOT_STATUS.checked);
  });
  it('says the same of the court as the page of the tool, from one sentence', () => {
    const tool = import.meta.glob('../src/pages/tools/rebate-cash/index.astro', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.values(tool)[0]).toContain('{pilotInCourt()}');
  });
});

describe('the files as they are served', () => {
  const routes = import.meta.glob('../src/pages/data/**/*.json.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

  it('have an address each, the one the server asks for', () => {
    const made: Record<string, string> = { [ASSISTANT_DATA.rules]: 'rulesFile()', [ASSISTANT_DATA.reach]: 'reachFile()', [ASSISTANT_DATA.act]: 'actSections()', [ASSISTANT_DATA.pilot]: 'pilotFacts()', [ASSISTANT_DATA.changes]: 'reportChanges()', '/data/health-centers/pictures.json': 'pictureAnswers()', '/data/340b-when-broken.json': 'brokenAnswers()', '/data/poverty-guidelines.json': 'tablesForScript()' };
    for (const [address, maker] of Object.entries(made)) expect(routes[`../src/pages${address}.ts`], address).toContain(maker);
    expect(routes['../src/pages/data/health-centers/years/[place].json.ts']).toContain('stateYears(');
    expect(yearsFile('RI')).toBe('/data/health-centers/years/ri.json');
    expect(Object.values(ASSISTANT_FILES)).not.toContain(ASSISTANT_DATA.changes);
    expect(setsIndex()).toMatchObject({ years: yearsFacts() });
  });

  it('carry the page, the day and the limits, in the site\'s own plain words', () => {
    const own = [rulesFile(), reachFile(), actSections(), pilotFacts(), ...TOPICS.map((t) => topicWords()[t])];
    for (const file of own) {
      expect(file.page).toMatch(/^\/[a-z0-9/-]+\/$/);
      expect(file.limits.length).toBeGreaterThan(2);
      const text = JSON.stringify([file.about, file.limits]);
      expect(text).not.toMatch(/\b(?:highest|lowest|worst|best)\b|\btop\s/i);
      expect(text).not.toMatch(/[–—]/);
    }
    expect(JSON.stringify([yearsFacts(), COURT_NOTES, reportChanges().limits])).not.toMatch(/[–—]|\b(?:highest|lowest|worst|best)\b/);
    for (const text of [rulesFile(), reachFile(), actSections(), reportChanges(), country, states.get('RI')]) expect(jsonText(text)).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });
});
