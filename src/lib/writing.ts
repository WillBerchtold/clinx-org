/**
 * The pieces of the Writing section, newest first, for the side panel every piece carries. A new piece
 * is added here and on the section's front page (src/pages/writing/index.astro).
 */
import { ARTICLE_TITLE, CHECKING_ARTICLE_TITLE, CLEANER_COPY_ARTICLE_TITLE, RENTING_ARTICLE_TITLE, SCHEDULE_DESIGNER_ARTICLE_TITLE, WHOSE_ARTICLE_TITLE, WORKBOOK_ARTICLE_TITLE } from './site';

export const WRITING_PIECES: readonly { href: string; label: string }[] = [
  { href: '/writing/whose-pharmacies/', label: WHOSE_ARTICLE_TITLE },
  { href: '/writing/saved-as-a-workbook/', label: SCHEDULE_DESIGNER_ARTICLE_TITLE },
  { href: '/writing/what-are-we-renting/', label: RENTING_ARTICLE_TITLE },
  { href: '/writing/cleaner-copy/', label: CLEANER_COPY_ARTICLE_TITLE },
  { href: '/writing/inside-a-workbook/', label: WORKBOOK_ARTICLE_TITLE },
  { href: '/writing/check-a-page/', label: CHECKING_ARTICLE_TITLE },
  { href: '/writing/no-phi/', label: ARTICLE_TITLE },
];
