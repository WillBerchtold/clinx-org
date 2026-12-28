/**
 * The last page of the draft: what the clinic should know and not paste. It names the figures that do not argue need,
 * since a reviewer can look them up, and holds the lists and web addresses an application has no room for.
 *
 * The rules of need.ts hold here too: no withheld count, no total, no share of a core, no sum of patients. There are
 * no square brackets on this page, so a search for one still finds only the gaps.
 */
import { above, besides, FEW_ZIPS, incomeSaid, isHere, MEASURES, namesCounty, number, printedOthers, type Facts } from './area';
import type { Block } from './docx';
import { plainTown, shortName } from './names';
import type { AreaChange, DraftInput, Estimate, ShareId, SiteFigures, Source } from './types';
import { allOf, capital, counties, count, day, inWords, list, percent, stateHead, steady } from './words';

/** The notes speak to the clinic: "your core ZIP codes". */
const yours = (words: string): string => words.replace(/\bour\b/, 'your');
const MOST_CENTERS = 15;
/** Changes to shortage areas of one kind that the page lists, the latest first. */
const MOST_AREAS = 8;

/** An address needs no "State" after New York. HRSA's file has Palau as the town and the state. */
const townAndState = (c: { city: string; state: string }): string => (c.state === 'PW' && plainTown(c.city) === 'Palau' ? 'Palau' : `${plainTown(c.city)}, ${stateHead(c.state).replace(/ State$/, '')}`);
const text = (words: string, withNext = false): Block => ({ kind: 'text', pieces: [words], withNext });
const heading = (words: string): Block => ({ kind: 'heading', text: words });

function zipNotes(f: Facts): Block[] {
  const { zips, unknown, own, center } = f;
  const first = center.years[0]!;
  const said: string[] = [];
  if (zips.length) said.push(`Every figure about the area is for ${zips.length === 1 ? 'this ZIP code' : `these ${inWords(zips.length)} ZIP codes`}: ${list(zips.map((z) => z.zip))}. If your Form 5B lists others, the figures are for the wrong area. Change the list on the map and make the draft again.`);
  else if (!own) said.push(`HRSA prints no count of your patients by ZIP code for ${f.now}, so the draft has no figures about an area. Pick the ZIP codes of your Form 5B on the page and make the draft again.`);
  if (unknown.length) said.push(`You also picked ${list(unknown)}. ${unknown.length === 1 ? 'It is' : 'They are'} in none of your ZIP code reports from ${first} to ${f.now}, so ClinX holds no figures for ${unknown.length === 1 ? 'it' : 'them'}, and ${unknown.length === 1 ? 'it is' : 'they are'} not in any figure here.`);
  return [heading('The ZIP codes'), ...said.map((s) => text(s))];
}

/** What the text left out, or set beside something larger, because it does not show need. */
function weakFigures(f: Facts, site: SiteFigures | null, uninsuredZips: boolean): Block[] {
  const said: string[] = [];
  const p = f.people;
  if (p) {
    const rows = ([...MEASURES.map((m) => [m.id, m.share]), ['english_less_than_very_well', 'who speak English less than very well']] as [ShareId, string][]).flatMap(([id, words]) => {
      const share: Estimate | undefined = p.shares[id];
      const than = steady(share) ? besides(f, id).filter((b) => !above(share, b.share)) : [];
      return than.length ? [`the share ${words} is ${percent(share as readonly [number, number | null], false)}, beside ${list(than.map((t) => `${t.share[0]!.toFixed(1)}% in ${t.where}`))}`] : [];
    });
    if (rows.length) said.push(`In ${yours(f.words.place)}, ${rows.join('; ')}. The area is not clearly worse off in ${rows.length === 1 ? 'this' : 'these'}, so the text does not say so. The table shows ${rows.length === 1 ? 'it' : 'them'}, and a reviewer may ask.`);
  }
  if (uninsuredZips) said.push('The Census Bureau counts a person whose only coverage is the Indian Health Service as having no insurance. If that is so for many people in the ZIP codes the text names, say it before a reviewer does.');
  const { insurance, alike, own } = site ?? {};
  const lower = ([['with no insurance', insurance?.uninsured], ['covered by Medicaid', insurance?.medicaid]] as const).flatMap(([words, b]) => {
    if (!b) return [];
    const beside = [b.state, b.country].filter((x): x is string => !!x);
    return beside.every((x) => number(b.own) < number(x)) ? [`${words}, ${b.own},`] : [];
  });
  if (lower.length) said.push(`Your share of patients ${list(lower, 'and your share')} ${lower.length === 1 ? 'is' : 'are'} below what the text sets ${lower.length === 1 ? 'it' : 'them'} beside. Leave the comparison out if it does not help you.`);
  const under = alike?.rows.filter((r) => r.id !== 'poverty' && number(r.own) < number(r.low)) ?? [];
  if (alike && under.length) {
    said.push(
      `Your share of patients with ${list(under.map((r) => `${r.label} (${r.own})`))} is below the middle half of similar health centers (${list(under.map((r) => `${r.low} to ${r.high}`))}${under.length > 1 ? ', in that order' : ''}). A reviewer can look this up. Say why, such as how you screen, how you code or who gives the care, or leave it out. Similar health centers are not matched on age, so one with many children looks healthier than it is.`,
    );
  }
  const income = alike?.rows.find((r) => r.id === 'poverty');
  const unknown = own?.incomeUnknown;
  if (alike && income && !incomeSaid(income)) said.push(`The text does not give your patients’ income. Of those whose income is known, ${income.own} had ${income.label} in ${alike.year}. The middle half of similar health centers runs from ${income.low} to ${income.high}.${unknown ? ` Income is not known for ${unknown} of your patients.` : ''}`);
  else if (alike && !income && unknown) said.push(`The text does not give your patients’ income, since it is not known for ${unknown} of them in your ${own!.year} report.`);
  return said.length ? [heading('Figures that do not help you'), ...said.map((s) => text(s))] : [];
}

