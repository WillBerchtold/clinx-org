// The record as the page shows it: whose it is, what to know first, then every section in the order of
// the file. The sender's own text is the main thing. What the page says itself is set apart from it.
import type { Entry } from './engine/entries';
import type { ReadRecord, Section } from './engine/record';
import type { Person } from './engine/header';
import { drawText, markLine } from './draw';
import { num, plural, size } from './format';
import type { Second } from './second';
import { type Child, el, fold, icon } from './ui';

export interface View {
  node: HTMLElement;
  /** The sender's text of each section on the page, by the section's number. */
  drawn: Map<number, Element>;
}

export interface Doing {
  print: () => void;
  save: (attachment: number) => void;
}

const facts = (rows: readonly (readonly [string, string | null | undefined])[]): HTMLElement =>
  el('dl', { class: 'k-facts' }, ...rows.filter(([, value]) => value).flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value!)]));

export const nameOf = (section: Section): string => section.title ?? (section.code ? `No title (coded "${section.code}")` : 'No title');

/** Goes to a heading: it takes the focus, and the address of the page stays as it is. */
function focusOn(id: string): void {
  const heading = document.getElementById(id);
  if (!heading) return;
  heading.scrollIntoView({ block: 'start' });
  heading.focus({ preventScroll: true });
}

/** What a section holds, in a few words: for the list of sections and under each heading. */
function holding(section: Section): string {
  const parts: string[] = [];
  if (section.missing) parts.push(section.missing.code === 'NI' ? 'marked "no information"' : section.missing.code === 'MSK' ? 'held back by the sender' : 'marked as having no value');
  if (section.blank) parts.push(section.entries > 0 ? 'codes and no text' : section.missing ? '' : 'empty');
  else if (section.rows + section.items > 0) parts.push([section.rows ? plural(section.rows, 'table row') : '', section.items ? plural(section.items, 'list item') : ''].filter(Boolean).join(', '));
  return parts.filter(Boolean).join(', ');
}
const marksIn = (section: Section): number => section.marks.not + section.marks.error + section.marks.state + section.marks.flag + section.untold.length + section.denied.length;

function entryList(entries: readonly Entry[]): HTMLElement {
  return el(
    'ul',
    { class: 'rr-entries' },
    ...entries.map((entry) =>
      el(
        'li',
        { class: entry.depth > 0 ? `is-in-${Math.min(entry.depth, 3)}` : undefined },
        el('strong', {}, entry.name),
        entry.value ? `: ${entry.value}` : null,
        ...entry.more.map((words) => el('span', { class: 'rr-entry-said', dir: 'auto' }, words)),
        el('span', { class: 'rr-entry-more' }, [entry.kind, entry.dates, entry.status ? `status "${entry.status}"` : null].filter(Boolean).join(' · ')),
        ...entry.marks.map((mark) => el('span', { class: `rr-mark is-${mark.kind}` }, icon('flag', 14), el('span', {}, mark.words))),
      ),
    ),
  );
}

/** The coded entries behind a section. They are drawn when somebody asks for them: a long record has thousands. */
function codes(section: Section): HTMLElement | null {
  if (section.coded.length === 0) return null;
  const say = 'From the codes, not from the sender’s text. A clinic’s record system imports these.';
  if (section.blank) return el('div', { class: 'rr-codes' }, el('p', { class: 'rr-codes-say' }, 'The sender wrote no text here. These are the main points of the codes, not all of them. Ask the sender for the text.'), entryList(section.coded));
  const box = fold(`${plural(section.entries, 'coded entry', 'coded entries')} behind this text`, false, el('p', { class: 'small muted' }, say));
  box.classList.add('rr-behind');
  box.addEventListener('toggle', () => {
    if (box.open && !box.querySelector('.rr-entries')) box.lastElementChild!.append(entryList(section.coded));
  });
  return box;
}

/** The way back to the list of sections, from the head of each one. */
function back(): HTMLElement {
  const button = el('button', { type: 'button', class: 'k-tool-link rr-back' }, 'All sections');
  button.addEventListener('click', () => focusOn('rr-list-h'));
  return button;
}

