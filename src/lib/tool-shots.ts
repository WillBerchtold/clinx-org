/**
 * What the Tools page draws in place of a decoration: each tool's own sample, run through that
 * tool's own code. The names, visits and amounts are the samples the tools ship, and the tools
 * say they are invented. Nothing here is a clinic's file, and nothing is typed in by hand.
 */
import { sampleSchedule } from '../scripts/schedule-designer/engine/sample';
import { overview } from '../scripts/schedule-designer/engine/overview';
import { VERDICT_NAMES } from '../scripts/schedule-designer/engine/tally';
import type { Block, Schedule } from '../scripts/schedule-designer/engine/types';
import { sampleBytes as fileSample, SAMPLE_NAME as FILE_SAMPLE_NAME } from '../scripts/file-check/sample';
import { checkFile } from '../scripts/file-check/engine/index.js';
import type { Finding } from '../scripts/file-check/engine/index.js';
import { inspect, sampleBytes as copySample, SAMPLE_NAME as COPY_SAMPLE_NAME } from '../scripts/cleaner-copy/engine/index.js';
import { CsvParser } from '../scripts/no-phi/csv';
import { DEFAULT_ROWS, DEFAULT_SEED, generateLines } from '../scripts/no-phi/sample';
import { addRow, addSkipped, formatCents, makeColumnPicker, newTotals } from '../scripts/no-phi/totals';

const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;

export interface WeekBlock {
  /** Minutes from midnight. */
  start: number;
  minutes: number;
  /** A swatch number, 1 to 12, the same ones the tool paints with. */
  colour: number;
}
export interface ScheduleShot {
  name: string;
  role: string;
  /** Slots on the designed week, as the tool counts them. */
  actual: string;
  target: string;
  verdict: string;
  /** The hour the grid starts and ends, as minutes from midnight. */
  from: number;
  to: number;
  days: { label: string; blocks: WeekBlock[] }[];
  legend: { colour: number; label: string }[];
}

function paint(s: Schedule, block: Block): { colour: number; label: string } {
  if (block.what.kind === 'visit') {
    for (const dept of s.departments) {
      const type = dept.visitTypes.find((v) => v.id === (block.what.kind === 'visit' ? block.what.visitTypeId : ''));
      if (type) return { colour: type.colour, label: type.name };
    }
  }
  if (block.what.kind === 'activity') {
    const activity = s.activities.find((a) => a.id === (block.what.kind === 'activity' ? block.what.activityId : ''));
    if (activity) return { colour: activity.colour, label: activity.name };
  }
  return { colour: 12, label: 'Other' };
}

const slots = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** One person's week from the Schedule Designer's sample clinic. */
export function scheduleShot(): ScheduleShot {
  const s = sampleSchedule();
  const personId = 'p-maren';
  const row = overview(s).find((r) => r.personId === personId);
  if (!row) throw new Error('The sample clinic has no Maren Castellane');
  const legend = new Map<number, string>();
  const days = DAY.map((label, day) => {
    const blocks = s.blocks
      .filter((b) => b.personId === personId && b.day === day)
      .sort((a, b) => a.start - b.start)
      .map((b) => {
        const painted = paint(s, b);
        if (!legend.has(painted.colour)) legend.set(painted.colour, painted.label);
        return { start: b.start, minutes: b.minutes, colour: painted.colour };
      });
    return { label, blocks };
  });
  const flat = days.flatMap((d) => d.blocks);
  if (flat.length === 0) throw new Error('The sample week has nothing to draw');
  const from = Math.floor(Math.min(...flat.map((b) => b.start)) / 60) * 60;
  const to = Math.ceil(Math.max(...flat.map((b) => b.start + b.minutes)) / 60) * 60;
  return {
    name: row.name,
    role: row.role,
    actual: slots(row.actual),
    target: slots(row.target),
    verdict: VERDICT_NAMES[row.verdict],
    from,
    to,
    days,
    legend: [...legend].map(([colour, label]) => ({ colour, label })),
  };
}

export interface FileShot {
  name: string;
  sheets: number;
  rows: number;
  found: number;
  findings: { weight: string; title: string; say: string }[];
}

