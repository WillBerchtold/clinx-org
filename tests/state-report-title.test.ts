import { describe, expect, it } from 'vitest';
import { stateReportTitle } from '../src/lib/state-report-title';

/** The one title every state's 340B report page in the Scorecard is given. */
describe('the 340B report title', () => {
  it('is "<State> 340B report"', () => {
    expect(stateReportTitle('Minnesota')).toBe('Minnesota 340B report');
    expect(stateReportTitle('Rhode Island')).toBe('Rhode Island 340B report');
  });
});