/** What the page adds under the text: a sentence of its own, and the entries it is about. */
const foot = (say: string, entries: readonly string[]): HTMLElement | null => (entries.length ? el('div', { class: 'rr-loose' }, el('p', { class: 'rr-say' }, say), el('ul', {}, ...entries.map((words) => el('li', { dir: 'auto' }, words)))) : null);

function drawSection(section: Section, drawn: Map<number, Element>, alone: boolean): HTMLElement {
  const name = nameOf(section);
  const line = (words: string | null | false): HTMLElement | null => (words ? el('p', { class: 'rr-say' }, words) : null);
  const text = section.text ? el('div', { class: 'rr-text' }, drawText(section.text, name)) : el('div', { class: 'rr-text', hidden: true });
  drawn.set(section.n, text);
  if (section.blank) text.hidden = true;
  const empty = section.blank && section.entries === 0 && !section.missing;
  return el(
    'section',
    { class: `rr-section is-level-${Math.min(section.level, 4)}`, 'aria-labelledby': `rr-s-${section.n}` },
    el(
      'header',
      { class: 'rr-section-head' },
      el(`h${Math.min(section.level + 2, 6)}` as 'h3', { id: `rr-s-${section.n}`, tabindex: '-1', dir: 'auto' }, name),
      el('p', { class: 'rr-holds' }, holding(section)),
      alone ? null : back(),
    ),
    line(section.missing?.words ?? null),
    line(section.missing && !section.blank && 'What the sender wrote here is shown all the same.'),
    line(empty && 'This section is empty. The sender wrote no text and no codes.'),
    line(section.about !== null && `This section is about someone other than the patient: ${section.about}.`),
    line(section.privacy !== null && `The sender marked this section "${section.privacy?.toLowerCase()}".`),
    line(section.bare > 0 && `${plural(section.bare, 'table')} here ${section.bare === 1 ? 'has' : 'have'} headings and no rows under them. That is how the sender wrote ${section.bare === 1 ? 'it' : 'them'}.`),
    text,
    section.cut ? el('p', { class: 'rr-cut' }, 'The file ends here. The rest of this section is missing.') : null,
    section.loose.length ? el('div', { class: 'rr-loose' }, el('p', { class: 'rr-say' }, 'The codes also say this. The page found no line of the text that names it:'), ...section.loose.map(markLine)) : null,
    foot('The text says there are no known allergies, and the codes name:', section.denied),
    foot('In the codes, and not found by name in the text above. It can stand there in other words, such as a brand name:', section.untold),
    codes(section),
  );
}

const personRow = (person: Person): readonly [string, string] => [person.role, [person.who, ...person.lines].filter(Boolean).join('\n')];

