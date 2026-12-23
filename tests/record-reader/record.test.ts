import { describe, expect, it } from 'vitest';
import { readRecord } from '../../src/scripts/record-reader/engine/record';
import type { Section } from '../../src/scripts/record-reader/engine/record';
import { SAMPLE } from '../../src/scripts/record-reader/engine/sample';
import { TEST_ANSWER, answerOf } from '../../src/scripts/record-reader/selftest';
import { T, flat, kinds, marksOf, notices, observation, only, read, record, section, wordsOf } from './make';

const table = '<table><thead><tr><th>Drug</th><th>Dose</th></tr></thead><tbody><tr ID="r1"><td>One</td><td>5 mg</td></tr><tr ID="r2"><td>Two</td><td>10 mg</td></tr></tbody></table>';

describe('the sender’s text', () => {
  it('keeps every word of it, in order, whatever the tags', () => {
    const text = 'Start <content styleCode="Bold">heavy</content><br/><paragraph>One<sub>2</sub></paragraph><list><caption>Cap</caption><item>a</item><item>b<list listType="ordered"><item>c</item></list></item></list><blink>odd</blink> end';
    const one = only(section('S', text));
    expect(flat(wordsOf(one.text))).toBe(flat(text.replace(/<[^>]+>/g, '')));
    expect([one.items, one.rows]).toEqual([3, 0]);
    expect(kinds(one.text, 'odd')).toHaveLength(1);
  });
  it('keeps a table inside a cell of a table, and counts both', () => {
    const inner = '<table><tbody><tr><td>in</td></tr></tbody></table>';
    const one = only(section('S', `<table><tbody><tr><td>out ${inner}</td></tr></tbody></table>`));
    expect([one.tables, one.rows]).toEqual([2, 2]);
    expect(kinds(kinds(one.text, 'td')[0]!, 'table')).toHaveLength(1);
  });
  it('keeps merged cells, and does not trust a wild number', () => {
    const [wide, wild] = kinds(only(section('S', '<table><tbody><tr><td colspan="2" rowspan="3">a</td><td colspan="999999999">b</td></tr></tbody></table>')).text, 'td');
    expect([wide!.cols, wide!.rows, wild!.cols]).toEqual([2, 3, 200]);
  });
  it('numbers footnotes through the record and leads each reference to its note', () => {
    const one = read(section('A', 'x<footnote ID="f1">first</footnote>') + section('B', 'y<footnote ID="f2">second</footnote> z<footnoteRef IDREF="f1"/><footnoteRef IDREF="gone"/>'));
    expect(one.sections.flatMap((s) => kinds(s.text, 'note').map((note) => note.n))).toEqual([1, 2]);
    expect(kinds(one.sections[1]!.text, 'noteref').map((ref) => ref.n)).toEqual([1, 0]);
  });
  it('takes no script, address, style or event from the text', () => {
    const one = only(section('S', '<script>alert(1)</script><img src="https://example.invalid/p.png" onerror="alert(2)"/><linkHtml href="javascript:alert(3)">here</linkHtml><paragraph styleCode="color:red" onclick="x()">p</paragraph><iframe src="x"/>'));
    const plain = JSON.stringify(one.text);
    // A script tag is not one of the standard's: its words are words, and nothing is left to run.
    expect(plain).not.toMatch(/onerror|onclick|color:red|p\.png|iframe|"script"/);
    expect(kinds(one.text, 'link')[0]!.to).toBe('javascript:alert(3)');
    expect(wordsOf(one.text)).toContain('alert(1)');
  });
  it('says which words the sender marked as deleted', () => {
    const one = read(section('S', '<content revised="delete">old</content> <content revised="insert">new</content>'));
    expect(kinds(one.sections[0]!.text, 'words').map((piece) => piece.s)).toEqual(['-', '+']);
    expect(notices(one)).toContain('look: The sender marked words as deleted');
  });
  it('names an attachment where the text refers to it, and gives back its bytes', () => {
    const pdf = btoa('%PDF-1.4 invented');
    const media = (id: string, body: string, type = 'application/pdf'): string => `<entry><observationMedia classCode="OBS" moodCode="EVN" ID="${id}"><value mediaType="${type}" representation="B64">${body}</value></observationMedia></entry>`;
    const held = readRecord(record(section('S', 'See <renderMultiMedia referencedObject="m1"><caption>Scan</caption></renderMultiMedia><renderMultiMedia referencedObject="gone"/>', media('m1', pdf) + media('m2', btoa('<html>'), 'text/html'))));
    expect(kinds(held.record.sections[0]!.text, 'media').map((piece) => piece.of)).toEqual([[1], [0]]);
    expect(held.record.attachments.map((one) => one.kind)).toEqual(['pdf', null]);
    expect(new TextDecoder().decode(held.bytes(1)!)).toBe('%PDF-1.4 invented');
    expect(held.bytes(2)).toBeNull();
    expect(notices(held.record)).toContain('2 attachments are inside this file');
  });
});

