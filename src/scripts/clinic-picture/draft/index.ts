/**
 * The Word draft of the "Need" part of a health center's application. It runs in the reader's browser: the page hands
 * it the health center's file and a few figures of the site's own, and gets back the bytes of a .docx to download.
 */
import { writeDocx } from './docx';
import { needDraft } from './need';
import { shortName } from './names';
import type { DraftInput } from './types';

/** The year the draft compares with unless the clinic picks another: HRSA's own patient trend starts there. */
export { START_YEAR } from './area';
export type { Center, DraftInput, MapPicture, SiteFigures } from './types';

export const buildNeedDraft = (input: DraftInput): Uint8Array => writeDocx(needDraft(input));
/** The gaps the draft leaves for the clinic, in order, for a preview on the page. */
export const gapsOf = (input: DraftInput): string[] => needDraft(input).blocks.flatMap((b) => (b.kind === 'gap' ? [b.text] : []));
/** A file name every system takes: "need-draft-providence-community-health-centers.docx". */
export const draftFileName = (name: string): string => `need-draft-${shortName(name).name.toLowerCase().normalize('NFD').replace(/[\p{M}'’ʻ]/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^the-|(?:-inc)?-?$/g, '').replace(/^-/, '').slice(0, 60).replace(/-$/, '')}.docx`;
