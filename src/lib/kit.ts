/**
 * The kit's own types and the few helpers its parts share (STANDARD.md).
 * Dollar figures on a kit page are drawn by `usd`, so every one shows cents.
 */
import { formatUsd, type Cents } from './money';

/** The page types. Every template is one of these (the table in STANDARD.md maps each one). */
export const PAGE_TYPES = ['story', 'hub', 'report', 'record', 'directory', 'tool'] as const;
export type PageType = (typeof PAGE_TYPES)[number];

/**
 * The types whose pages sit inside a section, so they carry the side panel with the way back and the
 * sibling pages. Every type but the hub, which is the front page of its section. A page that stands
 * outside every section says so with `alone` on KPage; the check then looks at its siblings.
 */
export const NEEDS_SIDE: readonly PageType[] = ['story', 'report', 'record', 'directory', 'tool'];

/** One part of a page a reader can jump to. The label is HTML, as its part drew it. */
export interface PagePart {
  id: string;
  label: string;
}

/** A page with fewer parts than this is short enough to scroll, and gets no bar of parts. */
export const PARTS_MIN = 4;

/**
 * The parts of a kit page, read off what its slots drew: the list its side panel carries (the group
 * whose links all point into the page), or, when the panel lists none, the headings of the sections
 * KSection drew. A section a page draws for itself is not counted: such a page brings its own way around.
 */
export function pageParts(aside: string, main: string): PagePart[] {
  const listed = /<nav\b[^>]*\sdata-k-parts[\s>=][\s\S]*?<\/nav>/.exec(aside)?.[0];
  const found =
    listed !== undefined
      ? listed.matchAll(/<a\b[^>]*\shref="#([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)
      : main.matchAll(/<section class="k-section"[^>]*\sid="([^"]+)"[^>]*>[\s\S]*?<h2\b[^>]*>([\s\S]*?)<\/h2>/g);
  return Array.from(found, (m) => ({ id: m[1] ?? '', label: (m[2] ?? '').trim() }));
}

/** A link to where something came from: the agency's document or dataset, or the table that lists it. */
export interface Source {
  href: string;
  /** What the link leads to, for example "CMS transmittal 12345". */
  label: string;
  /** The day of the document or of the copy read, as shown: "9 November 2026". */
  date?: string;
}

/** One headline finding: a figure, the sentence it supports, and where it came from. */
export interface Finding {
  /** The figure as shown: "22.8%", "$213.12", "6". */
  figure: string;
  /** One plain sentence. It says what the figure means, not what the page does. */
  say: string;
  source: Source;
  /** True when ClinX added, divided or compared to get the figure. The finding is then labelled so. */
  calculated?: boolean;
}

/** The lead of a page head: one figure drawn large, beside two to four more. Each is a finding, with its source. */
export interface Lead {
  main: Finding;
  rest: readonly Finding[];
}

/** One place where two figures of one source differ. */
export interface Diff {
  /** What is compared: "The payer rows added together beside the table's TOTAL row". */
  title: string;
  /** Whose figures they are, when one list holds several owners'. */
  owner?: string;
  /** The first figure with its label: "Expected", "The rows add up to". */
  a: { label: string; value: string };
  /** The second figure with its label: "As printed", "As filed". */
  b: { label: string; value: string };
  /** The gap between the two. The label is "Difference" unless given. */
  gap: { label?: string; value: string };
  /** The note that goes with the pair, in the dataset's own words. */
  note?: string;
  /** One sentence: whether the source itself says the two figures agree. */
  basis: string;
  /** The rule the pair is checked against, and where it is written down. */
  rule?: { code: string; href: string; where: string };
}

/** One column of a data table. The first column names the row; the rest hold values. */
export interface Column {
  key: string;
  /** The short heading, as it stands over the column. */
  label: string;
  /** The agency's full title for the column, shown in the key beside the table. */
  full?: string;
  /** Figures are right-aligned in tabular numerals; words are left-aligned. */
  kind?: 'figure' | 'words';
  /**
   * The room a column of words needs. By default the name and the columns of words share the width
   * equally. `sentence`: the column carries the row's content in a sentence and takes the room the
   * others leave. `short`: a name, a date or a few words.
   */
  room?: 'short' | 'sentence';
  /**
   * Draws a bar beside each figure of the column, on the server: `max` is the cell's share of the
   * column's largest value, `share` its share of 100. Each cell of the column carries its `value`.
   */
  bar?: 'max' | 'share';
  /**
   * A reader may sort the table by this column once the script runs. Cells sort by `value` when they
   * carry one, else by their text. The server draws one order and the table says which (`sorted`).
   */
  sort?: boolean;
  /** The column holds dates, so its two orders are called earliest first and latest first. */
  dates?: boolean;
}

