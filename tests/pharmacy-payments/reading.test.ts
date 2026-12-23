import { describe, expect, it } from 'vitest';
import { money, readDate, readNumber, readUnit } from '../../src/scripts/pharmacy-payments/engine/amounts';
import { aboutPerson, guess, looksLikePeople } from '../../src/scripts/pharmacy-payments/engine/columns';
import { readCode, zerosLost } from '../../src/scripts/pharmacy-payments/engine/ndc';
import { dayNumber } from '../../src/scripts/pharmacy-payments/engine/prices';

describe('Pharmacy Payments: drug codes', () => {
  const known = (...codes: string[]) => (code: string): boolean => codes.includes(code);
  const none = known();
  it('reads the 11 digits however they are written', () => {
    expect(readCode('00093505698', none, false)).toEqual({ code: '00093505698', how: 'whole' });
    expect(readCode(' ="00093505698" ', none, false)).toEqual({ code: '00093505698', how: 'whole' });
    expect(readCode("'00093505698", none, false)).toEqual({ code: '00093505698', how: 'whole' });
    expect(readCode('N400093505698', none, false)).toEqual({ code: '00093505698', how: 'whole' });
    expect(readCode('61958250101.0', none, false)).toEqual({ code: '61958250101', how: 'whole' });
    expect(readCode('6.1958250101E10', none, false)).toEqual({ code: '61958250101', how: 'whole' });
  });
  it('puts the missing zero where the dashes show it', () => {
    expect(readCode('0093-5056-98', none, false)).toEqual({ code: '00093505698', how: 'dashes' });
    expect(readCode('50458-579-30', none, false)).toEqual({ code: '50458057930', how: 'dashes' });
    expect(readCode('59762-0333-2', none, false)).toEqual({ code: '59762033302', how: 'dashes' });
    expect(readCode('00093-5056-98', none, false)).toEqual({ code: '00093505698', how: 'dashes' });
    // A pattern no code has is not forced into one.
    expect(readCode('93-5056-98', none, false)).toEqual({ why: 'not-a-code' });
    expect(readCode('123-45-6789', none, false)).toEqual({ why: 'not-a-code' });
  });
  it('puts zeros back in front of a code that lost them', () => {
    expect(readCode('93505698', none, false)).toEqual({ code: '00093505698', how: 'zeros' });
    expect(readCode('2143480', none, false)).toEqual({ code: '00002143480', how: 'zeros' });
    expect(readCode('904680861', none, false)).toEqual({ code: '00904680861', how: 'zeros' });
  });
  it('uses ten digits with no dashes only when one reading is on the list', () => {
    expect(readCode('5976203332', known('59762033302'), false)).toEqual({ code: '59762033302', how: 'ten' });
    expect(readCode('5976203332', known('59762033302', '05976203332'), false)).toEqual({ why: 'two-readings' });
    expect(readCode('5976203332', none, false)).toEqual({ why: 'no-reading' });
    // In a column that lost its zeros it can only be the zero in front.
    expect(readCode('5976203332', known('59762033302'), true)).toEqual({ code: '05976203332', how: 'zeros' });
  });
  it('says so when a spreadsheet rounded the code, and never fills it in', () => {
    expect(readCode('6.19583E+10', none, false)).toEqual({ why: 'rounded' });
    expect(readCode('6.2E+10', none, false)).toEqual({ why: 'rounded' });
  });
  it('takes nothing else for a code', () => {
    for (const text of ['Lisinopril', '12345', '000935056981', '-', '#N/A']) expect(readCode(text, none, false)).toEqual({ why: 'not-a-code' });
    expect(readCode('  ', none, false)).toEqual({ why: 'blank' });
  });
  it('knows a column that lost its zeros from one that did not', () => {
    const whole = Array.from({ length: 30 }, (_, i) => String(50000000000 + i));
    expect(zerosLost([...whole, '93505698', '904680861'])).toBe(true);
    expect(zerosLost([...whole, '93505698', '00904680861'])).toBe(false);
    expect(zerosLost(whole)).toBe(false);
    expect(zerosLost([...whole.slice(0, 5), '93505698'])).toBe(false);
  });
});

