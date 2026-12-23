// The notes that lay a typed schedule beside HRSA's compliance manual: each one both ways, and silence where
// the clinic's words cannot be read for certain.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_CLINIC } from '../../src/scripts/sliding-fee/example';
import { limitText } from '../../src/scripts/sliding-fee/clinic';
import { NOTES_FOR, asMuch, manualNotes, readPay } from '../../src/scripts/sliding-fee/manual';

type Row = [limit: number | string, pays?: string];
const notes = (rows: Row[], over = ''): string[] => manualNotes(rows.map(([upTo, pays = ''], i) => ({ name: 'ABCDEFGHIJ'[i]!, upTo: String(upTo), pays })), { name: 'Full', pays: over });
const FEW = 'HRSA’s manual asks for at least three classes above 100% and up to 200% (page 34).';
const NOMINAL = 'HRSA’s manual asks for a nominal charge that is less than what the first class above 100% pays (page 33). Here it is not less:';
const FLAT = 'HRSA’s manual asks for discounts that change with income between 100% and 200% (page 34). Here the patient’s share does not rise:';
const PAST = 'HRSA’s manual asks for no discount above 200% (page 34).';
const MORE = 'Another grant or subsidy may support more (page 62).';

describe('fewer than three classes between 100% and 200%', () => {
  it('gets a note that counts them', () => {
    expect(notes([[100], [150], [200]])).toEqual([`${FEW} This schedule has two.`]);
    expect(notes([[100], [200]])).toEqual([`${FEW} This schedule has one.`]);
    expect(notes([[100]])).toEqual([`${FEW} This schedule has none.`]);
    // Two classes below 100% are not two above it.
    expect(notes([[50], [100], [150], [200]])).toEqual([`${FEW} This schedule has two.`]);
  });
  it('gets none with three or more, and a class that lies partly there is counted', () => {
    for (const limits of [[100, 133, 166, 200], [100, 125, 150, 175, 200], [125, 150, 200], [100, 120, 140, 160, 180, 200]]) expect(notes(limits.map((n) => [n])), limits.join()).toEqual([]);
  });
});

describe('a discount above 200%', () => {
  const upTo200: Row[] = [[100, '$20'], [133, '$30'], [166, '$40'], [200, '$50']];
  it('gets a note, for a class that goes past it or a share of the charge over the last limit', () => {
    expect(notes([...upTo200, [250, '$80']], 'Full fee')).toEqual([`${PAST} E goes up to 250%. ${MORE}`]);
    expect(notes([...upTo200, [250, '$80'], [300, '$90']], 'Full fee')).toEqual([`${PAST} F goes up to 300%. ${MORE}`]);
    expect(notes(upTo200, '80% of the charge')).toEqual([`${PAST} Here there is one: Full “80% of the charge”. ${MORE}`]);
  });
  it('gets none at 200%, or where the class past it pays the full charge', () => {
    for (const over of ['', 'Full fee', '100%', '$180 a visit', 'Ask the front desk']) expect(notes(upTo200, over), over).toEqual([]);
    expect(notes([...upTo200, [250, 'Full fee']], 'Full fee')).toEqual([]);
    expect(notes([...upTo200, [250, '100% of charges']], '')).toEqual([]);
    expect(notes([...upTo200, [250, 'Billed as usual']], 'billed as usual')).toEqual([]);
  });
});

describe('a nominal charge that is not less than the first class above 100% pays', () => {
  const rest: Row[] = [[166, '$60 a visit'], [200, '$80 a visit']];
  it('gets a note when the two can be compared', () => {
    expect(notes([[100, '$30 a visit'], [133, '$30 per visit'], ...rest])).toEqual([`${NOMINAL} A “$30 a visit”, B “$30 per visit”.`]);
    expect(notes([[100, '$35.50 a visit'], [133, '$35/visit'], ...rest])).toEqual([`${NOMINAL} A “$35.50 a visit”, B “$35/visit”.`]);
    expect(notes([[100, '25%'], [133, '80% discount'], [166, '40%'], [200, '60%']])).toEqual([`${NOMINAL} A “25%”, B “80% discount”.`]);
  });
  it('gets none when it is less, when it is a full discount, or when the two cannot be compared', () => {
    for (const [a, b] of [['$20 a visit', '$30 a visit'], ['$29.99', '$30'], ['No charge', '$30 a visit'], ['$0', '$0'], ['$20 a visit', '25% of the charge'], ['$40 medical, $50 dental', '$30'], ['$40 a month', '$30 a visit'], ['$40', '$30 a visit'], ['', '$30'], ['$30', '']]) expect(notes([[100, a!], [133, b!], [166], [200]]), `${a} | ${b}`).toEqual([]);
  });
});