/** The order a table's rows are drawn in: by which column, and which way. */
export interface Sorted {
  key: string;
  dir: 'ascending' | 'descending';
}

/** What a list item or a table row is filed under, for KFilter's choices: `{ type: 'hub', state: 'RI' }`. */
export type Facets = Readonly<Record<string, string>>;
/** An item filed under more than one choice of the same facet: a line and the group it is part of. */
export function facetValues(...values: readonly string[]): string {
  if (values.some((v) => v === '' || v.includes('|'))) throw new Error(`A facet value is empty or holds a bar: ${values.join(' ')}`);
  return values.join('|');
}

/** The data attributes that carry an item's facets to the filter script. */
export function facetAttributes(facets: Facets | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(facets ?? {})) {
    must(/^[a-z][a-z0-9]*$/.test(key), `A facet's key is lower-case letters and digits, not "${key}"`);
    out[`data-k-f-${key}`] = value;
  }
  return out;
}

/** One choice of a filter: a select of up to two, or the one group of radio buttons. */
export interface FilterChoice {
  /** The facet it narrows by. */
  key: string;
  label: string;
  /** The words of the choice that narrows nothing: "All types". */
  all: string;
  options: readonly { value: string; label: string }[];
}

/**
 * A tag's tone. The words always say what the tag means; the tone only groups tags of one kind, with a
 * small square mark and an edge, so nothing is told by colour alone.
 */
export const TAG_TONES = ['plain', 'accent', 'ok', 'warn'] as const;
export type TagTone = (typeof TAG_TONES)[number];

/** A small label on a thing: "Draft", "Estimated", "Firm", "Open for comment", a bill's status. */
export interface Tag {
  label: string;
  tone?: TagTone;
}

/** One line of a tag legend: the tag, and what it means in a few words. */
export interface TagMeaning extends Tag {
  means: string;
}

/** A link drawn as a button. The first of a row is the main one; the rest are quieter. */
export interface Action {
  href: string;
  label: string;
  /** Left out: the first action of a row is `primary`, the others `ghost`. */
  kind?: 'primary' | 'ghost';
  /** True when the link saves a file. */
  download?: boolean;
}

/** A cell: what it shows, a quieter second line, and the link to its source or its own page. `mono` sets an address, a file name or a code in the fixed-width face. */
export type Cell =
  | string
  | {
      text: string;
      sub?: string;
      href?: string;
      /**
       * With `href`, the link's full name for a screen reader where its text alone does not say where it
       * goes: the text first, then the place ("$2,403,107.19, gross margin, filing PDF page 2").
       */
      label?: string;
      mono?: boolean;
      /** The number behind the text, for a bar and for sorting: cents, a count, a percent. */
      value?: number;
      /** A tag after the text: a link and its status in one cell. */
      tag?: Tag;
      /** True for a cell that only the table with columns shows: another cell of the row says the same. Where the table becomes lines it is left out, and the one cell left stands beside the row's name. */
      columnsOnly?: boolean;
      /** The text with a document's own inline marks (code, bold) as HTML. Set by KDoc only, from text it escaped itself. */
      marked?: string;
    };

/** One event of a dated list (KEvents): the day, what kind of event it is, and the official words. */
export interface Dated {
  /** The day, ISO: "2026-11-09". */
  day: string;
  /** The kind of event, in a word or two: "Hearing", "Comment deadline". */
  kind: string;
  /** True for a kind that frames the others, such as a session's first or last day. It is set in the accent colour. */
  frame?: boolean;
  /** Up to two links beside the kind: the place, then the bill or the notice. */
  links?: readonly { href: string; label: string }[];
  /** The official title of the bill or the document, word for word as the source has it, one quieter line. Never ClinX's own wording: the checks read it as the source's. */
  title?: string;
  /** The official words: the step as recorded, the hearing's name. */
  say: string;
  /** True when `say` is in ClinX's words, not the source's. It is then not drawn as a quotation. */
  ours?: boolean;
  /** Short details in the source's words: the time, the committee, the room. */
  more?: readonly string[];
  /** The official page of the event. Every event has one. */
  official: { href: string; label: string };
}

