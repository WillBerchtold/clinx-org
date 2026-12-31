/**
 * The clinic picture's first screen beside the map: the box that finds a health center (find.ts), the three facts,
 * and the block of the Word draft, where the reader sets their own service area and the year changes are counted from.
 *
 * The list of ZIP codes a reader picks is kept in the page's address after the # sign, which a browser never sends to
 * a site, and nowhere else. Nothing is stored.
 */
import './find';
import { pictureText } from '../../lib/clinic-picture-shared';
import type { PictureMapHandle } from './map';
import type { Center, SiteFigures, Source } from './draft/types';

const byId = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;

interface Change { from: number; fromPlace: number; zips: string[]; own: boolean; ready: boolean; area: string; others: string; othersLine: string; figure: string; line: string }
const root = document.querySelector<HTMLElement>('.cp');
const map: PictureMapHandle | undefined = window.clinicPicture;
if (root && map) {
  const say = byId('cp-area-say'), list = byId('cp-area-list'), pick = byId('cp-pick'), chips = byId('cp-chips'), note = byId('cp-pick-note');
  const change = byId<HTMLButtonElement>('cp-area-change'), boxIn = byId<HTMLInputElement>('cp-pick-box'), since = byId<HTMLSelectElement>('cp-since');
  const text = (sel: string, value: string): void => { const el = document.querySelector(sel); if (el) el.textContent = value; };
  const get = byId<HTMLButtonElement>('cp-draft-get'), withMap = byId<HTMLInputElement>('cp-draft-map'), draftSay = byId('cp-draft-say');
  const draftHolds = draftSay?.textContent ?? '', NO_ZIPS = 'Choose at least one ZIP code.';
  const sayDraft = (words: string): void => { if (draftSay) draftSay.textContent = words; };
  let told = '';
  const tell = (words: string): void => { told = words; if (note) note.textContent = words; };

  const prompt = byId<HTMLButtonElement>('cp-prompt');
  if (prompt) prompt.disabled = false;

  root.addEventListener('cp:change', (e) => {
    const d = (e as CustomEvent<Change>).detail;
    // The text is taken from the facts as they stand, so it waits until they follow a list of the reader's own.
    if (prompt) prompt.disabled = d.zips.length === 0 || (d.own && !d.ready);
    if (since && since.value !== String(d.fromPlace)) since.value = String(d.fromPlace);
    // The line under the title names the same year.
    const lead = document.querySelector('.k-head .k-answer');
    if (lead) lead.textContent = (lead.textContent ?? '').replace(/since \d{4}/, `since ${d.from}`);
    const n = d.zips.length;
    if (say) say.replaceChildren('Your service area: ', Object.assign(document.createElement('b'), { textContent: `${n} ZIP code${n === 1 ? '' : 's'}` }));
    if (list) list.textContent = [...d.zips].sort().join(', ');
    // No list, no draft: an empty one would come out as a draft about the suggested ZIP codes.
    if (get) get.disabled = n === 0;
    if (n === 0) sayDraft(NO_ZIPS); else if (draftSay?.textContent === NO_ZIPS) sayDraft(draftHolds);
    if (chips) {
      // A space stands between two chips, so that their numbers never read as one.
      chips.replaceChildren(...[...d.zips].sort().flatMap((z) => {
        const li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button';
        b.dataset['zip'] = z;
        b.setAttribute('aria-label', `Take ${z} out`);
        b.append(z, Object.assign(document.createElement('span'), { textContent: '×', ariaHidden: 'true' }));
        li.append(b);
        return [li, ' '];
      }));
    }
    if (!d.ready) return;
    // The facts follow the list. Once the list is the reader's own, the first one only counts it.
    text('[data-fact="core"]', String(n));
    text('[data-fact-say="core"]', d.area);
    const coreNote = document.querySelector<HTMLElement>('[data-fact-note="core"]');
    if (coreNote) coreNote.hidden = d.own;
    text('[data-fact="others"]', d.others);
    text('[data-fact-say="others"]', d.othersLine);
    const who = document.querySelector<HTMLElement>('[data-fact-link="others"]');
    if (who) who.hidden = d.own;
    text('[data-fact="change"]', d.figure);
    text('[data-fact-say="change"]', d.line);
    document.querySelector('[data-fact="change"]')?.classList.toggle('is-long', d.figure.length > 3);
    // The address keeps the list, after the # sign, only once it is the reader's own.
    const want = d.own ? `#zips=${[...d.zips].sort().join(',')}` : '';
    if (location.hash !== want && !(want === '' && !location.hash.startsWith('#zips='))) history.replaceState(null, '', want || location.pathname + location.search);
  });

  const open = (on: boolean): void => {
    if (!pick || !change) return;
    pick.hidden = !on;
    change.setAttribute('aria-expanded', String(on));
    change.hidden = on;
    map.pick(on);
    if (on) boxIn?.focus();
    else change.focus();
  };
  change?.addEventListener('click', () => open(true));
  byId('cp-pick-done')?.addEventListener('click', () => open(false));
  byId('cp-pick-reset')?.addEventListener('click', () => { map.setZips(map.suggested()); tell(`Back to the suggested ${map.suggested().length} ZIP codes.`); });
  chips?.addEventListener('click', (e) => {
    const zip = (e.target as Element).closest<HTMLElement>('button')?.dataset['zip'];
    if (!zip) return;
    const rest = map.zips().filter((z) => z !== zip);
    map.setZips(rest);
    tell(`${zip} taken out. ${rest.length} ZIP code${rest.length === 1 ? '' : 's'} in your service area.`);
  });
  const add = (): void => {
    if (!boxIn) return;
    const typed = boxIn.value.match(/\d{5}/g) ?? [];
    if (typed.length === 0) { tell('Type one or more five-digit ZIP codes.'); return; }
    const all = [...new Set([...map.zips(), ...typed])];
    const bad = map.setZips(all);
    const n = map.zips().length;
    tell(`${bad.length ? `${bad.join(', ')} ${bad.length === 1 ? 'is' : 'are'} not in this health center’s reports, so ${bad.length === 1 ? 'it was' : 'they were'} left out. ` : ''}${n} ZIP code${n === 1 ? '' : 's'} in your service area.`);
    boxIn.value = '';
  };
  byId('cp-pick-add')?.addEventListener('click', add);
  boxIn?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  // A click on the map in this mode changes the list: say the new count aloud.
  let last = map.zips().length;
  root.addEventListener('cp:change', (e) => {
    const n = (e as CustomEvent<Change>).detail.zips.length;
    if (pick && !pick.hidden && n !== last && told === (note?.textContent ?? '')) tell(`${n} ZIP code${n === 1 ? '' : 's'} in your service area.`);
    last = n;
  });
  since?.addEventListener('change', () => map.setStartYear(Number(since.value)));

  // A list in the address, from a link or a printout.
  const fromAddress = /^#zips=([\d,]+)$/.exec(location.hash);
  if (fromAddress) {
    const bad = map.setZips(fromAddress[1]!.split(',').filter(Boolean));
    if (bad.length) tell(`${bad.join(', ')} ${bad.length === 1 ? 'is' : 'are'} not in this health center’s reports.`);
  }

  // The three facts as a short text for an AI assistant: what the page shows at that moment, and nothing else.
  prompt?.addEventListener('click', () => {
    const shown = (sel: string): string => document.querySelector(sel)?.textContent?.trim() ?? '';
    const own = document.querySelector<HTMLElement>('[data-fact-note="core"]')?.hidden === true;
    void copyFacts(prompt, pictureText(prompt.dataset['name']!, Number(prompt.dataset['year']), prompt.dataset['address']!, own, [...map.zips()].sort(), {
      core: shown('[data-fact="core"]'), coreSay: shown('[data-fact-say="core"]'),
      others: shown('[data-fact="others"]'), othersSay: shown('[data-fact-say="others"]'),
      change: shown('[data-fact="change"]'), changeSay: shown('[data-fact-say="change"]'),
    }));
  });

  // The Word draft. Its code and the figures it needs are fetched from this site on the first press; the file is made here.
  if (get) {
    get.disabled = map.zips().length === 0;
    get.addEventListener('click', () => {
      if (get.getAttribute('aria-disabled') === 'true') return;
      get.setAttribute('aria-disabled', 'true');
      sayDraft('Making the draft…');
      void makeDraft(get.dataset['file']!, map, withMap?.checked ?? false)
        .then(({ name, gaps }) => sayDraft(`Saved as ${name}. ${gaps} gaps are marked for you to fill.`))
        .catch(() => sayDraft('The draft could not be made. Load the page again and try once more.'))
        .finally(() => get.removeAttribute('aria-disabled'));
    });
  }
}

