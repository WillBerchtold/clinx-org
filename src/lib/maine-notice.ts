/**
 * The notice the State of Maine asks for wherever its statutes are printed again. Every saved copy of a
 * Maine statute carries it, word for word. It stands once on each page that prints a passage of them, and
 * in the Terms of use for the data files. Nothing here is typed per page: a page hands over its passages.
 */
export const MAINE_NOTICE_LABEL = 'Maine’s notice on its statutes';
export const MAINE_NOTICE = 'All copyrights and other rights to statutory text are reserved by the State of Maine. The text included in this publication reflects changes made through the Second Regular Session of the 132nd Maine Legislature and is current through October 1, 2026. The text is subject to change without notice. It is a version that has not been officially certified by the Secretary of State. Refer to the Maine Revised Statutes Annotated and supplements for certified text.';

/** Words a page prints, with where they stand. Empty words are a citation alone. */
export interface Printed { words: string; cite: string; href?: string | undefined }

/** Whether a citation is to Maine's statutes: "22 M.R.S. 1728", "24-A MRSA 4303", "Maine law, §12531(1)", or the Legislature's own page of a section. */
export const isMaineStatute = ({ cite, href = '' }: Pick<Printed, 'cite' | 'href'>): boolean =>
  /\bM\.?\s?R\.?\s?S(\.?A)?(?![A-Za-z])/.test(cite) || cite.startsWith('Maine law,') || /^https:\/\/(www\.)?(legislature\.maine\.gov|mainelegislature\.org)\/(legis\/)?statutes\//i.test(href);

export const printsMaineStatutes = (printed: readonly Printed[]): boolean => printed.some((p) => p.words.trim() !== '' && isMaineStatute(p));