/**
 * One document of a list of documents (KEntries): a rule, a notice, a filing. Its number, its official
 * title, a sentence of ours, a few facts, and where to read it.
 */
export interface Entry {
  /** The id of the entry on the page, for a link to it: "fr-2026-15633". */
  id: string;
  /** The document's own number or citation, the heading of the entry: "91 FR 48883". */
  cite: string;
  /** What tells its links from those of another entry with the same number, for a screen reader: "of the 119th Congress". */
  of?: string;
  /** The official title, word for word as the source has it. Never ClinX's own wording: the checks read it as the source's. */
  title: string;
  /** Up to three tags: the document's role, its type, a status. A page with more than one tag says what each means (KTagKey). */
  tags?: readonly Tag[];
  /** One sentence in ClinX's words on what the document does. */
  ours?: string;
  /** One to six short facts: the agency, the dates, the docket. */
  facts: readonly { label: string; value: string }[];
  /** Other days the document sets, under a label: "Other days it sets". */
  days?: { label: string; rows: readonly { day: string; what: string }[] };
  /** A passage of the document a reader can open, in the source's words. `meta` is a short count beside the summary: "3 times". */
  passage?: { summary: string; text: string; meta?: string; open?: boolean };
  /** One to three links, the official page first. */
  links: readonly { href: string; label: string }[];
  /** What the entry is filed under, for a filter's choices. */
  facets?: Facets;
}

/** One download: a named, dated file. */
export interface Download {
  href: string;
  /** The file's name as it is saved: "rate.csv". */
  file: string;
  /** What the file holds, in a few words. */
  holds: string;
  /** The day the file's contents are from, as shown: "9 November 2026". */
  date: string;
  /** Its size or row count, as shown: "8 rows", "1.2 MB". */
  size?: string;
  /** The SHA-256 of the file as the site serves it, 64 hex characters, so a reader can confirm a copy. */
  sha256?: string;
  /** An address for the file's row, for a link from another page: "bills" makes `#bills`. */
  id?: string;
}

/** A group of downloads under its own heading: the files of one part of the site, or of one year. */
export interface DownloadGroup {
  title: string;
  /** An address for the group's heading, for a link from another page. Without one the part numbers it. */
  id?: string;
  /** The page of this site that tells more of the group's files, by its path; the heading links to it. */
  href?: string;
  /** One sentence on what the group's files have in common. */
  note?: string;
  files: readonly Download[];
}

/** A row of a ruled list of links. */
export interface LinkRow {
  href: string;
  /** An address of the row's own, where an older link names what the row now leads to. */
  id?: string;
  title: string;
  /** One line under the title. Left out where the title says it all. */
  say?: string;
  /** True where `say` is not the page's own words: a source's, such as a legislature's words for a step, or the names of files. The checks read it as a quotation. */
  quoted?: boolean;
  /** A short figure or date at the right: "264 bills", "7 May 2026". */
  meta?: string;
  /** A tag at the right, before the figure or date: a status, "Draft", "Estimated". */
  tag?: Tag;
  /** What the row is filed under, for a filter's choices. */
  facets?: Facets;
}

/** A picture: a portrait, a logo, a photograph. Its place on the page is held before it loads. */
export interface Picture {
  /** The fallback file (JPEG or PNG). */
  src: string;
  /** The same picture at other widths: "/a-480.jpg 480w, /a-960.jpg 960w". */
  srcset?: string;
  /** The WebP copies, in the same form as `srcset`. */
  webp?: string;
  /** What the picture shows, for a reader who cannot see it. Required; never the file name. */
  alt: string;
  /** The stored width and height of `src`, in px. */
  width: number;
  height: number;
}

/** Whole cents as dollars with cents: 21312 -> "$213.12". */
export const usd = (cents: Cents): string => formatUsd(cents);

/** A count with thousands separators: 232731 -> "232,731". */
export const count = (n: number): string => Math.round(n).toLocaleString('en-US');

/** A share as a percentage: 0.2283 -> "22.8%". */
export const percent = (ratio: number, decimals = 1): string => `${(ratio * 100).toFixed(decimals)}%`;

/** Stops the build when a page breaks a rule a part can see for itself. */
export function must(ok: boolean, message: string): void {
  if (!ok) throw new Error(`Kit: ${message}`);
}
