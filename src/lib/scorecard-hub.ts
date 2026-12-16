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
 * One short sentence for each state on the Scorecard's map, about what is public there today.
 * Each is a shorter form of that state's entry in the registry and says nothing the entry does not. A sentence
 * gives the kind of report and its year; how many the scorecard holds is on the state's row, which adds no sentence of its own.
 */
const MAP_NOTES: Readonly<Record<string, string>> = {
  OH: "Each covered entity's report for calendar year 2025, posted as a workbook.",
  RI: "Each covered entity's own report for calendar year 2025, with every schedule.",
  VT: "Each reporting hospital's one-page financial detail for its 2025 fiscal year. The state marks it draft.",
  MN: "One net 340B revenue figure for each entity the state's reports name, for 2024 and for 2023.",
  ME: "Four totals for the hospitals added together, and two lists of drugs, for fiscal year 2024.",
  ID: "One report for 2025 from the State Controller: all covered entities added together.",
  HI: 'Nothing yet. The first yearly report is due no later than October 1, 2027.',
  IN: "The state's page for these reports held a report file on December 4, 2026.",
  CO: 'No 340B figure is known to be public. The first figures were due to the state on July 1, 2026.',
  WA: 'No report under the law yet. The law took effect on June 11, 2026.',
  IL: 'Nothing is public yet. The first reports can be expected by August 1, 2027.',
};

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
      const text = MAP_NOTES[s.code];
      if (!text) throw new Error(`The Scorecard's map has no sentence for ${s.name}`);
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
