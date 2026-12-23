/**
 * The words of the draft: the "Need" part of a health center's application, in the order of HRSA's own list. All of
 * it is for pasting. What the clinic should know and not paste is in notes.ts, on a page of its own.
 *
 * What may be said here, and what may not:
 *
 * - HRSA does not print a count from 1 to 15. The draft says "Withheld" and nothing more: it never works such a count
 *   out, never prints a total beside the ZIP codes and never adds the counts of two ZIP codes or of two health
 *   centers. That holds for any list of ZIP codes. The share of patients in the core is given in coarse words only,
 *   because an exact one, with the health center's own total, would say how many patients are in the withheld rows;
 *   for a list of the clinic's own there is no share at all.
 * - Two years are compared only where both counts are printed. A decline is always said, and never explained.
 * - A sentence compares the place with its state or the country only where the place is worse off by more than the
 *   margins of error. The table shows every figure, and the notes tell the clinic what the sentences left out.
 * - A Census share is left out where its margin of error is half its size or more.
 * - Every sentence with a number has a footnote. What only the clinic knows is a gap in square brackets, and there are
 *   no other square brackets, so a search for one finds every gap.
 * - A sentence that has nothing to say is left out whole.
 */
import { above, besides, clearlyAbove, factsOf, FEW_ZIPS, incomeSaid, MEASURES, number, othersWith, printedOthers, worseThan, type Facts } from './area';
import type { Block, Doc, Piece } from './docx';
import { plainName, plainTown, shortName } from './names';
import { notesFor } from './notes';
import type { Beside, CenterZip, Count, DraftInput, Estimate, People, ShareId, SiteFigures, SpecialId } from './types';
import { about, allOf, borough, count, countCell, counties, day, inWords, isCount, list, margin, percent, shareWords, stateHead, stateName, steady } from './words';

/** Longest list of ZIP codes the first item spells out. */
const MOST_ZIPS = 40;
/** Most counties a sentence names. */
const MOST_COUNTIES = 10;
const MOST_STATES = 3;
const TERRITORIES: ReadonlySet<string> = new Set(['AS', 'DC', 'FM', 'GU', 'MH', 'MP', 'PR', 'PW', 'VI']);
/** A site open this many hours a week is named. */
const LONG_HOURS = 60;
/** Another health center that is gone is named when HRSA printed at least this many patients for it in one ZIP code. */
const GONE_PATIENTS = 100;
const GONE_NAMED = 3;
/** HRSA works out its own patient trend between these years (notice, page 56). */
const TREND = [2022, 2025] as const;

const text = (...pieces: Piece[]): Block => ({ kind: 'text', pieces });
const gap = (words: string): Block => ({ kind: 'gap', text: words });
const heading = (words: string): Block => ({ kind: 'heading', text: words });
const item = (words: string): Block => ({ kind: 'item', text: words });

// ---------------------------------------------------------------------------------------------
// Where a figure comes from, as the footnotes say it

const udsNote = (years: string): string => `HRSA, Uniform Data System (UDS), health center patients by ZIP code, ${years}.`;
const ACS = 'U.S. Census Bureau, American Community Survey, 5-year estimates, 2020 to 2024';

// ---------------------------------------------------------------------------------------------
// 1. Service area

/** Counties by name, or by number in each state where there are too many to name. */
function countiesSaid(zips: readonly CenterZip[]): string {
  const homes = [...new Map(zips.flatMap((z) => (z.county && z.county_state ? [[`${z.county}, ${z.county_state}`, { county: z.county, state: z.county_state }] as const] : []))).values()];
  if (homes.length <= MOST_COUNTIES) return counties(homes);
  const word = ['Parish', 'Municipio'].find((w) => homes.every((h) => h.county.endsWith(` ${w}`)));
  const plural = word === 'Parish' ? 'parishes' : word === 'Municipio' ? 'municipios' : 'counties';
  const states = [...new Set(homes.map((h) => h.state))].map((state) => ({ state, n: homes.filter((h) => h.state === state).length })).sort((a, b) => b.n - a.n);
  if (states.length > MOST_STATES) return `${homes.length} ${plural} in ${states.length} ${states.some((s) => TERRITORIES.has(s.state)) ? 'states and territories' : 'states'}`;
  return list(states.map(({ state, n }, i) => `${inWords(n)}${i ? '' : ` ${plural}`}${states.length > 1 ? ` in ${stateName(state)}` : ''}`));
}
/** Where the ZIP codes lie: towns, counties, or the boroughs of New York City. */
function placesSaid(zips: readonly CenterZip[]): string {
  const cities = [...new Set(zips.flatMap((z) => borough(z) ?? []))];
  const rest = zips.filter((z) => !borough(z));
  const towns = [...new Set(rest.map((z) => z.place).filter((p): p is string => !!p))];
  const inCounties = countiesSaid(rest);
  if (cities.length) return list([...cities, ...(inCounties ? [inCounties] : [])]);
  // The towns are named only when every ZIP code has one; otherwise the counties say it better.
  const allTowns = rest.every((z) => z.place) && towns.length <= FEW_ZIPS;
  if (allTowns && inCounties) return towns.length === 1 && inCounties.includes(' and ') ? `${towns[0]} (${inCounties})` : `${list(towns)}, in ${inCounties}`;
  return allTowns ? list(towns) : inCounties;
}
/** A long list, sorted by borough or county where there are only a few: "19 are in Manhattan (10025, ...) and six in the Bronx (...)". */
function byPlace(zips: readonly CenterZip[]): string {
  const label = (z: CenterZip): string | undefined => borough(z) ?? (z.county && z.county_state ? counties([{ county: z.county, state: z.county_state }]) : undefined);
  const labels = [...new Set(zips.map(label))];
  if (zips.length <= FEW_ZIPS || labels.length < 2 || labels.length > 4 || labels.includes(undefined)) return '';
  const groups = labels.map((l) => ({ l: l!, zips: zips.filter((z) => label(z) === l).map((z) => z.zip) })).sort((a, b) => b.zips.length - a.zips.length);
  return `Of these, ${list(groups.map((g, i) => `${inWords(g.zips.length)}${i ? '' : g.zips.length === 1 ? ' is' : ' are'} in ${g.l} (${g.zips.join(', ')})`))}.`;
}
function boundaries(f: Facts): Block[] {
  const { zips, now, own, center } = f;
  const n = zips.length;
  if (!n) return [];
  const grouped = n <= MOST_ZIPS ? byPlace(zips) : '';
  const named = list(zips.map((z) => z.zip));
  const which = grouped || n > MOST_ZIPS ? `${inWords(n)} ZIP codes` : n === 1 ? `one ZIP code, ${named}` : `${inWords(n)} ZIP codes: ${named}`;
  const pieces: Piece[] = [];
  if (own) pieces.push(`Our service area is ${which}.`);
  else {
    const only = center.zips.filter((z) => f.at(z, now) !== 'not listed').length === 1;
    const share = shareWords(center.core!.holds);
    pieces.push(
      `HRSA prints our ${now} patients by ZIP code. ${only ? `It lists ${which}.` : `Of the patients it prints, ${share} live in ${which}.`} We call ${n === 1 ? 'it our core ZIP code' : 'these our core ZIP codes'}.`,
      { note: `${udsNote(String(now))} HRSA does not print a count from 1 to 15.${only ? '' : ` The core is the fewest ZIP codes that together have at least ${Math.round(center.core!.share_asked)}% of the patients HRSA prints for our ZIP codes.`}` },
    );
  }
  const places = grouped || (placesSaid(zips) && `${n === 1 ? 'It lies' : 'They lie'} in ${placesSaid(zips)}.`);
  if (places) pieces.push(` ${places}`, { note: `U.S. Census Bureau, 2020 ZIP area relationship files, by where most of the land is.` });
  return [text(...pieces)];
}