export function drawRecord(record: ReadRecord, extra: readonly string[], sample: boolean, doing: Doing): View {
  const { header, sections, attachments, notices } = record;
  const drawn = new Map<number, Element>();
  const names = header.patients.map((one) => one.name ?? 'No name given');
  // Each patient with their own date of birth and number, so two people of one name can be told apart.
  const born = header.patients.map((one) => [one.born ? `Born ${one.born.words}` : 'No date of birth in the file', one.number, one.gender, one.died]);
  const state = [sample ? 'INVENTED SAMPLE' : '', record.cut ? 'CUT OFF, NOT THE WHOLE RECORD' : ''].filter(Boolean).join(' · ');

  // On paper this line stands at the head of every page.
  const running = el('div', { class: 'rr-running', 'aria-hidden': 'true' }, el('p', {}, [names.length ? '' : 'No patient named', ...header.patients.map((_, i) => [names[i], ...born[i]!.slice(0, 2)].filter(Boolean).join(', ')), header.keeper ?? header.authors[0], header.made ? `made ${header.made.words}` : null].filter(Boolean).join(' · ')), state ? el('p', {}, el('strong', {}, state)) : null);

  const title = header.title ?? header.kind ?? 'A record with no title';
  const identity = el(
    'section',
    { class: 'rr-id', 'aria-labelledby': 'rr-name' },
    state ? el('p', { class: 'rr-state' }, state) : null,
    el('h3', { id: 'rr-name', class: 'rr-name', dir: 'auto' }, names.join(' and ') || 'No patient named'),
    ...born.map((told, i) => el('p', { class: 'rr-born' }, [born.length > 1 ? names[i] : null, ...told].filter(Boolean).join(' · '))),
    facts([
      ['Document', title],
      // A bare number says nothing here. It stands in the list at the end.
      ['Kind', header.kind && !header.kind.startsWith('code ') && header.kind.toLowerCase() !== title.toLowerCase() ? header.kind : null],
      ['Made on', header.made?.words ?? 'The file does not say'],
      ['From', header.keeper ?? 'The file does not say'],
      ['Written by', header.authors.join('\n') || 'The file does not say'],
      ['Signed by', header.signers.join('\n') || 'The file names nobody'],
      ...header.covers.map((one) => [one.label, one.value] as const),
    ]),
  );

  const byNumber = new Map(sections.map((one) => [one.n, one]));
  const first = [...extra.map((words) => ({ level: 'stop' as const, words, at: [] as number[] })), ...notices];
  const notice = el(
    'section',
    { class: 'rr-first', 'aria-labelledby': 'rr-first-h', hidden: first.length === 0 },
    el('h3', { id: 'rr-first-h' }, 'Read this first'),
    el(
      'ul',
      {},
      ...first.map((one) =>
        el(
          'li',
          { class: `is-${one.level}` },
          el('span', {}, one.words),
          one.at.length
            ? el(
                'span',
                { class: 'rr-go' },
                ...one.at.slice(0, 8).map((n) => {
                  const button = el('button', { type: 'button', class: 'k-tool-link' }, nameOf(byNumber.get(n)!));
                  button.addEventListener('click', () => focusOn(`rr-s-${n}`));
                  return button;
                }),
                one.at.length > 8 ? el('span', {}, `and ${num(one.at.length - 8)} more`) : null,
              )
            : null,
        ),
      ),
    ),
  );

  const print = el('button', { type: 'button', class: 'btn accent', id: 'rr-print' }, icon('print'), 'Print, or save as PDF');
  print.addEventListener('click', doing.print);
  const paper = el('div', { class: 'rr-paper' }, print, el('p', { class: 'small muted' }, 'It opens your browser’s print window. On a shared computer, that window, the printer and the downloads folder can keep a copy.'));

  const list = el(
    'nav',
    { class: 'k-tool-sheets rr-list', 'aria-labelledby': 'rr-list-h' },
    el('h3', { id: 'rr-list-h', tabindex: '-1' }, plural(sections.length, 'section')),
    el(
      'ul',
      {},
      ...sections.map((section) => {
        const marks = marksIn(section);
        const button = el('button', { type: 'button', class: `k-tool-sheet-tab is-level-${Math.min(section.level, 4)}` }, el('span', { class: 'k-tool-sheet-name' }, nameOf(section)), el('span', { class: 'rr-holds' }, holding(section), marks ? el('span', { class: 'rr-count' }, `${holding(section) ? ', ' : ''}${marks} to check`) : null));
        button.addEventListener('click', () => focusOn(`rr-s-${section.n}`));
        return el('li', {}, button);
      }),
    ),
  );

  const files = attachments.length
    ? el(
        'section',
        { class: 'rr-section', 'aria-labelledby': 'rr-files-h' },
        el('header', { class: 'rr-section-head' }, el('h3', { id: 'rr-files-h' }, plural(attachments.length, 'attachment'))),
        ...attachments.map((one) => {
          const save = one.kind && one.problem === null && one.text === null ? el('button', { type: 'button', class: 'btn ghost' }, icon('save'), `Save attachment ${one.n}`) : null;
          save?.addEventListener('click', () => doing.save(one.n));
          return el(
            'div',
            { class: 'rr-file' },
            el('p', {}, el('strong', {}, `Attachment ${one.n}`), `: ${one.kind && one.kind !== 'text' ? one.kind.toUpperCase() : one.kind === 'text' ? 'plain text' : `the sender calls it ${one.type}`}${one.size ? `, ${size(one.size)}` : ''}. ${one.problem ?? ''}`.trimEnd()),
            one.text !== null ? el('div', { class: 'rr-plain' }, one.text) : null,
            save ? el('p', { class: 'small muted' }, 'It comes from outside. Open it the way your clinic opens an attachment from an email.') : null,
            save,
          );
        }),
      )
    : null;

  const more = header.patients.map((one, i): readonly [string, string] => [
    header.patients.length > 1 ? `Patient ${i + 1}` : 'Patient',
    [one.name, ...one.others.map((name) => `Also: ${name}`), ...one.ids.map((id) => `Number: ${id}`), ...one.contact, ...one.more.map(({ label, value }) => `${label}: ${value}`)].filter(Boolean).join('\n'),
  ]);
  const head = fold('Everyone and everything the head of the record names', false, facts([...more, ...header.people.map(personRow), ...header.facts.map((one) => [one.label, one.value] as const), ['Kind of document', header.kind], ['Privacy', header.privacy]]));
  head.classList.add('rr-head');

  const body = el(
    'div',
    { class: 'rr-sections' },
    ...sections.map((section) => drawSection(section, drawn, sections.length < 2)),
    files,
    el('section', { class: 'rr-section rr-head-section', 'aria-label': 'The head of the record' }, head),
  );
  const flow = el('div', { class: 'rr-flow' }, identity, notice, el('div', { id: 'rr-verdict' }), paper, sections.length > 1 ? el('div', { class: 'k-tool-chooser' }, list, body) : body);
  return { node: el('div', { class: 'rr-sheet' }, running, flow), drawn };
}