describe('sections', () => {
  it('keeps the order of the file and the sections inside sections', () => {
    const inner = section('Inside', 'b').replace('<component>', '<component typeCode="COMP">');
    const one = read(`<component><section><title>First</title><text>a</text>${inner}</section></component>${section('Last', 'c')}`);
    expect(one.sections.map((s) => [s.title, s.level])).toEqual([['First', 1], ['Inside', 2], ['Last', 1]]);
  });
  it('tells "no information", held back, empty and codes without text apart', () => {
    const one = read(section('NI', 'No information', '', ' nullFlavor="NI"') + section('MSK', null, '', ' nullFlavor="MSK"') + section('Empty', '') + section('Codes', null, observation(null, 'Asthma')));
    expect(one.sections.map((s) => [s.missing?.code ?? null, s.blank, s.entries])).toEqual([['NI', false, 0], ['MSK', true, 0], [null, true, 0], [null, true, 1]]);
    expect(one.sections[0]!.missing!.words).toContain('does not mean the patient has none');
    const told = notices(one);
    expect(told).toContain('look: The sender held back what is in: MSK.');
    expect(told).toContain('1 section has coded entries and no text a person can read: Codes');
    expect(one.sections[3]!.coded[0]!.value).toBe('Asthma');
  });
  it('keeps both texts when a section has two', () => {
    const one = only('<component><section><title>S</title><text>one</text><text>two</text></section></component>');
    expect(wordsOf(one.text)).toBe('onetwo');
  });
  it('reads a section that stands outside the body, and a second body', () => {
    const file = record(section('In', 'a')).replace('</ClinicalDocument>', `<component><structuredBody>${section('Second', 'b')}</structuredBody></component><section><title>Astray</title><text>c</text></section></ClinicalDocument>`);
    expect(readRecord(file).record.sections.map((one) => one.title)).toEqual(['In', 'Second', 'Astray']);
  });
  it('says when a section is about somebody else', () => {
    const one = read('<component><section><title>Baby</title><text>x</text><subject><relatedSubject classCode="PRS"><code code="CHILD" displayName="Child"/></relatedSubject></subject></section></component>');
    expect(notices(one)).toContain('about someone other than the patient: Baby (Child)');
  });
});