const openSites = (f: Facts): NonNullable<Facts['center']['sites']> => (f.center.sites ?? []).filter((s) => /Service Delivery Site/.test(s.role) && s.zip);
/** The ZIP codes of the area without a site in HRSA's list, or null where the list has nothing to say. */
function withoutSite(f: Facts): string[] | null {
  const sites = new Set(openSites(f).map((s) => s.zip));
  return sites.size && f.zips.length ? f.zips.map((z) => z.zip).filter((z) => !sites.has(z)) : null;
}
function sites(f: Facts): Block[] {
  const without = withoutSite(f);
  if (!without) return [];
  const inArea = f.zips.map((z) => z.zip).filter((z) => !without.includes(z));
  const outside = [...new Set(openSites(f).map((s) => s.zip))].filter((z) => !inArea.includes(z)).sort();
  const all = [...inArea, ...(outside.length <= FEW_ZIPS ? outside : [])];
  const said =
    !without.length ? `We have at least one site in ${f.zips.length === 1 ? '' : 'each of '}${f.words.all}.`
    : inArea.length > FEW_ZIPS ? `We have sites in ${inWords(inArea.length)} of ${f.words.all}.`
    : all.length ? `We have sites in ${list(all)}.` : '';
  const long = openSites(f).filter((s) => inArea.includes(s.zip) && Number(s.hours_a_week) >= LONG_HOURS);
  const hours = [...new Set(long.map((s) => Number(s.hours_a_week)))].sort((a, b) => b - a).map((h) => {
    const names = [...new Set(long.filter((s) => Number(s.hours_a_week) === h).map((s) => plainName(s.name)))];
    return `${list(names)} ${names.length === 1 ? 'is' : 'are'} open ${h} hours a week`;
  });
  if (!said) return [];
  const source = f.center.sources.find((s) => s.id === 'sites');
  return [text(`${said}${hours.length && long.length <= 3 ? ` ${list(hours)}.` : ''}`, { note: `HRSA, health center service delivery sites${source ? `, copied ${day(source.copied)}` : ''}.` })];
}
function accessGap(f: Facts): Block {
  const without = withoutSite(f);
  const ask = !without ? 'your sites, hours, travel times and transit' : 'travel times and transit';
  const reach = !without?.length ? '' : `. Say how people in ${without.length <= FEW_ZIPS ? list(without) : `the ${inWords(without.length)} ${f.words.zips} where HRSA’s list shows no site of yours`} reach you${without.length <= FEW_ZIPS ? '; HRSA’s list shows no site of yours there' : ''}`;
  return gap(`how the boundaries make services accessible to residents, with ${ask}${reach}`);
}

// ---------------------------------------------------------------------------------------------
// 2. Health care needs

const compared = (rows: readonly { where: string; share: Estimate }[], named = true): string => `compared with ${list(rows.map((r) => `${r.share[0]!.toFixed(1)}%${named ? ` in ${r.where}` : ''}`))}`;
const residents = (e: Estimate, share: Estimate): string => `${count(e[0]!)}${margin(e[1], 0)} people, ${percent(share as readonly [number, number | null])}`;

