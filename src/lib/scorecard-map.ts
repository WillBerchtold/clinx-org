/**
 * The 340B Scorecard's map of states, drawn from state outlines (atlas-map.ts): how each state is inked
 * and the key. The states and what each makes public are in states.ts; this file only draws them.
 * The Scorecard's own page adds its sentences and links in scorecard-hub.ts.
 */
import { atlasMapSvg, type MapShade, type MapTile } from './atlas-map';
import type { StateTile, TileTone } from './state-map';
import { STATE_REGISTRY, statesWith, type ReportingGroup } from './states';

/** The lighter inks of the Scorecard's map: lines where a state's report has one figure for each named entity, dots where it has totals only. */
const GROUP_SHADE: Readonly<Partial<Record<ReportingGroup, MapShade>>> = { 'named-in-state-report': 'lines', 'state-totals': 'dots' };

/**
 * How the Scorecard's map draws one state. A state in the scorecard is inked by what it makes public:
 * solid where each filer's own report is posted, lines where one report names each entity, dots where
 * it has totals only. A state with a reporting law and nothing in the scorecard has a dashed edge.
 */
export function scorecardTile(place: StateTile): MapTile {
  const entry = STATE_REGISTRY[place.code];
  if (entry?.status === 'live' && entry.href) return { tone: 'has', ...(entry.group && GROUP_SHADE[entry.group] ? { shade: GROUP_SHADE[entry.group] } : {}), href: entry.href, label: 'open the scorecard', ring: true, card: true };
  if (entry?.status === 'law') return { tone: 'next', card: true };
  return { tone: 'none' };
}

/** The same map with one ink for every state in the scorecard. */
const plainTile = (place: StateTile): MapTile => {
  const { shade: _shade, ...tile } = scorecardTile(place);
  return tile;
};

/** The key of the Scorecard's map, in the order of the kinds of reporting. */
export const SCORECARD_MAP_KEY: readonly { tone: TileTone; shade?: MapShade; label: string }[] = [
  { tone: 'has', label: "Every filer's report posted" },
  { tone: 'has', shade: 'lines', label: 'A figure per named entity' },
  { tone: 'has', shade: 'dots', label: 'Statewide totals' },
  { tone: 'next', label: 'A reporting law, no report in the scorecard' },
  { tone: 'none', label: 'Not on this page' },
];

export function scorecardMapDesc(): string {
  const live = statesWith('live').map((s) => s.name);
  const law = statesWith('law').map((s) => s.name);
  return (
    `A map of the 50 states and the District of Columbia. In the scorecard: ${live.join(', ') || 'none yet'}.` +
    (law.length > 0 ? ` With a 340B reporting law, not in the scorecard yet: ${law.join(', ')}.` : '')
  );
}

/**
 * The Scorecard's map as inline SVG, with one ink for every state in the scorecard. Live states are links.
 * The same information is given as a list next to the map, so the picture itself is one labelled image.
 */
export function scorecardMapSvg(id: string): string {
  return atlasMapSvg({ id, title: 'States in the 340B Scorecard', desc: scorecardMapDesc(), tile: plainTile });
}
