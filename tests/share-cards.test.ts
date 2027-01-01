import { describe, expect, it, vi } from 'vitest';
import list from '../scripts/brand/share-cards.json';
import drawn from '../scripts/brand/share-drawn.json';
import { national, panels, proof } from '../scripts/brand/share-proof.mjs';
import { COUNTS } from '../src/lib/ai-front';
import { LABELS } from '../src/lib/ai-labels';
import { COURT_PAPERS, SOURCES } from '../src/lib/ai-who-pays';
import { millions, nationalPatients } from '../src/lib/hc-national';
import { SHARE_CARDS, shareCard, shareCardFor } from '../src/lib/share-cards';
import { HAPPENINGS } from '../src/lib/patient-happened';
import { STATE_SHAPES } from '../src/lib/state-shapes';
import { STATE_REGISTRY } from '../src/lib/states';
import { ROLES } from '../src/lib/your-role';
import { MAPS } from '../src/lib/your-role-map';
import homePage from '../src/pages/index.astro?raw';

// The cards are held to the maps and the choices of every job.
vi.setConfig({ testTimeout: 120_000 });

// The pictures are read as they are kept in the repository, as base64 text, and turned back into bytes.
const pictures = import.meta.glob('../public/brand/**/*.png', { query: '?inline', import: 'default', eager: true }) as Record<string, string>;
const bytesOf = (path: string): Uint8Array => {
  const url = pictures[`../public${path}`];
  if (url === undefined) throw new Error(`No picture at ${path}`);
  const binary = atob(url.slice(url.indexOf(',') + 1));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};
const word = (b: Uint8Array, at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

describe('share cards', () => {
  it('has one picture for each card, 1200 by 630, a PNG, and small', () => {
    expect(SHARE_CARDS.length).toBe(list.cards.length);
    expect(new Set(SHARE_CARDS.map((c) => c.id)).size).toBe(SHARE_CARDS.length);
    for (const card of SHARE_CARDS) {
      const bytes = bytesOf(card.path);
      expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect([word(bytes, 16), word(bytes, 20)]).toEqual([1200, 630]);
      expect([card.width, card.height]).toEqual([1200, 630]);
      // The home card's map weighs about 195 KB when it is drawn where ImageMagick is missing (the daily bills refresh).
      expect(bytes.length).toBeLessThan((card.id === 'home' ? 240 : 120) * 1024);
      expect(card.alt.length).toBeGreaterThan(10);
    }
  });

  it('keeps the old single picture out of the site', () => {
    expect(Object.keys(pictures)).not.toContain('../public/brand/share-card.png');
  });

  it('gives every page the card of its section, and the home card to pages outside every section', () => {
    expect(shareCardFor('/').id).toBe('home');
    expect(shareCardFor('/scorecard/').id).toBe('scorecard');
    expect(shareCardFor('/scorecard/ri/').id).toBe('scorecard');
    expect(shareCardFor('/laws/ri/').id).toBe('laws');
    expect(shareCardFor('/bills/congress/').id).toBe('bills');
    expect(shareCardFor('/calendar/ri/').id).toBe('calendar');
    expect(shareCardFor('/notices/').id).toBe('notices');
    expect(shareCardFor('/rebate-pilot/').id).toBe('notices');
    expect(shareCardFor('/health-centers/').id).toBe('health-centers');
    expect(shareCardFor('/health-centers/records/010030/2024/').id).toBe('health-centers');
    expect(shareCardFor('/health-centers/shortage-areas/ri/').id).toBe('health-centers');
    expect(shareCardFor('/your-role/nurse/oh/').id).toBe('your-role');
    expect(shareCardFor('/patients/what-happened/claim-denied/').id).toBe('what-happened');
    expect(shareCardFor('/patients/insurer-says-no/').id).toBe('home');
    expect(shareCardFor('/ai/').id).toBe('ai');
    expect(shareCardFor('/ai/policy/').id).toBe('ai');
    expect(shareCardFor('/ai/labels/abridge/').id).toBe('ai');
    expect(shareCardFor('/ai/note-taking/texas/').id).toBe('ai');
    expect(shareCardFor('/ai/who-pays/').id).toBe('ai-who-pays');
    expect(shareCardFor('/tools/file-check/').id).toBe('tools');
    expect(shareCardFor('/data/').id).toBe('data');
    expect(shareCardFor('/methods/').id).toBe('methods');
    expect(shareCardFor('/about/').id).toBe('about');
    expect(shareCardFor('/writing/check-a-page/').id).toBe('writing');
    expect(shareCardFor('/sponsors/').id).toBe('support');
    expect(shareCardFor('/contact/').id).toBe('home');
    expect(shareCardFor('/privacy/').id).toBe('home');
    expect(shareCardFor('/404.html').id).toBe('home');
    expect(() => shareCard('nowhere')).toThrow();
  });

  it('was drawn from the figures the data holds now', () => {
    // If this fails, a figure moved. Draw the cards again: node scripts/brand/make-share-cards.mjs <playwright-core>.
    expect(drawn.cards).toEqual(panels());
    for (const card of list.cards) expect(drawn.cards).toHaveProperty(card.id);
  });

  it('draws the map and the choices their pages open on', () => {
    const first = MAPS[ROLES[0]!.slug]!;
    expect([drawn.shades.q, drawn.shades.key]).toEqual([first.q, first.key]);
    for (const [code, tone] of Object.entries(drawn.shades.at)) expect([code, tone]).toEqual([code, first.at(code).tone]);
    expect(Object.keys(drawn.shades.at).length).toBe(Object.keys(STATE_SHAPES).length);
    expect(drawn.cards['what-happened'].items).toEqual(HAPPENINGS.map((h) => h.say));
  });

  it('says on the home card what the top of the home page says', () => {
    const page = nationalPatients().at(-1)!;
    const card = national();
    expect([card.year, card.centers, card.patients]).toEqual([page.year, page.centers, page.patients]);
    const line = `${page.centers.toLocaleString('en-US')} health centers saw ${millions(page.patients)} million patients in ${page.year}. Find yours.`;
    expect(drawn.cards.home.line.replaceAll('\u00a0', ' ')).toBe(line);
    expect(homePage).toContain(`<h1 data-k-answer>${list.cards.find((c) => c.id === 'home')!.title}</h1>`);
  });

  it('counts the AI in Healthcare figures as the pages do', () => {
    const p = proof();
    expect(p.aiLabels).toBe(LABELS.length);
    expect([p.aiLaws, p.aiLawStates]).toEqual([COUNTS.laws, COUNTS.states]);
    expect(p.aiCourtDocuments).toBe(COURT_PAPERS);
    expect(p.aiWhoPaysDocuments).toBe(Object.keys(SOURCES).length);
  });

  it('keeps the reporting-law states in step with the scorecard', () => {
    expect([...list.bright].sort()).toEqual(Object.keys(STATE_REGISTRY).sort());
  });

  it('puts no count in a card, since a count goes out of date', () => {
    for (const card of list.cards) expect(`${card.title} ${card.line}`).not.toMatch(/\b\d{2,}\b/);
  });
});
