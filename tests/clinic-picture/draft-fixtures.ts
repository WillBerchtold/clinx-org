/** A made-up health center for the tests of the Word draft, and a reader that takes a finished .docx apart again. */
import { readZip, text } from '../../src/scripts/cleaner-copy/engine/zip.js';
import { shareOf } from '../../src/scripts/clinic-picture/draft/area';
import { holdsOf } from '../../src/scripts/clinic-picture/draft/words';
import { PARTS, type AreaChange, type Care, type Center, type CenterZip, type Count, type Estimate, type FigureId, type People, type ShareId, type SiteFigures } from '../../src/scripts/clinic-picture/draft/types';

type Figures = Partial<Record<FigureId, Estimate>>;
/** The people of one ZIP area. The shares are worked out from the figures, as the picture files have them. */
export function people(figures: Figures = {}, more: Partial<People> = {}): People {
  const all: Record<FigureId, Estimate> = {
    total: [10000, 400], income_known: [9800, 400], below_100: [1470, 150], below_200: [3430, 250], insurance_known: [9900, 400], uninsured: [990, 120],
    aged_5_up: [9400, 380], other_language: [1880, 200], english_less_than_very_well: [940, 120], ...figures,
  };
  return { ...all, shares: Object.fromEntries((Object.keys(PARTS) as ShareId[]).map((id) => [id, shareOf(all[id], all[PARTS[id]])])), ...more };
}
const place = (shares: People['shares'], total: number): Pick<People, 'shares' | 'total'> => ({ total: [total, null], shares });
export const STATE = place({ below_100: [13.2, 0.2], below_200: [29, 0.3], uninsured: [6.5, 0.2], other_language: [7.6, 0.2], english_less_than_very_well: [2.6, 0.1] }, 11800000);
export const COUNTRY = place({ below_100: [12.5, 0.1], below_200: [28.2, 0.1], uninsured: [8.4, 0.1], other_language: [22.3, 0.1], english_less_than_very_well: [8.6, null] }, 334922499);

export const YEARS = [2021, 2022, 2023, 2024, 2025];
/** A ZIP code with its counts for 2021 to 2025; two counts stand for 2022 and 2025, with the years between them at the first. */
export const zip = (z: string, patients: readonly Count[], more: Partial<CenterZip> = {}): CenterZip => {
  const [a, b] = patients;
  return { zip: z, patients: patients.length === 2 ? [a!, a!, a!, a!, b!] : patients, others: [], zcta: z, place: 'Milltown', county: 'Alder County', county_state: 'OH', ...more };
};
const source = (id: string, title: string): Center['sources'][number] => ({ id, title, by: 'A bureau', year: '2025', url: `https://example.org/${id}`, copied: '2026-11-16' });
export const coreOf = (zips: readonly string[], inCore = 76, printed = 100): Center['core'] => ({ share_asked: 75, zips, holds: holdsOf(inCore / printed) });

export function center(more: Partial<Center> = {}): Center {
  return {
    key: '999990',
    made: '2026-12-23',
    name: 'MILLTOWN CMTY HLTH CTR, INC.',
    city: 'MILLTOWN',
    state: 'OH',
    setting: 'Urban',
    years: YEARS,
    report_years: YEARS,
    zips: [
      zip('45001', [880, 900, 950, 980, 1000], { others: [{ center: 0, patients: [40, 50, 60, 70, 80] }, { center: 1, patients: ['withheld', 'withheld', 'withheld', 'withheld', 'withheld'] }] }),
      zip('45002', [820, 800, 760, 720, 700], { others: [{ center: 0, patients: [40, 50, 60, 70, 80] }] }),
      zip('45003', [510, 500, 505, 500, 500], { place: 'Fairview', others: [{ center: 0, patients: [40, 50, 60, 70, 80] }] }),
      zip('45004', [95, 90, 80, 70, 60]),
      zip('45005', ['withheld', 'withheld', 'withheld', 'withheld', 'withheld']),
    ],
    centers: [
      { key: '1', name: 'RIVER HEALTH SERVICES, INC.', city: 'Dayton', state: 'OH' },
      { key: '2', name: 'HILL NBHD HLTH CTR', city: 'COVINGTON', state: 'KY' },
    ],
    core: coreOf(['45001', '45002', '45003'], 2200, 2260),
    people: {
      '45001': people({ total: [20000, 700], income_known: [19000, 700], below_100: [4750, 400], below_200: [9500, 600], uninsured: [1500, 200] }),
      '45002': people({ total: [12000, 500], income_known: [11500, 500], below_100: [1380, 200], below_200: [3450, 300] }),
      '45003': people({ below_100: [1760, 250] }),
      '45004': people({ below_100: [500, 100], below_200: [1500, 200], uninsured: [300, 60] }),
      '45005': people({ below_100: [300, 80], below_200: [900, 150], uninsured: [200, 50] }),
    },
    people_core: { languages: [{ name: 'Spanish', people: [6000, 500], english_less_than_very_well: [2500, 300] }] },
    people_places: { state: STATE, country: COUNTRY },
    sources: [source('notice', 'Notice of Funding Opportunity HRSA-27-006, Service Area Competition, fiscal year 2027'), source('uds', 'Reports'), source('sites', 'Site list'), source('acs', 'Survey tables'), source('rel', 'Relationship files'), source('zcta', 'Boundary file')],
    ...more,
  };
}

