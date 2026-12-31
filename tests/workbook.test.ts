import { describe, expect, it } from 'vitest';
import { buildWorkbookViews, getDataset, kindOfId, shiftTwoPlaces, type LineItem } from '../src/lib/data';
import { FORMS, workbookFormSpec } from '../src/lib/forms';
import { STATE_REGISTRY } from '../src/lib/states';
import { retrievalDays } from '../src/lib/retrieval-days';
import { besideCells, blankOrDash, formatDollars, formatPercent, otherCellText, roundDecimal, showCell, textOf, typedId } from '../src/lib/workbook';
import { administeredAdded, administeredError, blocksOf, chooseWorkbooks, costBesideTable, countedWorkbooks, indeterminateInTotal, lineAnswers, payerCellsAgree, repeatedFilers, sumCells, CHANNELS, PAYERS } from '../src/lib/workbook-totals';
import { OTHER_SHEETS, otherSheetsLine } from '../src/lib/workbook-sheets';
import methodsMd from '../src/data/dataset/METHODS.md?raw';
import filingsCsv from '../src/data/dataset/filings.csv?raw';
import lineItemsCsv from '../src/data/dataset/line_items.csv?raw';
import { parseCsv } from '../src/lib/csv';
import filingPage from '../src/pages/scorecard/oh/[slug].astro?raw';
import statePage from '../src/components/WorkbookStatePage.astro?raw';
import cellLib from '../src/lib/workbook.ts?raw';
import totalsLib from '../src/lib/workbook-totals.ts?raw';

/**
 * Ohio's workbooks: one Excel workbook for each filer, a 340B ID and no name. What these tests hold fixed is
 * what the pages must never do: change a figure beyond the rounding of its display, show a count of 1 to 5, rank the filers, or
 * let two workbooks share an address.
 */
const data = getDataset();
const books = buildWorkbookViews(data);
const spec = workbookFormSpec('oh-odh-340b-report');

const row = (over: Partial<LineItem>): LineItem => ({
  filingId: 'x', schedule: 's', line: 'l', rowKind: 'detail', labelAsFiled: '', nameAsFiled: '', normalizedVendor: '', category: '', descriptionAsFiled: '', ndcAsFiled: '',
  amountAsFiled: '', amountCents: null, answerAsFiled: '', unit: 'usd', page: 1, note: '', claimsAsFiled: '', claimsWithheld: '', sourceCell: 'C1', verification: 'two_file_reads', ...over,
});

describe('the Ohio workbook form', () => {
  it('is the only form of its layout, and the pages choose it by the form', () => {
    expect(Object.values(FORMS).filter((f) => f.layout === 'workbook').map((f) => f.id)).toEqual(['oh-odh-340b-report']);
    expect(books).toHaveLength(244);
    for (const b of books) expect(b.filing.form).toBe(spec.id);
  });

  it('names the kind of entity from the letters of HRSA\'s spelling of the ID, in one map, and has a kind for every ID HRSA lists', () => {
    expect(kindOfId(spec, 'CAH361326-00').name).toBe('Critical access hospital');
    expect(kindOfId(spec, 'FQHCLA415').code).toBe('FQHCLA');
    expect(kindOfId(spec, 'CHC08753-00').code).toBe('CHC');
    expect(kindOfId(spec, 'CH050560').code).toBe('CH');
    expect(kindOfId(spec, 'RWII44102').code).toBe('RWII');
    expect(kindOfId(spec, 'XYZ123')).toEqual({ code: '', name: '' });
    expect(kindOfId(spec, '')).toEqual({ code: '', name: '' });
    for (const b of books) {
      for (const e of b.entities) {
        if (e.entity.hrsaIdSpelling === '') expect(e.kindName, e.entity.entityId).toBe('');
        else expect(e.kindName, `${e.entity.entityId}: ${e.entity.hrsaIdSpelling}`).not.toBe('');
      }
    }
  });

  it('gives each workbook an address of its own that no other page uses', () => {
    const paths = books.map((b) => b.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const b of books) {
      expect(b.path).toMatch(/^\/scorecard\/oh\/[a-z0-9-]+\/$/);
      expect(b.filing.slug).not.toBe('drugs');
      expect(b.filing.slug).not.toMatch(/^\d{4}$/);
    }
    // Two entities have two workbooks each: an address from the entity would put two workbooks on one page.
    expect(books.filter((b) => b.filing.entityId === 'oh-dsh360059')).toHaveLength(2);
  });

  it('titles a workbook with HRSA\'s name and every ID it covers, or the ID alone', () => {
    const two = books.find((b) => b.filing.filingId === 'oh-2025-dsh360059-and-fqhcla415')!;
    expect(two.title).toContain('DSH360059 and FQHCLA415');
    const unnamed = books.filter((b) => b.name === '');
    expect(unnamed.length).toBeGreaterThan(0);
    for (const b of unnamed) expect(b.title).toBe(b.entities.map((e) => e.id).join(' and '));
  });

  it('keeps no count of 1 to 5 and no figure in a cell marked withheld', () => {
    const own = data.lineItems.filter((r) => r.filingId.startsWith('oh-'));
    expect(own.length).toBeGreaterThan(40000);
    for (const r of own) {
      if (r.claimsWithheld !== '') {
        expect(r.claimsAsFiled, `${r.filingId} ${r.sourceCell}`).toBe('');
        if (r.unit === 'count' || r.unit === 'percent') expect(r.amountAsFiled, `${r.filingId} ${r.sourceCell}`).toBe('');
      } else if (r.unit === 'count') {
        expect(r.claimsAsFiled.replace(/,/g, '')).not.toMatch(/^[1-5]$/);
      }
    }
  });
});

