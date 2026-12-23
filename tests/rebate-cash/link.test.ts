import { describe, expect, it } from 'vitest';
import { MOST_DRUGS, read, type Boxes } from '../../src/scripts/rebate-cash/engine';
import { MOST_LINK, MOST_NAME, boxesFrom, cleanName, linkTo, type LinkBoxes } from '../../src/scripts/rebate-cash/link';

const BLANK: LinkBoxes = { way: 'total', totalNow: '', totalFull: '', drugs: [], first: 'buy', send: '', claim: '', order: '', pay: null, terms: '', refused: '', late: '', lateDays: '' };

const TOTALS = '#v1&way=total&total-now=20000&total-full=110000&first=buy&send=20&pay=10&terms=15&refused=2&late=10&late-days=30';
const DRUGS = '#v1&way=drugs&drug=100_100_500_Drug+A&drug=50_200_1200.5_Drug+B&first=buy&send=20&pay=10';
const DISPENSE = '#v1&way=total&total-now=20000&total-full=110000&first=dispense&claim=2&pay=10&order=7&terms=15';

describe('the link that fills the boxes of Rebate Cash', () => {
  it('writes the boxes, and reads them back', () => {
    const totals: LinkBoxes = { ...BLANK, totalNow: '20000', totalFull: '110000', send: '20', pay: '10', terms: '15', refused: '2', late: '10', lateDays: '30' };
    const drugs: LinkBoxes = { ...BLANK, way: 'drugs', drugs: [{ name: 'Drug A', packages: '100', now: '100', full: '500' }, { name: 'Drug B', packages: '50', now: '200', full: '1200.5' }], send: '20', pay: '10' };
    const dispense: LinkBoxes = { ...BLANK, totalNow: '20000', totalFull: '110000', first: 'dispense', claim: '2', pay: '10', order: '7', terms: '15' };
    for (const [boxes, link] of [[totals, TOTALS], [drugs, DRUGS], [dispense, DISPENSE]] as const) {
      expect(linkTo(boxes)).toBe(link);
      expect(boxesFrom(link)).toEqual({ ...boxes, skipped: [] });
      // With or without the #, as location.hash or a split address gives it.
      expect(boxesFrom(link.slice(1))).toEqual(boxesFrom(link));
    }
  });

  it('writes a number as typed by a person without its dollar sign, commas and percent sign', () => {
    const link = linkTo({ ...BLANK, totalNow: '$20,000.50', totalFull: ' 110,000 ', send: '20 days', pay: '10', refused: '2.5%' });
    expect(link).toBe('#v1&way=total&total-now=20000.5&total-full=110000&first=buy&send=20&pay=10&refused=2.5');
  });

  it('leaves out a box that is blank or that the page could not use, and the boxes of the other way of buying', () => {
    expect(linkTo({ ...BLANK, totalNow: 'twenty', totalFull: '-5', send: '400', claim: '3', order: '4', pay: null })).toBe('#v1&way=total&first=buy');
  });

  it('is no filled link without the version, with another version, or when it is far too long', () => {
    for (const hash of ['', '#', '#calc', '#v1', '#v2&way=total', '#v10&way=total', '#way=total', `#v1&way=total&x=${'a'.repeat(MOST_LINK)}`]) expect(boxesFrom(hash), hash.slice(0, 30)).toBeNull();
    expect(boxesFrom('#v1&')).toEqual({ ...BLANK, skipped: [] });
  });

  it('takes what is left out from the page: the way from the drugs, buying first, and the page’s own days to be paid', () => {
    expect(boxesFrom('#v1&drug=1_2_3')).toMatchObject({ way: 'drugs', first: 'buy', pay: null, drugs: [{ name: '', packages: '1', now: '2', full: '3' }] });
    expect(boxesFrom('#v1&total-now=5')).toMatchObject({ way: 'total', totalNow: '5', drugs: [] });
  });

  it('leaves one box alone when its value does not fit, says which, and fills the rest', () => {
    const got = boxesFrom('#v1&way=all&total-now=1,200&total-full=1200.5&first=sell&send=366&pay=1.5&terms=-1&refused=101&late=5&late-days=ten&order=7&claim=365')!;
    expect(got).toMatchObject({ way: 'total', totalNow: '', totalFull: '1200.5', first: 'buy', send: '', pay: null, terms: '', refused: '', late: '5', lateDays: '', order: '7', claim: '365' });
    expect([...got.skipped].sort()).toEqual(['first', 'late-days', 'pay', 'refused', 'send', 'terms', 'total-now', 'way']);
    expect(boxesFrom('#v1&drug=10_x_30_Drug+A&drug=1_2_3')).toMatchObject({ drugs: [{ name: 'Drug A', packages: '10', now: '', full: '30' }, { packages: '1' }], skipped: ['drug'] });
    for (const amount of ['1234567890123', '1.23456', '1e5', '0x10', '.5', '5.', ' 5', '$5', '٣', 'Infinity', 'NaN']) expect(boxesFrom(`#v1&${new URLSearchParams({ 'total-now': amount })}`), amount).toMatchObject({ totalNow: '', skipped: ['total-now'] });
  });

  it('takes the first of a key given twice and passes over a key it does not know', () => {
    expect(boxesFrom('#v1&send=5&send=9&color=red&__proto__=x&constructor=y')).toEqual({ ...BLANK, send: '5', skipped: [] });
  });

  it('lets nothing but letters, digits, spaces and a few marks through a drug’s name', () => {
    expect(cleanName('  Drug_A <img src=x onerror="alert(1)">  ')).toBe('DrugA img srcx onerroralert(1)');
    expect(cleanName('Médic-ament 0.5 mg/mL (10, pre-filled)')).toBe('Medic-ament 0.5 mg/mL (10, pre-filled)');
    expect(cleanName('a'.repeat(39) + ' bcd')).toBe('a'.repeat(39));
    expect(cleanName('x'.repeat(200))).toHaveLength(MOST_NAME);
    expect(cleanName('one\n\ttwo\u202e\u0000 % & = # + three')).toBe('one two three');
    // The reader cleans the name again: a link need not come from linkTo.
    const got = boxesFrom(`#v1&${new URLSearchParams({ drug: '1_2_3_<b>x</b>_y' })}`)!;
    expect(got.drugs[0]!.name).toBe('bx/b y');
  });

  it('never throws, whatever stands after the #', () => {
    for (const hash of ['#v1&%', '#v1&drug=%E0%A4%A', '#v1&&&==&', '#v1&drug=', '#v1&drug=____', '#v1&drug=_', `#v1&${'drug=1_1_1&'.repeat(70)}`]) expect(() => boxesFrom(hash), hash.slice(0, 30)).not.toThrow();
    expect(boxesFrom('#v1&drug=&drug=___')!.drugs).toEqual([]);
    const many = boxesFrom(`#v1&${'drug=1_1_1&'.repeat(MOST_DRUGS + 1)}`)!;
    expect(many.drugs).toHaveLength(MOST_DRUGS);
    expect(many.skipped).toEqual(['drug']);
  });

  it('stays readable with the most drugs and the longest names, by leaving the names out', () => {
    const drugs = Array.from({ length: MOST_DRUGS }, () => ({ name: '('.repeat(MOST_NAME), packages: '999999999999.9999', now: '999999999999.9999', full: '999999999999.9999' }));
    const got = boxesFrom(linkTo({ ...BLANK, way: 'drugs', drugs }))!;
    expect(got.drugs).toHaveLength(MOST_DRUGS);
    expect(got.drugs[0]).toEqual({ name: '', packages: '999999999999.9999', now: '999999999999.9999', full: '999999999999.9999' });
  });

  it('gives the page’s arithmetic the same plan as the boxes it was written from', () => {
    const asBoxes = (b: LinkBoxes): Boxes => ({ ...b, pay: b.pay ?? '10', drugs: b.drugs.map((d, i) => ({ ...d, id: i + 1 })) });
    const typed: LinkBoxes = { ...BLANK, way: 'drugs', drugs: [{ name: 'Drug A', packages: '1,200.25', now: '$ 41.2', full: '512.3456' }], first: 'dispense', claim: '3 days', order: '9', pay: '12', terms: '15', refused: '1.5 %', late: '10%', lateDays: '30' };
    const plan = read(asBoxes(typed)).plan;
    expect(plan).not.toBeNull();
    expect(read(asBoxes(boxesFrom(linkTo(typed))!)).plan).toEqual(plan);
  });
});
