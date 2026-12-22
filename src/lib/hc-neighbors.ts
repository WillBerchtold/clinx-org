/**
 * The health center pages, for the list beside each of them. It is the menu's own list (src/lib/nav.ts), in the
 * menu's order and words, so a page added to the menu is on every one of these pages, and none names fewer than another.
 */
import type { LinkRow } from './kit';
import { NAV, type NavGroup } from './nav';
import { HC_HOME, HC_NAME, type NavLink } from './site';

const ITEMS: readonly NavLink[] = NAV.filter((n): n is NavGroup => 'items' in n).find((g) => g.label === HC_NAME && g.home === HC_HOME)!.items;

export interface Neighbor {
  href: string;
  label: string;
  current?: boolean;
}

/** The list for a side panel. `here` is the page the reader is on; `under` are pages kept under one of the list, right after it. */
export function hcNeighbors(here: string, under: { of: string; pages: readonly Neighbor[] } | null = null): Neighbor[] {
  // A page the menu itself lists is not listed again under another.
  const listed = new Set(ITEMS.map((n) => n.href));
  return ITEMS.flatMap((n): Neighbor[] => [
    { href: n.href, label: n.label, ...(n.href === here ? { current: true } : {}) },
    ...(under?.of === n.href ? under.pages.filter((p) => !listed.has(p.href)).map((p) => ({ ...p, ...(p.href === here ? { current: true } : {}) })) : []),
  ]);
}

/** The same pages as rows, each with the menu's own note, for a page that has no side panel. */
export const hcNeighborRows = (here: string): LinkRow[] => ITEMS.filter((n) => n.href !== here).map((n): LinkRow => ({ href: n.href, title: n.label, ...(n.note ? { say: n.note } : {}) }));