describe('rounding, on the decimal text', () => {
  it('rounds half away from zero, with carries, negatives and long tails', () => {
    expect(roundDecimal('0.995', 2)).toBe('1.00');
    expect(roundDecimal('999.999', 2)).toBe('1000.00');
    expect(roundDecimal('9.995', 2)).toBe('10.00');
    expect(roundDecimal('2.345', 2)).toBe('2.35');
    expect(roundDecimal('-2.345', 2)).toBe('-2.35');
    expect(roundDecimal('2.344999', 2)).toBe('2.34');
    expect(roundDecimal('0.005', 2)).toBe('0.01');
    expect(roundDecimal('0.004', 2)).toBe('0.00');
    expect(roundDecimal('-0.004', 2)).toBe('0.00');
    expect(roundDecimal('12', 2)).toBe('12.00');
    expect(roundDecimal('12.5', 2)).toBe('12.50');
    expect(roundDecimal('2.5', 0)).toBe('3');
    expect(roundDecimal('-2.5', 0)).toBe('-3');
    expect(roundDecimal('99.5', 0)).toBe('100');
    expect(roundDecimal('9764.98509282327', 2)).toBe('9764.99');
    expect(roundDecimal('57713925.520000003', 2)).toBe('57713925.52');
    expect(roundDecimal('0.14999999999999999', 2)).toBe('0.15');
    expect(roundDecimal('123456789012345678.995', 2)).toBe('123456789012345679.00');
    expect(roundDecimal('1.31457589E7', 2)).toBe('13145758.90');
    expect(roundDecimal('7.2222E-2', 4)).toBe('0.0722');
    expect(roundDecimal('N/A', 2)).toBeNull();
    expect(roundDecimal('', 2)).toBeNull();
    expect(roundDecimal('2.224,544.14', 2)).toBeNull();
  });

  it('shows dollars to the cent, and a number filed whole with no decimals', () => {
    expect(formatDollars('57713925')).toBe('$57,713,925');
    expect(formatDollars('57713925.0')).toBe('$57,713,925');
    expect(formatDollars('0')).toBe('$0');
    expect(formatDollars('9764.98509282327')).toBe('$9,764.99');
    expect(formatDollars('515852.60999999993')).toBe('$515,852.61');
    expect(formatDollars('34397777.8')).toBe('$34,397,777.80');
    expect(formatDollars('866338.30')).toBe('$866,338.30');
    expect(formatDollars('0.995')).toBe('$1.00');
    expect(formatDollars('999.999')).toBe('$1,000.00');
    expect(formatDollars('-12.5')).toBe('-$12.50');
    expect(formatDollars('-0.001')).toBe('$0.00');
    expect(formatDollars('12345678901234567')).toBe('$12,345,678,901,234,567');
    expect(formatDollars('N/A')).toBe('N/A');
  });

  it('shows a percentage to at most two decimals, trailing zeros dropped', () => {
    expect(formatPercent('72.6611162503854')).toBe('72.66');
    expect(formatPercent('86.204608364826768')).toBe('86.2');
    expect(formatPercent('15')).toBe('15');
    expect(formatPercent('15.000')).toBe('15');
    expect(formatPercent('99.999')).toBe('100');
    expect(formatPercent('0.004')).toBe('0');
    expect(formatPercent('12.50')).toBe('12.5');
    expect(formatPercent('1234.5678')).toBe('1,234.57');
  });
});