describe('Pharmacy Payments: amounts, dates and units', () => {
  it('reads an amount as people and systems write one', () => {
    const cases: [string, number | null][] = [['12.5', 12.5], ['$1,234.50', 1234.5], ['-3', -3], ['($3.00)', -3], ['$(3.00)', -3], ['$ (1,250.00)', -1250], ['$ -', 0], ['$-', 0], ['3.00-', -3], ['-$3.00', -3], ['$-3.00', -3], ['.75', 0.75], ['1E-2', 0.01], ['0', 0], ['-0.00', 0], ['12.50 USD', 12.5], ['', null], ['N/A', null], ['1,23', null], ['1.2.3', null], ['12 34', null], ['.', null], ['-', null]];
    for (const [text, value] of cases) expect(readNumber(text), text).toBe(value);
  });
  it('adds money in whole parts', () => {
    expect(money(0.1) + money(0.2)).toBe(money(0.3));
    expect(money(1.005)).toBe(10050);
  });
  it('reads a date in the forms an export has, the month first', () => {
    const day = dayNumber(2026, 11, 5);
    for (const text of ['11/5/2026', '11/05/26', '2026-11-05', '2026-11-05T00:00:00', '11/5/2026 14:30', '20261105', '05-NOV-2026', 'Nov 5, 2026']) expect(readDate(text, false, false), text).toBe(day);
    expect(readDate('46331', true, false)).toBe(day);
    expect(readDate('46331.75', true, false)).toBe(day);
    expect(readDate('44869', true, true)).toBe(day);
    // A date saved as Excel's own count of days, in a file that does not say so.
    expect(readDate('46331', false, false)).toBe(day);
    expect(readDate('46331.5', false, false)).toBe(day);
    for (const text of ['13/5/2026', '2/30/2026', 'soon', '', '39999', '60000', '4633']) expect(readDate(text, false, false), text).toBeNull();
  });
  it('knows the three units', () => {
    expect([readUnit('EA'), readUnit('Tablets'), readUnit('mL'), readUnit('GM'), readUnit('grams'), readUnit('box'), readUnit('')]).toEqual(['EA', 'EA', 'ML', 'GM', 'GM', null, null]);
  });
});

describe('Pharmacy Payments: columns about people', () => {
  it('leaves out headings about a patient, a prescription, a claim or a prescriber', () => {
    for (const heading of ['Patient Name', 'Patient Last Name', 'PatientID', 'PT_NAME', 'PTNAME', 'PATDOB', 'MBRID', 'Member ID', 'Cardholder ID', 'First Name', 'LName', 'Name', 'ID', 'DOB', 'Date of Birth', 'Birth Date', 'Age', 'Sex', 'Gender', 'SSN', 'MRN', 'Medical Record Number', 'Rx Number', 'Rx #', 'RX_NBR', 'RxNum', 'Prescription No', 'Claim ID', 'Claim Number', 'Address', 'City', 'Zip', 'Phone', 'Email', 'Prescriber', 'Prescriber Name', 'Prescriber NPI', 'Provider', 'Physician', 'Diagnosis', 'ICD10', 'Member Plan ID', 'Subscriber', 'Customer Name', 'Account Number', 'MBI', 'Medicaid ID', 'Authorization Number', 'D.O.B.', 'Client', 'Client Name', 'Client ID', 'Customer', 'Participant ID', 'Mem ID', 'Insurance ID', 'Clinic MRN', 'Facility Pt Name', 'SS#', 'Medicaid #', 'Responsible Party', 'Pharmacy Customer Name', 'Store Customer', 'Filled For', 'Guardian', 'Consumer', 'Last', 'First', 'YOB'])
      expect(aboutPerson(heading), heading).toBe(true);
  });
  it('keeps the headings the comparison needs, though some hold the same words', () => {
    for (const heading of ['Pharmacy Name', 'Store Name', 'Pharmacy NPI', 'Pharmacy ID', 'Drug Name', 'Plan Name', 'Patient Pay Amount', 'Patient Paid', 'Patient Responsibility', 'Copay', 'COPAY_AMT', 'NDC', 'Qty', 'Fill Date', 'Total Paid', 'Dispensing Fee', 'Rx BIN', 'Group', 'PCN', 'Claim Status', 'Payer', 'UOM', 'Plan ID', 'Member Paid Amount', 'Insurance Name', 'Location', 'Dispensing Location', 'NCPDP', 'Carrier', 'Insurance Paid', 'Group Number'])
      expect(aboutPerson(heading), heading).toBe(false);
  });
  it('knows a column of people by its cells when the heading does not say', () => {
    const people = Array.from({ length: 40 }, (_, i) => `Family${'abcdefghij'[i % 10]}${'klmn'[i >> 4]}${'opqrstuvwxyz'[i % 12]}, Given`);
    expect(looksLikePeople('Column 7', people)).toBe(true);
    expect(looksLikePeople('Description', people)).toBe(true);
    expect(looksLikePeople('Ref', Array.from({ length: 40 }, (_, i) => `123-45-${6000 + i}`))).toBe(true);
    expect(looksLikePeople('Contact', Array.from({ length: 40 }, (_, i) => `401-555-${1000 + i}`))).toBe(true);
    // A pharmacy, a payer or a drug has the same few names over and over, or a heading that says what it is.
    expect(looksLikePeople('Where', Array.from({ length: 60 }, (_, i) => ['North Pharmacy', 'South Pharmacy', 'East Pharmacy'][i % 3]!))).toBe(false);
    expect(looksLikePeople('Item Description', Array.from({ length: 60 }, (_, i) => `Drug${'abcdefghij'[i % 10]}${'klmnop'[i % 6]} Tablet`))).toBe(false);
    // Ten rows are enough to tell.
    expect(looksLikePeople('Location', Array.from({ length: 12 }, (_, i) => `Given${'abcdefghijkl'[i]} Family`))).toBe(true);
    expect(looksLikePeople('Paid', Array.from({ length: 60 }, (_, i) => String(i * 1.17)))).toBe(false);
  });
});

