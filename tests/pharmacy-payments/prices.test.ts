import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import about from '../../src/data/nadac/about.json';
import copy from '../../src/data/nadac/prices.js?raw';
import PRICES from '../../src/data/nadac/prices.js';
import main from '../../src/scripts/pharmacy-payments/main.ts?raw';
import { PRICE_PARTS, listOn, priceAt, readPrices } from '../../src/scripts/pharmacy-payments/engine/prices';
import { isoOf } from '../../src/scripts/pharmacy-payments/engine/sample';
import nadacRows from './fixtures/nadac-rows.csv?raw';

const list = readPrices(PRICES);

describe('Pharmacy Payments: the copy of the public price list', () => {
  it('is the copy its record names', () => {
    expect(createHash('sha256').update(copy).digest('hex')).toBe(about.copy.sha256);
  });
  it('holds what the page says it holds', () => {
    expect([list.days.length, isoOf(list.days[0]!), isoOf(list.days.at(-1)!), list.runs.size]).toEqual([about.lists, about.first, about.last, about.codes]);
    const units: Record<string, number> = { EA: 0, ML: 0, GM: 0 };
    let codes = 0;
    for (const run of list.runs.values()) {
      if (priceAt(run, list.days.length - 1) === null) continue;
      codes++;
      units[run.unit]!++;
    }
    expect({ codes, units }).toEqual(about.newest);
  });
  it('weighs what the page says while it waits for it, to a tenth', () => {
    const said = Number(main.match(/const LIST_KB = (\d+);/)![1]);
    const packed = gzipSync(copy).length / 1000;
    expect(Math.abs(packed - said) / packed).toBeLessThan(0.1);
  });
  it('gives Medicaid’s own price to the last digit', () => {
    const lines = nadacRows.trim().split('\n').slice(1);
    expect(lines).toHaveLength(115);
    for (const line of lines) {
      const cells = line.split(',');
      const [code, price, , unit, asOf] = cells.slice(-5) as [string, string, string, string, string];
      const [month, day, year] = asOf.split('/').map(Number) as [number, number, number];
      const at = listOn(list, Date.UTC(year, month - 1, day) / 86400000);
      const run = list.runs.get(code)!;
      expect(isoOf(list.days[at]!)).toBe(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
      expect([run.unit, priceAt(run, at)! / PRICE_PARTS]).toEqual([unit, Number(price)]);
    }
  });
});