describe('a cell, as the page draws it', () => {
  it('shows a dollar amount to the cent, with commas and a dollar sign', () => {
    expect(showCell(row({ amountAsFiled: '57713925.520000003' }), 'usd').text).toBe('$57,713,925.52');
    expect(showCell(row({ amountAsFiled: '57713925' }), 'usd').text).toBe('$57,713,925');
    expect(showCell(row({ amountAsFiled: '1103.3800000000001' }), 'usd').text).toBe('$1,103.38');
    expect(showCell(row({ amountAsFiled: '515852.60999999993' }), 'usd').text).toBe('$515,852.61');
    expect(showCell(row({ amountAsFiled: '9764.9850928232718' }), 'usd').text).toBe('$9,764.99');
    expect(showCell(row({ amountAsFiled: '866338.30' }), 'usd').text).toBe('$866,338.30');
    expect(showCell(row({ amountAsFiled: '1.31457589E7' }), 'usd').text).toBe('$13,145,758.90');
    expect(showCell(row({ amountAsFiled: '0' }), 'usd').text).toBe('$0');
    expect(showCell(row({ amountAsFiled: '-12.5' }), 'usd').text).toBe('-$12.50');
  });

  it('sorts by the full stored value', () => {
    expect(showCell(row({ amountAsFiled: '9764.9850928232718' }), 'usd').sort).toBe('9764.9850928232718');
    expect(showCell(row({ amountAsFiled: '1.31457589E7' }), 'usd').sort).toBe('13145758.9');
    expect(showCell(row({ unit: 'percent', amountAsFiled: '86.204608364826768' }), 'percent').sort).toBe('86.204608364826768');
  });

  it('shows a count from the claims column, and the count of contract pharmacies from the amount, as filed', () => {
    expect(showCell(row({ unit: 'count', claimsAsFiled: '474702' }), 'count').text).toBe('474,702');
    expect(showCell(row({ unit: 'count', amountAsFiled: '364' }), 'count').text).toBe('364');
  });

  it('shows a percentage as the dataset note says: stored as typed, or a fraction of one moved two places, to two decimals', () => {
    expect(showCell(row({ unit: 'percent', amountAsFiled: '86.204608364826768' }), 'percent').text).toBe('86.2%');
    expect(showCell(row({ unit: 'percent', amountAsFiled: '72.6611162503854' }), 'percent').text).toBe('72.66%');
    const note = 'The cell is formatted as a percentage, so the stored number is a fraction of one (0.25 shows as 25%).';
    expect(showCell(row({ unit: 'percent', amountAsFiled: '0.14999999999999999', note }), 'percent').text).toBe('15%');
    expect(showCell(row({ unit: 'percent', amountAsFiled: '0.25', note }), 'percent').text).toBe('25%');
    expect(showCell(row({ unit: 'percent', amountAsFiled: '7.2222E-2', note }), 'percent').text).toBe('7.22%');
    expect(shiftTwoPlaces('1')).toBe('100');
    expect(shiftTwoPlaces('0.005')).toBe('0.5');
    expect(shiftTwoPlaces('abc')).toBeNull();
  });

  it('shows words where a figure belongs, exactly as typed, and marks a withheld cell with its reason in words', () => {
    expect(showCell(row({ amountAsFiled: 'N/A' }), 'usd')).toMatchObject({ kind: 'words', text: 'N/A' });
    expect(showCell(row({ unit: 'percent', amountAsFiled: '#DIV/0!' }), 'percent')).toMatchObject({ kind: 'words', text: '#DIV/0!' });
    expect(showCell(row({ unit: 'count', claimsWithheld: 'fewer_than_6' }), 'count')).toMatchObject({ kind: 'withheld', text: 'Withheld', why: 'fewer than 6' });
    expect(showCell(row({ unit: 'count', claimsWithheld: 'beside_small' }), 'count').why).toBe('next to a small count');
    expect(showCell(row({ unit: 'percent', claimsWithheld: 'reveals_small' }), 'percent').why).toBe('would show a small count');
    expect(showCell(undefined, 'usd').kind).toBe('none');
    expect(showCell(row({}), 'usd').kind).toBe('none');
  });

  it('prints no dollar figure with more than two decimals and no percentage with more than two, for every Ohio cell', () => {
    const own = data.lineItems.filter((r) => r.filingId.startsWith('oh-'));
    let dollars = 0;
    for (const r of own) {
      if (r.unit === 'usd') {
        const t = showCell(r, 'usd');
        if (t.kind === 'figure') {
          dollars += 1;
          expect(t.text, `${r.filingId} ${r.sourceCell}`).toMatch(/^-?\$[\d,]+(\.\d{2})?$/);
        }
      } else if (r.unit === 'percent') {
        const t = showCell(r, 'percent');
        if (t.kind === 'figure') expect(t.text, `${r.filingId} ${r.sourceCell}`).toMatch(/^-?[\d,]+(\.\d{1,2})?%$/);
      }
    }
    expect(dollars).toBeGreaterThan(10000);
  });
});

/**
 * The totals again, worked out here from the CSV files and not from the page's code. A figure is split
 * at the point and the exponent by hand and added as whole numbers over 10^30.
 */