/** The three ZIP codes with the largest shares among those above what they are set beside. */
function zipShares(f: Facts, id: ShareId, beside: readonly Estimate[]): { zip: CenterZip; share: readonly [number, number | null] }[] {
  return f.zips
    .flatMap((zip) => {
      const share = zip.zcta ? f.center.people?.[zip.zcta]?.shares[id] : undefined;
      return steady(share) && beside.length && beside.every((b) => above(share, b)) ? [{ zip, share }] : [];
    })
    .sort((a, b) => b.share[0] - a.share[0])
    .slice(0, 3);
}
const zipList = (rows: ReturnType<typeof zipShares>): string => list(rows.map((r) => `${percent(r.share, false)} in ${r.zip.zip}`));
const zipNote = (parts: readonly { table: string; rows: ReturnType<typeof zipShares> }[]): Piece => ({
  note: `${ACS}, for single ZIP areas, with margins of error at 90% confidence. ${parts.map((p) => `Table ${p.table}: ${p.rows.map((r) => `${r.zip.zip}, ${percent(r.share)}`).join('; ')}.`).join(' ')}`,
});

/** Where the place as a whole is no worse off, a ZIP code is named when its share is at least this many times the state's. */
const WELL_ABOVE = 1.5;
/** The need the Census figures show: for the whole place where it is worse off, and otherwise for the ZIP codes that are. */
function residentsNeed(f: Facts): Piece[] {
  const p = f.people;
  if (!p) return [];
  const worse = MEASURES.flatMap((m) => {
    const than = worseThan(f, m.id, p.shares[m.id]);
    return than.length ? [{ m, than }] : [];
  });
  const see: Piece[] = [' ', { see: 'people' }, ' has the rest.'];
  if (worse.length) {
    let places = '';
    const said = worse.map(({ m, than }, i) => {
      const share = percent(p.shares[m.id] as readonly [number, number | null], false);
      const where = than.map((t) => t.where).join();
      const named = where !== places;
      places = where;
      if (m.itself && worse[i - 1]?.m.id === 'below_200') return `The share ${m.itself} is ${share}, ${compared(than, named)}.`;
      const people = `About ${about(p[m.id][0]!)} people ${i ? '' : `in ${f.words.place} `}${m.people}`;
      return i ? `${people}: ${share}, ${compared(than, named)}.` : `${people}. That is ${share} of residents, ${compared(than, named)}.`;
    });
    const first = worse[0]!.m;
    const zips = f.zips.length > 1 ? zipShares(f, first.id, [p.shares[first.id]!]) : [];
    const note = `${ACS}, tables ${list(worse.map(({ m }) => m.table))}, for the ZIP areas the Census Bureau drew for ${f.words.place}, taken together. With margins of error at 90% confidence: ${worse.map(({ m }) => `${residents(p[m.id], p.shares[m.id]!)} ${m.share}`).join('; ')}. The shares are of the people whose income, or insurance, the Bureau asks about.`;
    return [said.join(' '), { note: note.replace(/tables (\w+), for/, 'table $1, for') }, ...(zips.length ? [` The share ${first.share} is ${zipList(zips)}.`, zipNote([{ table: first.table, rows: zips }])] : []), ...see];
  }
  if (f.zips.length > 1) {
    const parts = (['below_100', 'below_200', 'uninsured'] as const).flatMap((id) => {
      const m = MEASURES.find((x) => x.id === id)!;
      const than = besides(f, id).slice(0, 1);
      const rows = zipShares(f, id, than.map((t) => t.share)).filter((r) => r.share[0] >= WELL_ABOVE * than[0]!.share[0]!);
      return rows.length ? [{ m, table: m.table, than, rows }] : [];
    });
    // Twice the poverty line says little where the line itself is already given.
    const used = parts.filter((x) => x.m.id !== 'below_200' || !parts.some((y) => y.m.id === 'below_100'));
    if (used.length) {
      const said = used.map(({ m, than, rows }) => {
        const [only] = rows;
        const county = only!.zip.county && !borough(only!.zip) ? `, in ${counties([{ county: only!.zip.county, state: '' }])},` : '';
        return rows.length === 1 ? `In ${only!.zip.zip}${county} ${percent(only!.share, false)} of residents ${m.people}, ${compared(than)}.` : `The share ${m.share} is ${zipList(rows)}, ${compared(than)}.`;
      });
      return [`Need is uneven across ${f.words.all}. ${said.join(' ')}`, zipNote(used), ...see];
    }
  }
  return [{ see: 'people' }, ` gives the income, insurance and language of the people who live in ${f.words.place}.`];
}