describe('what the codes add', () => {
  const named = '<table><thead><tr><th>Name</th></tr></thead><tbody><tr ID="r1"><td>Penicillin</td></tr><tr ID="r2"><td>Asthma</td></tr></tbody></table>';
  const allergies = (attrs: string): string => section('Allergies', named, observation('r1', 'Allergy to penicillin', attrs));
  it('marks an entry the codes call "not", on the line it points to', () => {
    const one = only(allergies(' negationInd="true"'));
    const row = kinds(one.text, 'tr').find((piece) => piece.marks);
    expect(wordsOf(row!)).toContain('Penicillin');
    expect(row!.marks).toEqual([{ kind: 'not', words: 'The sender’s code says "not": Allergy to penicillin' }]);
    expect(marksOf(only(allergies('')))).toEqual([]);
    expect(marksOf(only(allergies(' negationInd="false"')))).toEqual([]);
  });
  it('gives no flag where the text says "not" as well, so that a "no known" is never turned around', () => {
    const not = observation('p', 'Allergy to substance', ' negationInd="true"');
    const loose = observation(null, 'Allergy to substance', ' negationInd="true"');
    for (const [line, flags] of [['No known allergies', 0], ['Patient denies allergies', 0], ['Penicillin, no known reaction', 1], ['Penicillin, family reports none', 1], ['Penicillin, not recorded', 1], ['Penicillin', 1]] as const) {
      const one = only(section('Allergies', `<list><item ID="p">${line}</item></list>`, not));
      expect(marksOf(one).length, line).toBe(flags);
      expect(one.coded[0]!.marks.length, line).toBe(1);
    }
    expect(only(section('Allergies', 'No Known Allergies.', loose))).toMatchObject({ loose: [], untold: [] });
    // With more than one line, the page cannot tell which one the code is about, so it says it at the foot.
    expect(only(section('Allergies', '<list><item>No known food allergies</item><item>Penicillin</item></list>', loose)).loose).toHaveLength(1);
    // A "not" on a thing with a name is always flagged, even where the text is empty or says none.
    for (const line of ['No Information', 'No known allergies', 'Penicillin refused']) expect(only(section('Allergies', line, observation(null, 'Penicillin', ' negationInd="true"'))).loose, line).toHaveLength(1);
    // Two negations can be read both ways, and the page says that.
    expect(only(section('Allergies', 'No known allergies', observation(null, 'No known allergies', ' negationInd="true"'))).loose[0]!.words).toContain('can be read both ways');
  });
  it('marks an entry entered in error as the loudest, and other states by HL7’s meaning', () => {
    const at = (state: string): ReturnType<typeof read> => read(section('S', named, observation('r2', 'Asthma', '', state)));
    expect(notices(at('nullified'))).toMatch(/^stop: 1 entry is marked in the codes as entered in error/m);
    for (const [state, words] of [['aborted', 'stopped before it was finished'], ['suspended', 'paused'], ['held', 'put on hold'], ['obsolete', 'replaced by a newer entry']] as const)
      expect(marksOf(at(state).sections[0]!)[0], state).toEqual({ kind: 'state', words: `The sender’s code says "${state}" (${words}): Asthma` });
    // A test can be cancelled after it was run, so HL7's words for a cancelled act are left out beside a result.
    expect(marksOf(at('cancelled').sections[0]!)[0]!.words).toBe('The sender’s code says "cancelled": Asthma');
    for (const state of ['active', 'completed', 'new']) expect(marksOf(at(state).sections[0]!), state).toEqual([]);
  });
  const status = (value: string): string => `<entryRelationship typeCode="REFR"><observation classCode="OBS" moodCode="EVN"><templateId root="${T}.4.6"/><code code="33999-4"/><statusCode code="completed"/><value xsi:type="CD" code="1" displayName="${value}"/></observation></entryRelationship>`;
  it('marks a problem the codes call resolved, unless the line says so itself', () => {
    const problem = (line: string, value: string): string[] => marksOf(only(section('Problems', `<list><item ID="p">${line}</item></list>`, observation('p', 'Asthma', '', 'completed', status(value))))).map((mark) => mark.words);
    expect(problem('Asthma', 'Resolved')).toEqual(['The sender’s code says "Resolved": Asthma']);
    expect(problem('Asthma, resolved 2020', 'Resolved')).toEqual([]);
    expect(problem('Asthma', 'Active')).toEqual([]);
    expect(problem('Asthma', 'Inactive')).toEqual(['The sender’s code says "Inactive": Asthma']);
  });
  const concern = (state: string, value: string): string => `<entry><act classCode="ACT" moodCode="EVN"><templateId root="${T}.4.3"/><code code="CONC"/><statusCode code="${state}"/><entryRelationship typeCode="SUBJ"><observation classCode="OBS" moodCode="EVN"><templateId root="${T}.4.4"/><code code="ASSERTION"/><text><reference value="#p"/></text><statusCode code="completed"/><value xsi:type="CD" code="1" displayName="Asthma"/>${value ? status(value) : ''}</observation></entryRelationship></act></entry>`;
  it('marks a concern nobody follows any more, and not one that the text or the code calls active', () => {
    const marks = (line: string, state: string, value = ''): number => marksOf(only(section('Problems', `<list><item ID="p">${line}</item></list>`, concern(state, value)))).length;
    expect(marks('Asthma', 'completed')).toBe(1);
    expect(marks('Asthma', 'active')).toBe(0);
    expect(marks('Asthma, active', 'completed')).toBe(0);
    expect(marks('Asthma', 'completed', 'Active')).toBe(0);
  });
  it('gives no mark to a medicine whose code says "completed"', () => {
    const medicine = `<entry><substanceAdministration classCode="SBADM" moodCode="EVN"><templateId root="${T}.4.16"/><text><reference value="#r1"/></text><statusCode code="completed"/><consumable><manufacturedProduct><manufacturedMaterial><code code="1" displayName="One"/></manufacturedMaterial></manufacturedProduct></consumable></substanceAdministration></entry>`;
    const one = only(section('Medicines', table, medicine));
    expect(marksOf(one)).toEqual([]);
    expect(one.coded[0]).toMatchObject({ name: 'One', status: 'completed' });
  });
  it('puts a mark at the foot of the section when the pointer leads nowhere, or to a whole table', () => {
    const whole = only(section('S', `<table ID="t"><tbody><tr><td>a</td></tr><tr><td>b</td></tr></tbody></table>`, observation('t', 'Asthma', ' negationInd="true"')));
    const nowhere = only(section('S', 'text', observation('gone', 'Asthma', ' negationInd="true"')));
    for (const one of [whole, nowhere]) expect([one.loose.length, [...kinds(one.text, 'table'), ...kinds(one.text, 'tr')].some((piece) => piece.marks)]).toEqual([1, false]);
  });
  it('lists an entry the text does not mention, and only that one', () => {
    const one = read(section('Problems', 'Asthma since childhood', observation(null, 'Asthma') + observation(null, 'Epilepsy') + observation('gone', 'Diabetes mellitus')));
    expect(one.sections[0]!.untold).toEqual(['Epilepsy', 'Diabetes mellitus']);
    expect(notices(one)).toContain('look: The page could not match 2 coded entries with the text by name. The section names them at its end.');
  });
  const result = (inside: string): string => `<entry><observation classCode="OBS" moodCode="EVN"><code code="1" displayName="Potassium"/><text><reference value="#k"/></text><statusCode code="completed"/><value xsi:type="PQ" value="9.9" unit="mmol/L"/>${inside}<referenceRange><observationRange><text>3.5 to 5.1</text></observationRange></referenceRange></observation></entry>`;
  const high = '<interpretationCode code="H" displayName="High"/>';
  const row = (words: string, entries: string): Section => only(section('Results', `<list><item ID="k">${words}</item></list>`, entries));
  it('never flags a result as high or low by itself', () => {
    const bare = row('Potassium 9.9', result(''));
    expect(marksOf(bare)).toEqual([]);
    expect(bare.coded[0]!.value).toBe('9.9 mmol/L. the sender’s range: 3.5 to 5.1');
  });
  it('repeats the sender’s own code for high, low or abnormal where the line does not say it', () => {
    const flagged = row('Potassium 9.9 mmol/L', result(high));
    expect(flagged.coded[0]!.value).toBe('9.9 mmol/L. the sender’s flag: High. the sender’s range: 3.5 to 5.1');
    expect(marksOf(flagged)).toEqual([{ kind: 'flag', words: 'The sender’s code says "H" (High): Potassium: 9.9 mmol/L' }]);
    expect(marksOf(row('Potassium 9.9 mmol/L', result('<interpretationCode code="HH"/>')))[0]!.words).toBe('The sender’s code says "HH": Potassium: 9.9 mmol/L');
    for (const line of ['Potassium 9.9 mmol/L (H)', 'Potassium 9.9 H', 'Potassium 9.9, high', 'Potassium *9.9', 'Potassium 9.9 ↑']) expect(marksOf(row(line, result(high))), line).toEqual([]);
    expect(marksOf(row('Potassium 4.1 mmol/L', result('<interpretationCode code="N" displayName="Normal"/>')))).toEqual([]);
  });

  // ---------- Allergies and medicines against the lines of the text ----------
  const allergy = (name: string, to: string | null = null, attrs = ''): string =>
    `<entry><observation classCode="OBS" moodCode="EVN"${attrs}><templateId root="${T}.4.7"/><code code="ASSERTION"/>${to ? `<text><reference value="#${to}"/></text>` : ''}<statusCode code="completed"/><value xsi:type="CD" code="1" displayName="Allergy to drug"/><participant typeCode="CSM"><participantRole><playingEntity><code code="1" displayName="${name}"/></playingEntity></participantRole></participant></observation></entry>`;
  const drug = (name: string, to: string | null, state = 'active', inside = ''): string =>
    `<entry><substanceAdministration classCode="SBADM" moodCode="EVN"><templateId root="${T}.4.16"/>${to ? `<text><reference value="#${to}"/></text>` : ''}<statusCode code="${state}"/>${inside}<consumable><manufacturedProduct><manufacturedMaterial><code code="1" displayName="${name}"/></manufacturedMaterial></manufacturedProduct></consumable></substanceAdministration></entry>`;
  const lines = (...words: string[]): string => `<list>${words.map((one, i) => `<item ID="l${i}">${one}</item>`).join('')}</list>`;
  it('never puts a flag under a line that does not name the entry: it stands at the foot, with the name', () => {
    const one = only(section('Medicines', lines('Warfarin 5 mg', 'Azithromycin 500 mg'), drug('azithromycin 500 MG', 'l0', 'aborted')));
    expect(kinds(one.text, 'item').some((item) => item.marks)).toBe(false);
    expect(one.loose).toEqual([{ kind: 'state', words: 'The sender’s code says "aborted" (stopped before it was finished): azithromycin 500 MG' }]);
    // The flag names it, so the list below does not name it a second time.
    expect(one.untold).toEqual([]);
    expect(kinds(only(section('Medicines', lines('Warfarin 5 mg', 'Azithromycin 500 mg'), drug('azithromycin 500 MG', 'l1', 'aborted'))).text, 'item')[1]!.marks).toHaveLength(1);
  });
  it('rule A: a line an entry points to counts only when it holds a word of the name', () => {
    expect(only(section('Allergies', lines('Latex, hives'), allergy('Penicillin', 'l0'))).untold).toEqual(['Penicillin: Allergy to drug']);
    expect(only(section('Allergies', lines('Penicillin V, hives'), allergy('Penicillin V', 'l0'))).untold).toEqual([]);
    expect(only(section('Allergies', lines('Eggs'), allergy('Egg', 'l0'))).untold).toEqual([]);
  });
  it('rule B: one line counts for one entry', () => {
    expect(only(section('Allergies', lines('Penicillin, rash in 1998, tolerated since'), allergy('Penicillin V', 'l0') + allergy('Penicillin G benzathine'))).untold).toEqual(['Penicillin G benzathine: Allergy to drug']);
    expect(only(section('Allergies', lines('Penicillin V', 'Penicillin G'), allergy('Penicillin V') + allergy('Penicillin G'))).untold).toEqual([]);
    // One line can name two things, and then it counts for both.
    expect(only(section('Allergies', lines('Latex and iodine'), allergy('Latex') + allergy('Iodine'))).untold).toEqual([]);
  });
  it('rule C: a line that says there are none never counts for a named allergy, and the page says to ask', () => {
    for (const line of ['No known drug allergies', 'NKDA', 'None', 'Patient denies any allergies']) {
      const one = read(section('Allergies', lines(line), allergy('Penicillin V', 'l0')));
      expect(one.sections[0], line).toMatchObject({ denied: ['Penicillin V: Allergy to drug'], untold: [] });
      expect(notices(one), line).toContain('stop: The text says there are no known allergies. The codes name one: Penicillin V: Allergy to drug. Ask the sender.');
    }
    // A code that names no thing, or one that says "not", is no contradiction.
    for (const entry of [allergy('No known allergies'), allergy('Penicillin', null, ' negationInd="true"')]) expect(notices(read(section('Allergies', lines('No known allergies'), entry)))).not.toContain('codes name');
    expect(only(section('Allergies', lines('No known allergies except penicillin'), allergy('Penicillin')))).toMatchObject({ denied: [], untold: [] });
  });
  it('gives the end date of a medicine that the text leaves out, when it lies before the record', () => {
    const until = (day: string): string => `<effectiveTime xsi:type="IVL_TS"><low value="20240101"/><high value="${day}"/></effectiveTime>`;
    const told = (line: string, day: string): string[] => marksOf(only(section('Medicines', lines(line), drug('warfarin', 'l0', 'completed', until(day))))).map((mark) => mark.words);
    expect(told('Warfarin 5 mg', '20250301')).toEqual(['The sender’s code gives an end date, 1 March 2025: warfarin']);
    for (const line of ['Warfarin until 3/1/2025', 'Warfarin, ended 1 Mar 2025', 'Warfarin, stopped', 'Warfarin 2025-03-01']) expect(told(line, '20250301'), line).toEqual([]);
    // After the day the record was made, it is a plan and not an end.
    expect(told('Warfarin 5 mg', '20270101')).toEqual([]);
  });

  // ---------- What the list of codes holds ----------
  it('says whose condition it is first, then where on the body, on what condition, and in the sender’s words', () => {
    const mother = `<entry><observation classCode="OBS" moodCode="EVN"><code code="1" displayName="Problem"/><subject><relatedSubject classCode="PRS"><code code="MTH" displayName="Mother"/></relatedSubject></subject><value xsi:type="CD" code="1" displayName="Malignant tumor of breast"/></observation></entry>`;
    expect(only(section('Family history', null, mother)).coded[0]!.name).toBe('Mother: Malignant tumor of breast');
    const leg = '<entry><procedure classCode="PROC" moodCode="EVN"><code code="1" displayName="Amputation"/><text>Healed well.</text><targetSiteCode code="1" displayName="Left lower leg"/></procedure></entry>';
    expect(only(section('Procedures', null, leg)).coded[0]).toMatchObject({ name: 'Amputation', more: ['In the sender’s words: Healed well.', 'Place on the body: Left lower leg'] });
    const only_ = '<precondition><criterion><text>Pain above 7</text></criterion></precondition>';
    expect(only(section('Medicines', null, drug('oxycodone', null, 'active').replace('</substanceAdministration>', `${only_}</substanceAdministration>`))).coded[0]!.more).toEqual(['Only in case of: Pain above 7']);
  });
  it('says when the sender held an entry back, and when a title and its code are of two kinds', () => {
    const one = read(section('Problems', 'Asthma', '<entry nullFlavor="MSK"><observation classCode="OBS" moodCode="EVN" nullFlavor="MSK"><code nullFlavor="MSK"/></observation></entry>'));
    expect(notices(one)).toContain('look: The sender held back 1 entry in: Problems.');
    const swapped = (title: string, code: string): string => notices(read(section(title, 'x').replace('<title>', `<code code="${code}"/><title>`)));
    expect(swapped('Allergies', '10160-0')).toContain('look: The title and the code of a section do not agree: "Allergies" is coded as medicines.');
    for (const [title, code] of [['Medications', '10160-0'], ['Lab tests', '30954-2'], ['Alerts', '48765-2']] as const) expect(swapped(title, code), title).not.toContain('do not agree');
  });
  it('counts the rows of a table without the rows of its headings', () => {
    expect(only(section('S', named))).toMatchObject({ rows: 2 });
  });
  it('shows a crossed-out style as one, and says when a style is not shown', () => {
    const one = read(section('S', '<content styleCode="Strikethrough">Warfarin</content> <content styleCode="xRed">9.9</content>'));
    expect(kinds(one.sections[0]!.text, 'words').some((piece) => piece.s?.includes('x'))).toBe(true);
    expect(notices(one)).toContain('know: The sender marked some words with a style this page does not show.');
  });
});