/** Copies the text and says so on the button. A browser that refuses gets the text on the page, already selected. */
async function copyFacts(button: HTMLButtonElement, text: string): Promise<void> {
  const words = 'Copy for Copilot', say = byId('cp-prompt-say');
  byId('cp-by-hand')?.remove();
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
    if (say) say.textContent = 'Copied.';
  } catch {
    const pre = Object.assign(document.createElement('pre'), { id: 'cp-by-hand', className: 'cp-by-hand', tabIndex: 0, textContent: text });
    button.closest('p')?.after(pre);
    pre.focus();
    window.getSelection()?.selectAllChildren(pre);
    if (say) say.textContent = 'Your browser did not allow the copy. The text is selected, ready to copy.';
  }
  window.setTimeout(() => {
    button.textContent = words;
    if (say) say.textContent = '';
  }, 2200);
}

interface DraftFile { center: Center; site: SiteFigures; mapSources: Source[] }
async function makeDraft(address: string, map: PictureMapHandle, withMap: boolean): Promise<{ name: string; gaps: number }> {
  const [{ buildNeedDraft, draftFileName, gapsOf }, file] = await Promise.all([import('./draft'), import(/* @vite-ignore */ address) as Promise<{ default: DraftFile }>]);
  const { center, site, mapSources } = file.default;
  const still = withMap ? await map.still() : null;
  const input = {
    center, site, startYear: map.startYear(), zips: map.zips(),
    map: still && { png: new Uint8Array(await still.blob.arrayBuffer()), alt: still.alt, sources: mapSources },
  };
  const name = draftFileName(center.name);
  const url = URL.createObjectURL(new Blob([buildNeedDraft(input) as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { name, gaps: gapsOf(input).length };
}

// The two long tables arrive open, so they read with scripts off. On a phone, where a row takes a third of the
// screen, one of more than a dozen rows is folded shut under a line that says how many there are.
if (window.matchMedia('(max-width: 600px)').matches) {
  for (const d of document.querySelectorAll<HTMLDetailsElement>('.cp-fold details')) if (d.querySelectorAll('tbody tr').length > 12) d.open = false;
}