describe('Pharmacy Payments: the first guess', () => {
  const of = (...headings: string[]): Record<string, string> => Object.fromEntries(Object.entries(guess(headings.map((heading, column) => ({ column, heading })))).map(([role, column]) => [role, headings[column]!]));
  it('finds the columns under other names', () => {
    expect(of('Service Dt', 'NCPDP Name', 'NDC Number', 'Product Description', 'Quantity Dispensed', 'Payor', 'Total Amount Paid', 'Admin Fee')).toEqual({ date: 'Service Dt', pharmacy: 'NCPDP Name', code: 'NDC Number', quantity: 'Quantity Dispensed', payer: 'Payor', paid: 'Total Amount Paid', fee: 'Admin Fee' });
  });
  it('chooses a pharmacy or a payer only from a heading that says so plainly, and never one that looks like people', () => {
    for (const heading of ['Pharmacy', 'Pharmacy Name', 'Contract Pharmacy', 'Store Name', 'STORE_NM', 'NCPDP', 'NCPDP Name', 'Pharmacy NPI', 'Store #', 'Dispensing Location']) expect(of(heading), heading).toEqual({ pharmacy: heading });
    for (const heading of ['Payer', 'Payor Name', 'Plan', 'PLAN_NM', 'Primary Payer', 'Insurance Name', 'PBM', 'BIN', 'Rx BIN', 'RXBIN', 'PCN', 'Group', 'Group Number', 'BIN Name']) expect(of(heading), heading).toEqual({ payer: heading });
    for (const heading of ['Location', 'Chain', 'Site', 'Where', 'Dispensed By', 'Pharmacy Contact', 'Pharmacist', 'Pharmacy Customer Name', 'Store Customer', 'Store Manager', 'PHCY_NM', 'Pharmacy City', 'Carrier', 'Insurance', 'Third Party', 'Insurer', 'Client', 'Customer', 'Payer Contact', 'Plan Member', 'Group Member Name', 'Insurance ID', 'Drug Name', 'Notes']) expect(of(heading), heading).toEqual({});
  });
  it('adds the patient’s part only beside what a plan paid', () => {
    expect(of('Plan Paid', 'Copay')).toEqual({ paid: 'Plan Paid', patientPart: 'Copay' });
    expect(of('Total Paid', 'Copay')).toEqual({ paid: 'Total Paid' });
  });
  it('does not take a date or a fee for the payment', () => {
    expect(of('Paid Date', 'Pharmacy Fee', 'Amount')).toEqual({ date: 'Paid Date', fee: 'Pharmacy Fee' });
  });
});
