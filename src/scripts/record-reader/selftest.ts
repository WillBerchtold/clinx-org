// The tool's test of itself. Before it reads a person's file, the worker reads the invented record, and
// the page holds what comes back to the answer below. A copy of the tool that has been changed or damaged
// gives another answer, and the page stops before it reads anything.
import type { ReadRecord } from './engine/record';

/** One line for a record: what was counted in it and what was found. */
export function answerOf({ header, counts, sections, notices }: ReadRecord): string {
  const marks = (kind: 'not' | 'state' | 'flag'): number => sections.reduce((n, one) => n + one.marks[kind], 0);
  return [
    `patient ${header.patients[0]?.name ?? ''}`,
    `sections ${counts.sections}`,
    `tables ${counts.tables}`,
    `rows ${counts.rows}`,
    `items ${counts.items}`,
    `entries ${counts.entries}`,
    `not ${marks('not')}`,
    `states ${marks('state')}`,
    `flags ${marks('flag')}`,
    `silent ${sections.filter((one) => one.blank && one.entries > 0).length}`,
    `notices ${notices.length}`,
  ].join(', ');
}

/** What the invented record must give. A test holds this line to what the engine really finds. */
export const TEST_ANSWER = 'patient María Ejemplo-Sample, sections 8, tables 4, rows 8, items 7, entries 7, not 1, states 2, flags 0, silent 1, notices 3';