function peopleTable(f: Facts): Block[] {
  const p = f.people;
  if (!p) return [];
  const { state = null, country = null } = f.center.people_places ?? {};
  type Shown = Pick<People, 'shares' | 'total'>;
  const cols: [string, Shown][] = [[f.words.head, p], ...(state ? [[stateHead(f.center.state), state] as [string, Shown]] : []), ...(country ? [['United States', country] as [string, Shown]] : [])];
  const total = (e: Estimate): string => (e[0] === null ? 'Not shown' : count(e[0]) + margin(e[1], 0));
  const share = (id: ShareId) => (x: Shown): string => {
    const e = x.shares[id];
    return steady(e) ? percent(e) : 'Not shown';
  };
  const lines: [string, (x: Shown) => string][] = [
    ['People', (x) => total(x.total)],
    ['Below the federal poverty line', share('below_100')],
    ['Below twice the poverty line', share('below_200')],
    ['No health insurance', share('uninsured')],
    ['Language other than English at home', share('other_language')],
    ['English spoken less than very well', share('english_less_than_very_well')],
  ];
  const rows = lines.map(([label, read]) => [label, ...cols.map(([, x]) => read(x))]);
  const without = f.zips.filter((z) => !z.zcta || !f.center.people?.[z.zcta]).map((z) => z.zip);
  const missing = without.length > FEW_ZIPS ? `${inWords(without.length)} of the ZIP codes` : list(without);
  const words = [
    'The ± is the margin of error at 90% confidence. Where there is no ±, the margin rounds to zero or the Bureau gives none. The poverty line is the Census Bureau’s own, not the HHS guideline used for sliding fees. The two language rows count people aged 5 and over.',
    rows.some((r) => r.includes('Not shown')) && 'Not shown: the margin is half the figure or more.',
    without.length > 0 && `The Census Bureau has no ZIP area for ${missing}, so ${without.length === 1 ? 'it is' : 'they are'} not in these figures.`,
  ].filter((w): w is string => !!w);
  return [
    {
      kind: 'table',
      id: 'people',
      caption: `The people who live in ${f.words.place}`,
      note: `${ACS}, tables B01003, B17025, C17002, B27020 and B06007.${p.zctas.length > 1 ? ' Margins for the ZIP areas together are worked out from each area’s own, the way the Bureau describes.' : ''}`,
      about: `Income, insurance and language in ${f.words.place}, beside ${list(cols.slice(1).map(([name]) => name)) || 'nothing else'}.`,
      columns: [{ head: 'Measure', wide: 37 }, ...cols.map(([head]) => ({ head, wide: 21, number: true }))],
      rows,
    },
    text(words.join(' ')),
  ];
}

/** What "similar" means, whole in each footnote that needs it, so any sentence may be deleted without the others. */
const similar = (f: Facts, alike: { peers: number }): string =>
  `Similar means ${f.center.setting ? `${f.center.setting.toLowerCase()} like us` : 'in the same setting'}, half to twice our patients, and shares of uninsured and of Medicaid patients within 10 percentage points of ours; ${count(alike.peers)} health centers meet all four. In the middle half, a quarter of them are lower and a quarter are higher.`;
function ownIncome(f: Facts, site: SiteFigures | null): Block[] {
  const alike = site?.alike;
  const row = alike?.rows.find((r) => r.id === 'poverty');
  if (!alike || !row || !incomeSaid(row)) return [];
  const over = clearlyAbove(row);
  return [text(`Of our patients whose income is known, ${row.own} had ${row.label} in ${alike.year}.${over ? ` That is above the middle half of similar health centers (${row.low} to ${row.high}).` : ''}`, { note: `HRSA, UDS ${alike.year}, ${row.where}.${over ? ` ${similar(f, alike)}` : ''}` })];
}

const SPECIAL: Readonly<Record<SpecialId, { serve: string; where: string }>> = {
  homeless: { serve: 'people experiencing homelessness', where: 'Table 4, line 23' },
  farmworkers: { serve: 'migratory and seasonal agricultural workers and their families', where: 'Table 4, line 16' },
  housing: { serve: 'residents of public housing', where: '' },
};
function special(site: SiteFigures | null): Block[] {
  const own = site?.own;
  const plain = 'the needs of any special medically underserved population the SAAT lists for the service area';
  if (!own?.special.length) return [gap(plain)];
  const said = own.special.map((s, i) => `We ${i ? 'also ' : ''}receive funds to serve ${SPECIAL[s.id].serve}${s.served ? `, and in ${own.year} we served ${count(s.served)} of them` : ''}.`);
  const lines = own.special.flatMap((s) => (s.served ? [SPECIAL[s.id].where] : []));
  return [
    text(said.join(' '), { note: `HRSA, UDS ${own.year}, ${list(['health center information', ...lines])}.` }),
    gap('what they need that other patients do not, and any other population the SAAT lists'),
  ];
}

/** "Table 6A, lines 9, 11, 20a and 20b, column b" where the rows share a table and a column. */
function linesOf(rows: readonly { where: string }[]): string {
  const parts = rows.map((r) => /^(Table \w+), line (\w+), (column \w)$/.exec(r.where));
  const [first] = parts;
  if (rows.length < 2 || !first || parts.some((p) => p?.[1] !== first[1] || p?.[3] !== first[3])) return list(rows.map((r) => r.where));
  const lines = parts.map((p) => p![2]!).sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));
  return `${first[1]}, lines ${list(lines)}, ${first[3]}`;
}
function conditions(f: Facts, site: SiteFigures | null): Block[] {
  const alike = site?.alike;
  const rows = alike?.rows.filter((r) => r.id !== 'poverty') ?? [];
  if (!alike || !rows.length) return [];
  const over = rows.filter(clearlyAbove);
  const more = over.length ? ` The ${over.length === 1 ? 'share' : 'shares'} with ${list(over.map((r) => r.label))} ${over.length === 1 ? 'is' : 'are'} above the middle half of similar health centers (${list(over.map((r) => `${r.low} to ${r.high}`))}${over.length > 1 ? ', in that order' : ''}).` : '';
  return [
    text(`In ${alike.year}, ${list(rows.map((r, i) => `${r.own} ${i ? '' : 'of our patients had a diagnosis '}of ${r.label}`))}.${more}`, {
      note: `HRSA, UDS ${alike.year}, ${linesOf(rows)}. The shares are of all our patients, children included.${over.length ? ` ${similar(f, alike)}` : ''}`,
    }),
  ];
}
function screening(site: SiteFigures | null): Block[] {
  const own = site?.own;
  if (!own) return [];
  const { colorectal, breast, cervical } = own.screening;
  const women = [breast && `${breast} of women aged 52 to 74 had a mammogram`, cervical && `${cervical} of women aged 24 to 64 were screened for cervical cancer`].filter((x): x is string => !!x);
  const said = [colorectal && `In ${own.year}, ${colorectal} of our patients aged 46 to 75 were up to date on colorectal cancer screening.`, women.length > 0 && `${colorectal ? 'Among' : `In ${own.year}, among`} our patients, ${list(women)}.`].filter((x): x is string => !!x);
  if (!said.length) return [];
  const lines = [cervical && '11', breast && '11a', colorectal && '19'].filter((x): x is string => !!x);
  return [text(said.join(' '), { note: `HRSA, UDS ${own.year}, Table 6B, ${lines.length === 1 ? 'line' : 'lines'} ${list(lines)}, as shares of the records reviewed.` })];
}