function shortage(f: Facts, site: SiteFigures | null): Block[] {
  const areas = site?.areas;
  if (!areas) return [];
  const homes = new Set(f.zips.flatMap((z) => (z.county && z.county_state ? [`${z.county}, ${z.county_state}`] : [])));
  // A designation that names another town of the county is left out; one of our whole county is kept.
  const ours = areas.changes.filter((c) => isHere(c, f.zips, f.center.sites));
  if (!ours.length) return [];
  const where = (c: AreaChange): string => {
    const own = c.counties.filter((x) => homes.has(x)).map((x) => ({ county: x.slice(0, -4), state: x.slice(-2) }));
    const name = c.name.replace(/\s+(?:DH|PC|MH|MHCA)$/, '');
    // A name such as "Northeast Wyoming MHCA" says little without the county it takes in.
    return `${c.who ? `${c.who} ` : ''}${name}${c.wide && !own.some((o) => namesCounty(name, o.county)) ? `, which takes in ${counties(own)}` : ''}`;
  };
  const named = (c: AreaChange): string => `${where(c)}, for ${c.care === 'medically underserved' ? 'a medically underserved area or population' : c.care}`;
  const dated = (rows: readonly AreaChange[]): string => {
    const shown = rows.slice(0, MOST_AREAS).map((c) => `${named(c)} (${day(c.day)})`);
    if (rows.length > MOST_AREAS) shown.push(`${inWords(rows.length - MOST_AREAS)} more`);
    return shown.map((s, i) => (i && i === shown.length - 1 ? `and ${s}` : s)).join('; ');
  };
  const by = (what: AreaChange['what']): AreaChange[] => ours.filter((c) => c.what === what).sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name, 'en'));
  const [gone, added, proposed] = [by('withdrawn'), by('designated'), by('proposed')];
  const pairs = proposed.flatMap((p) => {
    const county = p.counties.find((c) => homes.has(c) && added.some((a) => a.care === p.care && a.counties.includes(c)));
    return county ? [`${county.slice(0, -4)} for ${p.care}`] : [];
  });
  const urls = [...new Set(f.zips.flatMap((z) => (z.county_state && areas.urls[z.county_state] ? [areas.urls[z.county_state]!] : [])))];
  const said = [
    `Before you call the area a shortage area, check HRSA’s own list. This is what changed there in the year to ${day(areas.copied)}, for the towns and counties of ${yours(f.words.place)}.`,
    gone.length > 0 && `Withdrawn: ${dated(gone)}.`,
    added.length > 0 && `New: ${dated(added)}.`,
    proposed.length > 0 && `Marked Proposed For Withdrawal, with the day HRSA last updated the row: ${dated(proposed)}.`,
    pairs.length > 0 && `A new one is in the same county and for the same kind of care as one marked for withdrawal: ${list([...new Set(pairs)])}.`,
    urls.length > 0 && `The full list, with every change: ${list(urls)}.`,
  ].filter((x): x is string => !!x);
  return [heading('Shortage areas'), ...said.map((s) => text(s))];
}

function workRule(site: SiteFigures | null): Block[] {
  const rule = site?.workRule;
  if (!rule || (!rule.more && !rule.text)) return [];
  const lead = rule.text ? 'The paragraph on the rule is in the words of ClinX’s page on your state.' : 'The draft says nothing about Medicaid’s work rule.';
  return [heading('Medicaid’s work rule'), text([lead, rule.more].filter(Boolean).join(' ')), ...(rule.urls.length ? [text(`Where to look: ${list(rule.urls)}.`)] : [])];
}

