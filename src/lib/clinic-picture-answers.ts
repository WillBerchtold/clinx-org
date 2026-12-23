/**
 * What an AI assistant is told about a health center's picture: one file for all of them,
 * /data/health-centers/pictures.json, read by the server for assistants (worker/mcp).
 *
 * The sentences are the page's own (clinic-picture.ts), put together when the site is built, so an answer and the
 * page cannot disagree. The rules of the page hold here too: only counts that HRSA prints, the share of patients only
 * in the page's words, no total beside the ZIP codes, and nothing added up across health centers.
 */
import { coreChangeOf, findZips, firstFrom, pictureDoc, pictureFacts, pictureKeys, pictureSource, plainName, placeOfZip, sayWhere } from './clinic-picture';
import { NO_PICTURE, pictureRow, withoutPicture } from './clinic-picture-cut';
import { NOW, PICTURE_PATH, PICTURE_YEARS, changeFigure, opening, othersLine } from './clinic-picture-shared';
import { plainTown } from '../scripts/clinic-picture/draft/names';
import { recordsIndex } from './hc-assistant';
import { formatDay } from './hc-records';

export const PICTURE_ANSWERS = '/data/health-centers/pictures.json';
/** How many of the ZIP codes that hold most patients are given with their counts. */
export const FIRST_ZIPS = 3;

export interface PictureAnswer {
  key: string;
  grant_number: string;
  name: string;
  city: string;
  state: string;
  /** How many ZIP codes hold the share of patients that `say` names, and the first of them with their towns and counts. */
  zip_codes: number;
  first: (readonly [zip: string, town: string, patients: number])[];
  /** Other health centers that reported patients from at least one of those ZIP codes. */
  others: number;
  /** The page's own sentences: where the patients live, the other health centers, the change. */
  say: [where: string, others: string, change: string];
}

const grants = (): Map<string, string> => new Map(recordsIndex().health_centers.map((c) => [c.key, c.grant_number]));

/** The change where one ZIP code holds the share: the page's "1 of 1 had more" reads oddly aloud. */
const oneChanged = (c: { up: number; down: number }, from: number): string => `That ZIP code had ${c.up ? 'more' : c.down ? 'fewer' : 'the same number of'} patients ${c.up || c.down ? 'than' : 'as'} in ${from}.`;

export function pictureAnswer(key: string, grant: string): PictureAnswer {
  const doc = pictureDoc(key), row = pictureRow(key);
  const c = coreChangeOf(doc, firstFrom(doc));
  const facts = pictureFacts(doc), fact = (id: string) => facts.find((f) => f.id === id)!;
  const others = Number(fact('others').figure), one = doc.core.length === 1;
  const zips = new Map(doc.zips.map((z) => [z.zip, z]));
  return {
    key,
    grant_number: grant,
    name: plainName(row.name),
    city: plainTown(row.city),
    state: row.state,
    zip_codes: doc.core.length,
    first: doc.core.slice(0, FIRST_ZIPS).map((zip) => {
      const z = zips.get(zip)!, patients = z.patients[NOW];
      // The core holds printed counts only (coreOf); a mark for a withheld count here would be a mistake in the build.
      if (typeof patients !== 'number') throw new Error(`${key}: ${zip} is in the core without a printed count`);
      return [zip, placeOfZip(z, doc.state), patients] as const;
    }),
    others,
    say: [
      sayWhere(doc),
      others === 0 ? `No other health center reported patients from ${one ? 'that ZIP code' : 'any of them'} in ${PICTURE_YEARS[NOW]}.` : `${others} ${othersLine(others, doc.core.length, PICTURE_YEARS[NOW]!)}.`,
      changeFigure(c) === '0' ? `No ${fact('change').text}.` : one ? oneChanged(c, PICTURE_YEARS[firstFrom(doc)]!) : `Of those ZIP codes, ${fact('change').figure} ${fact('change').text}.`,
    ],
  };
}

/** The whole file: the health centers that have a picture, those that have none and why, and who reported patients from which ZIP code. */
export function pictureAnswers() {
  const grant = grants();
  const uds = pictureSource().sources.find((s) => s.id === 'uds')!;
  return {
    year: PICTURE_YEARS[NOW]!,
    page: PICTURE_PATH,
    source: `Reports to HRSA (Uniform Data System), Patients by ZIP Code Table, ${PICTURE_YEARS[NOW]!}, copied ${formatDay(uds.copied)}.`,
    centers: pictureKeys().map((key) => pictureAnswer(key, grant.get(key) ?? '')),
    without: withoutPicture().map(({ key, why }) => {
      const row = pictureRow(key);
      return { key, grant_number: grant.get(key) ?? '', name: plainName(row.name), city: plainTown(row.city), state: row.state, last_year: row.lastYear, page: row.path, why: opening(NO_PICTURE[why]) };
    }),
    // For each ZIP code the places in `centers` of those that reported patients from it that year, in the order of the
    // page's own box, with a space between them: a third of the time to read that a list of numbers takes.
    zip_codes: Object.fromEntries(Object.entries(findZips()).map(([zip, at]) => [zip, at.join(' ')])),
  };
}
