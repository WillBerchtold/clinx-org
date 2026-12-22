/**
 * What is on the desk: the files that will be saved, in order, and the pages in each. Pure functions over
 * plain data, so every step can be undone and tested. A page is a page of an open file, by the file's id
 * and its place in it, with the quarter turns a person has added.
 */
export type Turn = 0 | 90 | 180 | 270;

export interface PageItem {
  /** Unique on the desk. */
  key: string;
  file: string;
  /** Its place in its file, counted from 0. */
  index: number;
  /** Degrees clockwise added here, on top of the page's own turn. */
  turn: Turn;
}
export interface Stack {
  id: number;
  /** The name it will be saved under, without ".pdf". */
  name: string;
  pages: readonly PageItem[];
}
/** The files to save, in order. None is ever empty. */
export type Desk = readonly Stack[];
export type Keys = ReadonlySet<string>;

export const pageKey = (file: string, index: number): string => `${file}:${index}`;

/** The first name of the kind "document-3" that no file on the desk has. */
export function freeName(desk: Desk): string {
  const taken = new Set(desk.map((s) => s.name.trim().toLowerCase()));
  for (let n = 1; ; n++) if (!taken.has(`document-${n}`)) return `document-${n}`;
}
const freeId = (desk: Desk): number => desk.reduce((most, s) => Math.max(most, s.id), 0) + 1;

export function pagesOf(desk: Desk): PageItem[] {
  return desk.flatMap((s) => s.pages);
}

/** Takes every page of an opened file off the desk. */
export function dropFile(desk: Desk, file: string): Desk {
  return full(desk.map((s) => ({ ...s, pages: s.pages.filter((p) => p.file !== file) })));
}

const full = (desk: Desk): Desk => desk.filter((s) => s.pages.length > 0);

/** Starts a new file at a page: that page and those after it leave the file they are in. The page that leads a file stays. */
export function cutAt(desk: Desk, key: string): Desk {
  return desk.flatMap((s): Stack[] => {
    const at = s.pages.findIndex((p) => p.key === key);
    if (at <= 0) return [s];
    return [
      { ...s, pages: s.pages.slice(0, at) },
      { id: freeId(desk), name: freeName(desk), pages: s.pages.slice(at) },
    ];
  });
}

/** Joins a file to the one before it. The name of the one before stays. */
export function joinToAbove(desk: Desk, id: number): Desk {
  const at = desk.findIndex((s) => s.id === id);
  if (at <= 0) return desk;
  const [above, below] = [desk[at - 1]!, desk[at]!];
  return [...desk.slice(0, at - 1), { ...above, pages: [...above.pages, ...below.pages] }, ...desk.slice(at + 1)];
}

export function joinAll(desk: Desk): Desk {
  return desk.length < 2 ? desk : [{ ...desk[0]!, pages: pagesOf(desk) }];
}

/** Moves a whole file one place up or down. */
export function moveStack(desk: Desk, id: number, by: -1 | 1): Desk {
  const at = desk.findIndex((s) => s.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= desk.length) return desk;
  const out = [...desk];
  [out[at], out[to]] = [out[to]!, out[at]!];
  return out;
}

export function rename(desk: Desk, id: number, name: string): Desk {
  return desk.map((s) => (s.id === id ? { ...s, name } : s));
}

export function turn(desk: Desk, keys: Keys, by: 90 | -90): Desk {
  return desk.map((s) => ({ ...s, pages: s.pages.map((p) => (keys.has(p.key) ? { ...p, turn: ((p.turn + by + 360) % 360) as Turn } : p)) }));
}

export function remove(desk: Desk, keys: Keys): Desk {
  return full(desk.map((s) => ({ ...s, pages: s.pages.filter((p) => !keys.has(p.key)) })));
}

/**
 * Moves the chosen pages one place earlier or later. A page at the edge of its file goes into the file
 * beside it: the step over the edge is a place too.
 */
export function moveBy(desk: Desk, keys: Keys, by: -1 | 1): Desk {
  // The desk as one row, where the start of each file after the first is a place of its own.
  type Place = PageItem | Stack;
  const isStack = (p: Place): p is Stack => 'pages' in p;
  const row: Place[] = desk.flatMap((s, i): Place[] => (i === 0 ? [...s.pages] : [s, ...s.pages]));
  const order = row.map((_, i) => (by < 0 ? i : row.length - 1 - i));
  const chosen = (p: Place | undefined): boolean => p !== undefined && !isStack(p) && keys.has(p.key);
  for (const i of order) {
    const to = row[i + by];
    if (!chosen(row[i]) || to === undefined || chosen(to)) continue;
    [row[i], row[i + by]] = [to, row[i]!];
  }
  const out: { id: number; name: string; pages: PageItem[] }[] = desk.length > 0 ? [{ ...desk[0]!, pages: [] }] : [];
  for (const place of row) {
    if (isStack(place)) out.push({ ...place, pages: [] });
    else out.at(-1)!.pages.push(place);
  }
  return full(out);
}

/** Puts the chosen pages together, in the order they stand, into the file `id`, before the page `before` or at its end. */
export function moveTo(desk: Desk, keys: Keys, id: number, before: string | null): Desk {
  const moving = pagesOf(desk).filter((p) => keys.has(p.key));
  if (moving.length === 0 || !desk.some((s) => s.id === id)) return desk;
  // When the page to stand before is itself moving, the next one that stays marks the place.
  const target = desk.find((s) => s.id === id)!;
  let mark = before === null ? target.pages.length : target.pages.findIndex((p) => p.key === before);
  while (mark < target.pages.length && keys.has(target.pages[mark]!.key)) mark++;
  const stays = target.pages[mark]?.key ?? null;
  return full(
    desk.map((s) => {
      const rest = s.pages.filter((p) => !keys.has(p.key));
      if (s.id !== id) return { ...s, pages: rest };
      const at = stays === null ? rest.length : rest.findIndex((p) => p.key === stays);
      return { ...s, pages: [...rest.slice(0, at), ...moving, ...rest.slice(at)] };
    }),
  );
}