/**
 * What the count came to: every word of the text in the file is on the page, or it is not. It is a check of
 * the copy and no more, and the box says so. It is the color of the page, not green: green would be read as
 * "this record is complete".
 */
export function verdict({ counts, cut, sections }: ReadRecord, second: Second): HTMLElement {
  const agree = !second.refused && second.differ.length === 0 && second.sections === counts.sections && second.rows === counts.rows && second.items === counts.items;
  const parts = [plural(counts.sections, 'section'), plural(counts.rows, 'table row'), plural(counts.items, 'list item')].join(', ');
  const blank = sections.filter((one) => one.blank).length;
  const silent = blank === 0 ? '' : ` ${plural(blank, 'section has', 'sections have')} no text.`;
  const checked = `${parts}, the same in two readings. This checks the copy, not the record. The codes can say more than the text.${silent}`;
  const say = (strong: string, words: string): Child => el('div', {}, el('strong', {}, strong), el('p', {}, words));
  return el(
    'div',
    { class: `k-tool-verdict${agree && !cut && blank < counts.sections ? '' : ' is-warn'}`, role: agree ? undefined : 'alert' },
    agree
      ? counts.sections === 0
        ? say('This file has no section of text to show', 'Two readings of the file agree on that.')
        : cut
          ? say('Only the part before the cut is on this page', checked)
          : blank === counts.sections
            ? say('The sender wrote no text in this file', checked)
            : say('Every word of the sender’s text is on this page', checked)
      : say(
          second.refused ? 'This page could not check its own reading' : 'Two readings of this file do not agree',
          second.refused
            ? 'Your browser’s own reader could not read this file, so there is no second reading to compare. Hold this against the original before you rely on it.'
            : `The page shows ${parts}. The browser’s own reader counted ${plural(second.sections, 'section')}, ${plural(second.rows, 'table row')}, ${plural(second.items, 'list item')}. ${second.differ.length ? `The text differs in section ${second.differ.slice(0, 10).join(', ')}. ` : ''}Hold this against the original before you rely on it.`,
        ),
  );
}