/**
 * The labels the File Check page prints (WEIGHTS and RULES in src/scripts/file-check/main.ts).
 * They are copied here because that file builds the page in the browser and cannot be imported
 * while the site is built.
 */
const FILE_WEIGHT: Record<string, string> = { fix: 'To fix', look: 'Worth a look', note: 'Good to know' };
const FILE_RULE: Record<string, string> = {
  'number-as-text': 'Numbers stored as text',
  'mixed-kinds': 'More than one kind of value',
  'mixed-dates': 'Dates written in more than one way',
  'near-duplicates': 'One value, spelled more than one way',
  'error-cells': 'Error codes in cells',
  'blank-rows': 'Empty rows inside the data',
  'total-row': 'A row of totals',
  'repeated-heading': 'A heading used more than once',
  'empty-heading': 'A column with no heading',
  'two-heading-rows': 'Two rows of headings',
  'merged-cells': 'Merged cells',
  'uneven-rows': 'Rows of uneven length',
  'decimal-comma': 'Amounts with a decimal comma',
  'repeated-id': 'An ID that appears twice',
  'stray-spaces': 'Stray spaces',
  'leading-zeros': 'Codes that start with a zero',
};

/** What File Check finds in its built-in sample workbook. */
export async function fileShot(): Promise<FileShot> {
  const report = await checkFile(fileSample(), 'workbook');
  const rows = report.sheets.reduce((sum: number, sheet: { rows: number }) => sum + sheet.rows, 0);
  const shown = report.findings.slice(0, 3).map((finding: Finding) => ({
    weight: FILE_WEIGHT[finding.weight] ?? finding.weight,
    title: FILE_RULE[finding.rule] ?? finding.rule,
    say: finding.say,
  }));
  return { name: FILE_SAMPLE_NAME, sheets: report.sheets.length, rows, found: report.findings.length, findings: shown };
}

export interface CopyColumn {
  heading: string;
  holds: string;
}
export interface CopyShot {
  name: string;
  sheet: string;
  columns: CopyColumn[];
  /** How many columns the sheet has, when the crop shows fewer. */
  columnCount: number;
}

/** What Cleaner Copy reads in its built-in sample: the headings, and what each column holds. */
export async function copyShot(): Promise<CopyShot> {
  const report = await inspect(copySample(), 'workbook');
  const sheet = report.sheets[0];
  if (!sheet) throw new Error('The Cleaner Copy sample has no sheet');
  const columns = sheet.columns
    .filter((c: { heading: string }) => c.heading !== '')
    .map((c: { heading: string; holds: string }) => ({ heading: c.heading, holds: c.holds || 'empty' }));
  return { name: COPY_SAMPLE_NAME, sheet: sheet.name, columns: columns.slice(0, 7), columnCount: sheet.columns.length };
}

export interface DemoShot {
  rowsRead: number;
  counted: number;
  rows: string;
  paid: string;
  cost: string;
  margin: string;
}

/** Dollars and cents, the way the demo's table prints a sum. */
const money = (cents: number): string => {
  const text = formatCents(cents);
  return text.startsWith('-') ? `-$${text.slice(1)}` : `$${text}`;
};

/** The totals the demo computes from its built-in sample of invented claims. */
export function demoShot(): DemoShot {
  const parser = new CsvParser();
  const totals = newTotals();
  let pick: ReturnType<typeof makeColumnPicker> | undefined;
  const take = (rows: string[][]): void => {
    for (const row of rows) {
      if (!pick) {
        pick = makeColumnPicker(row);
        continue;
      }
      const got = pick(row);
      if (got.ok) addRow(totals, got.input);
      else addSkipped(totals, got.reason);
    }
  };
  for (const line of generateLines(DEFAULT_ROWS, DEFAULT_SEED)) take(parser.push(`${line}\n`));
  take(parser.end());
  return {
    rowsRead: totals.rowsRead,
    counted: totals.total.rows,
    rows: totals.total.rows.toLocaleString('en-US'),
    paid: money(totals.total.paid),
    cost: money(totals.total.cost),
    margin: money(totals.total.margin),
  };
}
