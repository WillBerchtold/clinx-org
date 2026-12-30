/**
 * The map of the health center records, drawn from state outlines (atlas-map.ts): each state and
 * territory whose reports are on ClinX is filled and leads to its list, and the line under the map says
 * how many health centers it has. The counts come from hc-records.ts; this file only draws them.
 */
import { atlasMapSvg, type MapTile } from './atlas-map';
import { centersWord, latestCoverage, listByState, listWords, nextStates, placeInWords, recordsSource, statePath } from './hc-records';
import { MAP_PLACES, type MapCard, type StateTile, type TileTone } from './state-map';

/** How the map draws one place: filled where its reports are here, a dashed edge where they come next. `current` is the page's own place. */
export function recordsTile(place: StateTile, current = ''): MapTile {
  const group = listByState().find((g) => g.code === place.code);
  if (group) return { tone: 'has', href: statePath(place.code), label: `${centersWord(group.rows.length)} with a report here, ${recordsSource().years[0]} to ${recordsSource().latest_year}`, ring: true, current: place.code === current, card: true };
  return { tone: nextStates().has(place.code) ? 'next' : 'none', ...(latestCoverage().has(place.code) ? { card: true } : {}) };
}

/** The key: one entry for each way the map draws a place now. */
export function recordsMapKey(): { tone: TileTone; label: string }[] {
  const shown = new Set(listByState().map((g) => g.code));
  const waiting = [...latestCoverage().keys()].filter((code) => !shown.has(code));
  return [
    { tone: 'has', label: 'Reports shown' },
    ...(waiting.some((code) => nextStates().has(code)) ? [{ tone: 'next' as const, label: 'Coming next' }] : []),
    ...(waiting.some((code) => !nextStates().has(code)) ? [{ tone: 'none' as const, label: 'To be added' }] : []),
  ];
}

/** One line for each place in HRSA's latest file: what that file lists there, and what ClinX shows. */
export function recordsMapCards(): Pick<MapCard, 'code' | 'name' | 'note'>[] {
  const { latest_year: latest, years } = recordsSource();
  const listed = latestCoverage();
  const groups = new Map(listByState().map((g) => [g.code, g]));
  return MAP_PLACES.filter((p) => listed.has(p.code)).map((p) => {
    const group = groups.get(p.code);
    const inFile = `${centersWord(listed.get(p.code)!.healthCenters)} in HRSA's ${latest} file`;
    const here = group ? `${group.rows.length.toLocaleString('en-US')} with a report here, ${years[0]} to ${latest}` : nextStates().has(p.code) ? 'reports coming next' : 'reports not on ClinX yet';
    return { code: p.code, name: p.name, note: `${inFile}; ${here}.` };
  });
}

/** The map. On the page of one state or territory, `current` marks that place. */
export function recordsMapSvg(id: string, current = ''): string {
  const shown = listByState();
  const listed = latestCoverage();
  for (const code of listed.keys()) if (!MAP_PLACES.some((p) => p.code === code)) throw new Error(`coverage.csv lists ${code}, and the map has no place for it`);
  const all = shown.length === listed.size;
  return atlasMapSvg({
    id,
    title: 'Where the health center reports are',
    desc: `${all
      ? 'A map of the states, the District of Columbia and the territories. The health centers of every place on it have their reports on ClinX, and each place leads to its list.'
      : `A map of the states, the District of Columbia and the territories. The places with reports on ClinX are ${listWords(shown.map((g) => g.name))}; each leads to its list.`}${current === '' ? ' The list under the map gives every count.' : ` This page is the list for ${placeInWords(current)}.`}`,
    tile: (place) => recordsTile(place, current),
    territories: true,
  });
}
