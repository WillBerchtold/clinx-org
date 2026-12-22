import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';
import { describe, expect, it } from 'vitest';
import lineItemsCsv from '../src/data/dataset/line_items.csv?raw';
import { parseCsv } from '../src/lib/csv';
import { buildWorkbookViews, getDataset, type LineItem } from '../src/lib/data';
import { workbookFormSpec } from '../src/lib/forms';
import { filledUses, formatDollars, typedId } from '../src/lib/workbook';

/**
 * Section 6 of Ohio's workbook asks what the money was used for. The template prints five rows for programs and
 * five for items, and some filers added more. Every row a filer filled in is on that filer's page. The rows are
 * read here from the dataset's own file, not through the code that draws the page. The ID a page gives is tested
 * here too.
 */
const spec = workbookFormSpec('oh-odh-340b-report');
const books = buildWorkbookViews(getDataset());
const stem = (path: string): string => path.split('/').at(-2)!;
const typed = (r: Record<string, string>): string => (r['answer_as_filed'] || r['amount_as_filed'] || '').trim();
const cells = parseCsv(lineItemsCsv).filter((r) => r['filing_id']!.startsWith('oh-') && r['schedule'] === 'uses' && /_(description|amount)$/.test(r['line']!));
const filled = cells.filter((r) => typed(r) !== '' && typed(r) !== '-');
const later = filled.filter((r) => Number(/_(\d+)_/.exec(r['line']!)?.[1] ?? 0) > 5);

describe('the rows of what the money was used for', () => {
  it('holds every filled cell of every workbook, past the template\'s fifth row too', () => {
    const shown = new Set(books.flatMap((b) => filledUses(b.rows, spec.uses).flatMap((r) => [r.description, r.amount]).map((r) => (r ? `${b.filing.filingId} ${r.sourceCell}` : ''))));
    expect(filled.length).toBeGreaterThan(500);
    expect(filled.filter((r) => !shown.has(`${r['filing_id']} ${r['source_cell']}`)).map((r) => `${r['filing_id']} ${r['source_cell']}`)).toEqual([]);
    expect(Object.fromEntries([...new Set(later.map((r) => r['filing_id']!))].map((id) => [id.replace('oh-2025-', ''), later.filter((r) => r['filing_id'] === id && r['line']!.endsWith('_description')).map((r) => r['source_cell'])]))).toEqual({
      ch0537630: ['C70'], chc08753: ['C70', 'C71', 'C72'], chc12886: ['C70'], chc2411100: ['C70', 'C71', 'C72', 'C73'], chc3071600: ['C70'], dsh360134: ['C77'], fqhcla396: ['C77', 'C78'],
    });
  });

  it('keeps the order of the template, and the name a filer typed in place of its label', () => {
    const of = (name: string) => filledUses(books.find((b) => stem(b.path) === name)!.rows, spec.uses);
    expect(of('chc2411100').map((r) => r.description!.sourceCell)).toEqual(['C65', 'C66', 'C67', 'C68', 'C69', 'C70', 'C71', 'C72', 'C73']);
    expect(of('chc08753').slice(0, 8).map((r) => r.name)).toEqual(['Sliding Fee Discounts', 'Vision', "Women's Health", 'Express', 'Care Coordinators', 'Cardiology', 'Orthopedic', 'Translation Services']);
    expect(of('ch059880').map((r) => r.name)).toEqual(['Interpreting Services', 'Pharmacy Delivery Services', 'Answering Service', 'Case Management']);
    expect(books.filter((b) => filledUses(b.rows, spec.uses).some((r) => r.name !== '')).map((b) => stem(b.path)).sort()).toEqual(['ch052270', 'ch059880', 'chc08753']);
  });

  it('stops on a line of the uses that the page would not show', () => {
    const odd = { ...books[0]!.rows.find((r) => r.schedule === 'uses')!, line: 'grant_1_amount' } as LineItem;
    expect(() => filledUses([odd], spec.uses)).toThrow(/grant_1_amount/);
  });
});

describe('the 340B ID a filer typed', () => {
  const shown = (b: (typeof books)[number]): string => typedId((schedule, line) => b.rows.find((r) => r.schedule === schedule && r.line === line), spec);

  it('is shown whole where an earlier layout of the template has two cells for it', () => {
    expect(books.filter((b) => /in cells C7 and D7$/.test(shown(b))).map((b) => `${stem(b.path)}: ${shown(b)}`).sort()).toEqual([
      'dsh360003: DSH 360003, in cells C7 and D7',
      'dsh360059-and-fqhcla415: DSH|360059 and FQHCLA|415, in cells C7 and D7',
    ]);
  });

  it('holds the number of every ID the workbook is listed under, so no second cell is missed', () => {
    const digits = (id: string): string => /[1-9]\d*/.exec(id)![0];
    const short = books.filter((b) => b.entities.some((e) => !shown(b).includes(digits(e.id))));
    // One filer typed a dash in all three cells, and one typed another identifier.
    expect(short.map((b) => `${stem(b.path)}: ${shown(b)}`).sort()).toEqual(['std432152: -', 'std445026: DOH0764127']);
  });
});

// Run after `npm run build`; without a build in dist/ these tests are skipped.
const dist = join(cwd(), 'dist', 'scorecard', 'oh');
describe.skipIf(!existsSync(dist))('the uses on the built pages', () => {
  const text = (html: string): string => html.replace(/<(style|script)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;|&#x27;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  it('show each filled row with its cell, its words and its amount', () => {
    const missing: string[] = [];
    for (const b of books) {
      const own = filled.filter((r) => r['filing_id'] === b.filing.filingId);
      if (own.length === 0) continue;
      const html = readFileSync(join(dist, stem(b.path), 'index.html'), 'utf8');
      const table = /<figure\b[^>]*id="table-uses"[\s\S]*?<\/figure>/.exec(html)?.[0] ?? '';
      const lines = table.split(/<tr\b[^>]*>/).slice(1).map(text);
      const page = text(html);
      const names = (line: string, cell: string | undefined): boolean => cell !== undefined && new RegExp(`\\bcell ${cell}\\b`, 'i').test(line);
      for (const r of own) {
        const words = typed(r).replace(/\s+/g, ' ');
        const beside = cells.find((c) => c['filing_id'] === r['filing_id'] && c['line'] === r['line']!.replace(/_amount$/, '_description'))?.['source_cell'];
        const line = lines.find((l) => names(l, r['source_cell']) || names(l, beside)) ?? '';
        // Words typed where an amount belongs are given in full elsewhere on the page, and the row names their cell.
        const said = line.includes(words) || (r['line']!.endsWith('_amount') && line.includes(formatDollars(words))) || (names(line, r['source_cell']) && page.includes(words));
        if (!said) missing.push(`${stem(b.path)} ${r['source_cell']}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('say a section holds no figures only where the workbook has none', () => {
    const page = (b: (typeof books)[number]): string => text(readFileSync(join(dist, stem(b.path), 'index.html'), 'utf8'));
    expect(books.filter((b) => /No figures in this section/.test(page(b))).map((b) => stem(b.path))).toEqual(['dsh360059-and-fqhcla415']);
  });
});