describe('a share that does not rise with income', () => {
  it('gets one note that names the classes', () => {
    expect(notes([[100, '$20'], [133, '$35'], [166, '$35'], [200, '$50']])).toEqual([`${FLAT} B “$35”, C “$35”.`]);
    expect(notes([[100, '$20'], [133, '$35'], [166, '$30'], [200, '$30']])).toEqual([`${FLAT} B “$35”, C “$30”, D “$30”.`]);
    // Shares of the discount typed where the patient's share belongs.
    expect(notes([[100, 'Nothing'], [133, '75%'], [166, '50%'], [200, '25%']])).toEqual([`${FLAT} B “75%”, C “50%”, D “25%”.`]);
    // The last class pays what the row over it does.
    expect(notes([[100], [133, '25%'], [166, '50%'], [200, 'Full charge']], '100%')).toEqual([`${FLAT} D “Full charge”, Full “100%”.`]);
  });
  it('gets none when it rises, when it cannot be read, or below 100%', () => {
    expect(notes([[100, '$20'], [133, '75% off'], [166, '50% off'], [200, '25% off']], 'Full charge')).toEqual([]);
    expect(notes([[100, '$20'], [133, '$35'], [166, 'Half of the charge'], [200, '$35']])).toEqual([]);
    expect(notes([[50, '$10'], [100, '$10'], [133, '$20'], [166, '$30'], [200, '$40']])).toEqual([]);
    // Past 200% nothing has to rise any more.
    expect(notes([[100], [133], [166], [200, '80%'], [250, '100%'], [300, '100%']], '100%')).toEqual([]);
  });
});

describe('the notes as a whole', () => {
  it('wait until every class has a limit and the limits rise', () => {
    for (const rows of [[['']], [[100], ['']], [[100], ['abc']], [[100], [90]]] as Row[][]) expect(notes(rows, '50%')).toEqual([]);
    // A class without a name yet is called by its place.
    expect(manualNotes([{ name: '', upTo: '100', pays: '$5' }, { name: '', upTo: '133', pays: '$5' }, { name: '', upTo: '166', pays: '' }, { name: '', upTo: '200', pays: '' }], { name: '', pays: '' })).toEqual([`${NOMINAL} Class 1 “$5”, Class 2 “$5”.`]);
  });
  it('stand together, and the invented clinic has none', () => {
    expect(notes([[100, '$30'], [150, '$30'], [250, '$30']], 'Full fee')).toHaveLength(4);
    expect(manualNotes(EXAMPLE_CLINIC.classes.map((k) => ({ name: k.name, upTo: limitText(k.upTo), pays: k.pays })), EXAMPLE_CLINIC.above)).toEqual([]);
  });
  it('order nothing and judge nobody', () => {
    const all = [...notes([[100, '$30'], [150, '$30'], [250, '$30']]), ...notes([[100]], '50%'), NOTES_FOR].join(' ');
    expect(all).not.toMatch(/\bmust\b|\bhas to\b|violat|wrong|fail|comply|compliant|illegal|qualif|eligib|[–—]/i);
    expect(NOTES_FOR).toContain('health centers in HRSA’s program');
    expect(NOTES_FOR).toContain('National Health Service Corps sites have their own');
  });
  it('give the same pages as the page’s own section on the manual', () => {
    const page = readFileSync('src/pages/tools/sliding-fee/index.astro', 'utf8');
    const asks = page.slice(page.indexOf('const ASKS'), page.indexOf('];', page.indexOf('const ASKS')));
    for (const words of ['less than what the first class above 100% pays (page 33)', 'At least three classes, with discounts that change with income (page 34)', 'No discount from the schedule (page 34). Another grant or subsidy may support more (page 62).']) expect(asks).toContain(words);
  });
});

describe('what the patient pays, read from the clinic’s words', () => {
  it('is nothing, a share of the charge, or dollars for one thing', () => {
    for (const text of ['No charge', 'nothing', '$0 a visit', '0%', '100% discount', 'Full discount.']) expect(readPay(text), text).toEqual({ kind: 'nothing' });
    for (const [text, value] of [['25%', 25], ['25 percent of the charge', 25], ['Patient pays 25% of charges', 25], ['75% discount', 25], ['75% off the full charge', 25], ['33.3% of our fee', 33.3], ['The full charge', 100], ['No discount', 100]] as const) expect(readPay(text), text).toEqual({ kind: 'share', value });
    expect(readPay('$1,020.50')).toMatchObject({ kind: 'dollars', value: 102_050 });
    for (const text of ['$20 a visit', '$20 per visit', '$20/visit', '$20 each visit']) expect(asMuch(readPay(text), readPay('$20 for each visit')), text).toBe(true);
  });
  it('is left alone where it says more than one amount, or something else', () => {
    for (const text of ['', '20', '$20 or 10%', '$20 to $40', '$20 off', 'up to $20', '$20 plus labs', '20% of income', '120%', 'Half of the charge', '$20 minimum', 'See policy 4', '20% discount on labs only']) expect(readPay(text), text).toBeNull();
  });
});
