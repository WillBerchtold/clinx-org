import { describe, expect, it } from 'vitest';
import { GROUP_IDS, REGISTRY_READ_ON, REPORTING_GROUPS, STATES, STATE_REGISTRY, stateName, statesFile, statesFileText, statesInGroup, statesWith, tileMapSvg } from '../src/lib/states';
import { reportingLaws } from '../src/lib/reporting-laws';
import dataPage from '../src/pages/data/index.astro?raw';
import assistantTools from '../src/lib/assistant-tools.ts?raw';

describe('states', () => {
  it('lists the 50 states and the District of Columbia once each', () => {
    expect(STATES.length).toBe(51);
    expect(new Set(STATES.map((s) => s.code)).size).toBe(51);
    expect(new Set(STATES.map((s) => s.name)).size).toBe(51);
  });
  it('names the states with a reporting law that the list of reporting states leaves out, wherever the list is described', () => {
    const withLaw = [...new Set(reportingLaws().map((l) => l.state))];
    const left = withLaw.filter((code) => !(code in STATE_REGISTRY)).sort();
    expect(left).toEqual(['CA', 'VA']);
    expect(Object.keys(STATE_REGISTRY).filter((code) => !withLaw.includes(code))).toEqual([]);
    expect(Object.keys(STATE_REGISTRY).length).toBe(11);
    expect(withLaw.length).toBe(13);
    for (const text of [statesFileText('https://clinx.org'), dataPage, assistantTools]) {
      expect(text).toMatch(/Eleven of the 13 states/);
      expect(text).toContain('California and Virginia are left out');
    }
  });
  it('gives no two states the same tile', () => {
    expect(new Set(STATES.map((s) => `${s.col},${s.row}`)).size).toBe(51);
  });
  it('registers only known states, and every live state has a page', () => {
    for (const [code, entry] of Object.entries(STATE_REGISTRY)) {
      expect(() => stateName(code)).not.toThrow();
      if (entry.status === 'live') expect(entry.href).toMatch(/^\/scorecard\/[a-z]{2}\/$/);
      if (entry.status === 'law') {
        expect(entry.visibility).toBeDefined();
        expect(entry.stands ?? '').toMatch(/\.$/);
        expect(entry.sources?.length ?? 0).toBeGreaterThan(0);
        for (const src of entry.sources ?? []) expect(src.href).toMatch(/^https:\/\//);
      }
    }
  });
  it('has Idaho, Indiana, Maine, Minnesota, Ohio, Rhode Island and Vermont live, and keeps Vermont\'s law and Board links', () => {
    expect(statesWith('live').map((s) => s.code)).toEqual(['ID', 'IN', 'ME', 'MN', 'OH', 'RI', 'VT']);
    const vt = STATE_REGISTRY['VT']!;
    expect(vt.href).toBe('/scorecard/vt/');
    expect(vt.summary).toBe('Fiscal year 2025 · marked draft by the state');
    expect(vt.sources?.map((x) => x.href)).toContain('https://gmcboard.vermont.gov/node/24841');
    expect(vt.listingNote?.quote).toBe('Brattleboro Memorial Hospital - did not report in 2026 for FY 2025');
  });
  it('keeps Idaho\'s law, its report and the state page that lists it, in the law\'s own words for the date', () => {
    const id = STATE_REGISTRY['ID']!;
    expect(id.status).toBe('live');
    expect(id.href).toBe('/scorecard/id/');
    expect(id.visibility).toBe('totals');
    expect(id.stands).toContain('Before 15 November');
    expect(id.stands).not.toMatch(/by 15 November/);
    expect(id.sources?.map((x) => x.href)).toEqual([
      'https://legislature.idaho.gov/statutesrules/idstat/Title41/T41CH3/SECT41-351/',
      'https://idaho-sco-central-registry-documents.s3.us-gov-west-1.amazonaws.com/340B+Program+Reports/CY2025+340B+Program+Report.pdf',
      'https://transparent.idaho.gov/featured-resources',
    ]);
  });
  it('says who Minnesota\'s law sends the report to, apart from where it is posted in practice', () => {
    const mn = STATE_REGISTRY['MN']!;
    expect(mn.stands).toContain('chairs and ranking minority members');
    expect(mn.stands).toContain('The law does not say the report is posted.');
    expect(mn.stands).toContain('In practice, the department posts the report on its website');
    expect(mn.stands).not.toContain('What is public is');
    expect(mn.sources?.map((x) => x.href)).toContain('https://www.health.mn.gov/data/340b/docs/2025report.pdf');
  });
  it('does not say Maine\'s report has no dollar figure for a single hospital', () => {
    const me = STATE_REGISTRY['ME']!;
    expect(me.publicNow).not.toMatch(/no dollar figure for a single hospital/);
    expect(me.publicNow).toContain('a drug row with a hospital count of 1');
    expect(me.publicNow).toContain("One hospital's own description also gives dollar figures, such as the free care it gave.");
  });
  it('draws every state, links the live ones and carries no style attribute', () => {
    const svg = tileMapSvg('t');
    expect(svg.split('class="tile"').length - 1).toBe(51);
    expect(svg.split('<a ').length - 1).toBe(statesWith('live').length);
    expect(svg).toContain('href="/scorecard/ri/"');
    expect(svg).toContain('href="/scorecard/vt/"');
    expect(svg).toContain('href="/scorecard/id/"');
    expect(svg).toContain('href="/scorecard/oh/"');
    expect(svg).not.toMatch(/\sstyle=/);
  });
});

describe('kinds of reporting', () => {
  it('puts every state with a reporting law in one of the four kinds, as agreed', () => {
    expect(GROUP_IDS).toEqual(['own-reports', 'named-in-state-report', 'state-totals', 'not-posted-yet']);
    const members = (id: (typeof GROUP_IDS)[number]): string[] => statesInGroup(id).map((s) => s.code).sort();
    expect(members('own-reports')).toEqual(['OH', 'RI', 'VT']);
    expect(members('named-in-state-report')).toEqual(['MN']);
    expect(members('state-totals')).toEqual(['HI', 'ID', 'IN', 'ME']);
    expect(members('not-posted-yet')).toEqual(['CO', 'IL', 'WA']);
    expect(Object.keys(STATE_REGISTRY).sort()).toEqual(GROUP_IDS.flatMap(members).sort());
    for (const g of REPORTING_GROUPS) expect(g.description).toMatch(/\.$/);
  });

  it('says what is public today for every state, and never claims a report that is not there', () => {
    for (const e of Object.values(STATE_REGISTRY)) expect(e.publicNow).toMatch(/\.$/);
    expect(STATE_REGISTRY['OH']!.publicNow).toContain('244 Excel workbooks');
    // 22 M.R.S. 1728 sub-2 and sub-2-A: "shall post the report"; sub-3: a summary report as well.
    expect(STATE_REGISTRY['ME']!.stands).toContain("post each hospital's report");
    expect(STATE_REGISTRY['ME']!.stands).toContain('summarizes what the hospitals sent');
    expect(STATE_REGISTRY['IN']!.stands).not.toMatch(/public report/);
    expect(STATE_REGISTRY['IL']!.stands).toContain('1 August 2027');
    expect(STATE_REGISTRY['IL']!.stands).toContain('a reading of the dates');
    expect(STATE_REGISTRY['WA']!.publicNow).toContain('not a report under this law');
  });

  it('writes the open file from the registry in the agreed shape', () => {
    const file = statesFile('https://clinx.org');
    expect(Object.keys(file)).toEqual(['about', 'updated', 'groups', 'states']);
    expect(file.groups.map((g) => g.id)).toEqual([...GROUP_IDS]);
    expect(file.states.length).toBe(Object.keys(STATE_REGISTRY).length);
    for (const st of file.states) {
      expect(Object.keys(st)).toEqual(['state', 'name', 'group', 'state_report_posted', 'on_clinx', 'read_on', 'what_is_public', 'where_it_stands', 'scorecard_url', 'sources']);
      const entry = STATE_REGISTRY[st.state]!;
      expect(st.group).toBe(entry.group);
      expect(st.state_report_posted).toBe(entry.reportPosted);
      expect(st.read_on).toBe(entry.readOn);
      expect(st.on_clinx).toBe(entry.status === 'live');
      expect(st.scorecard_url).toBe(st.on_clinx ? `https://clinx.org${entry.href}` : null);
      expect(st.sources.length).toBeGreaterThan(0);
      for (const src of st.sources) expect(src.url).toMatch(/^https:\/\//);
    }
    expect(file.states.filter((s) => s.on_clinx).map((s) => s.state).sort()).toEqual(['ID', 'IN', 'ME', 'MN', 'OH', 'RI', 'VT']);
    expect(statesFileText('https://clinx.org').endsWith('\n')).toBe(true);
    // No person's name, address or number goes in the file.
    expect(statesFileText('https://clinx.org')).not.toMatch(/@[a-z0-9-]+\.|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/i);
  });

  it('draws every state from its outline on the outline map', async () => {
    const { atlasMapSvg } = await import('../src/lib/atlas-map');
    const { STATE_SHAPES } = await import('../src/lib/state-shapes');
    for (const s of STATES) {
      expect(STATE_SHAPES[s.code]?.d, s.code).toMatch(/^M/);
      expect(STATE_SHAPES[s.code]?.at.every((n) => Number.isFinite(n)), s.code).toBe(true);
    }
    expect(Object.keys(STATE_SHAPES).length).toBe(51);
    const svg = atlasMapSvg({ id: 't', title: 'T', desc: 'D', tile: () => ({ tone: 'none' }) });
    expect(svg.split('class="land"').length - 1).toBe(51);
  });
});

describe('one dated entry per state', () => {
  const longDay = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  // Words that say the state has posted nothing under its law.
  const SAYS_NONE = /\b(nothing yet|nothing is public|none has been posted|none so far|coming soon|no report under the law|no 340B figure is known)\b/i;
  const SAYS_NOTHING = /\b(nothing|no report|none|no 340B figure)\b/i;
  const entries = Object.entries(STATE_REGISTRY);

  it('dates every entry and keeps the state posting a report apart from the scorecard holding it', () => {
    for (const [code, e] of entries) {
      expect(e.readOn, code).toMatch(/^2026-(11|12)-\d{2}$/);
      expect(e.mapNote, code).toMatch(/\.$/);
      if (e.status === 'live') expect(e.reportPosted, `${code} is in the scorecard, so the state has posted a report`).toBe(true);
      const shown = ['posted', 'named', 'totals'].includes(e.visibility ?? '');
      expect(shown, `${code}: visibility ${e.visibility} against reportPosted ${e.reportPosted}`).toBe(e.reportPosted);
    }
    expect(REGISTRY_READ_ON).toBe(entries.map(([, e]) => e.readOn).sort().at(-1));
  });

  it('never has the map, the rows or the open file say nothing is posted where the state has posted a report, or the other way', () => {
    for (const [code, e] of entries) {
      const texts = { mapNote: e.mapNote, publicNow: e.publicNow, stands: e.stands ?? '' };
      for (const [field, text] of Object.entries(texts)) {
        if (e.reportPosted) expect(text, `${code} ${field}`).not.toMatch(SAYS_NONE);
      }
      if (!e.reportPosted) {
        expect(e.mapNote, `${code} mapNote`).toMatch(SAYS_NOTHING);
        expect(e.publicNow, `${code} publicNow`).toMatch(SAYS_NOTHING);
      }
      // A day the entry says a page was read on is the entry's own day.
      for (const text of Object.values(texts)) for (const m of text.matchAll(/\bread on ([A-Z][a-z]+ \d{1,2}, \d{4})/g)) expect(m[1], code).toBe(longDay(e.readOn));
    }
  });

  it('writes the map sentences and the open file from the same entry', async () => {
    const { scorecardMapNotes } = await import('../src/lib/scorecard-hub');
    const notes = scorecardMapNotes();
    expect(notes.map((n) => n.code).sort()).toEqual(Object.keys(STATE_REGISTRY).sort());
    for (const n of notes) expect(n.text, n.code).toBe(STATE_REGISTRY[n.code]!.mapNote);
    const file = statesFile('https://clinx.org');
    expect(file.updated).toBe(REGISTRY_READ_ON);
    for (const st of file.states) {
      const e = STATE_REGISTRY[st.state]!;
      expect(st.what_is_public, st.state).toBe(e.publicNow);
      expect(st.where_it_stands, st.state).toBe(e.stands);
      expect(st.state_report_posted, st.state).toBe(e.reportPosted);
      expect(st.read_on, st.state).toBe(e.readOn);
    }
  });

  it('has Indiana as a state whose totals report is in the scorecard, and says what it leaves out', () => {
    const e = STATE_REGISTRY['IN']!;
    expect(e.status).toBe('live');
    expect(e.href).toBe('/scorecard/in/');
    expect(e.reportPosted).toBe(true);
    expect(e.visibility).toBe('totals');
    expect(e.readOn).toBe('2026-12-22');
    expect(e.publicNow).toContain('It does not say how hospitals used their savings.');
    for (const words of [e.mapNote, e.publicNow, e.summary]) expect(words).not.toMatch(/\byet\b/);
    expect(e.sources?.map((x) => x.href)).toContain('https://www.in.gov/health/cshcr/files/IDOH%20340B%20Report%20FINAL%2011-15-26.pdf');
    expect(e.sources?.at(-1)?.href).toBe('https://www.in.gov/health/cshcr/reports-on-healthcare-facilities/');
  });
});
