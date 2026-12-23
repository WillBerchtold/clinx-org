// Invented records for the tests, made from small parts. No person in them exists.
import type { Mark, Piece } from '../../src/scripts/record-reader/engine/narrative';
import { readRecord, type ReadRecord, type Section } from '../../src/scripts/record-reader/engine/record';

export const T = '2.16.840.1.113883.10.20.22';
export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

export interface Parts {
  given?: string;
  family?: string;
  born?: string;
  head?: string;
  before?: string;
  root?: string;
}
export function record(sections: string, { given = 'Ana', family = 'Invented', born = '19700101', head = '', before = '', root = 'xmlns="urn:hl7-org:v3" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' }: Parts = {}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>${before}
<ClinicalDocument ${root}><title>Invented note</title><effectiveTime value="20260914"/>
<recordTarget><patientRole><id root="1.2.3" extension="X-1"/><patient><name><given>${given}</given><family>${family}</family></name><administrativeGenderCode code="F"/><birthTime value="${born}"/></patient></patientRole></recordTarget>${head}
<component><structuredBody>${sections}</structuredBody></component></ClinicalDocument>`;
}
export const section = (title: string, text: string | null, entries = '', attrs = ''): string => `<component><section${attrs}><title>${title}</title>${text === null ? '' : `<text>${text}</text>`}${entries}</section></component>`;
/** An observation that points to a line of the text. */
export const observation = (to: string | null, value: string, attrs = '', status = 'completed', inside = ''): string =>
  `<entry><observation classCode="OBS" moodCode="EVN"${attrs}><code code="ASSERTION"/>${to ? `<text><reference value="#${to}"/></text>` : ''}<statusCode code="${status}"/><value xsi:type="CD" code="1" displayName="${value}"/>${inside}</observation></entry>`;

export const read = (sections: string, parts?: Parts): ReadRecord => readRecord(record(sections, parts)).record;
export const only = (sections: string, parts?: Parts): Section => read(sections, parts).sections[0]!;

/** Every word of a piece, as a reader would see it. */
export const wordsOf = (piece: Piece | null): string => (piece ? piece.k.map((kid) => (typeof kid === 'string' ? kid : wordsOf(kid))).join('') : '');
export const flat = (words: string): string => words.replace(/\s+/g, ' ').trim();
export function* pieces(piece: Piece | null): Generator<Piece> {
  if (!piece) return;
  yield piece;
  for (const kid of piece.k) if (typeof kid !== 'string') yield* pieces(kid);
}
export const kinds = (piece: Piece | null, kind: Piece['t']): Piece[] => [...pieces(piece)].filter((one) => one.t === kind);
export const marksOf = (one: Section): Mark[] => [...[...pieces(one.text)].flatMap((piece) => piece.marks ?? []), ...one.loose];
export const notices = (one: ReadRecord): string => one.notices.map((notice) => `${notice.level}: ${notice.words}`).join('\n');