describe('the totals of a state of workbooks', () => {
  const filings = parseCsv(filingsCsv).filter((r) => r['state'] === 'OH' && r['record_kind'] === 'filing');
  const items = parseCsv(lineItemsCsv).filter((r) => r['filing_id']!.startsWith('oh-'));
  const cell = new Map(items.map((r) => [`${r['filing_id']}|${r['schedule']}|${r['line']}`, r]));
  const D = 30;
  const FIGURE = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

  /** A filed figure over 10^30, or null for empty, words and withheld cells. */
  const scaled = (filing: string, schedule: string, line: string): bigint | null | 'words' | 'empty' | 'withheld' => {
    const r = cell.get(`${filing}|${schedule}|${line}`);
    if (!r) return 'empty';
    if (r['claims_withheld'] !== '') return 'withheld';
    const t = r['amount_as_filed']!.trim();
    if (t === '') return 'empty';
    const m = FIGURE.exec(t);
    if (!m) return 'words';
    const frac = m[3] ?? '';
    const exp = Number(m[4] ?? 0);
    const mantissa = BigInt(m[2]! + frac);
    const power = D - frac.length + exp;
    const v = mantissa * 10n ** BigInt(power);
    return m[1] === '-' ? -v : v;
  };

  // The workbooks counted: a filer with several keeps the one whose file name is the ID typed inside it.
  const byEntity = new Map<string, typeof filings>();
  for (const f of filings) byEntity.set(f['entity_id']!, [...(byEntity.get(f['entity_id']!) ?? []), f]);
  const counted = [...byEntity.values()].map((list) => {
    if (list.length === 1) return list[0]!;
    const hit = list.filter((f) => f['source_file']!.replace(/\.xlsx$/i, '').toUpperCase() === (cell.get(`${f['filing_id']}|identity|hrsa_id`)?.['answer_as_filed'] ?? '').trim().toUpperCase());
    expect(hit).toHaveLength(1);
    return hit[0]!;
  });

  const shown = (v: bigint): string => {
    const unit = 10n ** BigInt(D);
    const neg = v < 0n;
    const a = neg ? -v : v;
    const whole = a % unit === 0n;
    const places = whole ? 0 : 2;
    const q = 10n ** BigInt(D - places);
    const r = (a + q / 2n) / q;
    let text = r.toString().padStart(places + 1, '0');
    const int = places ? text.slice(0, -places) : text;
    const grouped = int.split('').reverse().map((c, i) => (i > 0 && i % 3 === 0 ? `${c},` : c)).reverse().join('');
    text = places ? `${grouped}.${r.toString().padStart(places + 1, '0').slice(-places)}` : grouped;
    return `${neg && r !== 0n ? '-' : ''}$${text}`;
  };

  const expected = (cells: ReadonlyArray<readonly [string, string]>) => {
    let sum = 0n;
    let added = 0;
    const left = { empty: 0, words: 0, withheld: 0 };
    for (const f of counted) {
      for (const [sch, line] of cells) {
        // The one workbook of the earlier layout has a line for each contract pharmacy ("pharmacy_3_total"), not one for all.
        const own = f['filing_id'] === 'oh-2025-dsh360003' && sch.startsWith('contract_') ? items.filter((r) => r['filing_id'] === f['filing_id'] && r['schedule'] === sch && r['line']!.endsWith(`_${line}`)).map((r) => r['line']!) : [line];
        for (const l of own) {
          const v = scaled(f['filing_id']!, sch, l);
          if (typeof v === 'bigint') {
            sum += v;
            added += 1;
          } else left[v as 'empty' | 'words' | 'withheld'] += 1;
        }
      }
    }
    return { sum, added, left };
  };

  const pageViews = buildWorkbookViews(data).filter((v) => v.filing.state === 'OH');
  const { counted: pageCounted, leftOut } = countedWorkbooks(pageViews);

  it('counts each filer once: two filers have two workbooks, and the file name equal to the typed ID picks one of each', () => {
    const repeated = repeatedFilers(pageViews);
    expect(repeated.map((g) => g.entityId).sort()).toEqual(['oh-dsh360059', 'oh-dsh360137']);
    expect(repeated.every((g) => g.views.length === 2)).toBe(true);
    const chosen = Object.fromEntries(chooseWorkbooks(pageViews).map((c) => [c.group.entityId, c.used.filing.sourceFile]));
    expect(chosen).toEqual({ 'oh-dsh360059': 'DSH360059.xlsx', 'oh-dsh360137': 'DSH360137.xlsx' });
    expect(leftOut.map((v) => v.filing.sourceFile).sort()).toEqual(['DSH360059_and_FQHCLA415.xlsx', 'DSH361307.xlsx']);
    expect(pageCounted).toHaveLength(counted.length);
    expect(new Set(pageCounted.map((v) => v.filing.entityId)).size).toBe(pageCounted.length);
    expect(pageCounted.map((v) => v.filing.filingId).sort()).toEqual(counted.map((f) => f['filing_id']!).sort());
    expect(pageViews.length - pageCounted.length).toBe(2);
  });

  it('adds the six totals by kind of dispensing exactly, and says how many cells it leaves out', () => {
    for (const ch of CHANNELS) {
      for (const sched of [ch.cost, ch.paid]) {
        const got = sumCells(pageCounted, [[sched, 'total']]);
        const want = expected([[sched, 'total']]);
        expect(got.shown, sched).toBe(shown(want.sum));
        expect(got.cells, sched).toBe(want.added);
        const blocks = sched.startsWith('contract_') ? 11 : 1;
        expect(got.workbooks, sched).toBe(want.added - blocks + 1);
        expect(got.left, sched).toEqual(want.left);
        expect(got.cells + got.left.empty + got.left.words + got.left.withheld).toBe(pageCounted.length + blocks - 1);
        // Again by the kind of row, which is how the dataset says to add these tables.
        const byKind = items.filter((r) => r['schedule'] === sched && r['row_kind'] === 'total' && counted.some((f) => f['filing_id'] === r['filing_id']));
        expect(shown(byKind.reduce((sum, r) => { const v = scaled(r['filing_id']!, sched, r['line']!); return typeof v === 'bigint' ? sum + v : sum; }, 0n)), sched).toBe(got.shown);
      }
    }
  });

  it('adds each payer across the three kinds of dispensing exactly', () => {
    for (const key of ['cost', 'paid'] as const) {
      for (const p of [...PAYERS.map((x) => x.line)]) {
        const cells = CHANNELS.map((ch) => [ch[key], p] as const);
        const got = sumCells(pageCounted, cells);
        const want = expected(cells);
        expect(got.shown, `${key} ${p}`).toBe(shown(want.sum));
        expect(got.cells).toBe(want.added);
        expect(got.left).toEqual(want.left);
      }
      const ind = [[CHANNELS[1]![key], 'indeterminate']] as const;
      expect(sumCells(pageCounted, ind).shown).toBe(shown(expected(ind).sum));
    }
  });

  it('adds the eleven blocks of the one workbook that gives each contract pharmacy its own', () => {
    const blocks = books.filter((b) => blocksOf(b, 'contract_acquisition_cost').length > 1);
    expect(blocks.map((b) => b.filing.slug)).toEqual(['dsh360003']);
    expect(blocksOf(blocks[0]!, 'contract_acquisition_cost')).toHaveLength(11);
    expect(blocksOf(blocks[0]!, 'in_house_acquisition_cost')).toEqual(['']);
    expect(sumCells(blocks, [['contract_acquisition_cost', 'total']]).shown).toBe('$30,083,080.88');
    expect(sumCells(blocks, [['contract_payments_received', 'total']]).shown).toBe('$57,522,575.33');
  });

  it('leaves out a cell with words and a cell that is empty, and never reads either as a zero', () => {
    const got = sumCells(pageCounted, [['contract_acquisition_cost', 'total']]);
    expect(got.left.empty + got.left.words).toBeGreaterThan(0);
    expect(got.workbooks).toBeLessThan(pageCounted.length);
  });

  it('adds what filers paid contract pharmacies and administrators, and counts how each answered', () => {
    const want = { contract_pharmacies: ['$99,842,895.69', 197, 115, 82, 45], third_party_administrators: ['$39,302,504.59', 191, 118, 73, 51] } as const;
    for (const line of ['contract_pharmacies', 'third_party_administrators'] as const) {
      const got = lineAnswers(pageCounted, 'costs', line);
      const again = expected([['costs', line]]);
      const numbers = counted.map((f) => scaled(f['filing_id']!, 'costs', line)).filter((n) => typeof n === 'bigint');
      const [above, zeros] = [numbers.filter((n) => n > 0n).length, numbers.filter((n) => n === 0n).length];
      expect([got.sum.shown, got.sum.cells, got.above, got.zero, got.none], line).toEqual(want[line]);
      expect([shown(again.sum), again.added, above, zeros, again.left.empty + again.left.words + again.left.withheld], line).toEqual(want[line]);
      expect(got.sum.cells + got.none, line).toBe(pageCounted.length);
      // Every cell with words and an amount in dollars is one the page names; the rest are dashes, N/A or a sentence with no amount.
      const words = counted.filter((f) => scaled(f['filing_id']!, 'costs', line) === 'words').map((f) => [f['filing_id']!, cell.get(`${f['filing_id']}|costs|${line}`)!['amount_as_filed']!] as const);
      expect(got.worded.map((w) => w.view.filing.filingId), line).toEqual(words.filter(([, t]) => /\$|\d{4,}\.\d/.test(t)).map(([id]) => id));
    }
    expect(lineAnswers(pageCounted, 'costs', 'contract_pharmacies').worded.map((w) => [w.view.filing.filingId, formatDollars(w.amount)])).toEqual([['oh-2025-chc4321500', '$211,841.11'], ['oh-2025-hm43205', '$3,797,549']]);
  });

  it('finds what a filer typed beside a table, and not the template\'s own words there', () => {
    const beside = (slug: string) => { const v = books.find((b) => b.filing.slug === slug)!; return v.spec.sections.flatMap((s) => besideCells(v.rows, s)); };
    expect(beside('fp44130').map((b) => `${b.cell} ${b.text}`)).toEqual(['C35 $3,073.29', 'C39 2,210', 'C40 411', 'C41 19%']);
    expect(beside('chc11332')).toEqual([{ cell: 'J37', short: 'Estimated payments', text: 'Estimated based on average contract price for all payers' }]);
    expect(beside('dsh360003')).toEqual([]);
    expect(books.filter((v) => v.spec.sections.some((s) => besideCells(v.rows, s).length > 0)).map((v) => v.filing.slug).sort()).toEqual(
      ['cah361302', 'chc11332', 'dsh360211', 'fp44130', 'sch36019700', 'tb452022std452191'],
    );
  });

  it('says of a Total cell only what its own cells show about the Indeterminate column', () => {
    const paid = 'contract_payments_received';
    const book = (stem: string) => books.find((b) => b.path === `/scorecard/oh/${stem}/`)!;
    expect(indeterminateInTotal(book('cah36130000'), paid)).toBe('left out');
    expect(indeterminateInTotal(book('ch0537630'), paid)).toBe('added');
    expect(indeterminateInTotal(book('chc4321500'), paid)).toBeNull();
    for (const b of books) {
      const own = Number(b.cell(paid, 'indeterminate')?.amountAsFiled ?? '');
      const total = Number(b.cell(paid, 'total')?.amountAsFiled ?? '');
      const payers = PAYERS.reduce((sum, p) => sum + (Number(b.cell(paid, p.line)?.amountAsFiled ?? '') || 0), 0);
      const treated = indeterminateInTotal(b, paid);
      if (treated === 'left out') expect(total, b.path).toBeCloseTo(payers, 1);
      if (treated === 'added') expect(total, b.path).toBeCloseTo(payers + own, 1);
    }
  });

  it('compares each table\'s payer cells with its own total cell and reports how many differ, without changing any', () => {
    const { compared, differ } = payerCellsAgree(pageCounted);
    expect(compared).toBeGreaterThan(500);
    expect(differ).toBeGreaterThanOrEqual(0);
    expect(differ).toBeLessThan(compared);
  });
});

