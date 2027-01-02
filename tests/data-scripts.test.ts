import { describe, expect, it } from 'vitest';
import { isDraftData, isStateRulesData } from '../scripts/data-scripts.mjs';
import { GET, getStaticPaths } from '../src/pages/data/patients/state-rules/[st].js';

const path = '/data/patients/state-rules/mn.js';
const file = (value: unknown): string => `export default ${JSON.stringify(value)};\n`;
const law = (href: string) => ({ v: 1, sets: { P1: { laws: [{ cite: 'A law', href }] } } });

describe('a script file that is data', () => {
  it('lets a state’s rules link each law', () => {
    expect(isStateRulesData(path, file(law('https://example.gov/law')))).toBe(true);
    expect(isStateRulesData(path, file(law('')))).toBe(true);
  });
  it('refuses code, in any place', () => {
    const js = file(law('https://example.gov/law'));
    for (const bad of [`${js}fetch("https://example.gov");\n`, `import "https://example.gov/x.js";\n${js}`, 'export default {"a": fetch("https://example.gov")};\n', 'export default (() => ({}))();\n', js.replace('"v":1', '"v":1+1'), js.trimEnd()]) expect(isStateRulesData(path, bad), bad).toBe(false);
  });
  it('refuses an address that is not the https link of a law', () => {
    expect(isStateRulesData(path, file(law('http://example.gov/law')))).toBe(false);
    expect(isStateRulesData(path, file(law('see https://example.gov/law')))).toBe(false);
    for (const value of [{ href: 'https://example.gov' }, { laws: [{ cite: 'https://example.gov' }] }, { laws: ['https://example.gov'] }, { told: [{ form: 'https://example.gov' }] }, { told: [{ say: 'Go to https://example.gov' }] }, { 'https://example.gov': 1 }]) expect(isStateRulesData(path, file(value)), JSON.stringify(value)).toBe(false);
  });
  it('refuses the same file at any other path', () => {
    for (const name of ['/data/patients/state-rules/mnx.js', '/data/patients/state-rules/mn.js.js', '/data/patients/mn.js', '/_astro/mn.js', '/data/patients/state-rules/MN.js']) expect(isStateRulesData(name, file(law('https://example.gov/law'))), name).toBe(false);
  });
  it('keeps the Word draft’s own rule', () => {
    expect(isDraftData('/health-centers/picture/h80.draft.js', file({ a: 'https://example.gov' }))).toBe(true);
    expect(isDraftData('/health-centers/picture/h80.js', file({ a: 1 }))).toBe(false);
    expect(isDraftData('/health-centers/picture/h80.draft.js', `${file({ a: 1 })}alert(1);\n`)).toBe(false);
  });
  it('passes every state’s file as it is built', async () => {
    const paths = getStaticPaths();
    expect(paths).toHaveLength(51);
    for (const { params } of paths) expect(isStateRulesData(`/data/patients/state-rules/${params.st}.js`, await (await GET({ params } as never)).text()), params.st).toBe(true);
  });
});
