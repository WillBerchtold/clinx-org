import { expect, it } from 'vitest';
import { passesOwnTest } from '../../src/scripts/fax-desk/engine/selftest';
import { lib } from './lib';

it('the tool passes the test it gives itself each time the page opens', async () => {
  expect(await passesOwnTest(lib)).toBe(true);
});
