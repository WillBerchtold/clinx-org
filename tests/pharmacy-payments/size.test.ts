// A large file: 200,000 claims. The comparison runs in the person's browser, so it has to take seconds and not minutes.
import { cpuUsage } from 'node:process';
import { describe, expect, it } from 'vitest';
import PRICES from '../../src/data/nadac/prices.js';
import { readCsv } from '../../src/scripts/file-check/engine/read-csv.js';
import { compare } from '../../src/scripts/pharmacy-payments/engine/compare';
import { readPrices } from '../../src/scripts/pharmacy-payments/engine/prices';
import { sampleCsv } from '../../src/scripts/pharmacy-payments/engine/sample';
import { sheetOf, type Grid } from '../../src/scripts/pharmacy-payments/engine/table';

const spent = (started: ReturnType<typeof cpuUsage>): number => {
  const use = cpuUsage(started);
  return Math.round((use.user + use.system) / 1000);
};

describe('Pharmacy Payments: a large file', () => {
  it('reads and compares 200,000 claims in a few seconds', () => {
    let at = cpuUsage();
    const list = readPrices(PRICES);
    const listed = spent(at);
    const bytes = new TextEncoder().encode(sampleCsv(list, 200_000));
    at = cpuUsage();
    const sheet = sheetOf((readCsv(bytes) as Grid[])[0]!);
    const read = spent(at);
    at = cpuUsage();
    const result = compare(sheet, sheet.guess, { fee: 'in', packages: false }, list);
    const compared = spent(at);
    console.log(`Pharmacy Payments, ${sheet.rows.toLocaleString('en-US')} rows (${(bytes.length / 1e6).toFixed(1)} MB): price list ${listed} ms, file ${read} ms, comparison ${compared} ms of processor time`);
    expect(sheet.rows).toBeGreaterThan(200_000);
    expect(Object.values(result.rows).reduce((sum, one) => sum + one.rows, 0)).toBe(sheet.rows);
    expect(read + compared).toBeLessThan(12_000);
  }, 60_000);
});