describe('what a workbook\'s own cells say', () => {
  const book = (stem: string) => books.find((b) => b.path === `/scorecard/oh/${stem}/`)!;
  const LEFT_OUT = 'The Indeterminate cell is not part of the total.';

  // The 25 contract pharmacy tables whose Total cell includes the Indeterminate cell, and the figure that cell holds.
  const ADDED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    cah361302: { contract_acquisition_cost: '157533.86', contract_payments_received: '551442.24', contract_rx_all: '45606', contract_rx_340b: '2621' },
    ch0516380: { contract_acquisition_cost: '17860.12', contract_payments_received: '36784.44' },
    ch0537630: { contract_acquisition_cost: '1466128.90', contract_payments_received: '4125534.83', contract_rx_all: '35454', contract_rx_340b: '35454' },
    ch058470: { contract_acquisition_cost: '1005291.00', contract_payments_received: '2588889.34', contract_rx_all: '3937', contract_rx_340b: '3937' },
    chc08753: { contract_acquisition_cost: '13246543.28', contract_payments_received: '22447902.59', contract_rx_all: '37152', contract_rx_340b: '37152' },
    chc11332: { contract_acquisition_cost: '213223.90', contract_payments_received: '523276.99', contract_rx_all: '76489' },
    chc12886: { contract_acquisition_cost: '1195881.56', contract_payments_received: '3059582.99', contract_rx_all: '3595', contract_rx_340b: '3595' },
  };

  it('says in each of the 25 notes that this Total cell includes the Indeterminate cell, and what that cell holds', () => {
    const now = data.discrepancies.filter((d) => /this Total cell includes it\.$/.test(d.note));
    const wanted = Object.entries(ADDED).flatMap(([stem, tables]) => Object.entries(tables).map(([schedule, held]) => ({ id: book(stem).filing.filingId, rule: `${schedule}.rows=total`, held })));
    expect(wanted).toHaveLength(25);
    expect(now).toHaveLength(25);
    for (const w of wanted) {
      const d = now.find((x) => x.filingId === w.id && x.rule === w.rule)!;
      expect(d, `${w.id} ${w.rule}`).toBeDefined();
      expect(d.note.replace(/(?<=\d),(?=\d{3})/g, '')).toContain(`The Indeterminate cell holds ${w.held}, and this Total cell includes it.`);
      expect(d.note).not.toContain(LEFT_OUT);
      expect(d.description).toContain("(the template's Total leaves out the Indeterminate column)");
    }
    // The two rows left with the old words are true: that filer's Indeterminate cells hold 0.
    expect(data.discrepancies.filter((d) => d.note.includes(LEFT_OUT)).map((d) => d.filingId)).toEqual([book('ch059880'), book('ch059880')].map((b) => b.filing.filingId));
  });

  it('adds the actual and estimated totals of drugs administered from the same cells the page shows', () => {
    const sums = { ped363300: '$201,131,389.08', dsh360051: '$121,422,758', dsh360008: '$18,604,434.56', chc2268110: '$12,274,069.73', sch36019700: '$2,569,152', chc11332: '$22,567' };
    for (const [stem, sum] of Object.entries(sums)) expect(administeredAdded(book(stem)), stem).toBe(sum);
    const differ = data.discrepancies.filter((d) => d.rule === 'administered_payments_total.total=actual+estimated');
    expect(differ).toHaveLength(37);
    // One of them left the cell for actual payments empty, which adds nothing.
    expect(administeredAdded(book('rrc36047'))).toBe('$8,978,753');
    for (const d of differ) expect(administeredAdded(books.find((b) => b.filing.filingId === d.filingId)!), d.filingId).toMatch(/^\$[\d,]+(\.\d\d)?$/);
  });

  it('says so when the Total cell of drugs administered holds an Excel error, in four workbooks', () => {
    const said = books.filter((b) => administeredError(b) !== '').map((b) => [b.path.split('/').at(-2), /add to (.*)\.$/.exec(administeredError(b))![1]]);
    expect(Object.fromEntries(said)).toEqual({ cah36131800: '$1,792,011.01', cah36132800: '$5,135,279.99', dsh360068: '$87,251,304', dsh360259: '$11,663,132.40' });
    expect(administeredError(book('cah36131800'))).toMatch(/^The Total cell for payments on drugs administered holds an error, #VALUE!\. /);
  });

  it('names an acquisition cost typed beside a table whose own total is 0, in one workbook', () => {
    expect(books.filter((b) => costBesideTable(b) !== null).map((b) => [b.path.split('/').at(-2), costBesideTable(b)])).toEqual([['fp44130', '$3,073.29']]);
  });

  it('reads the 340B ID from the two cells for its letters and number when the cell for the whole ID is empty', () => {
    const id = (stem: string) => typedId(book(stem).cell, spec);
    expect(id('ch050640')).toBe('CH 50640, in cells D10 and E10');
    expect(id('tb45801std45801fp45801')).toMatch(/^STD, TB, FP 45801, in cells D10 and E10$/);
    for (const stem of ['ch051780', 'fp44691', 'fqhcla438']) expect(id(stem), stem).toMatch(/, in cells D10 and E10$/);
    expect(id('cah361302')).toBe(book('cah361302').cell('identity', 'hrsa_id')!.answerAsFiled);
    // Four more typed a dash in the cell for the whole ID, and two use a layout with two cells side by side.
    expect(books.filter((b) => /in cells? [A-Z]/.test(typedId(b.cell, spec))).map((b) => b.path.split('/').at(-2)).sort()).toEqual(
      ['ch050640', 'ch051780', 'dsh360003', 'dsh360059-and-fqhcla415', 'fp43604', 'fp44691', 'fqhcla438', 'std436247', 'tb43624', 'tb456903', 'tb45801std45801fp45801'],
    );
    expect(id('std432152')).toBe('-');
    expect(typedId(() => undefined, spec)).toBe('The workbook gives none.');
    expect(books.filter((b) => typedId(b.cell, spec) === 'The workbook gives none.')).toEqual([]);
  });

  it('shows a dash the filer typed as a dash and an empty cell as blank', () => {
    expect(blankOrDash(row({ unit: 'none', answerAsFiled: ' - ' }))).toBe('-');
    expect(blankOrDash(row({ amountAsFiled: '' }))).toBe('blank');
    expect(blankOrDash(undefined)).toBe('blank');
    expect(blankOrDash(row({ amountAsFiled: '0' }))).toBeNull();
    expect(textOf(row({ unit: 'none', answerAsFiled: 'Care coordination' }))).toBe('Care coordination');
  });

  it('draws a bare number under the uses\' amounts as an amount, and leaves every other cell as stored', () => {
    const other = (stem: string, cell: string): string => {
      const b = book(stem);
      return otherCellText(b.rows.find((r) => r.schedule === spec.otherCells && r.sourceCell === cell)!, b.cell('uses', 'program_1_amount')?.sourceCell);
    };
    expect(other('sch36019700', 'D82')).toBe('$391,638.53');
    expect(['D89', 'D90', 'D91', 'D92'].map((c) => other('ch050560', c))).toEqual(['$182,137.84', '-$101,001', '-$83,398.05', '-$2,231.21']);
    expect(other('ch050960', 'D79')).toBe('$189,845.39');
    expect(other('ch052270', 'D14')).toBe('1568970333');
    expect(other('ch0537630', 'E61')).toBe('7829655.2200000035');
  });
});

