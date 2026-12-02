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

/** One column of a data table. The first column names the row; the rest hold values. */
export interface Column {
  key: string;
  /** The short heading, as it stands over the column. */
  label: string;
  /** The agency's full title for the column, shown in the key beside the table. */
  full?: string;
  /** Figures are right-aligned in tabular numerals; words are left-aligned. */
  kind?: 'figure' | 'words';
}

/** A cell: what it shows, a quieter second line, and the link to its source or its own page. */
export type Cell = string | { text: string; sub?: string; href?: string };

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
}

/** A row of a ruled list of links. */
export interface LinkRow {
  href: string;
  title: string;
  /** One line under the title. Left out where the title says it all. */
  say?: string;
  /** A short figure or date at the right: "264 bills", "7 May 2026". */
  meta?: string;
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
