// The one thing this page may keep in the browser, and only when the person ticks "Remember these
// columns on this computer": the headings they chose, so next month's export opens with the same choice.
//
// What is kept is one record under one name. It holds up to six layouts, and for each the chosen headings
// and whether the fee is still in the paid amount. Nothing from under a heading is kept: no pharmacy, no
// payer, no drug, no amount, no file name. Forgetting deletes the record.
//
// This is the only file on the page that may name the browser's storage. A test reads the page's source
// and fails if any other file does.
import type { Choice, Role } from './engine/columns';
import type { Options } from './engine/compare';

const RECORD = 'clinx-pharmacy-payments';
const LAYOUTS = 6;
const ROLES: readonly Role[] = ['pharmacy', 'payer', 'code', 'quantity', 'unit', 'paid', 'patientPart', 'fee', 'date', 'status'];

export interface Layout {
  headings: Partial<Record<Role, string>>;
  fee: Options['fee'];
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The browser's storage, or null where the browser refuses it. */
function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The layouts kept, newest first. Anything that is not one of ours is left out. */
export function kept(store: Store | null = browserStore()): Layout[] {
  try {
    const held: unknown = JSON.parse(store?.getItem(RECORD) ?? '[]');
    if (!Array.isArray(held)) return [];
    return held.flatMap((one: unknown): Layout[] => {
      if (typeof one !== 'object' || one === null) return [];
      const { headings, fee } = one as Record<string, unknown>;
      if (typeof headings !== 'object' || headings === null) return [];
      const own = ROLES.flatMap((role) => {
        const heading = (headings as Record<string, unknown>)[role];
        return typeof heading === 'string' ? [[role, heading] as const] : [];
      });
      return own.length ? [{ headings: Object.fromEntries(own), fee: fee === 'out' ? 'out' : 'in' }] : [];
    });
  } catch {
    return [];
  }
}

/** Keeps the headings behind a choice. False when the browser refuses. */
export function remember(columns: readonly { column: number; heading: string }[], choice: Choice, fee: Options['fee'], store: Store | null = browserStore()): boolean {
  const headings: Layout['headings'] = {};
  for (const role of ROLES) {
    const heading = columns.find(({ column }) => column === choice[role])?.heading;
    if (heading !== undefined) headings[role] = heading;
  }
  const same = JSON.stringify(headings);
  const layouts = [{ headings, fee }, ...kept(store).filter((one) => JSON.stringify(one.headings) !== same)].slice(0, LAYOUTS);
  try {
    if (!store) return false;
    store.setItem(RECORD, JSON.stringify(layouts));
    return true;
  } catch {
    return false;
  }
}

export function forget(store: Store | null = browserStore()): void {
  try {
    store?.removeItem(RECORD);
  } catch {
    // A browser that refuses storage has kept nothing.
  }
}

/** The newest layout whose headings are all in this file, as a choice of its columns. */
export function recall(columns: readonly { column: number; heading: string }[], layouts: readonly Layout[]): { choice: Choice; fee: Options['fee'] } | null {
  for (const { headings, fee } of layouts) {
    const choice: Choice = {};
    const all = (Object.entries(headings) as [Role, string][]).every(([role, heading]) => {
      const found = columns.find((one) => one.heading === heading);
      if (found) choice[role] = found.column;
      return found !== undefined;
    });
    if (all) return { choice, fee };
  }
  return null;
}