function insurance(f: Facts, site: SiteFigures | null): Block[] {
  const ins = site?.insurance;
  if (!ins) return [];
  const { uninsured, medicaid } = ins;
  const lead = `In ${ins.year}, `;
  const across = (b: Beside): string => (b.state ? `Across the reports of HRSA-funded health centers in ${stateName(f.center.state)} the share was ${b.state}, and nationwide ${b.country}.` : `Across the reports of all HRSA-funded health centers the share was ${b.country}.`);
  // The second sentence leans on the first for what its two figures are.
  const alike = !!uninsured && !!medicaid && !uninsured.state === !medicaid.state;
  const said = [
    uninsured && `${lead}${uninsured.own} of our patients had no insurance. ${across(uninsured)}`,
    medicaid && `${uninsured ? 'Medicaid' : `${lead}Medicaid`} covered ${medicaid.own} of our patients${alike ? `, compared with ${list([medicaid.state, medicaid.country].filter((x): x is string => !!x))}.` : `. ${across(medicaid)}`}`,
  ].filter((x): x is string => !!x);
  if (!said.length) return [];
  const state = uninsured?.state ?? medicaid?.state;
  const lines = uninsured && medicaid ? 'lines 7 and 8' : uninsured ? 'line 7' : 'line 8';
  return [text(said.join(' '), { note: `HRSA, UDS ${ins.year}, Table 4, ${lines}. ${state ? 'State and national shares are' : 'The national share is'} from all HRSA-funded health centers’ reports taken together. A person seen at two health centers is in both reports.${state ? ' The state’s share is a whole percent, since HRSA withholds small counts.' : ''}` })];
}

/** A language is named when this many people, or one in twenty where that is fewer, speak it and speak English less than very well. */
const MANY_SPEAKERS = 1000;
/** The two largest languages of the place. "Other" groups say nothing to a reader. */
function largestLanguages(f: Facts): { name: string; people: number; less: number }[] {
  const rows = f.people?.languages ?? (f.own ? [] : (f.center.people_core?.languages ?? []).map((l) => [l.name, l.people, l.english_less_than_very_well] as const));
  return rows
    .filter(([name, people, less]) => !/^other\b/i.test(name) && steady(people) && steady(less) && less[0] >= Math.min(MANY_SPEAKERS, (f.people?.aged_5_up[0] ?? 0) / 20))
    .map(([name, people, less]) => ({ name: name.replace('(incl. ', '(including '), people: people[0]!, less: less[0]! }))
    .sort((a, b) => b.people - a.people)
    .slice(0, 2);
}
/** Language is a need where one patient in ten has limited English, or where the place has more people who do than its state. */
const LIMITED_ENGLISH = 10;
/** The place's share counts as a need from this many percent on; 1.1% beside a state's 0.9% is none. */
const PLACE_LIMITED_ENGLISH = 5;
function languages(f: Facts, site: SiteFigures | null): Block[] {
  const own = site?.own;
  const english = own?.english;
  const less = f.people?.shares.english_less_than_very_well;
  const worse = (less?.[0] ?? 0) >= PLACE_LIMITED_ENGLISH ? worseThan(f, 'english_less_than_very_well', less) : [];
  if (!(english ? number(english) >= LIMITED_ENGLISH : false) && !worse.length) return [];
  const pieces: Piece[] = [];
  if (english) pieces.push(number(english) > 50 && number(english) < 60 ? `More than half of our patients (${english}) had limited English proficiency in ${own!.year}.` : `In ${own!.year}, ${english} of our patients had limited English proficiency.`, { note: `HRSA, UDS ${own!.year}, Table 3B, line 12.` });
  if (f.people && worse.length) {
    const p = f.people;
    const [id, home] = ['english_less_than_very_well', 'other_language'] as const;
    const than = worseThan(f, home, p.shares[home]);
    const said = than.length ? [`In ${f.words.place}, ${percent(p.shares[home] as readonly [number, number], false)} of people aged 5 and over speak a language other than English at home, ${compared(than)}.`, ` The share who speak English less than very well is ${percent(p.shares[id] as readonly [number, number], false)}, ${compared(worse, worse.length !== than.length)}.`] : [`In ${f.words.place}, ${percent(p.shares[id] as readonly [number, number], false)} of people aged 5 and over speak English less than very well, ${compared(worse)}.`];
    const named = largestLanguages(f);
    const tongues = named.map((l, i) => ` About ${about(l.people)}${i ? '' : ' people'} speak ${l.name}, and about ${about(l.less)} of them speak English less than very well.`).join('');
    pieces.push(`${pieces.length ? ' ' : ''}${said.join('')}${tongues}`, { note: `${ACS}, ${named.length ? 'tables B06007 and C16001' : 'table B06007'}, for people aged 5 and over in the ZIP areas taken together: ${[...(than.length ? [home] : []), id].map((x) => `${residents(p[x], p.shares[x]!)}`).join('; ')}.` });
  }
  return [text(...pieces)];
}