/** Whom to ask for letters: only health centers with a printed count in one of the ZIP codes. */
function letters(f: Facts): Block[] {
  const all = printedOthers(f);
  if (!all.length) return [];
  const shown = all.slice(0, MOST_CENTERS);
  const n = f.zips.length;
  const at = yours(n === 1 ? f.words.all : `at least one of ${f.words.all}`);
  const legal = shown.flatMap((o) => {
    const { name, legal: full } = shortName(o.center.name);
    return full ? [`${name} is ${full} in HRSA’s file`] : [];
  });
  const cell = (zips: readonly string[]): string => (n > 1 && zips.length === n ? capital(allOf(n)) : zips.length <= FEW_ZIPS ? zips.join(', ') : `${count(zips.length)} of ${count(n)}`);
  return [
    heading('Health centers to ask for letters of support'),
    text(
      `HRSA asks for letters from other health centers it supports, look-alikes included (notice, page 31). These have a printed count of patients in ${at} in ${f.now}.${all.length > shown.length ? ` There are ${inWords(all.length)}; the ${inWords(shown.length)} with the most ZIP codes are here.` : ''} A center can list patients here and have no site here. Others list ${n === 1 ? 'the' : 'a'} ZIP code only with a count HRSA does not print; they are left out. Look-alikes are not in HRSA’s file.`,
      true,
    ),
    {
      kind: 'table',
      id: 'letters',
      about: `Health centers with a printed count of patients in ${at} in ${f.now}, and in which.`,
      columns: [{ head: 'Health center', wide: 44 }, { head: 'City and state', wide: 24 }, { head: 'ZIP codes with a printed count', wide: 32 }],
      rows: shown.map((o) => [shortName(o.center.name).name, townAndState(o.center), cell(f.zips.map((z) => z.zip).filter((z) => o.zips.includes(z)))]),
    },
    ...(legal.length ? [text(`${legal.join('. ')}.`)] : []),
  ];
}

function sources(f: Facts, input: DraftInput): Block[] {
  const { center, site, map } = input;
  const own = (id: string): Source[] => center.sources.filter((s) => s.id === id);
  const by = 'ClinX, from HRSA’s files';
  const all: Source[] = [
    ...own('notice'),
    ...own('uds'),
    ...(f.zips.length && center.sites?.length ? own('sites') : []),
    ...(f.people ? own('acs') : []),
    ...(f.zips.length ? own('rel') : []),
    ...(map ? own('zcta') : []),
    ...(map?.sources ?? []),
    ...(site?.insurance && (site.insurance.uninsured || site.insurance.medicaid) ? [{ id: 'insurance', title: 'Insurance of health center patients, by state and year', by, year: String(site.insurance.year), url: site.insurance.url, copied: site.insurance.copied }] : []),
    ...(site?.alike?.rows.length ? [{ id: 'alike', title: 'Similar health centers', by, year: String(site.alike.year), url: site.alike.url, copied: site.alike.copied }] : []),
  ];
  return [
    heading('Sources'),
    ...all.map((s): Block => ({ kind: 'source', text: `${s.title}. ${s.by}${s.title.includes(s.year) ? '' : `, ${s.year}`}. ${s.url}. Copied ${day(s.copied)}.` })),
    text(`ClinX (clinx.org) made this draft on ${day(center.made)}. Health center names are HRSA’s, with ordinary capitals and short forms spelled out.`),
  ];
}

export function notesFor(f: Facts, input: DraftInput, gaps: number, uninsuredZips: boolean): Block[] {
  const { center, site } = input;
  const { name, legal } = shortName(center.name);
  const { then, now } = f;
  return [
    { kind: 'section', text: 'Notes for you. Do not paste.', newPage: true },
    text(`This draft is for ${name}${legal ? ` (${legal} in HRSA’s file)` : ''}, ${townAndState(center)}. It has ${gaps} gaps for your clinic, each highlighted and in square brackets. When you finish, select all and set the highlight to None.`),
    ...(then !== null ? [text(`It compares ${now} with ${then}. ${then === 2022 ? 'HRSA’s own patient trend starts in 2022 (notice, page 56). ' : ''}If your last application was in another year, pick that year and make the draft again.`)] : []),
    ...zipNotes(f),
    ...weakFigures(f, site, uninsuredZips),
    ...shortage(f, site),
    ...workRule(site),
    ...letters(f),
    heading('The notice'),
    text(`The headings and their order follow the Need list on pages 28 and 29 of HRSA’s notice HRSA-27-006, posted November 30, 2026. If yours is another notice, its list may differ. HRSA wants Attachment 1, the service area map and table, made in its GeoCare Navigator (page 39). That tool counts by Census ZIP area, and this draft’s patient counts are by ZIP code, so the two can differ. Name the source beside each.${input.map ? ' The map in this draft does not replace it, and it counts toward the page limit.' : ''}`),
    ...sources(f, input),
  ];
}