describe('the head, and files that are not whole', () => {
  it('names two patients in one file as a reason to stop', () => {
    const second = '<recordTarget><patientRole><id root="1" extension="2"/><patient><name>Bo Second</name></patient></patientRole></recordTarget>';
    expect(notices(read(section('S', 'x'), { head: second }))).toContain('stop: This one file names 2 patients: Ana Invented and Bo Second');
  });
  it('shows a cut-off record up to the cut, and says where it ends', () => {
    const whole = record(section('Allergies', table) + section('Medicines', table) + section('Results', table));
    const at = whole.indexOf('<td>Two', whole.indexOf('Medicines')) + 7;
    const { record: one } = readRecord(whole.slice(0, at));
    expect(one.cut).toBe(true);
    expect(one.sections.map((s) => [s.title, s.cut])).toEqual([['Allergies', false], ['Medicines', true]]);
    expect(one.notices[0]).toMatchObject({ level: 'stop', at: [2] });
    expect(one.notices[0]!.words).toMatch(/^This file is cut off\. It ends on line \d+, inside "Medicines"/);
  });
  it('refuses a file cut off before the record begins', () => {
    const whole = record(section('A', 'x'));
    expect(() => readRecord(whole.slice(0, whole.indexOf('</recordTarget>')))).toThrow(/cut off before the record itself begins/);
  });
  it('never drops a cut at any place without saying so', () => {
    const whole = record(section('Allergies', table) + section('Medicines', 'One &amp; two'));
    for (let at = whole.indexOf('?>') + 5; at < whole.length - 20; at += 7) {
      let said = '';
      try {
        const { record: one } = readRecord(whole.slice(0, at));
        said = one.cut ? 'cut off' : 'NOTHING';
      } catch (error) {
        said = (error as Error).message;
      }
      expect(said, `cut at ${at}`).toMatch(/cut off/);
    }
  });
  it('says a restricted record is one, a replaced one is one, and a body in another file is not here', () => {
    const one = read(section('S', 'x'), { head: '<confidentialityCode code="R"/><relatedDocument typeCode="RPLC"><parentDocument><id root="1.2" extension="old"/></parentDocument></relatedDocument>' });
    expect(notices(one)).toMatch(/look: The sender marked this record "restricted"/);
    expect(notices(one)).toMatch(/know: It replaces an earlier document/);
    const away = record('').replace(/<structuredBody>.*<\/structuredBody>/s, '<nonXMLBody><text mediaType="application/pdf"><reference value="scan.pdf"/></text></nonXMLBody>');
    expect(notices(readRecord(away).record)).toContain('stop: The record itself is in another file, "scan.pdf"');
  });
  it('names a language beside its code, and shows an odd code as it is', () => {
    const speaks = (code: string): string => JSON.stringify(readRecord(record(section('S', 'x')).replace('</patient></patientRole>', `<languageCommunication><languageCode code="${code}"/><preferenceInd value="true"/></languageCommunication></patient></patientRole>`)).record.header);
    expect(speaks('es')).toContain('Spanish (es), preferred');
    expect(speaks('not a code')).toContain('"not a code, preferred"');
  });
  it('shows only the end of a Social Security number', () => {
    const one = readRecord(record(section('S', 'x')).replace('<id root="1.2.3" extension="X-1"/>', '<id root="2.16.840.1.113883.4.1" extension="999-00-1234"/>')).record;
    expect(JSON.stringify(one.header)).not.toContain('999-00');
    expect(JSON.stringify(one.header)).toContain('1234');
    expect(one.header.patients[0]!.number).toBe('Social Security number ending 1234');
    // Written with its dashes it is one, whoever is named as the giver.
    const odd = readRecord(record(section('S', 'x')).replace('extension="X-1"', 'extension="999-00-1234"')).record;
    expect(JSON.stringify(odd)).not.toContain('999-00');
  });
  it('gives each patient their own number', () => {
    expect(read(section('S', 'x')).header.patients[0]!.number).toBe('Record number X-1');
  });
  it('gives the invented record the answer the page expects from it', () => {
    const { record: one } = readRecord(SAMPLE);
    expect(answerOf(one)).toBe(TEST_ANSWER);
    expect(one.header.title).toContain('invented sample');
  });
});