// ---------------------------------------------------------------------------------------------
// 3. Changes in the landscape

function others(f: Facts): Block[] {
  if (!f.zips.length) return [];
  const { now, then } = f;
  const note: Piece = { note: `HRSA, UDS, patients by ZIP code, ${then === null ? now : `${then} and ${now}`}, reports of all health centers with a Health Center Program award. Look-alikes, hospitals and private practices are not in the file.` };
  const listed = othersWith(f, (o) => f.at(o, now) !== 'not listed' && (then === null || f.at(o, then) !== 'not listed'));
  const everywhere = listed.filter((o) => o.zips.length === f.zips.length);
  const said = (rows: typeof listed, verb: string): string => {
    const home = rows.every((o) => o.center.state === f.center.state) ? ` in ${stateName(f.center.state)}` : '';
    return `${inWords(rows.length)} other ${rows.length === 1 ? 'health center' : 'health centers'}${home} ${verb}`;
  };
  const n = f.zips.length;
  const every = n === 1 ? f.words.all : f.own ? `${allOf(n)} ZIP codes of our service area` : `${allOf(n)} of our core ZIP codes`;
  if (everywhere.length) return [text(`${then === null ? `In ${now}` : `In both ${then} and ${now}`}, ${said(everywhere, 'reported patients in')} ${every}.`, note)];
  const printed = printedOthers(f);
  const any = n === 1 ? f.words.all : `at least one of ${f.words.all}`;
  return [text(printed.length ? `In ${now}, ${said(printed, 'had')} a printed count of patients in ${any}.` : `In ${now}, HRSA prints no count of patients in ${any} for any other health center.`, note)];
}

/** Health centers that had patients here and are not in HRSA's latest reports. The strongest change a file can show. */
function gone(f: Facts, site: SiteFigures | null): Block[] {
  const years = f.center.years;
  // Only the ZIP codes of its last report: a center may have left some of them years before.
  const lastOf = (o: { center: number }): number | undefined => site?.gone[f.center.centers[o.center]!.key];
  const inLast = (o: { center: number; patients: readonly Count[] }): Count | undefined => o.patients[years.indexOf(lastOf(o) ?? 0)];
  const left = othersWith(f, (o) => (inLast(o) ?? 'not listed') !== 'not listed')
    .flatMap((o) => {
      const last = site!.gone[o.center.key]!;
      const printed = f.zips.some((z) => z.others.some((x) => {
        const c = f.center.centers[x.center] === o.center ? inLast(x) : undefined;
        return isCount(c) && c >= GONE_PATIENTS;
      }));
      return printed ? [{ ...o, last }] : [];
    })
    .sort((a, b) => b.zips.length - a.zips.length || b.last - a.last)
    .slice(0, GONE_NAMED);
  if (!left.length) return [];
  const said = left.map(({ center, zips, last }) => {
    const town = `${plainTown(center.city)}${center.state === f.center.state ? '' : `, ${stateHead(center.state)}`}`;
    const which = f.zips.length === 1 ? f.words.all : `${inWords(zips.length)} of ${f.words.all}${zips.length <= FEW_ZIPS ? ` (${list(zips)})` : ''}`;
    const after = years.filter((y) => y > last);
    return `${shortName(center.name).name}, of ${town}, listed patients in ${which} in its ${last} report. It is not in HRSA’s ${after.length > 2 ? 'reports after that' : `${list(after.map(String), 'or')} ${after.length === 1 ? 'report' : 'reports'}`}.`;
  });
  const all = [...new Set(left.flatMap((o) => o.zips))];
  const here = all.filter((zip) => f.at(f.zips.find((z) => z.zip === zip)!, f.now) !== 'not listed');
  const those = all.length === 1 ? `that ZIP code` : here.length === all.length ? `${allOf(all.length)} of those ZIP codes` : `${inWords(here.length)} of those ${inWords(all.length)} ZIP codes`;
  return [
    text(`${said.join(' ')}${here.length ? ` We now report patients in ${those}.` : ''}`, { note: `HRSA, UDS, patients by ZIP code, ${years[0]} to ${f.now}, reports of all health centers with a Health Center Program award.` }),
    gap('what happened, and how patients kept their care'),
  ];
}
function workRule(site: SiteFigures | null): Block[] {
  const rule = site?.workRule;
  if (!rule?.text) return [];
  const adults = site?.own?.medicaidAdults;
  return [
    text(rule.text, { note: `${rule.by}.` }, ...(adults ? [` In ${site!.own!.year}, Medicaid was the main insurance of ${count(adults)} of our adult patients.`, { note: `HRSA, UDS ${site!.own!.year}, Table 4, line 8, column b.` }] : [])),
    gap('how many of your adult patients the rule could reach, and how you will help them keep coverage'),
  ];
}

// ---------------------------------------------------------------------------------------------
// 4d. Changes since the last application

interface Pair {
  zip: string;
  a: number;
  b: number;
}
const pairsOf = (f: Facts, from: number): Pair[] =>
  f.zips.flatMap((z) => {
    const [a, b] = [f.at(z, from), f.at(z, f.now)];
    return isCount(a) && isCount(b) ? [{ zip: z.zip, a, b }] : [];
  });