/** Takes the chosen pages out of their files and makes one new file of them, at the end. */
export function moveToNew(desk: Desk, keys: Keys): Desk {
  const moving = pagesOf(desk).filter((p) => keys.has(p.key));
  if (moving.length === 0) return desk;
  const rest = remove(desk, keys);
  return [...rest, { id: freeId(desk), name: freeName(rest), pages: moving }];
}

/** The names of `now` for the files `then` has too, so a step back never takes a typed name away. */
const withNames = (then: Desk, now: Desk): Desk => then.map((s) => ({ ...s, name: now.find((n) => n.id === s.id)?.name ?? s.name }));

/** Whether two states of the desk are the same. */
export function same(a: Desk, b: Desk): boolean {
  return a.length === b.length && a.every((s, i) => s.id === b[i]!.id && s.name === b[i]!.name && s.pages.length === b[i]!.pages.length && s.pages.every((p, k) => p === b[i]!.pages[k] || (p.key === b[i]!.pages[k]!.key && p.turn === b[i]!.pages[k]!.turn)));
}

/** Undo and redo over whole desks. A new step clears what could be done again. */
export class History {
  private past: Desk[] = [];
  private future: Desk[] = [];
  private now: Desk = [];
  get desk(): Desk {
    return this.now;
  }
  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  /** Takes a new state. Says whether it differs from the one before. */
  take(next: Desk): boolean {
    if (same(next, this.now)) return false;
    this.past.push(this.now);
    if (this.past.length > 300) this.past.shift();
    this.future = [];
    this.now = next;
    return true;
  }
  /** A name as it is typed. It is not a step of its own to undo. */
  rename(id: number, name: string): void {
    this.now = rename(this.now, id, name);
  }
  /**
   * Puts an opened file on the desk, after what is there, as one file to save. It is put on every state that
   * can be gone back to as well, so that undoing an earlier step does not take the new file away.
   */
  addFile(file: string, count: number): void {
    const states = [...this.past, this.now, ...this.future];
    const id = states.reduce((most, desk) => Math.max(most, freeId(desk)), 1);
    const name = freeName(this.now);
    const pages = Array.from({ length: count }, (_, index): PageItem => ({ key: pageKey(file, index), file, index, turn: 0 }));
    this.everywhere((desk) => [...desk, { id, name, pages }]);
  }
  /** Takes an opened file off the desk, and out of every state that can be gone back to. */
  dropFile(file: string): void {
    this.everywhere((desk) => dropFile(desk, file));
  }
  private everywhere(change: (desk: Desk) => Desk): void {
    this.past = this.past.map(change);
    this.future = this.future.map(change);
    this.now = change(this.now);
  }
  clear(): void {
    this.past = [];
    this.future = [];
    this.now = [];
  }
  undo(): void {
    const last = this.past.pop();
    if (!last) return;
    this.future.push(this.now);
    this.now = withNames(last, this.now);
  }
  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.now);
    this.now = withNames(next, this.now);
  }
}

// ---- Names -------------------------------------------------------------------------------------------

/** A name every system can save under: no slashes, colons or other marks a file system refuses. */
export function safeName(name: string, fallback: string): string {
  let clean = name
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, '')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\.pdf)+$/i, '')
    .replace(/^[.\s-]+|[.\s]+$/g, '');
  // Windows keeps these names for itself.
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean)) clean = `${clean}-file`;
  return clean.slice(0, 120).trim() || fallback;
}

/** The file names to save under, ending in .pdf. A name that comes twice gets a number. */
export function fileNames(desk: Desk): string[] {
  const taken = new Set<string>();
  return desk.map((s, i) => {
    const name = safeName(s.name, `document-${i + 1}`);
    let out = name;
    for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${name} (${n})`;
    taken.add(out.toLowerCase());
    return `${out}.pdf`;
  });
}

/** Pages as a person writes them: "1 to 3 and 5". Counted from 1. */
export function sayPages(indices: readonly number[]): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const i of sorted) {
    const last = runs.at(-1);
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  }
  const parts = runs.flatMap(([a, b]) => (a === b ? [`${a + 1}`] : b === a + 1 ? [`${a + 1}`, `${b + 1}`] : [`${a + 1} to ${b + 1}`]));
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** The other pages of an opened file that share a picture or drawing with one page. `uses` has the numbers of the shared ones for each page. */
export function sharing(uses: readonly (readonly number[])[], index: number): number[] {
  const mine = new Set(uses[index]);
  return mine.size === 0 ? [] : uses.flatMap((theirs, i) => (i !== index && theirs.some((n) => mine.has(n)) ? [i] : []));
}

/** The files to save, by their place on the desk, that hold only some of the pages that share a picture or drawing. */
export function parted(desk: Desk, uses: ReadonlyMap<string, readonly (readonly number[])[]>): number[] {
  const all = new Map<string, number>();
  for (const [file, pages] of uses) for (const n of pages.flat()) all.set(`${file} ${n}`, (all.get(`${file} ${n}`) ?? 0) + 1);
  return desk.flatMap((stack, at) => {
    const here = new Map<string, number>();
    for (const p of stack.pages) for (const n of uses.get(p.file)?.[p.index] ?? []) here.set(`${p.file} ${n}`, (here.get(`${p.file} ${n}`) ?? 0) + 1);
    return [...here].some(([key, count]) => count < (all.get(key) ?? 0)) ? [at] : [];
  });
}
