/** The script files a health center's page asks for, as the build writes them. */
import { describe, expect, it } from 'vitest';
import { GET } from '../../src/pages/health-centers/picture/[file].js';

const read = async (file: string): Promise<string> => (await GET({ props: { file } } as never)).text();
describe.each(['010580', '020490', '08E00468'])('the files of %s', (key) => {
  it('has the share of the core only as a step, never the sums behind it', async () => {
    const draft = await read(`${key}.draft`), live = await read(`${key}.live`);
    expect(draft).toMatch(/"core":\{"share_asked":75,"zips":\[[^\]]*\],"holds":(75|80|90)\}/);
    for (const text of [draft, live]) expect(text).not.toMatch(/patients_in_core|patients_in_printed_rows|"patients_total"|"total_patients"/);
  }, 120_000); // The first one reads all the data.
});