const change = (name: string, what: AreaChange['what'], care: Care, more: Partial<AreaChange> = {}): AreaChange => ({ name, who: '', care, what, day: '2026-07-01', counties: ['Alder County, OH'], ...more });
export const SITE: SiteFigures = {
  insurance: { year: 2025, copied: '2026-11-16', url: 'https://example.org/insurance', uninsured: { own: '10.5%', state: '9%', country: '17.2%' }, medicaid: { own: '62.0%', state: '50%', country: '47.5%' } },
  alike: {
    year: 2025, copied: '2026-11-16', url: 'https://example.org/peers', peers: 58,
    rows: [
      { id: 'poverty', label: 'income at or below the federal poverty guideline', where: 'Table 4, line 1, over line 6', own: '60.1%', low: '55.0%', high: '70.2%' },
      { id: 'bloodpressure', label: 'high blood pressure', where: 'Table 6A, line 11, column b', own: '26.2%', low: '11.8%', high: '17.3%' },
      { id: 'diabetes', label: 'diabetes', where: 'Table 6A, line 9, column b', own: '5.9%', low: '6.9%', high: '10.7%' },
    ],
  },
  own: { year: 2025, english: '24.2%', special: [{ id: 'homeless', served: 137 }, { id: 'housing' }], screening: { colorectal: '53.2%', breast: '66.7%', cervical: '70.3%' }, medicaidAdults: 1234, incomeUnknown: '12.0%' },
  workRule: { text: 'The rule stands so.', by: 'Public Law 119-21; A state agency', more: 'The state asked for more time.', urls: ['https://example.org/rule'] },
  gone: {},
  areas: {
    copied: '2026-12-17', urls: { OH: 'https://example.org/areas' },
    changes: [change('Milltown', 'withdrawn', 'primary care', { who: 'low-income residents of' }), change('Alder County', 'designated', 'dental health'), change('Alder', 'proposed', 'dental health', { day: '2026-09-22' }), change('North Milltown', 'withdrawn', 'mental health'), change('Oakville', 'designated', 'primary care')],
  },
};

/** The smallest picture a PNG can be, one white dot, with a size of its own written into its head. */
export function png(w: number, h: number): Uint8Array {
  const b = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGP4DwABAQEAG7buVgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

/** Stops at the first tag that is not closed, or closed twice. */
export function wellFormed(xml: string): void {
  const open: string[] = [];
  const body = xml.replace(/^<\?xml[^>]*\?>\s*/, '');
  if (/&(?!(?:amp|lt|gt|quot);)/.test(body)) throw new Error('A bare &');
  for (const [, close, name, , self] of body.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g)) {
    if (close) { const last = open.pop(); if (last !== name) throw new Error(`</${name}> closes <${last}>`); }
    else if (!self) open.push(name!);
  }
  if (open.length) throw new Error(`Not closed: ${open.join(' ')}`);
  if (/[<>]/.test(body.replace(/<\/?[\w:]+(?:\s+[\w:]+="[^"<]*")*\s*\/?>/g, ''))) throw new Error('A stray < or >');
}

const plain = (xml: string): string => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]!).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export interface Read {
  parts: Record<string, string>;
  /** Every paragraph of the body in order, with its style; those inside a table are left to `tables`. */
  paragraphs: { style: string; text: string; notes: number[] }[];
  tables: string[][][];
  notes: string[];
  /** The body, the tables and the footnotes as one text. */
  all: string;
}
export async function readDocx(bytes: Uint8Array): Promise<Read> {
  const parts: Record<string, string> = {};
  for (const p of readZip(bytes)) parts[p.name] = p.name.endsWith('.png') ? '' : await text(p);
  const doc = parts['word/document.xml']!;
  const paragraphsOf = (xml: string): Read['paragraphs'] =>
    [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, p]) => ({ style: /<w:pStyle w:val="(\w+)"/.exec(p!)?.[1] ?? '', text: plain(p!), notes: [...p!.matchAll(/<w:footnoteReference w:id="(\d+)"/g)].map((m) => Number(m[1])) }));
  const tables = [...doc.matchAll(/<w:tbl>(.*?)<\/w:tbl>/gs)].map(([, t]) => [...t!.matchAll(/<w:tr>(.*?)<\/w:tr>/gs)].map(([, r]) => [...r!.matchAll(/<w:tc>(.*?)<\/w:tc>/gs)].map(([, c]) => plain(c!))));
  const notes = [...parts['word/footnotes.xml']!.matchAll(/<w:footnote w:id="\d+">(.*?)<\/w:footnote>/gs)].map(([, n]) => plain(n!).trim());
  const paragraphs = paragraphsOf(doc.replace(/<w:tbl>.*?<\/w:tbl>/gs, ''));
  return { parts, paragraphs, tables, notes, all: [...paragraphs.map((p) => p.text), ...tables.flat(2), ...notes].join('\n') };
}
