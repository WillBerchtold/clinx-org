/**
 * The box that finds a health center, by name, town or ZIP code. Its two lists are asked for only when someone
 * types: the names at the first letter, who reported patients from which ZIP code at the first digit.
 */
import { PICTURE_PATH, picturePath } from '../../lib/clinic-picture-shared';

export type FindCenter = readonly [key: string, name: string, town: string];
export type FindZips = Readonly<Record<string, readonly number[]>>;
export interface Found { rows: FindCenter[]; say: string }

const plain = (v: string): string => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').toLowerCase();
const MOST = 40;
/** By name or town: every word typed is in the line. First the names that start with it, then those with a word that does. */
export function findByName(centers: readonly FindCenter[], typed: string): Found {
  const q = plain(typed).replace(/[\s,]+/g, ' ').trim(), words = q.split(' ');
  const hits = centers.flatMap((c) => {
    const name = plain(c[1]), line = ` ${name} ${plain(c[2]).replace(/,/g, '')}`.replace(/[-/&(]/g, ' ');
    if (!words.every((w) => line.includes(w))) return [];
    return [{ c, at: name.startsWith(q) ? 0 : words.every((w) => line.includes(` ${w}`)) ? 1 : 2 }];
  }).sort((a, b) => a.at - b.at || a.c[1].localeCompare(b.c[1]));
  const n = hits.length;
  return { rows: hits.slice(0, MOST).map((h) => h.c), say: n === 0 ? `No health center with a picture matches “${typed.trim()}”.` : n > MOST ? `${n} health centers. The first ${MOST} are shown.` : `${n} health center${n === 1 ? '' : 's'}` };
}
/** By ZIP code: who reported patients from it in the latest year. */
export function findByZip(centers: readonly FindCenter[], zips: FindZips, zip: string, year: number): Found {
  if (zip.length !== 5) return { rows: [], say: 'Type all five digits of the ZIP code.' };
  const rows = (zips[zip] ?? []).map((i) => centers[i]!), n = rows.length;
  return { rows, say: n === 0 ? `No health center with a picture reported patients from ${zip} in ${year}.` : `${n} health center${n === 1 ? '' : 's'} reported patients from it in ${year}` };
}

const box = typeof document === 'undefined' ? null : document.querySelector<HTMLInputElement>('#cp-find');
const panel = box?.closest('.cp-find')?.querySelector<HTMLElement>('.cp-found'), list = panel?.querySelector('ul'), say = panel?.querySelector('p');
if (box && panel && list && say) {
  // Each list once; where one did not come, the next letter asks again.
  const files = new Map<string, Promise<unknown>>();
  const file = <T,>(name: string): Promise<T> => {
    if (!files.has(name)) files.set(name, import(/* @vite-ignore */ `${PICTURE_PATH}${name}.js`).then((m: { default: T }) => m.default, (e: unknown) => { files.delete(name); throw e; }));
    return files.get(name) as Promise<T>;
  };
  const open = (on: boolean): void => { panel.hidden = !on; };
  const show = ({ rows, say: words }: Found): void => {
    say.textContent = words;
    list.replaceChildren(...rows.map(([key, name, town]) => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = picturePath(key);
      a.append(name, Object.assign(document.createElement('span'), { textContent: town }));
      li.append(a);
      return li;
    }));
    list.scrollTop = 0;
  };
  const search = async (): Promise<Found | null> => {
    const typed = box.value.trim();
    if (!typed) return null;
    const digits = /^\d{1,5}(-\d{0,4})?$/.test(typed);
    const [names, zips] = await Promise.all([file<FindCenter[]>('find'), digits ? file<FindZips>('find-zips') : {}]);
    return digits ? findByZip(names, zips, typed.slice(0, 5), Number(box.dataset['year'])) : findByName(names, typed);
  };
  let last = 0;
  const narrow = async (): Promise<Found | null> => {
    const turn = ++last;
    const found = await search().catch((): Found => ({ rows: [], say: 'The list of health centers did not load. Check the connection and type again.' }));
    if (turn !== last) return null;
    if (found) show(found);
    open(found !== null);
    return found;
  };
  const links = (): HTMLAnchorElement[] => [...list.querySelectorAll('a')];
  box.addEventListener('input', () => { void narrow(); });
  box.addEventListener('focus', () => { if (box.value.trim() && panel.hidden) void narrow(); });
  // Enter opens the first one found, and does nothing while the box is empty or nothing is found.
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); void narrow().then((found) => { if (found?.rows.length) links()[0]!.click(); }); }
    if (e.key === 'ArrowDown' && !panel.hidden) { e.preventDefault(); links()[0]?.focus(); }
    if (e.key === 'Escape') open(false);
  });
  list.addEventListener('keydown', (e) => {
    const all = links(), i = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); all[Math.min(all.length - 1, i + 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? all[i - 1]! : box).focus(); }
    if (e.key === 'Escape') { box.focus(); open(false); }
  });
  document.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('.cp-find')) open(false); });
  // The keyboard went on to something else. A press on a link in Safari hands focus to the page around the box, which is not leaving it.
  const finder = box.closest<HTMLElement>('.cp-find')!;
  finder.addEventListener('focusout', (e) => { const to = e.relatedTarget; if (to instanceof Node && !finder.contains(to) && !to.contains(finder)) open(false); });
}