const falls = (pairs: readonly Pair[]): Pair[] => pairs.filter((p) => p.b < p.a).sort((x, y) => y.a - y.b - (x.a - x.b));
const pairSaid = (p: Pair): string => `${p.zip} (${count(p.a)} to ${count(p.b)})`;
/** The ZIP codes with fewer patients: all of them where they are few, otherwise the three with the largest difference. */
function fallsSaid(f: Facts, down: readonly Pair[]): string {
  const order = new Map(f.zips.map((z, i) => [z.zip, i]));
  return down.length > FEW_ZIPS ? `, among them ${list(down.slice(0, 3).map(pairSaid))}` : `: ${list([...down].sort((x, y) => order.get(x.zip)! - order.get(y.zip)!).map(pairSaid))}`;
}
function trend(f: Facts): Block[] {
  if (f.then === null) return [];
  const { then, now, before } = f;
  const pieces: string[] = [];
  const since = pairsOf(f, then);
  let saidOfAll = false;
  const said = (pairs: readonly Pair[], lead: string, words: { up: string; down: string; same: string }): string => {
    const down = falls(pairs);
    const [up, same, n] = [pairs.filter((p) => p.b > p.a).length, pairs.filter((p) => p.b === p.a).length, pairs.length];
    const whole = n === f.zips.length;
    // The second sentence says it again only where the first was about fewer ZIP codes.
    const of = whole && saidOfAll ? '' : ` of ${whole ? f.words.all : `the ${inWords(n)} ${f.words.zips} with a printed count in both years`}`;
    saidOfAll = whole;
    if (n === 1) return `${lead} ${down.length ? words.down : up ? words.up : words.same} in ${pairSaid(pairs[0]!)}${whole ? '' : `, the only ${f.words.zips.replace(/codes$/, 'code')} with a printed count in both years`}.`;
    const parts = ([[words.up, up, ''], [words.same, same, ''], [words.down, down.length, down.length ? fallsSaid(f, down) : '']] as const).filter(([, many]) => many > 0);
    return `${lead} ${list(parts.map(([word, many, names], i) => `${word} in ${many === n ? 'each' : inWords(many)}${i ? '' : of}${names}`))}.`;
  };
  if (since.length) pieces.push(said(since, `Compared with ${then}, our patient count in ${now} is`, { up: 'higher', down: 'lower', same: 'the same' }));
  const recent = before !== null && before !== then ? pairsOf(f, before) : [];
  if (recent.length) pieces.push(said(recent, `From ${before} to ${now} it`, { up: 'rose', down: 'fell', same: 'stayed the same' }));
  if (!pieces.length) return [];
  return [text(`${pieces.join(' ')} `, { see: 'patients' }, ' has every year.', { note: udsNote(list([...new Set([then, ...(recent.length ? [before!] : []), now])].map(String))) })];
}
function trendGap(f: Facts): Block {
  const { then, now, before } = f;
  if (then === null || before === null) return gap('the changes in your service area and in your patients since your last application, from your UDS reports, the reasons for the trend, and the reasons for any decline');
  const [recent, since] = [falls(pairsOf(f, before)).length > 0, falls(pairsOf(f, then)).length > 0];
  const from = recent ? before : then;
  const why = recent || since ? `why patients fell from ${from} to ${now} in ${f.zips.length === 1 ? 'this ZIP code' : 'these ZIP codes'} and what you are doing about it` : `what is behind your patient trend from ${then} to ${now}`;
  const years = f.center.report_years;
  const formula = years.includes(TREND[0]) && years.includes(TREND[1]) ? `. Give your trend from ${TREND[0]} to ${TREND[1]} in percent, the way HRSA works it out (notice, page 56)` : '';
  return gap(`${why}${formula}`);
}
/** Longest table with one row for each ZIP code; a longer one is set in two blocks side by side. */
const ONE_BLOCK = 14;
function patientsTable(f: Facts): Block[] {
  const { zips, center, now } = f;
  // The years before the center's first report would be columns of words.
  const years = center.years.filter((y) => y >= Math.min(...center.report_years));
  const span = years.length > 1 ? `${years[0]} to ${now}` : String(now);
  const cell = (z: CenterZip, y: number): string => (center.report_years.includes(y) ? countCell(f.at(z, y)) : 'No report');
  // A ZIP code with no printed count in any year would be a row of words.
  const shown = zips.filter((z) => z.patients.some(isCount));
  if (!shown.length) return [];
  const states = new Set(shown.map((z) => z.county_state).filter(Boolean));
  const homes = new Set(shown.map((z) => `${z.county}, ${z.county_state}`));
  const towns = shown.every((z) => borough(z) ?? z.place) && (homes.size === 1 || shown.every(borough));
  const where = (z: CenterZip): string => (towns ? (borough(z)?.replace(/^the /, '') ?? z.place!) : z.county ? z.county + (states.size > 1 && z.county_state ? `, ${z.county_state}` : '') : 'No Census ZIP area');
  const rows = shown.map((z) => years.map((y) => cell(z, y)));
  const used = new Set(rows.flat());
  const plain = [...used].every((c) => /^[\d,]+$/.test(c));
  const half = Math.ceil(shown.length / 2);
  const twice = shown.length > ONE_BLOCK && plain;
  const block = (i: number): string[] => (shown[i] ? [shown[i].zip, ...rows[i]!] : ['', ...years.map(() => '')]);
  const head = (wide: number, apart = false) => [{ head: 'ZIP code', wide, apart }, ...years.map((y) => ({ head: String(y), wide: 11, number: true }))];
  const left = zips.length - shown.length;
  const words = [
    used.has('Withheld') && 'Withheld: HRSA does not print a count from 1 to 15.',
    used.has('Not listed') && 'Not listed: our report for the year does not name the ZIP code.',
    used.has('No entry') && 'No entry: the count is blank in HRSA’s file.',
    used.has('No report') && 'No report: HRSA’s file has no report from us for the year.',
    left > 0 && `HRSA prints no count in any of these years for ${left <= FEW_ZIPS ? list(zips.filter((z) => !shown.includes(z)).map((z) => z.zip)) : `${inWords(left)} other ZIP codes of the area`}.`,
  ].filter((w): w is string => !!w);
  return [
    {
      kind: 'table',
      id: 'patients',
      caption: `Our patients by ${f.own ? 'ZIP code' : 'core ZIP code'}, ${span}`,
      note: udsNote(span),
      about: `The patients HRSA prints for each ${f.own ? 'ZIP code of the service area' : 'core ZIP code'} in each year${twice ? ', in two blocks side by side' : ''}.`,
      columns: twice ? [...head(16), ...head(19, true)] : [{ head: 'ZIP code', wide: 12 }, { head: towns ? (shown.every(borough) ? 'Borough' : 'Town with most of the land') : 'County', wide: 33 }, ...head(0).slice(1)],
      rows: twice ? Array.from({ length: half }, (_, i) => [...block(i), ...block(i + half)]) : shown.map((z, i) => [z.zip, where(z), ...rows[i]!]),
      tight: twice,
    },
    ...(words.length ? [text(words.join(' '))] : []),
  ];
}

