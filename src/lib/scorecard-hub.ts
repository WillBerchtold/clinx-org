/**
 * The words and links of the map on the 340B Scorecard's own page: one short sentence for each state with a
 * reporting law, and the map drawn with them. Built on scorecard-map.ts.
 */
import { atlasMapSvg, type MapShade, type MapTile } from './atlas-map';
import { scorecardMapDesc, scorecardTile } from './scorecard-map';
import type { StateTile, TileTone } from './state-map';
import { GROUP_IDS, STATES, STATE_REGISTRY, stateStatus } from './states';

/**
 * On this page a state's sentence stands beside it, so no line under the map repeats it while the state is
 * pointed at. A state with a law and no report opens the official source its row opens: the page where a
 * report would appear, which is what its sentence is about.
 */
function hubTile(place: StateTile): MapTile {
  const tile = { ...scorecardTile(place), card: false };
  const entry = STATE_REGISTRY[place.code];
  const source = entry?.status === 'law' ? entry.sources?.at(-1) : undefined;
  return source ? { ...tile, href: source.href, label: 'open its official source' } : tile;
}

/**
 * Sentences that do not sit on the side nearest their state. Indiana's way down is crowded with the codes of the
 * south-east. Vermont's way east runs through New Hampshire, and Ohio's beside the lines to the small states' codes.
 */
const MAP_NOTE_SIDE: Readonly<Record<string, 'top' | 'bottom'>> = { IN: 'top', VT: 'top', OH: 'bottom' };

/** Under a state's sentence, where its link goes: a report on ClinX, or a page of the state's own. */
export const MAP_NOTE_GO = { report: 'Open the ClinX report', official: "Open the state's own page" } as const;

/**
 * The sentences of the Scorecard's map, in the order of the kinds of reporting, states in the scorecard first.
 * Each is a link to the same place as its state's shape, and says which of the two kinds of place that is.
 */
export function scorecardMapNotes(): { code: string; name: string; text: string; tone: TileTone; shade?: MapShade; href: string; go: string }[] {
  const order = (code: string) => (STATE_REGISTRY[code]!.status === 'live' ? 0 : 10) + GROUP_IDS.indexOf(STATE_REGISTRY[code]!.group!);
  return STATES.filter((s) => stateStatus(s.code) !== 'none')
    .sort((a, b) => order(a.code) - order(b.code) || a.name.localeCompare(b.name, 'en'))
    .map((s) => {
      // The sentence is the registry's own, so the map, the rows and the open file are written from one entry.
      const text = STATE_REGISTRY[s.code]!.mapNote;
      const tile = scorecardTile(s);
      const href = hubTile(s).href;
      if (!href) throw new Error(`The Scorecard's map has no link for ${s.name}`);
      const go = STATE_REGISTRY[s.code]!.status === 'live' ? MAP_NOTE_GO.report : MAP_NOTE_GO.official;
      return { code: s.code, name: s.name, text, tone: tile.tone, ...(tile.shade ? { shade: tile.shade } : {}), href, go };
    });
}

/** The map with each state in the scorecard inked by its kind of reporting, for the page whose key names the kinds. */
export function scorecardHubMapSvg(id: string): string {
  return atlasMapSvg({ id, title: 'States in the 340B Scorecard', desc: scorecardMapDesc(), tile: hubTile });
}

/** The same map with each state's sentence drawn around it, for where the page has the width. */
export function scorecardMapWideSvg(id: string): string {
  return atlasMapSvg({ id, title: 'States in the 340B Scorecard', desc: scorecardMapDesc(), tile: hubTile, notes: scorecardMapNotes().map((n) => ({ ...n, ...(MAP_NOTE_SIDE[n.code] ? { side: MAP_NOTE_SIDE[n.code] } : {}) })) });
}