describe('the pages\' own words', () => {
  const own = [filingPage, statePage, cellLib, totalsLib, STATE_REGISTRY['OH']!.publicNow, STATE_REGISTRY['OH']!.stands];
  it('rank nothing, set no filer against another and use no em dash', () => {
    for (const text of own) {
      expect(text).not.toMatch(/\b(best|highest|lowest|worst)\b/i);
      expect(text).not.toMatch(/\btop /i);
      expect(text).not.toContain('—');
    }
  });

  it('print the filer\'s text as text, never as markup', () => {
    expect(filingPage).not.toContain('set:html');
    expect(statePage).not.toContain('set:html');
    expect(filingPage).not.toContain('innerHTML');
    // Two cells are drawn as markup: the filer's text escaped, with its line breaks (typedHtml, tested in
    // drug-cells.test.ts), and a payer's heading from the form's own spec, which may break after a slash.
    expect(filingPage.match(/marked:/g)).toHaveLength(2);
    expect(filingPage).toContain('marked: typedHtml(text)');
    expect(filingPage).toContain("marked: c.heading.replaceAll('/', '/<wbr>')");
    for (const { heading } of spec.sections.flatMap((s) => s.columns)) expect(heading).not.toMatch(/[<>&"]/);
  });

  it('say how many workbooks the registry counts, as the data has them', () => {
    expect(STATE_REGISTRY['OH']!.publicNow).toContain(`${books.length} Excel workbooks`);
    expect(STATE_REGISTRY['OH']!.summary).toContain(`${books.length} workbooks`);
  });
});

describe('the days the workbooks were retrieved', () => {
  it('counts a workbook by the East Coast day, so one fetched at 03:30 UTC on 13 December is a 12 December workbook', () => {
    expect(retrievalDays(['2026-11-16T12:00:00Z', '2026-12-13T03:30:00Z', '2026-12-13T03:31:00Z'])).toEqual([
      { day: '2026-11-16', count: 1 },
      { day: '2026-12-12', count: 2 },
    ]);
  });

  it('gives Ohio the East Coast days of its 2025 workbooks: 238 on 16 November 2026, 3 replaced ones on 12 December 2026 and 3 new ones on 25 December 2026', () => {
    const ohio = books.filter((b) => b.filing.state === 'OH');
    expect(retrievalDays(ohio.map((b) => b.filing.retrievedAt))).toEqual([
      { day: '2026-11-16', count: 238 },
      { day: '2026-12-12', count: 3 },
      { day: '2026-12-25', count: 3 },
    ]);
  });
});

describe('the other sheets of the workbooks', () => {
  const methods = methodsMd.slice(methodsMd.indexOf("**The other sheets of Ohio's workbooks.**"), methodsMd.indexOf('\n## 7.'));
  it('are the ones the methods name and the data holds, workbook by workbook', () => {
    expect(OTHER_SHEETS).toHaveLength(11);
    expect(OTHER_SHEETS.reduce((n, o) => n + o.sheets.length, 0)).toBe(14);
    expect(methods).toContain('Eleven workbooks fill in 14 more sheets');
    const named = [...methods.matchAll(/`([A-Z0-9]+)` \(((?:"[^"]+"(?:, )?)+)\)/g)].map((m) => `${m[1]}.xlsx: ${m[2]!.replace(/"/g, '')}`).sort();
    expect(OTHER_SHEETS.map((o) => `${o.file}: ${o.sheets.join(', ')}`).sort()).toEqual(named);
    for (const o of OTHER_SHEETS) expect(books.filter((b) => b.filing.sourceFile === o.file), o.file).toHaveLength(1);
    expect(data.otherSheets).toHaveLength(14);
    for (const o of OTHER_SHEETS) {
      const { filingId } = books.find((b) => b.filing.sourceFile === o.file)!.filing;
      const held = data.otherSheets.filter((s) => s.filingId === filingId);
      expect(held.map((s) => s.name), o.file).toEqual(o.sheets);
      expect([...new Set(held.map((s) => s.kind))], o.file).toEqual([{ words: 'words', figures: 'income_and_expenses', copies: 'template_copy' }[o.hold]]);
      expect(held.some((s) => s.relation === 'other_340b_id'), o.file).toBe(o.otherId !== undefined);
      // A sheet of words is given whole on the page, so every one of them has words to give.
      for (const s of held.filter((x) => x.kind === 'words')) expect(data.otherSheetWords.filter((w) => w.filingId === filingId && w.sheetNumber === s.sheetNumber).length, `${o.file} ${s.name}`).toBeGreaterThan(0);
    }
  });

  it('are said on the page of each filing, and a sheet that repeats a table only where the page shows 0', () => {
    expect(otherSheetsLine(OTHER_SHEETS.find((o) => o.file === 'CH052900.xlsx')!)).toBe('The workbook also has sheets named “Omnicell”, “Pillr” and “WP”, each another filled copy of the template. The figures here are from the sheet named “Submission”.');
    expect(otherSheetsLine(OTHER_SHEETS.find((o) => o.file === 'CAH361302.xlsx')!)).toBe('The workbook also has a sheet named “Notes”, with words the filer typed.');
    expect(otherSheetsLine(OTHER_SHEETS.find((o) => o.file === 'CAH361309.xlsx')!)).toBe('The workbook also has a sheet named “Use of 340B Funds”, with the filer’s own sums of income and expenses.');
    expect(otherSheetsLine(OTHER_SHEETS.find((o) => o.file === 'STD44857.xlsx')!)).toContain('another 340B ID, FP448570. It is not part of the figures here.');
    for (const o of OTHER_SHEETS.filter((x) => x.repeats)) {
      const b = books.find((x) => x.filing.sourceFile === o.file)!;
      expect(showCell(b.cell('administered_acquisition_cost', 'total'), 'usd').text, o.file).toBe('$0');
      // The Total the methods give for that table is the in-house Total with the one other cost in it.
      const [total, used] = ['total', o.repeats!.payer].map((line) => Number(b.cell('in_house_acquisition_cost', line)!.amountAsFiled));
      expect(methods.replaceAll(',', ''), o.file).toContain((total! - used! + Number(o.repeats!.cost)).toFixed(2));
    }
    for (const o of OTHER_SHEETS) expect(o.hold === 'copies', o.file).toBe(o.read !== undefined);
  });
});
