/**
 * Federal Register documents as the entries of a kit list of documents (KEntries). Each entry carries
 * the citation, what kind of document it is, the official title, the sentence on it, its dates, the
 * other days it sets, the passage that names 340B, and where to read it. The heading of an entry is
 * the citation; the title sits under it, marked as the source's words.
 */
import { formatDate } from './data';
import type { Entry, Tag, TagMeaning } from './kit';
import { PILOT_NOTICE, namedInWords, openForComment, typeLabel, writerOf, type Notice, type NoticesData } from './notices';
import { PILOT_HOME } from './pilot';

/** The tag of a document the public can still comment on. */
export const OPEN_FOR_COMMENT: Tag = { label: 'Open for comment', tone: 'warn' };

export function noticeEntries(notices: readonly Notice[], data: NoticesData): Entry[] {
  return notices.map((notice) => {
    const open = openForComment(notice, data.retrieved);
    const tags: Tag[] = [notice.role ? { label: data.roleLabels.get(notice.role)!, tone: 'accent' } : { label: namedInWords(notice) }, { label: typeLabel(notice.type) }];
    if (open) tags.push(OPEN_FOR_COMMENT);

    const facts = [
      { label: 'Agency', value: writerOf(notice) },
      { label: 'Published', value: formatDate(notice.published) },
    ];
    if (notice.commentsClose) facts.push({ label: open ? 'Comments close' : 'Comments closed', value: formatDate(notice.commentsClose) });
    if (notice.effective) facts.push({ label: notice.effective > data.retrieved ? 'Takes effect' : 'Took effect', value: formatDate(notice.effective) });
    if (notice.docket) facts.push({ label: 'Docket', value: notice.docket.replaceAll(';', ', ') });

    const links = [{ href: notice.noticeUrl, label: 'Official page' }];
    if (notice.pdfUrl) links.push({ href: notice.pdfUrl, label: 'As printed (PDF)' });
    if (notice.noticeId === PILOT_NOTICE) links.push({ href: PILOT_HOME, label: 'The rebate pilot, explained' });

    // The passage is shown where the title does not already name the program: it answers "where is 340B in this?".
    const showPassage = notice.quote !== '' && !notice.namedIn.includes('title');
    return {
      id: notice.noticeId,
      cite: notice.citation,
      title: notice.title,
      tags,
      ...(notice.summary ? { ours: notice.summary } : {}),
      facts,
      ...(notice.datesRead.length > 0 ? { days: { label: 'Other days it sets', rows: notice.datesRead.map((d) => ({ day: d.day, what: d.what })) } } : {}),
      ...(showPassage ? { passage: { summary: 'Where it names 340B', text: notice.quote, meta: notice.textMentions === 1 ? 'Once' : `${notice.textMentions} times`, open: notice.summary === '' } } : {}),
      links,
      facets: { type: notice.type.toLowerCase().replaceAll(' ', '-'), role: notice.role || 'unread' },
    };
  });
}

const ROLE_MEANS: Readonly<Record<string, string>> = {
  main: 'the program is its subject.',
  part: 'one part of it is on the program.',
  mention: 'it names the program in passing.',
};

/**
 * What each tag on a list of these documents means, for the list's legend (KTagKey): only the tags
 * the entries carry. The first three are what ClinX found on reading the document.
 */
export function noticeTagKey(entries: readonly Entry[], data: NoticesData): TagMeaning[] {
  const shown = new Set(entries.flatMap((e) => e.tags ?? []).map((t) => t.label));
  const key: TagMeaning[] = [];
  for (const [role, label] of data.roleLabels) if (shown.has(label)) key.push({ label, tone: 'accent', means: ROLE_MEANS[role]! });
  if (shown.has(OPEN_FOR_COMMENT.label)) key.push({ ...OPEN_FOR_COMMENT, means: 'the last day for comments has not passed.' });
  return key;
}