// ---------------------------------------------------------------------------------------------
// The whole draft

export function needDraft(input: DraftInput): Doc {
  const { center, site, map } = input;
  const f = factsOf(input);
  const need = residentsNeed(f);
  const setting = center.setting.toLowerCase();
  const table = patientsTable(f);
  const change = table.length ? trend(f) : [];

  const body: Block[] = [
    heading('1. Service area'),
    item('a. Boundaries'),
    ...boundaries(f),
    gap('the boundaries of your service area, and which ZIP codes are on your Form 5B'),
    ...(map ? [{ kind: 'picture', id: 'map', caption: `Our patients in ${f.now}, by ZIP code`, note: `${udsNote(String(f.now))} ZIP areas: U.S. Census Bureau, 2020.`, alt: map.alt, png: map.png } satisfies Block] : []),
    item('b. Opportunity Zone'),
    gap('whether any part of the service area is in an Opportunity Zone'),
    item('c. Access for residents'),
    ...sites(f),
    accessGap(f),
    item('d. Political subdivisions, school districts and programs'),
    gap('how their overlap affects access to primary and preventive care in the service area'),
    item('e. Annual review'),
    gap('how you review the service area each year to see where patients live, what health resources there are, and what need is not met'),
    item('f. Urban or rural'),
    gap(`${setting ? `HRSA’s ${f.now} file lists you as ${setting}. If` : 'if'} Form 1A and the SAAT agree, write “Our selection on Form 1A matches the SAAT.” If not, say why, with sources`),

    heading('2. Health care needs'),
    ...(need.length ? [text(...need)] : [gap('income, insurance and language of the people in your service area, with the source')]),
    ...peopleTable(f),
    ...ownIncome(f, site),
    ...special(site),
    item('a. Primary and preventive care'),
    ...conditions(f, site),
    ...screening(site),
    gap('what your needs assessment shows about chronic disease, prevention, cancer screening, nutrition, mental health and substance use'),
    item('b. Patient support services'),
    ...insurance(f, site),
    ...languages(f, site),
    gap('needs for outreach, case management, referrals, health education, transportation, language help and enrollment in insurance'),
    item('c. Other needs'),
    gap('any other need that affects health or the use of primary care'),

    heading('3. Changes in the local health care landscape'),
    ...gone(f, site),
    ...others(f),
    gap('the need that health centers here do not meet: waits for a first visit, closed panels, services no one offers, and the low-income residents no health center serves, if the data table you make in HRSA’s GeoCare Navigator for Attachment 1 gives it'),
    ...workRule(site),
    gap('other openings, closings and changes in services near you, recent or likely, and what they may mean for the people you serve'),

    heading('4. Patients'),
    item('a. Patients we project to serve'),
    gap('We project to serve ___ patients in ___. The SAAT Patient Target is ___. We reached our number from ___. If the two differ, say why. Under 95% of the target, the funding request goes down; under 75%, a proposal is not eligible (notice, pages 7 and 8)'),
    item('b. Patients by service type'),
    gap('the projection for each service type on Form 1A, and how you reached it'),
    item('c. Special medically underserved populations'),
    gap('the projection for each population the SAAT lists, and how you reached it'),
    item('d. Changes since our last application'),
    ...change,
    ...table,
    trendGap(f),

    heading('5. Community'),
    item('a. Work with community partners'),
    gap('how you and your partners looked at the needs, strengths, opportunities and priorities of the community. Give the date of your last needs assessment, the partners who took part, what it put first, and when you will update it'),
    item('b. Scope of Project'),
    gap('how you will update it as needs for more services appear'),
    item('c. Patient and community input'),
    gap('how you will use it to improve your services'),
  ];
  const gaps = body.filter((b) => b.kind === 'gap').length;
  return {
    title: `Draft of the Need section, ${shortName(center.name).name}`,
    date: center.made,
    blocks: [{ kind: 'section', text: 'Need' }, ...body, ...notesFor(f, input, gaps, need.some((p) => typeof p === 'object' && 'note' in p && p.note.includes('for single ZIP areas') && p.note.includes('B27020')))],
  };
}
