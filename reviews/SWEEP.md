# Review sweep

Every page template scored against the page items of [RUBRIC.md](RUBRIC.md) by independent reviewers,
2026-12-01. The per-template records behind it, with notes and fix lists, are no longer kept here.
Fix size: S under an hour of CSS or copy; M a few hours of layout or component work; L a redesign of the
page's structure or new data work. A record of that day; it is not updated.

**0 PASS, 51 FAIL, 0 not yet reviewed** (of 51 templates).

Claims reviews (hostile attack plus independent check, for the 30 templates that state figures): 0 done; the rest owe one.

Shared unit (the layouts, src/lib/site.ts, the menu in src/lib/nav.ts, and the stylesheets and components most pages use; reviewed once on six sample pages): owes a review.

Endpoints (the 25 ICS, JSON and CSV files, the lighter class in RUBRIC.md): 0 reviewed so far; the rest owe a review.

Items failed most often: Q2 (51), Q4 (47), Q1 (44), U1 (40), S3 (35), U3 (32), S1 (30), D3 (27), U4 (26), U5 (25), T2 (21), U2 (19), S2 (19), D1 (14), T1 (9), D4 (7), D2 (2), Q3 (1).

**First batch** (where outreach sends visitors this week; fix these first, worst first): `health-centers/index`, `scorecard/[state]/index`, `scorecard/oh/index`, `registry/index`, `data/index`, `scorecard/index`, `writing/whose-pharmacies/index`, `index`.

**Shared fixes cut across pages.** Most Q2 failures (pill buttons, 14 to 28 px corners, filled circles) and many
S1 failures come from shared files: `src/styles/tokens.css`, `src/styles/layout.css` and `src/layouts/Base.astro`.
Fix them once, in one session, before the page sessions start. A change to a shared file changes the hash of every
template that uses it, so each of those templates then blocks publishing until a checker passes it.

## First batch

| Template | Verdict | Failed items | Fix size | Worst problem |
| --- | --- | --- | --- | --- |
| health-centers/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D1, D3, Q1, Q2, Q4 | L | The Medicare and Medicaid payment data is dropped onto the section's front page as a rate table and two walls of legal quotes with no point, no findings, no visual and no way to pick or compare a state, and four kinds of notes sit 0 px under the block above them while others sit 16 px away. |
| scorecard/[state]/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D1, D3, Q1, Q2, Q4 | L | State pages open with a title and a contents list instead of why the report matters and what it shows, have no right-side state panel, and miss the shape, spacing and cents rules. |
| scorecard/oh/index | FAIL | U1, U3, U4, U5, S1, S2, S3, T1, T2, D1, D3, Q1, Q2, Q4 | L | A long stack of totals tables and caveats with no statement of why Ohio's 340B figures matter, no headline findings, no side panel, a filer table that scrolls sideways at 1366 px and whole-dollar figures mixed with cents. |
| registry/index | FAIL | U1, U3, U4, U5, S1, S2, S3, T1, T2, Q1, Q2, Q4 | M | Every table breaks the 375 px layout (page scrollWidth 511 px with tables closed, 657 px with them open), and the page opens with counts rather than findings or a named reader. |
| data/index | FAIL | U1, U3, U5, S1, S3, T1, T2, Q1, Q2, Q4 | M | The page is a 35,388 px file list with a 25,800 px data dictionary inline whose line_items.csv key tables scroll sideways even at 1366 px (1,485 px table in a 707 px box), and its first screen never says who uses the files or why. |
| scorecard/index | FAIL | U1, U4, S2, S3, Q1, Q2, Q4 | M | The map-led index is sound, but it opens without saying who uses the data or any headline finding, and uses filled pills, 14-20 px cards and an empty rest panel under the map. |
| writing/whose-pharmacies/index | FAIL | U1, U3, U4, S1, Q1, Q2, Q4 | M | An essay with one chart two-thirds of the way down and a first screen that is all text. It does not reach the data-story bar it is meant to set: no readout of its headline figures and no visual near the top. |
| index | FAIL | U3, S1, S3, Q1, Q2, Q4 | M | The home page nests boxes inside boxes (map card holding a readout box and four bordered link cards), leaves its hero figures unlinked, and uses pill and 14-28 px radii throughout. |

## Everything else, worst first

| Template | Verdict | Failed items | Fix size | Worst problem |
| --- | --- | --- | --- | --- |
| health-centers/records/[key]/[year]/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D1, D3, Q1, Q2, Q4 | L | A transcription of HRSA's workbook, not a page: no reason or reader on the first screen, no findings, no change over time or comparison, no side panel, uneven spacing with notes touching tables, and pill/20 px shapes. |
| health-centers/records/[key]/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D1, D3, Q1, Q2, Q4 | L | The center pages are a faithful dump of 13 HRSA tables with no stated purpose, no findings, no year-to-year comparison and no side panel; dollars show no cents and table 8A carries three-line agency headings with no key. |
| scorecard/[state]/[slug] | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T1, T2, D3, Q1, Q2, Q4 | L | A filing laid out as stacked tables: no why-it-matters line, one headline figure (none on the VT draft), no peer comparison and no right-side panel, with tables that scroll at 375 px. |
| scorecard/oh/[slug] | FAIL | U1, U2, U4, U5, S1, S2, S3, T1, T2, D1, D3, Q1, Q2, Q4 | L | Each filer page is the workbook's cells copied section by section: no reason to read it, no findings or comparison with other Ohio filers, a table cut off at 1366 px, and dollars printed with and without cents. |
| health-centers/funding/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D3, Q1, Q2, Q4 | L | A long dated list with no reader, no findings and no visual: it opens on a description of itself and three row counts, and its spacing and shapes do not follow one scale. |
| health-centers/funding/[id]/index | FAIL | U1, U2, U4, U5, S1, S3, T2, D1, D3, Q1, Q2, Q4 | L | A transcription of one Grants.gov record with no reader, no findings and no comparison: it opens on a key-value box and a 12-row date table, sits far below /registry/, and uses pills and 20 px cards outside the radius scale. |
| health-centers/shortage-areas/[st]/index | FAIL | U1, U2, U3, U4, U5, S2, S3, T2, D3, Q1, Q2, Q4 | L | A row dump with no reader, no findings and no comparison: the California page is 82,596 px tall at 1366 px (240,081 px at 375 px) of fully open tables, with no right-side panel to other states. |
| scorecard/[state]/drugs | FAIL | U1, U3, U4, U5, S3, T2, D1, D2, D3, Q1, Q2, Q4 | L | A 1,312-group list under count tiles with ClinX sums not labelled as calculated, no findings, no lead visual, no side panel, and pill controls. |
| writing/no-phi/demo | FAIL | U1, U3, U5, S3, T1, T2, D1, D2, D3, Q1, Q2, Q4 | L | Not a guided app: one long explanatory page whose results tables scroll sideways at 375 px (781 px in 341 px), with whole-dollar tiles, pill/28px shapes and a false '0 files' figure without JavaScript. |
| laws/[slug]/index | FAIL | U1, U2, U3, U4, U5, S2, S3, D4, Q1, Q2, Q4 | L | Kind pages are long unsorted text rows (48 on payer, 8,170 px) with no findings, no change over time and sources two clicks away; state cards nest boxes in boxes with pill chips and 14/20 px radii. |
| notices/index | FAIL | U1, U2, U3, U4, U5, S1, S3, D1, Q1, Q2, Q4 | L | A 23,000 px stack of 39 text cards with no findings, no way to filter or compare, and no visual: plainly below /registry/. |
| scorecard/[state]/[slug]/drugs | FAIL | U1, U3, U4, U5, S3, T2, D1, D3, Q1, Q2, Q4 | L | A 973-row list under count tiles: no reader, no findings, no lead visual, no side panel, pill controls, and whole-dollar amounts without cents. |
| tools/schedule-designer/index | FAIL | U1, U3, S1, S2, S3, T1, T2, D3, Q1, Q2, Q4 | L | The Design step is a sound look-first app, but the page wraps it in pills, filled circles and boxes inside boxes, narrates its own controls in three places, and the step-4 hours row overprints at 375 px. |
| methods/index | FAIL | U1, U3, U5, S3, T1, T2, D1, Q1, Q2, Q4 | L | The 258-row 'All differences' table scrolls sideways at 1366 and 375 with dollar amounts shown without $ or cents, and the 62,000 px page links none of its agency sources. |
| bills/[slug]/index | FAIL | U1, U2, U4, U5, S3, D4, Q1, Q2, Q4 | L | A place's page is a long stream of bill cards (20,463 px for Congress) with no reason-why, no findings, no way to filter or compare, and pill/20 px shapes. |
| laws/index | FAIL | U1, U2, U3, U4, U5, D4, Q1, Q2, Q4 | L | A map and a list of kinds with no why, no headline findings, no comparison or change over time across 77 laws from 2019-2025, and 20 px/pill shapes; well below /registry/. |
| health-centers/shortage-areas/index | FAIL | U1, U2, U3, U4, U5, S1, S2, S3, T2, D3, Q1, Q2, Q4 | M | Shows rows, not a point: no reader or findings, an empty 'Changes between copies' section, and a 9-column 60-row table that makes the 375 px page 30,272 px tall, with notes at five different distances under their tables. |
| preview/court-map-dy1tfv40/index | FAIL | U1, U3, U4, S1, S2, S3, T1, T2, D3, D4, Q2, Q3, Q4 | M | A strong data story that still scrolls sideways by 417-500 px (the screen-reader table under the dot field), sends 21 of 24 notes nowhere (no links to the opinions or HRSA data), and leaves a 200 px dead band before the map note. |
| health-centers/records/index | FAIL | U1, U2, U3, U4, S1, S2, S3, T2, D3, Q1, Q2, Q4 | M | A directory, not a data page: no named reader, no headline findings, no comparison or change over the five years it holds, and notes sit 0 px under the workbook table and the download buttons. |
| scorecard/[state]/[year] | FAIL | U1, U2, U4, U5, S1, S2, S3, T2, D3, Q1, Q2, Q4 | M | A state report shown as a data sheet: no why-it-matters line, no headline findings, no change between years, long agency headings and no right-side panel. |
| calendar/[slug]/index | FAIL | U1, U2, U3, U4, U5, S1, S3, D4, Q1, Q2, Q4 | M | A state's calendar is a long undifferentiated list of rows with every bill title cut to one line, no reader, no findings and no way to compare bills, on cards with 20 px corners. |
| calendar/index | FAIL | U1, U2, U3, U4, U5, S1, S2, D4, Q1, Q2, Q4 | M | After a good map-and-cards first screen the page is ~10,000 px of date rows with no reader, no findings and no comparison, and it shows 30 November dates as still ahead on 1 December. |
| bills/index | FAIL | U1, U2, U3, U4, U5, S3, D4, Q1, Q2, Q4 | M | The bills home is a has/none map and a latest-steps list: no reason-why, no findings, no way to compare states, no list of states, and pill/20 px shapes. |
| data/assistants/index | FAIL | U1, S1, D1, D3, Q1, Q2, Q4 | M | A clear how-to page, but the first screen never says who would use it, the worked example mixes $12,708,722.27 with whole-dollar $2,756,624 without a word, and the page has no side panel back to Data; radii are pills and 14-20 px. |
| rebate-pilot/index | FAIL | U1, U3, S3, D1, Q1, Q2, Q4 | M | Clear and evenly spaced, but its deadline sequence is a text list with no visual, radii are 14/20 px, and the lede explains the page instead of who it is for. |
| tools/file-check/index | FAIL | U1, S1, S3, D3, Q1, Q2, Q4 | M | The step's main action 'Choose a file' sits below the fold under a sticky bar that covers the drop zone, with boxes inside boxes, uneven section gaps (80 vs 56 px) and pill/20-28 px rounds. |
| tools/cleaner-copy/index | FAIL | U1, S3, D3, Q1, Q2, Q4 | M | Step 1 is a box of boxes with too many words: the sticky bar cuts the card text and the checkbox it asks for is off the first screen, with pill and 20-28 px rounds throughout. |
| writing/check-a-page/index | FAIL | U1, U3, S3, D3, Q1, Q2 | M | An all-text how-to with no figure showing the DevTools panel or page-source line it asks non-engineers to find, no named reader, and an empty right half where the Writing side panel should be. |
| writing/cleaner-copy/index | FAIL | U3, S3, D3, Q1, Q2, Q4 | M | Five thousand pixels of unbroken text with no figure for a piece about a visual, four-step tool and a before/after swap of values; plus an empty right half with no Writing side panel. |
| writing/index | FAIL | U1, S1, S3, Q1, Q2, Q4 | M | A plain grid of seven same-looking bubbly cards (20 px corners, pill chips) with a lone last card and no lead piece, below the registry and Whose Pharmacies bar, and a lede that names no reader. |
| products/index | FAIL | S1, S3, Q1, Q2, Q4 | M | A chip wall of pills inside a 28px-radius card stands in for showing the product, with uneven block gaps and the 'kept apart' point said twice. |
| tools/index | FAIL | U1, S1, Q1, Q2, Q4 | M | A tidy hub, but the first screen names no reader, the card visuals are generic filled-circle steppers and a bare '0', and the 20 px cards and pills break the sober-shape rule. |
| writing/inside-a-workbook/index | FAIL | U1, U3, D3, Q1, Q2 | M | A 3,839 px wall of text with no lede, no visual and no external source for its Excel claims, plainly below Whose Pharmacies, with no Writing side panel and off-scale pill/28px shapes. |
| writing/no-phi/index | FAIL | U3, D3, Q1, Q2, Q4 | M | A text-only article with no visual and its 'the source code is public' claims linking nowhere, plus pill/28px shapes and no Writing side panel. |
| writing/saved-as-a-workbook/index | FAIL | U1, D3, Q1, Q2, Q4 | M | Text-only article with no lede and no picture of the workbook it describes, plainly below Whose Pharmacies, plus no Writing side panel and off-scale pill/28px shapes. |
| terms/index | FAIL | S1, Q1, Q2, Q4 | M | A 4,507 px wall of 17 legal sections with no on-page contents list, on an off-scale 44 px section padding and the site's pill and 14-20 px radii. |
| writing/what-are-we-renting/index | FAIL | D3, Q1, Q2, Q4 | M | Q1: 4,939 px of unbroken text with no dek and no visual, though its argument (the file travels to the software vs the tool comes to the file) begs for one; plus no Writing side panel, pill/28 px radii and draft prose ('The rest is...' twice, a promised test section that never comes). |
| contact/index | FAIL | S1, S2, Q2, Q4 | S | A clear contact form in a bubbly 28 px card with a pill Send button, off-scale 64 px and 36 px spacing, an uneven hint gap at 375, and the one-inbox point made three times. |
| privacy/index | FAIL | U1, U3, Q2, Q4 | S | Q4: the page's own description of the site is out of date ('data comes from public filings ... to their states' though the site now holds federal registry, notices, bills, laws and Medicare data) and the lede contradicts the lookup counts kept for three months; plus pill buttons and 14/20 px radii, no named reader, and zeros not linked to their proof. |
| about/index | FAIL | S1, Q2, Q4 | S | A clean text page let down by pill buttons and 14-28 px radii, two button heights (48 vs 40 px), an off-scale section padding and a 'free' point made four times. |
| 404 | FAIL | S1, Q2 | S | A clear, well-set not-found page let down only by its off-scale 20 px stack gap and the site's pill buttons and radii. |
| contact/problem/index | FAIL | Q2, Q4 | S | A clear, well-spaced error page let down by the site's pill buttons and 14/20 px card radii, and a lede that promises the message is still in the form when the scripts-off Back link opens a blank form. |
| contact/sent/index | FAIL | Q2 | S | A short, correct confirmation page whose only fault is the site's shared shape: pill buttons, 14/20 px radii and a filled circle in the trail. |

## First batch fix lists

Copied from each record so a fix session can work from this section alone. Each record also holds the
notes for the items that passed.

### `health-centers/index` (FAIL, fix size L)

Template: `src/pages/health-centers/index.astro`. Samples: /health-centers/.
Worst problem: The Medicare and Medicaid payment data is dropped onto the section's front page as a rate table and two walls of legal quotes with no point, no findings, no visual and no way to pick or compare a state, and four kinds of notes sit 0 px under the block above them while others sit 16 px away.

**U1.** First screen at 1366 (sample1-1366-light-first-screen.png): title 'Health centers', the lede 'Public information about federally funded health centers, packaged from the files that federal agencies publish. Each page links to the file it came from.', a row of file dates and three link cards. No sentence says why the data matters or who uses it (no named reader such as clinic finance staff, a state primary care association or a Medicaid billing office). The Medicare and Medicaid sections, the page's only data, start at y=1080, below the first screen, and their intros say what Medicare does, not why a reader needs it.
- src/pages/health-centers/index.astro, PageHead lede: replace with one or two plain sentences naming the readers and the use, e.g. who uses each part (clinic finance and billing staff checking what Medicare and their state's Medicaid pay per visit; health center associations tracking rates and designations; grant writers watching HRSA dates).
- Move the Medicare and Medicaid sections to their own page /health-centers/payment/ (the 1 Dec page rule) and give that page its own first-screen lede that says why the per-visit rate matters (it is most of a health center's Medicare revenue per visit) and who uses it.

**U2.** Medicare: the 2020 to 2027 rate is a table only; change over time is a column of percents, no chart. Area factor: three areas, two years, no way to pick a center's area. Medicaid: Massachusetts and Rhode Island are two full tables stacked one after the other (MA 5 of 7 fields, RI 4 of 7); the reader cannot pick a state or see the two states' answers to the same field side by side. The page shows rows; it gives no pick and no compare.
- src/components/hc/MedicareRate.astro: add a line chart (or bar row) of the per-visit rate 2020 to 2027, server-rendered SVG, with the yearly change labelled on it; keep the table as the second way in.
- src/components/hc/MedicaidFields.astro: show the fields as one comparison grid, one row per field and one column per state (MA, RI), each cell the short confirmed answer, with the quote and document one click away; add a state pick (anchors per state, then the tile map once more states are read).
- Area factor: let the reader pick an area (or list all MA/RI localities) and show the per-visit rate times the factor for 2020 and 2027, labelled as calculated by ClinX.

**U3.** One-click sources are good inside the Medicare table (each year links its CMS transmittal or the CY 2027 PFS rule), the area factor note links the 2020 and 2027 GAF files, and each Medicaid field links the state plan amendment or EOHHS principles. But: the hub card counts (1,377; 49; 138; 32; 59; 7,890; 1,015) link only to ClinX section pages, two steps from the agency file; the Downloads group 'Medicare' is dated 'CMS's cost report file retrieved on 1 December 2026' yet holds rate.csv, gaf.csv, fee-schedule.csv and medicaid.csv, which do not come from the cost report file, so their date is wrong or missing; the buttons 'The rate line (CSV)' and 'The Medicaid fields (CSV)' carry no date.
- src/lib/hc-hub.ts fileGroups(): split the Medicare group into 'Medicare rate and factors' (dated by the newest CMS document, 9 November 2026) and 'Medicaid fields' (dated by the last-verified day), and give cost-reports.csv/measures.csv the cost report retrieval date.
- MedicareRate.astro and MedicaidFields.astro .btn-row: add the file date to each download label (e.g. 'The rate line, CSV, CMS documents to 9 Nov 2026').
- index.astro hub cards / note under them: link each count's agency file (HRSA workbook, Grants.gov extract, HRSA shortage-area file) from the note under the cards.

**U4.** The page leads with no headline findings at all. Recomputed from its own figures: the national per-visit rate rose from $173.50 (2020) to $213.12 (2027), +$39.62 or +22.8%; 2027 over 2026 is $213.12 / $207.72 = +2.6%, matching the Change column; the 2027 fee schedule factor falls 2.31% while the health center rate rises 2.6%. None of these is stated as a finding; the Medicaid section has none either (e.g. both states update by the MEI; MA rebased on 1999-2000 costs).
- Top of the payment section (or the new /health-centers/payment/ page): a readout row of three to five findings drawn from the data, e.g. 'The per-visit rate rose 22.8% from 2020 to 2027, $173.50 to $213.12', '2027: health centers +2.6%, doctors' fee schedule -2.31%', 'Both states read so far raise their Medicaid rate each year by the Medicare Economic Index', each linked to its row and source; label any ClinX computation (percent change over 2020-2027, rate times area factor) as calculated by ClinX.

**U5.** Headings exist, but the words around them describe the data or the method, not the point: Medicare intro 'Medicare pays a health center one national rate per visit, times a factor for its area. CMS sets the rate each year.'; the note 'The change is from the year before. Each matches the update CMS states for that year.'; the Medicaid intro explains the confirmation process. The two Medicaid tables are long verbatim legal paragraphs (the RI 'When a managed care plan pays less' cell is about 120 words) and read as a dump of the state documents. 'The area factor' table has no sentence saying what a factor of 1.113 means for a Boston health center's rate.
- MedicareRate.astro section-head p: replace with the point (how much the rate rose and what drives it).
- MedicaidFields.astro: show each confirmed field as a one-line plain answer (e.g. 'Yearly update: by the MEI, each 1 January'), with the state's own words folded under 'The document's own words'; drop the long paraphrase paragraphs from the visible cell.
- Area factor: add one sentence giving the effect, e.g. 'In 2027 a Boston health center is paid 1.113 x $213.12 = $237.20 per visit (calculated by ClinX).'

**S1.** Measured in the browser at 1366 (bottom of one block to top of the next): page-level sections 56 px apart (all equal, --s7). Inside sections (flex gap --s4 = 16 px): head->table 16, table->note 16, note->button 16 in Medicaid, pair->button 16; but table->note->pair is 40 (16 + .hc-medicare-pair margin-top --s5 24), MA table->RI table 40 (16 + .hc-medicaid .table-wrap + .table-wrap margin-top 24), hub-how list->button 40 (16 + .hub-how margin-bottom 24). Sibling blocks inside a section therefore sit 16 or 40 px apart, with no rule. Hub cards grid gap 18 px (1.125rem, off the scale) vs hub-how and hub-files grids 12 px (--s3).
- src/styles/hc-hub.css: remove margin-top from .hc-medicare-pair, the margin-top on .hc-medicaid .table-wrap + .table-wrap, and margin-bottom from .hub-how, so the section's flex gap gives every sibling one gap; if larger breaks between groups are wanted, use one token (--s6) for every group break on the page, not a mix.
- src/styles/hc-hub.css .hub-cards gap: 1.125rem -> var(--s3) (or set all three card grids to --s4) so card grids share one step.

**S2.** Box-to-box distance from the block above to each note (ink distance in brackets), 1366 and 375 identical: 'Each count is a count of rows...' under ul.hub-cards 0 px (2 px); 'From CMS's factor files for 2020 and 2027' under the area factor .table-wrap 0 px (2 px), the 1 Dec defect; the fee schedule source line 'CY 2027 PFS final rule...' under its paragraph 0 px (2 px); 'Checked against the saved copy on 1 December 2026' under each quote inside the 9 Medicaid details 0 px (1 px). Against: 'The change is from the year before...' under the Medicare table 16 px (18 px) and 'Public information about how Medicaid pays...' under the RI table 16 px (18 px). The two 0 px notes outside a .section flex container get no gap at all.
- src/styles/hc-hub.css: add a single rule for notes under a block, e.g. `.table-wrap + .small, .hub-cards + .small, .hc-medicare-pair p + .small { margin-top: var(--s4); }`, or better put the hub-cards note inside a wrapper with gap var(--s4) and make .hc-medicare-pair > div a flex column with gap var(--s4).
- src/styles/hc-hub.css .hc-quote: give the 'Checked against the saved copy' line margin-top var(--s2) like the blockquotes above it (.hc-quote > p.small { margin-top: var(--s2); }).
- Re-measure: every note on the page must sit 16 px below its block at both widths.

**S3.** Form: title, crumb trail and content sit as on the sibling section pages (/health-centers/funding/, /shortage-areas/, /records/, none of which has a side panel), so the frame matches. Placement does not: the Medicare table is capped at 894 px (.hc-medicare .table-wrap max-width 56rem) leaving a 224 px empty strip to its right, while the Medicaid tables below run the full 1118 px; in .hc-medicare-pair the right column ends at y~1985 while the left runs to ~2170, a ~185 px empty area; 'The area factor' h3 sits over a card whose caption repeats 'Area factor (FQHC geographic adjustment factor)' (heading over heading); the Downloads section-head pushes its sentence to the far right (justify-content: space-between) unlike every other section head. The hub cards' aria-label still says 'The three parts of this section' while the page now has five.
- src/styles/hc-hub.css: drop max-width 56rem on .hc-medicare .table-wrap (or put the rate chart beside the table in a two-column row) so all tables on the page share one width.
- MedicareRate.astro: remove the h3 'The area factor' (keep the caption) or remove the caption; balance .hc-medicare-pair by putting the fee schedule comparison as a readout card the height of the factor table.
- src/styles/scorecard.css .section-head or a local override: stack the Downloads sentence under its h2 like the other sections.
- Move Medicare + Medicaid to /health-centers/payment/ so the section front page keeps one form: intro, part cards, how it is made, downloads.

**T2.** Medicare rate table: value columns Rate 114 px and Change 178 px (unequal), and the Change column holds the words 'First year shown' in a right-aligned numeric column; figures are right-aligned in tabular-nums. No key explains FQHC, PPS, GAF. Medicaid tables: 'What the state's document says' is a long heading; the cells hold 40-120 word legal paragraphs; the Source column repeats the same document in every row (MA: 'Massachusetts State Plan Amendment 23-0039 (Attachment 4.19-B), effective 1 April 2023' five times; RI EOHHS principles four times); the MA and RI tables, stacked one under the other, have different column widths (209/493/416 px vs 191/443/483 px). Terms PPS, APM, MEI, EOHHS are used with no key.
- MedicareRate.astro: show the 2020 change as an em dash or blank and move 'First year shown' to the note; give Rate and Change one width (e.g. `table-layout: fixed` with equal col widths for the value columns).
- MedicaidFields.astro: name each state's document once above its fields (or in a caption key) and drop the repeated Source column; set a fixed column grid (e.g. 22% / 78%, or one column per state in a comparison grid) shared by every state table.
- Add a short key beside the tables for FQHC, PPS, APM, MEI, GAF and EOHHS with the agencies' full titles; shorten the column heading to 'The state's rule'.

**D1.** measure.json dollars: 8 figures with cents ($173.50 ... $213.12 correct), but two long tails: '$33.4009' and '$32.6286' in the 'Doctors' offices are paid another way' paragraph (the CMS conversion factor printed with four decimals). The page does not say that the downloads keep figures as filed.
- MedicareRate.astro fee paragraph: format feeOld.factor and feeNew.factor to cents ($33.40 to $32.63) with src/lib/money.ts, and add once on the page: 'The downloads keep each figure as CMS published it (to four decimals).'

**D3.** /health-centers/ is linked from the home page ('Open health centers', one click). But the Medicare and Medicaid data, a new data set, has no menu or footer entry: the Health centers menu lists only Records, Funding and Shortage areas, and the footer the same. The 1 Dec page rule says a new data set gets its own page in the menu and footer (first case named: Medicare + Medicaid to /health-centers/payment/); here it is a section of the front page, under cards that still say the section has three parts.
- Create src/pages/health-centers/payment/index.astro holding MedicareRate and MedicaidFields (with the U1-U5 fixes), add 'Medicare and Medicaid' to the Health centers menu and footer (src/lib/site.ts nav list and Base.astro footer), and give it the right-side panel with the way back and the state choices.
- index.astro: add a fourth hub card 'Medicare and Medicaid' linking that page, and update the aria-label and template comment.

**Q1.** Beside /registry/ (sample1-1366-light.png in refs/registry): the registry opens on a dark hero with a 232,731 readout and four readout figures, then a chart with annotations and dated callouts; Whose Pharmacies opens with a sourced point in large type. This page matches them on typography of the h1 and the three hub cards (eyebrow, display heading, fact list with dt/dd readouts, quiet arrow link). Below the cards it is plainly below them: the Medicare part is a plain table and a two-column text block with no chart, no readout, no annotation; the Medicaid part is about 2,700 px of legal paragraphs in table cells; no visual carries any point.
- Payment page (see D3): open with a readout row (2027 rate $213.12, +22.8% since 2020 calculated by ClinX, +2.6% for 2027, fee schedule -2.31%) and a rate line chart annotated at each year's CMS document, in the registry's chart style.
- Medicaid: a comparison grid of short answers per state with the quotes folded, so the section reads in one screen rather than 2,700 px.
- Compare the new 1366 shots side by side with refs/registry and refs/whose-pharmacies before requesting re-review.

**Q2.** Radii measured at 1366: 20 px (--r-lg) on the hub cards (a.card) and every .table-wrap (9 elements), 14 px (--r-md) on the hub-how and hub-files tiles and header links (18), 999 px pills on the three 'ghost' download/methods buttons (The rate line (CSV), The Medicaid fields (CSV), How each part is made) and the nav (12), 50% filled circle on span.dot in the eyebrow; 10 px on phone menu links. Only 10 px is on the 4/6/8/10 scale. Buttons share one height (48 px) and one family.
- src/styles/tokens.css: --r-md 14px -> 8px, --r-lg 20px -> 10px (site-wide; or override in hc-hub.css for .card, .table-wrap, .hub-how li, .hub-files > section).
- src/styles/layout.css .btn (border-radius: var(--pill)): -> var(--r-sm) 6px; nav pill likewise.
- src/components/PageHead.astro / layout.css span.dot (border-radius 50%): replace the filled circle with a small square (radius 2-4 px) or drop it.

**Q4.** Not current: the lede and the 'How this is made' list name only HRSA, Grants.gov and the Federal Register, not CMS or the state Medicaid documents the page now uses; the hub-cards aria-label says 'three parts'; the meta description says the page has 'the cost reports health centers file with CMS', which are on the record pages, not here; the Medicare date line names the cost report file although this page shows no cost report. Said twice: 'Each page links to the file it came from' (lede) and 'Every page links to the agency's own file or page' (How this is made); 'The area factor' over 'Area factor (FQHC geographic adjustment factor)'. Sentences that explain how the page works: 'The change is from the year before. Each matches the update CMS states for that year.'; 'A field shows what the state's own document says, with the quote beside it.'
- index.astro lede and 'How this is made': name CMS and the state Medicaid agencies as sources; keep the 'links to its file' promise in one place only.
- index.astro Base description and the Medicare line in .hub-day: say what this page holds (or move them with the payment page); fix the 'three parts' aria-label and the template's header comment.
- MedicareRate.astro and MedicaidFields.astro: cut the how-the-page-works sentences (the change note; 'A field shows what...'), keep the 'not confirmed' rule as one short line, and drop the duplicate 'The area factor' heading.

### `scorecard/[state]/index` (FAIL, fix size L)

Template: `src/pages/scorecard/[state]/index.astro`. Samples: /scorecard/me/, /scorecard/vt/, /scorecard/id/.
Worst problem: State pages open with a title and a contents list instead of why the report matters and what it shows, have no right-side state panel, and miss the shape, spacing and cents rules.

**U1.** 1366 first screens (me, vt, id) give the title, a lede naming the agency and the report, and an 'On this page' list. None says why the figures matter or who uses them (no named reader such as hospital finance staff, clinic 340B managers, state legislators). ME and ID first screens show no figure at all above the fold.
- ReportStatePage.astro, TotalsStatePage.astro, DrugListsStatePage.astro, FilingStatePage.astro: add a lede sentence that names the reader and the use, e.g. 'Hospital finance staff and legislators use this report to see how much 340B saves Maine hospitals and on which drugs.'
- Move the readout tiles (ul.stats.report-tiles) or the VT meter above the 'On this page' list so a figure is on the first screen at 1366.

**U2.** Rows can be sorted (sort-table.ts) and VT ranks by share bars, but no page lets the reader pick another state or year from the page itself (no side panel, no state picker; the only sibling links are 'Vermont on ClinX' topics at the foot). VT/ME/ID each show one year with no earlier-year comparison even where the dataset holds a state's earlier report (Minnesota has two years, reached elsewhere).
- Add the right-side state panel (see D3) with the other scorecard states and, where a state has more than one report, the years.
- Where a state has an earlier report, show the change (this year vs the previous) in the headline tiles rather than only on a separate page.

**U3.** Source one step away: PASS in part. Every figure links to the agency PDF page (VT: 13 GMCB PDFs with #page=1; ME: mhdo.maine.gov 340B_Annual_Report_260402.pdf #page=3..10; ID: SCO S3 PDF #page=1..7). But no page offers a ClinX download of the figures it shows: grep of dist/scorecard/{vt,me,id}/index.html finds no .csv/.json/.xlsx link, so there is no named, dated download.
- In the 'Where the figures come from' section (dl.facts.panel) add a named, dated download of the page's figures, e.g. 'maine-340b-report-fy2024.csv (read 16 Nov 2026)', linking the dataset file already in clinx-340b.

**U4.** ID opens with 'Headline figures' (four readout tiles), ME with 'Four totals', but these are the report's own numbers restated, not findings written in words; VT leads with one meter (4.9%). No page states two to five findings (e.g. 'North Country's external cost is 48.5% of its margin, ten times the statewide share'). Recomputed: VT 'All 13 together' $20,836,972.00 / $427,614,752.00 = 4.873% -> 4.9% (matches); UVM $12,613,818 / $344,260,471 = 3.66% -> 3.7% (matches); ID tile $812.9M vs table $812,855,944.90 (matches). VT's 'All 13 together' row is a ClinX sum but the row is not labelled as calculated by ClinX (only the caption says 'calculated from the figures on each report's page').
- Each state component: add a 'What the report shows' block of 2-5 one-sentence findings drawn from the page's own figures, above the first table.
- ReportStatePage.astro (VT): label the total row 'All 13 together (added by ClinX)' and the meter '4.9%, calculated by ClinX'.

**U5.** Headings exist on every section and table, but the words around them restate the rows instead of giving the point: ME 'The report's title for this table is ... It lists 37 drugs on pages 5 to 6 of the report.'; ME 'Below the totals the report lists drugs, in two tables...'; ID 'The report splits four totals by who paid. Each table is shown as printed, under the report's own heading.'
- DrugListsStatePage.astro and TotalsStatePage.astro: replace the paragraph under each h2 with one sentence of what the table shows (e.g. 'Pembrolizumab alone cost $28.6 million across 9 hospitals, more than the next two drugs together') and move the 'report's title / pages' detail into the table caption.

**S1.** Measured in the browser at 1366 (sibling gaps inside main): VT draft-notice -> meter 32 px, meter -> next section 56 px, other sections 56 px. ME/ID blocks inside div.prose: tiles -> quote 24 (ME) vs tiles -> table 16 (ID); figure.page-quote -> table 16; table note -> quote 24 (ID); table -> next h3 32; quote -> quote 24; table -> quote 24 (ID savings). Blocks of one kind (card/table/quote following another block) sit 16, 24 or 32 px apart.
- scorecard.css / layout.css: give every block-to-block gap inside .prose one token (var(--s4) 16 px or var(--s5) 24 px) and keep 56 px only between h2 sections; remove the 24 px margins on figure.page-quote and ul.stats.report-tiles.
- ReportStatePage.astro (VT): put section.draft-notice, div.meter and the 'Read it with care' note under one section with the same 16/24 px step, not 32 then 56.

**S2.** Notes under tables: ME 16 px (both p.small.muted), VT 16 px (p.small.muted under #table-hospital), ID 16 px under #table-chart but 12 px for each p.diff-note under dl.diff-figures (three times, y 7348/7659/7984). The ID diff notes sit closer to their card than the other notes.
- layout.css or scorecard.css: set .diff-note margin-top to the same 16 px (var(--s4)) used by .table-wrap + p.small.muted.

**S3.** No right-side panel on any sample (asideNav false; no aside in DOM), while the editor's form for a page inside a section is the right panel with the way back and siblings. At 1366 the content column stops at about 860 px on the first screen of all three samples, leaving the right third empty. VT stacks three full-width tinted boxes (draft notice, meter, 'Read it with care' note) before the table. Tables sit in 20 px-radius cards with a caption bar inside (card inside the page's own prose column) on ME and ID.
- StatePages.astro / the four state components: add the right-side panel used by the health center state pages (way back to /scorecard/, the other scorecard states, years) and use the empty right column for it.
- ReportStatePage.astro (VT): merge the draft notice and 'Read it with care' into one note under the table; lead with the meter.

**T2.** ME 375: the 5-column drug table is restructured into stacked cards with labelled values (good). But ID payer tables at 1366: value columns of one table differ in width; the '% of Total Payments' and '% of Total CP Payments' headings wrap to two lines while the amount column is wide (sample3-1366-light, tables #table-payments-received and #table-contract-pharmacy-payments). Headings are the agency's full titles ('Aggregate Payments to Contract Pharmacies') with no short heading and key. ME table headings are short and right-aligned; VT table is fine.
- TotalsStatePage.astro: give the value columns of each payer table one width (e.g. table-layout: fixed with equal col widths for amount and percent) so '% of Total ...' no longer wraps.
- TotalsStatePage.astro: use short headings ('Amount', 'Share') and print the agency's full column titles in a key under the table caption.

**D1.** VT shows cents ($35,572,668.00). ID tables show cents ($399,146,308.13) and the chart note says 'in whole dollars'. ME drug tables show whole dollars without cents and without any note saying so: $28,553,467, $10,750,171, $11,958,418 (measure: withCents 0, noCents 10+ on /scorecard/me/).
- DrugListsStatePage.astro: format the cost and savings columns to cents ($28,553,467.00), or, if the report prints whole dollars, say once under the table: 'The report prints whole dollars.'

**D3.** Pages are reachable from home in two clicks (Home -> Scorecard map -> state). But no sample has the right-side panel with the way back and the sibling states (asideNav false); VT/ME/ID offer only a 'Vermont on ClinX' topic list at the foot (nav.state-pages-foot) and the breadcrumb.
- Add the right-side panel to the four state components (shared in StatePages.astro): 'Back to the Scorecard', the other scorecard states (OH, RI, VT, MN, HI, ID, IN, ME...) with the current one marked, and the state's other ClinX pages.

**Q1.** Beside /registry/ (dark hero, 232,731 headline, four readout figures, numbered chapter chips) and /writing/whose-pharmacies/ (strong lede and argued prose): the state pages match on typography (Bricolage title, clean tables, ME stacked cards at 375, VT share bars) and ME/ID have readout tiles. Plainly below them: no first-screen figure on ME/ID (title + contents list only), no hero visual that carries a point, VT's first screen is three tinted banners and a striped meter, and no annotation on any table drawing the eye to what matters.
- Each state component: open with a hero readout (largest figure big, 3 supporting figures) in the registry style, and annotate the top 1-2 rows of the main table with a one-line callout.
- Do the U1, U4 and S3 fixes; together they lift the first screen to the reference floor.

**Q2.** Radii in use: 999px (a.btn.ghost source links '18 V.S.A. 9406', 'The Board's list of the reports' as pills; span.rail-track), 20px (table-wrap cards, ul.stats.report-tiles, dl.facts.panel, ol.diffs, nav panel), 14px (div.note, links), 50% (span.dot), plus 6, 10, 4 px. 20 px and 14 px are outside 4/6/8/10; the ghost buttons are pills.
- tokens.css: set --r-md to 8px and --r-lg to 10px (or point these components at 8/10 px), and set a.btn.ghost border-radius to var(--r-sm) 6px.
- layout.css: replace border-radius: var(--pill) on .btn and .rail-track with 4-6 px.

**Q4.** Sentences that only explain the page: VT '13 reports. Select a column heading to sort.'; ME 'Select a column heading to sort.'; ME 'Below the totals the report lists drugs, in two tables...'; ID 'The tables further down give the full amounts.' Said twice on VT: 'Reports are listed A to Z by name as printed' (lede) and 'For these reasons the reports are listed A to Z and not ranked' (note).
- Remove 'Select a column heading to sort' (make the sort arrows self-evident) and the 'Below the totals...'/'tables further down' sentences.
- ReportStatePage.astro (VT): keep the A-to-Z reason once, in the 'Read it with care' note, and cut it from the lede.

### `scorecard/oh/index` (FAIL, fix size L)

Template: `src/pages/scorecard/oh/index.astro`. Samples: /scorecard/oh/.
Worst problem: A long stack of totals tables and caveats with no statement of why Ohio's 340B figures matter, no headline findings, no side panel, a filer table that scrolls sideways at 1366 px and whole-dollar figures mixed with cents.

**U1.** First screen at 1366 (sample1-1366-light-first-screen.png): title, a lede saying the department posts 241 workbooks and how filers are named, the contents list, then 'Totals'. No sentence says why these figures matter or who uses them (no named reader such as hospital 340B managers, legislators or state associations).
- src/components/WorkbookStatePage.astro, the lede under the h1: replace the how-the-names-were-read sentence with one or two plain sentences on why Ohio's reports matter (ORC 3701.88, first year of reporting) and who uses them (named readers, e.g. 340B program managers, legislators, the Ohio Hospital Association). Move the HRSA-naming detail to 'Read it with care'.

**U3.** The only link to the department's collection and to ORC 3701.88 is in 'Where the workbooks come from' at the foot of a 23,748 px page; the totals and payer tables carry no source link, and a filer's figure reaches its workbook in two steps (row -> filer page -> 'Open the workbook'). No named, dated download of the Ohio totals or filer table is offered on the page (no .csv/.zip href in the HTML).
- WorkbookStatePage.astro / WorkbookTotals.astro: put a source line under the tiles and under each totals table linking the department's collection (collection.cloudinary.com/stateofohio/...) with the retrieval date (16 November 2026).
- Add a named, dated download (e.g. 'ohio-340b-2025-workbooks-totals.csv, retrieved 16 Nov 2026') beside 'The filers' table, and a per-row link straight to each workbook file next to the filer page link.

**U4.** No headline findings: the page opens with four tiles (239 filers, $5.40B, $10.80B, 241 workbooks) and no sentence drawing a point from them. Recomputed: acquisition 1,516,782,949.97 + 659,810,958.20 + 3,228,090,538.30 = $5,404,684,446.47 (tile $5.40B, correct); payments 3,086,455,404.05 + 1,216,154,659.22 + 6,493,016,277.32 = $10,795,626,340.59 (tile $10.80B, correct). The totals are labelled 'Calculated by ClinX'. A finding such as 'payments received were about twice the acquisition cost' is never stated.
- WorkbookStatePage.astro, above the tiles: add two to five findings drawn from the totals (e.g. payments received $10.80B against $5.40B acquisition cost; administered drugs are 60% of acquisition cost; commercial insurance is the largest payer at $2.57B; 41 community health centers among 239 filers), each labelled as calculated by ClinX.

**U5.** Headings exist ('By how the drug reached the patient', 'By payer', 'Filers by kind of entity'), but the words around them describe method, not a point: 'Each figure adds one cell from each workbook...', 'These bars add each payer's cells...', 'This is a count of filers.' The 'Cells' column of the payer tables repeats 'Calculated by ClinX. Adds 696 cells from 239 workbooks...' on all 12 rows.
- WorkbookTotals.astro: replace each intro paragraph with the point of its table (which way the money leans, which payer dominates).
- Move the per-row 'Calculated by ClinX. Adds N cells...' text out of the payer tables into one note under each table (or a hover/details), so the rows read as figures.

**S1.** Gaps between sibling blocks at 1366 (measure.json gapHistogram): 56 px between sections (5), but 16, 24, 28 and 32 px between blocks of one kind inside Totals; the h3 'By how the drug reached the patient' sits about 8 px under the note above it (sample1-1366-light.png), while 'By payer' sits about 16 px under its note.
- src/styles/workbook.css: give every block inside .wb-totals one gap token (var(--s6), 32 px) via a flex/grid gap on the section, and give each h3 sub-heading the same margin-top (var(--s6)).

**S2.** Note distances (noteGaps): note under the tiles ul.stats.wb-tiles 24 px; notes under the four table-wrap blocks 16 px. Not equal.
- src/styles/workbook.css: set the margin-top of p.small.muted after .wb-tiles to the same 16 px (var(--s4)) used under .table-wrap, or both to one token.

**S3.** No right-side panel (asideNav false): the 'Ohio on ClinX' links sit at the foot of the page instead. The hero leaves the right 40% of the first screen empty and the contents list fills only 735 of 1,118 px, with column 2 holding two items against three. Payer tables are a bordered card inside the section with a second column of boxed text, close to a box in a box.
- WorkbookStatePage.astro: add the section's right-side panel (way back to the Scorecard, other states with reports, Ohio laws/bills/calendar) as on the health-center state pages, and remove the foot-of-page 'Ohio on ClinX' block.
- Use the empty right of the hero for the findings or a visual; let the contents list run full width in three columns or as one column.

**T1.** 375 px: scrollWidth 375, no scrolling block (pass). 1366 px: the filer table's div.table-wrap.wide scrolls sideways, scrollWidth 1176 against clientWidth 1118 (measure.json overflow.scrollers).
- src/styles/workbook.css: let the filer table fit 1118 px: table-layout: fixed with set widths (name 30%, ID 12%, kind 18%, three value columns 13% each), allow the 340B ID cell to wrap, and shorten 'In-house acquisition cost' / 'Contract pharmacy acquisition cost' headings.

**T2.** Filer table (sample1-1366-light.png): the three value columns differ in width (about 85, 95 and 55 px), headings wrap to two lines with sort icons, and amounts mix whole dollars and cents in one column ($14,012,475 above $162,730.79), so figures do not line up on the decimal. At 375 the 6-column table is restructured to stacked lines (good); kind-of-entity table is fine.
- workbook.css: give the three value columns of the filer table one width and font-variant-numeric: tabular-nums; right-align headings over them.
- src/lib/money.ts (or the filer-table formatter in WorkbookStatePage.astro): always print two decimals so the column aligns.

**D1.** measure.json dollars: 203 with cents, 0 long tails. The filer table mixes whole-dollar and cent figures in the same columns: $14,012,475, $78,328, $4,913, $7,321 beside $162,730.79, $9,764.99, $5,736,083.64. The tiles round to billions ($5.40B) and say the table below gives each to the cent, which is acceptable; the filer table is not.
- Format every dollar on the page with two decimals ($14,012,475.00) via src/lib/money.ts, keeping the one note that downloads keep figures as filed.

**D3.** Reachable from home in one click (href="/scorecard/oh/" on / and on /scorecard/). But the page has no right-side panel with the way back and the sibling choices (other states' reports): asideNav false on both widths; siblings are only in the foot block.
- WorkbookStatePage.astro: add the right-side panel with 'Back to the 340B Scorecard' and the other states with reports (RI, VT, MN, ID, ...), matching the section's panel on other state pages.

**Q1.** Beside /registry/ (sample1-1366-light-first-screen.png in refs): the registry opens with a dark hero, one huge figure (232,731) and four readout cards, and a numbered chapter bar. Ohio opens with a grey lede and a plain contents list; its tiles have no annotation, the only visuals are thin bar tracks in tables, and the page runs 23,748 px of tables. Typography (Bricolage headings) matches; hierarchy, annotation and a point-carrying visual are plainly below.
- Rebuild the top of WorkbookStatePage.astro as a hero with one lead figure (payments vs acquisition cost) and annotated readout cards, followed by one visual that carries the point (e.g. stacked payer bars for acquisition vs payments), before the tables.

**Q2.** Radii in use (measure.json): 999px on 29 elements (340B nav button, pager-style links, skip link), 20px on 8 (ul.nav-panel, cards), 14px on 11 (contents summaries, links), 50% on span.dot, plus 8px and 6px. The select controls lose their chevron (console: CSP refuses the data: SVG background image), so the 'Kind of entity' select and the text input do not read as one control family.
- src/styles/tokens.css :root: move --r-md (14px) to 8px and --r-lg (20px) to 10px, or point workbook.css/scorecard.css cards (.wb-tiles, table cards, ul.nav-panel, the 'On this page' summary) at 8-10px values.
- Replace var(--pill) (999px) on the pager's 'All Ohio workbooks' link, the 340B nav button and the skip link with 6px; drop the filled 50% span.dot before the breadcrumb.
- src/styles/workbook.css (filter select): replace the data: SVG background chevron with an inline element or a 'self'-hosted image, since CSP img-src 'self' blocks it; give the input and select one height.

**Q4.** Said more than once: 'The figures are what the filers reported, and ClinX has not audited them' (Totals) repeated in 'Read it with care'; 'shown to the cent' in the lede and again under the tiles; the per-row 'Calculated by ClinX. Adds N cells...' is repeated 12 times. Sentences that only explain the page: 'Select a column heading to sort', 'The table below gives each one to the cent', 'The full width of a track is the sum of the rows in the table' (twice).
- WorkbookStatePage.astro / WorkbookTotals.astro: keep the not-audited line once (Totals), the to-the-cent line once (note under the first table), drop the 'full width of a track' notes and the 'Select a column heading' line (use a visible sort affordance).

### `registry/index` (FAIL, fix size M)

Template: `src/pages/registry/index.astro`. Samples: /registry/.
Worst problem: Every table breaks the 375 px layout (page scrollWidth 511 px with tables closed, 657 px with them open), and the page opens with counts rather than findings or a named reader.

**U1.** First screen at 1366 (sample1-1366-light-first-screen.png): kicker, H1 'How 340B reached the pharmacy counter', a lede saying what the registry records and that month-by-month dates 'tell a story', and four counts. Nothing says why this matters or who uses it. No reader is named (legislators drafting contract pharmacy laws, health center pharmacy directors, drug maker or insurer analysts, reporters).
- src/pages/registry/index.astro, header.rx-head p.rx-lede: replace the last sentence ('Counted month by month, those dates tell a story…') with one plain sentence naming who uses this record and for what, e.g. state lawmakers writing contract pharmacy laws and clinic pharmacy staff checking their networks.

**U3.** The figures come from HRSA's 340B OPAIS Covered Entity Daily Export, but the footer (footer.rx-source) names it without a link; its only link is to the GitHub repository. The single hrsa.gov/opa/340b-opais link on the page is inside a Sep 2017 event row, not beside any chart or table. No named, dated download of the monthly series is on the page (the four tables have none).
- footer.rx-source: link 'Covered Entity Daily Export of 23 November 2026' to the HRSA OPAIS export page (https://340bopais.hrsa.gov/ or https://www.hrsa.gov/opa/340b-opais).
- Each details.rx-table and table.rx-mini: add one line under the table with a named, dated CSV download (e.g. 'registry-monthly-2026-11-23.csv') and the source link, so every figure is one click from its data.

**U4.** The page leads with counts (232,731 arrangements; 30,983 pharmacies; 65,429 entities; 39% in another state; 1,352 in Jan 2010), not two to five findings. The findings sit in sections 2 to 6. Recomputed from the page: 232,731 / 30,983 = 7.51 arrangements a pharmacy (page: 7.5); 99,215 + 73,769 + 59,747 = 232,731 (part 5 matches the hero); 96,572 / 232,731 = 41.5% began in 2024 or later (page: 41%). The page also gives two counts for the same thing today: 'On 1 November 2026 it is 39%: 91,911 arrangements' (part 3) and '89,175 arrangements cross a line' (map step 'Today'). The difference is not explained.
- header.rx-head: under .rx-figures add three to four findings in one line each, drawn from the page's own numbers, e.g. 'Insurer-owned mail and specialty pharmacies hold 65% of out-of-state arrangements, up from 37% in 2017'; '83 pharmacies hold 35% of all arrangements'; 'Health centers now hold more arrangements than hospitals'.
- Part 3 text and mapSteps 'Today' step: give one count for arrangements across a state line, or say in a word why the map count is lower (e.g. states with fewer than 50 arrangements or territories left out).

**U5.** Every section has an H2 and every sub-block an H3 or caption. But the text in part 5 (#holders .rx-text) only repeats the three end values printed on the chart (99,215 / 73,769 / 59,747) and does not give the point the chart shows: health centers passed hospitals around 2024 while hospitals fell. Also, after scrolling, the 'Where the pharmacies are' text says 'Florida's went from 652 in 2017 to 9,568', but the scroll story has moved the 'then' bars to Jan 2026 (9,181) at 1366 and to Nov 2026 at 375. There the legend reads 'Nov 2026 / Nov 2026' and the paired bars are equal (c18/reg-375-light-11000.png).
- #holders p.rx-text: state the crossing (the month health centers passed hospitals) and how far hospitals have fallen from their peak, instead of listing the end values.
- src/scripts/registry-charts.ts, time-lapse handling of [data-then-bar]/[data-then-label]: keep the bars beside the text at the 2017 baseline the text describes, or rewrite the .rx-two text from the live year. Never let 'then' equal 'now'.

**S1.** Gaps measured in the browser at 1366 (and the same at 375) between sibling blocks in .rx-section .wrap: p.rx-text→story/figure 32; div.rx-story→figure.rx-story-after 12; figure→ol.rx-events 32; ol.rx-events→details 32; div.rx-pair→div.rx-callout 56; div.rx-callout→figure 24; figure→table.rx-mini 24; p.rx-small→details.rx-table 24; p.rx-small→figure.rx-aligned 16; p.rx-small→ul.rx-multiples 24; block→h3.rx-sub-h 56. Block-to-block gaps take 12, 16, 24, 32 and 56 px.
- src/styles/registry.css: set one gap between sibling blocks in .rx-section .wrap (figure, table, details, callout, pair, events, multiples) to var(--s6) 32 px. Change .rx-callout and .rx-mail margins (now 56/24), .rx-story-after (12) and the p.rx-small→figure gap (16) to that token. Keep var(--s7) only above h3.rx-sub-h.

**S2.** Note-to-block distances: figcaption under ul.rx-legend 12 px (4 charts); figcaption under p.rx-cohort-note 16; p.rx-small 'Insurer-owned arrangements on 1 November 2026, 66,844 in all…' under the table in #distance details 0 px (touching; shoot.mjs noteGaps y=7409); p.sm-note under each of the 26 small-multiple SVGs 4 px.
- src/styles/registry.css: give the p.rx-small inside details.rx-table a margin of var(--s3) 12 px on top and padding of var(--s4) at the sides, matching the figcaption-under-legend gap.
- .sm-note (line 735, margin: var(--s1) 0 0): change to var(--s3) so it sits 12 px under its chart like every other note.
- .rx-cohort-note→figcaption: 12 px, like the others.

**S3.** Page form: /registry/ is the only page using the full-bleed header.rx-head band. Its 340B siblings /scorecard/ and /laws/ use PageHead (grep: rx-head appears only in src/pages/registry/index.astro), so the title and the way back sit differently from the rest of the section. At 1366 the first screen ends with a ~110 px empty band under the parts nav and a lone step number '1' at the fold (sample1-1366-light-first-screen.png). A stray filled orange circle sits at x=11, y=13411, outside the aligned chart, left of 'Every law state on one clock' (circle.la-hot-dot, parked at cx=-99, cy=-99 in src/scripts/registry-charts.ts:303), in both themes.
- Use the section's one head form: either PageHead with the readout figures under it, or make rx-head the 340B section's shared head. Same position of title, trail and way back as /scorecard/.
- src/styles/registry.css .rx-section padding-top (80 px) after nav.rx-parts: reduce the first section's top padding so 'The count' heading, not a lone '1', meets the fold.
- src/styles/registry.css: .la-hot-dot { display: none } unless the svg has .la-hot (e.g. .la-svg:not(.la-hot) .la-hot-dot { display:none }).

**T1.** At 375 px document.documentElement.scrollWidth = 511 with all details closed (table.rx-mail in #chains is 495 px wide, right edge 511; .rx-pairs right edge 384). With the 'figures' details open it is 657 (the #distance table is 640 px wide). The #count table is 468 px. In c18/reg-375-light-11000.png the 'For each pharmacy' column and the caption are cut off. At 1366 no table scrolls and no cell is cut (scrollWidth 1366).
- src/styles/registry.css @media (max-width: 44rem): restructure .rx-mail, .rx-pairs and both .rx-table tables for 375 px. Show each row as a block (label line, then value lines with their key), or drop to two value columns with short headings and a key. Scrolling sideways is not the fix.
- Re-measure scrollWidth at 375 with every details element open: it must be 375 or less.

**T2.** Figures are right-aligned in tabular-nums (registry.css .rx-table td, .rx-mini td). But: the #distance table's headings are long ('Other arrangements in another state', 'Insurer-owned part') with no key; one cell mixes a count and a share ('91,911 (39.5%)'); value columns of .rx-mail differ in width (Pharmacies, Arrangements, For each pharmacy, at 1366 in c18/reg-1366-light-11000.png); at 375 the four-column tables are squeezed and overflow instead of being restructured.
- #distance table: split 'In another state' into two columns (count, share) or show the share only. Shorten the headings to 'Out of state', 'Insurer share', 'Others out' with the full wording in a key under the caption.
- .rx-mini/.rx-table: give value columns one width (table-layout: fixed with a colgroup giving equal value-column widths).
- 375 px: see T1.

**Q1.** 1366 shots beside /writing/whose-pharmacies/ (refs/whose-pharmacies): the registry does more than the essay. It has a hero readout (232,731 in display type with four stat cells), a scroll story on the cohort area chart with annotated markers ('First state law', 'Arkansas law stands'), direct end labels instead of legends, a callout card (83 pharmacies, 35%), a then/now tile map with a time-lapse, and law-aligned small multiples. Typography and hierarchy are strong. Against the editor's stated bar (world-class craft, no chip-wall lookups, judged at 2x), these are plainly below it: (1) a stray orange dot outside the aligned chart (circle.la-hot-dot at x=11); (2) a wall of 26 bordered chip buttons under 'Every law state on one clock' (ul.la-chips), the 'chip-wall lookup' the editor rejected on 25 Nov; (3) the 'then' bars and legend fall out of step with their text after scrolling ('Nov 2026 / Nov 2026' at 375); (4) the small multiples print ISO dates ('2021-07-28') while the rest of the page writes 'Jul 2021'; (5) an empty band and an orphan '1' at the first-screen fold.
- Hide .la-hot-dot until a line is hot (see S3).
- Replace ul.la-chips with one select of law states (one control, same height as the other controls), or let the 26 small multiples below act as the picker. Remove the chip wall.
- Fix the then-bars and legend (see U5).
- lawCards in src/pages/registry/index.astro: print c.effective with monthShort/monthLong (e.g. 'Jul 2021'), not the ISO date.
- First-screen fold: see S3.

**Q2.** Radii in use (computed in the browser): 2, 3, 6 px (pass); 14 px on details.rx-table and div.rx-lapse (var(--r-md)); 20 px on ul.nav-panel; 999 px on a.skip-link and on the header nav's filled dark pill '340B' (sample1-1366-light-first-screen.png). The filled pill is neither a switch nor a radio. Controls: the Play button (rx-play) and the law chips (la-chip) have different heights and shapes.
- src/styles/tokens.css: set --r-md to 10px and --r-lg to 10px (or drop them to the 4/6/8/10 scale), which fixes details.rx-table, div.rx-lapse and the nav panel.
- src/styles/layout.css site-nav current item: replace the 999px filled pill with a 6px radius or an underline.
- Give .rx-play and the state picker (Q1 fix) one control height and family.

**Q4.** Mostly plain and short. But: the lede ends on a slogan ('Counted month by month, those dates tell a story no single day of the registry shows'); 'Fewer pharmacies, more ties' is a neat contrast pair; the same fact is given twice with different numbers (91,911 vs 89,175 arrangements across a state line, see U4); 'Point at a line, or pick a state:' only explains how the page works.
- p.rx-lede: replace the slogan sentence with the reader sentence from U1.
- parts[1] and #pharmacies-h: rename to a plain statement, e.g. 'Each pharmacy serves more entities'.
- Reconcile 91,911 and 89,175 (U4).
- p.la-pick-label: drop it once the chips become one labelled select.

### `data/index` (FAIL, fix size M)

Template: `src/pages/data/index.astro`. Samples: /data/.
Worst problem: The page is a 35,388 px file list with a 25,800 px data dictionary inline whose line_items.csv key tables scroll sideways even at 1366 px (1,485 px table in a 707 px box), and its first screen never says who uses the files or why.

**U1.** 1366 first screen (sample1-1366-light-first-screen.png): title 'Data', lede 'Every figure on this site, as files you can download...' about how figures are kept, two buttons and the On this page list. No named reader (clinic finance staff, a state health center association, a researcher or reporter) and no reason the files matter.
- src/pages/data/index.astro, PageHead lede: lead with who uses the files and for what, e.g. 'Researchers, reporters and health center finance staff use these files to check a figure against its filing or run their own counts; every row keeps the official link.' Keep the 'kept as filed' sentence second.

**U3.** Each file has a Download link, a SHA-256 and (for the dataset files) a size, and health centers groups carry their date ('Files of 16 November 2026'). But the 21 files in the 340B downloads list carry no date at the list: the retrieval dates sit in the Version section about 4,500 px below (top 7,788 px vs list at 666 px). bills.csv, 340b-bills.json, notices.csv, 340b-notices.json, events.csv, 340b-events.json, 340b-reporting-states.json and drug-rows-ri-2025.csv show no size, although the note under the list says 'Each file of the dataset shows its size'.
- src/pages/data/index.astro, 340B downloads section: add a dated line above ul.files like the health centers groups (p.small.muted: 'Filings retrieved up to {formatDate(data.dataDate)}; bills and notices {formatDate(billsRecord.retrieved)}').
- Same section, billFiles, reporting-states and drugFiles <li>: add the p.small.muted size line (sizeOf of the served file) so every download shows its size.

**U5.** Every section has an h2 and the dictionary has an h3 per file. But section 07 'Data dictionary' runs 25,801 px at 1366 (top 9,113 px of a 35,388 px page) and 39,335 px at 375: 16 tables and dozens of paragraphs printed open, one after another, with no words on what a reader would use it for. It reads as a pasted reference document. The health centers files have no dictionary at all on the page.
- src/pages/data/index.astro, data-dictionary section: render each file's section (fileSections.map) inside a closed <details> with the file name and its one-line description as the <summary>, so the section is a scannable list of 14 files; keep it in the HTML so nothing depends on JS.
- Add one sentence at the top of the section saying what the dictionary is for (the meaning of each column of the 340B files) and link, per health centers group, to where its columns are explained.

**S1.** Gaps measured in the browser at 1366 and 375 (same values): in the split-body sections every sibling gap is 16 px (p->ul.files, ul.files->note, note->h3, p->dl.facts, p.head-tag->p.panel). In the data dictionary (prose doc) a paragraph-to-table gap is 32 px, paragraph-to-paragraph 32 px, table->next h3 48 px and h3->p 28 px. So the same kind of gap (text -> card/table) is 16 px in sections 01-06 and 32 px in section 07; heading-above gaps are 16 px (p.small -> h3 in Health centers) vs 48 px (in the dictionary).
- src/styles/layout.css .prose / .doc block margins (and .prose .table-wrap margin-top) vs src/styles/pages.css .split-body gap: var(--s4): pick one step for text->block gaps (var(--s4) or var(--s6)) and use it in both, and one step for the space above an h3 in a section (h3 in the Health centers groups and in the dictionary).

**S3.** Page form matches its section sibling /data/assistants/ (PageHead with trail, OnPage list, .split sections). But (1) the button row '340B data' / 'Health centers data' repeats On this page items 01 and 02 directly below it (sample1-1366-light-first-screen.png); (2) the left 4fr column beside the 25,801 px dictionary holds only the h2 'Data dictionary', leaving a column of empty space over 25,000 px tall, and beside the 3,708 px Health centers section the same.
- src/pages/data/index.astro PageHead: remove the p.btn-row with the two ghost buttons (the On this page list already links both).
- Make the h2 of long .split sections sticky (position: sticky; top: var(--s6)) in src/styles/pages.css .split > h2, or put the dictionary in the collapsed form under U5 so the empty column shrinks.

**T1.** At 375: document scrollWidth 375 (no page scroll) but 7 dictionary div.table-wrap boxes scroll sideways on their own (scrollWidth 384, 360, 420, 344, 374, 798 and 1,283 in a 341 px box). At 1366: two line_items.csv key tables scroll sideways (922 and 1,485 px tables in a 707 px div.table-wrap); in c16/wide-1366.png the 'What it is' column is off screen and the row 'administered_acquisition_cost, administered_payments_actual, administered_paymen...' is cut.
- The dictionary's key tables (line_items.csv, Vermont/Minnesota/Ohio keys, from the dataset's data dictionary markdown rendered by src/lib/markdown.ts renderSections): add overflow-wrap:anywhere / word-break on code inside .prose table td, and let the first column wrap its comma-separated keys one per line, so no table exceeds its box.
- At 640 px and below restructure .prose tables of 3-4 columns as a list of lines (key on its own line, meaning under it), as the 2-column Column|Meaning tables already read.

**T2.** 16 tables, all in the dictionary. The 2-column 'Column | Meaning' tables are fine. The line_items key tables use raw field names as headings ('label_as_filed', 'row_kind', 'unit') with no key, mix heading orders across tables ('schedule|line|label_as_filed|unit' vs 'schedule|What it is|line|unit'), have no equal value-column widths, and are squeezed at 375 (4 columns in 341 px, widths 344-1,283 px) instead of restructured.
- Dictionary key tables: give them one column order and short plain headings (Key, What it is, Line, Unit) with the field names in a key line above the table.
- At 375 show these 3-4 column tables as a list of lines (see T1 fix).

**Q1.** Beside /registry/ (refs/registry/sample1-1366-light-first-screen.png): /data/ matches it in type (same Bricolage title, Instrument Sans lede, the numbered On this page list) and colour. It has no hero visual, no readout cards (e.g. how many files, rows, states, years, last refresh) and no annotation; the first screen below the fold is a mono file list with 64-character hashes. Plainly below the registry's first screen.
- src/pages/data/index.astro PageHead: add a readout row like the registry's (count of files, states with filings, health centers covered, last refreshed date) built from getDataset() and hcGroups.
- Move the SHA-256 lines behind a smaller, quieter treatment (e.g. a copyable 'SHA-256' detail) so the list reads as files, not hashes.

**Q2.** Radii in use (computed, main + header): 999px on a.btn, a.btn.ghost, summary (pills, --pill token); 20px on ul.files, p.panel, div.table-wrap, nav (--r-lg); 14px on summary/ul/a (--r-md); 50% on span.dot (a filled circle in the trail). Allowed scale is 4/6/8/10 px. Control heights differ: a.btn.ghost 48 px in the hero, 40 px for every Download button.
- src/styles/tokens.css: set --r-md to 8px and --r-lg to 10px; replace border-radius: var(--pill) on .btn in src/styles/layout.css with var(--r-sm) or 8px.
- src/styles/pages.css .files .btn: drop min-height: 2.5rem so Download buttons share the 48 px .btn height (or set both to one value).
- Trail dot (span.dot in PageHead.astro): make it a 4px-radius square or remove it.

**Q4.** (1) The meta description says only 'Download the 340B state filings dataset ...' though the page also serves the health centers files: not current. (2) The SHA-256 explanation is said twice ('The line under each file is its SHA-256, so you can confirm your copy matches' under the 340B list and again in the Health centers intro). (3) The On this page item reads 'AI assistants' but the section heading is 'Ask through an AI assistant'. (4) The 340B list note 'Each file of the dataset shows its size under its description' only explains how the page works, and is untrue for 8 files.
- src/pages/data/index.astro Base description: name both: 'Download the ClinX 340B and health centers data as CSV and JSON files ...'.
- Keep the SHA-256 sentence once (in the lede or the first list's note) and cut it from the Health centers intro paragraph.
- Make the OnPage label and the h2 the same words.
- Cut 'Each file of the dataset shows its size under its description.' from the note under the 340B list.

### `scorecard/index` (FAIL, fix size M)

Template: `src/pages/scorecard/index.astro`. Samples: /scorecard/.
Worst problem: The map-led index is sound, but it opens without saying who uses the data or any headline finding, and uses filled pills, 14-20 px cards and an empty rest panel under the map.

**U1.** 1366 first screen: 'Scorecard' and a lede on how states report differently, then the tile map. It never says why state 340B reporting matters or who uses it (clinic and hospital 340B managers, legislators, researchers).
- scorecard/index.astro PageHead lede: open with one sentence naming the reader and the use, e.g. 'Clinic 340B managers and lawmakers use these filings to see what covered entities save and spend.'

**U4.** No headline findings: the page offers 'Eleven states, four kinds of reporting' (a count) and '77 laws in 41 states' (a door), not 2-5 findings such as 'Of 11 states with reporting laws, 3 publish each filer's report; 3 have published nothing yet'. Recomputed from the page: groups 3 + 1 + 4 + 3 = 11 states, matching the label.
- scorecard/index.astro: add a short readout row under the lede with 2-4 findings computed from REPORTING_GROUPS (e.g. states with a law, states with any figure public, states where each filer's report is public, earliest upcoming due date).

**S2.** Two notes: the 'Each state has its own form' note sits 16 px below the last reporting-index card; p.scale-note.standings-note ('Read from each state's law...') sits 12 px below the last section (#not-posted-yet). The standings note sits closer to its block than the other note.
- home.css / scorecard.css: give .standings-note margin-top 16 px (var(--s4)) to match the index note.

**S3.** Under the map, the statemap-panel rest box ('Point at a state to see what it makes public.') is a 14 px-radius box about 50 px tall with one line and empty space (sample1-1366-light, y about 890-990); at 375 the same box is a large mostly empty grey panel (sample1-375-light). At 375 the tile map shrinks to tiles about 14 px wide, too small to tap. The right column (cards + note) ends about 40 px above the map's end, leaving an uneven bottom edge.
- StateMap.astro / home.css: drop the empty rest panel or show the default readout (e.g. the count of states in the scorecard) in it so it is never blank.
- StateMap.astro: at widths under 600 px give the tile map a minimum tile size (about 28 px) or hide it in favour of the list, which already follows.

**Q1.** Beside /registry/ (dark hero, 232,731 headline, readout figures, chapter chips): the scorecard index has careful typography and the tile map is a real visual. Plainly below the floor: no readout figures, the map carries no finding (it only colours status), the hero is a one-word title 'Scorecard', and the empty rest panel under the map reads unfinished.
- scorecard/index.astro: add a registry-style readout row (see U4) next to or above the map, and a one-line point on the map ('Only 6 of 11 reporting states have published any figure').
- Do the S3 fix to the rest panel.

**Q2.** Radii in use: 999px on span.chip ('Each report posted' filled blue pill, 'State totals only' outlined pills) and a.btn.standing-open (black pill 'Open the scorecard for Ohio' buttons); 20px on a.law-door; 14px on the reporting-index cards, div.note and statemap-panel; 50% span.dot. Filled pills and 14/20 px cards are outside the 4/6/8/10 px rule.
- StateStandings.astro / scorecard.css (lines 463, 474): set span.chip and a.btn.standing-open border-radius to 6 px; make the chips text labels or 4 px tags, not filled pills.
- home.css / layout.css: set .law-door and the reporting-index cards to 10 px and .note / .statemap-panel to 8 px.

**Q4.** Sentences that explain the page: 'Point at a state to see what it makes public.' (map panel) repeats the lede's 'Pick a state to see what it makes public.'; 'Every figure links to the public file it came from' says something the index itself does not show (it has no figures).
- scorecard/index.astro: cut 'Pick a state to see what it makes public. Every figure links to the public file it came from.' from the lede and the 'Point at a state' rest note (see S3).

### `writing/whose-pharmacies/index` (FAIL, fix size M)

Template: `src/pages/writing/whose-pharmacies/index.astro`. Samples: /writing/whose-pharmacies/.
Worst problem: An essay with one chart two-thirds of the way down and a first screen that is all text. It does not reach the data-story bar it is meant to set: no readout of its headline figures and no visual near the top.

**U1.** First screen at 1366 (sample1-1366-light-first-screen.png): title, lede 'The safety net's contract pharmacy networks now run through the insurers' own pharmacies', byline, and three paragraphs giving the point (28.7% insurer-owned, up from 2% in 2016). Why it matters is there, but no reader is named until the last section ('Lawmakers, regulators and the clinics themselves…', about 4,300 px down).
- src/pages/writing/whose-pharmacies/index.astro, PageHead p.lede or the first paragraph: name the readers in plain words, e.g. 'For state lawmakers writing contract pharmacy rules and for clinics checking their own networks…'.

**U3.** The figures are said to come from 'the registry's Covered Entity Daily Export of 23 November 2026' (p.article-related), but that line links only to the GitHub repository, not to HRSA's export. The owners table and the chart have no source link to the agency. The chart caption links to /registry/, which is not the agency. The Drug Channels claim is linked (good). No named, dated download.
- p.article-related: link 'Covered Entity Daily Export of 23 November 2026' to HRSA's 340B OPAIS export page.
- Under .table-plain (owners table): add a one-line source with a link to the agency export and a named, dated CSV of the pharmacy counts per parent company (e.g. whose-pharmacies-owners-2026-11-23.csv).

**U4.** The essay leads with findings: 28.7% of arrangements insurer-owned (2% in 2016), 1 in 3 entities, 65% of out-of-state arrangements. Recomputed from the page: 66,844 / 232,731 = 28.72% (page 28.7%); 4,158 / 12,452 = 0.334, so 1 in 3; 32,441 + 15,706 + 14,289 = 62,436 (page: 'three largest owners alone hold 62,436'); 1,449 − 249 = 1,200 Rite Aid; 32,580 − 30,983 = 1,597 net loss; 286 − 67 = 219; 1 − 51,470/58,314 = 11.7%, so 12%. All match. But ClinX-made totals are not labelled as calculated by ClinX: '62,436' (sum of three owners), 'a net loss of 1,597', 'grew by 219'.
- index.astro, the 'three largest owners' paragraph: say 'together, by ClinX's count, 62,436'. Do the same once for the derived net figures in #rite-aid, or add one line to p.article-related: 'Sums and differences are calculated by ClinX from the export.'

**S1.** Measured at 1366 and 375: section→section 32 px (x6); p→owners table 16; table→next section 32; last paragraph of article→figure.wp-figure 0 px (the box touches the paragraph; the visible gap is only the SVG's inner top padding, ~25 px); figure→next paragraph 24; p.article-related→.prod 56. .wp-figure sets margin: var(--s6) 0 in article.css:202, but registry.css (imported after) resets .rx-figure margin, so the figure gets 0 above and 24 below.
- src/styles/article.css: raise the selector to win over registry.css (e.g. 'figure.rx-figure.wp-figure { margin: var(--s6) 0; }') so the figure sits 32 px from the text above and below, like the sections.
- p→.table-plain: use the same 32 px block gap (article.css .table-plain margin-top var(--s6)).

**Q1.** Against the registry page (refs/registry 1366 shots) and the ClinX page standard. The essay matches the registry on typography (Bricolage display H1, a well-measured reading column, clear H2 points) and on its one chart: direct end labels, the shaded pre-2017 band annotated. It is plainly below the registry on the rest. The first 2,250 px at 1366 are text only; there is no readout of its headline figures (28.7%, 1 in 3, 65%), which sit buried in paragraphs; the only visual arrives about 2,250 px down; the owners table is a bare two-column list with no bar or share; and the 'by group' bullets (2%→23%, 2%→34%, 9%→33%) are a list where a small slope or bar chart would carry the point. A world-class data story would put a visual of its central claim near the top.
- After PageHead: add a readout row in the registry's .rx-stats style with three or four figures (28.7% of arrangements insurer-owned, 2% in 2016; 1 in 3 entities; 65% of out-of-state arrangements), each with its one-line label.
- Section #one-in-three: replace the three-item ul with a small slope chart (Jan 2017 to Nov 2026, health centers / critical access / DSH), drawn at build time with lineChart or an inline SVG, with the list kept as its table.
- .table-plain owners table: add an inline bar per row (share of the 66,844), like the registry's .rx-pbars, so the 32,441 vs 62 spread is visible.
- Move or repeat the insurer-owned share chart (2016 to now) up to the first section, so the claim in the lede has its visual on or near the first screen.

**Q2.** Radii in use: 3 px keys (pass); 28 px on div.prod.article-end (var(--r-xl), a bubbly card); 999 px on a.btn 'Open the registry history' (a pill button) and on the header's filled 'Writing' pill; 50% filled circle span.dot in the kicker; 20 px nav panel. None of these is a switch or radio.
- src/styles/layout.css .prod: border-radius var(--r-xl) 28px → 10px.
- src/styles/layout.css .btn: 999px → 6px (one control radius site-wide).
- Header current-page pill and kicker span.dot: change to a 6 px radius or an underline, and to a 2 px square like the registry's kicker dot.

**Q4.** Plain on the whole, but with AI-like contrast pairs and closing aphorisms: H2 'Hospitals are pulling back; health centers are not'; 'A listed arrangement at a closed store is a record no one ended.'; 'An accurate list serves everyone.'; 'It reads more clearly with the owners named.' The byline says 'Figures from the federal registry of 23 November 2026', yet the text reports figures 'On 1 November 2026', and the figcaption spends a sentence explaining that the chart and the text use different dates.
- #hospitals H2: a plain statement, e.g. 'Hospital arrangements are falling; health center arrangements are rising'.
- #rite-aid: cut 'An accurate list serves everyone.' #why: cut 'It reads more clearly with the owners named.'
- Byline and text: say once, in the byline, 'registry of 23 November 2026, counted as of 1 November 2026'. Drop the figcaption sentence about the dates, or pin the chart to the snapshot.

### `index` (FAIL, fix size M)

Template: `src/pages/index.astro`. Samples: /.
Worst problem: The home page nests boxes inside boxes (map card holding a readout box and four bordered link cards), leaves its hero figures unlinked, and uses pill and 14-28 px radii throughout.

**U3.** The four hero figures (6 states, 264 bills, 3 tools, 0 cookies) are plain <li> with no link (checked in the browser: 4 of 4 'nolink'); the reader cannot get from '264 340B bills' to the bill list or from '6 states' to the scorecard in one click. Map tiles link only for the 6 scorecard states.
- src/pages/index.astro ul.hero-now: wrap each <li>'s content in an <a>: 6 -> /scorecard/, 264 -> /bills/, 3 -> /tools/, 0 -> /privacy/; add a hover/focus border in src/styles/home.css .hero-now a.

**S1.** Measured in the browser at 1366: band padding 72/72 px (uniform), band-head -> body 32 px, work-row -> work-row 68 px (clamp(2.5rem,5vw,4.5rem), not a scale step), ways cards -> zeros strip 18 px (1.125rem, not a step), maker -> ReferralFinderX band 40 px (2.5rem, not a step). At 375: work rows 40, ways->zeros 18, maker->prod 40. Sibling blocks inside a band use four different gaps (32/68/18/40), three off the --s scale.
- src/styles/home.css .work: gap -> var(--s7) (56 px) at all widths (or var(--s6) under 900 px).
- .zeros: margin-top 1.125rem -> var(--s6) (32 px, same as .band-body).
- .maker + .prod: margin-top 2.5rem -> var(--s6).
- .band-body margin-top 2rem -> var(--s6) (token, same value).

**S3.** Box inside a box: the 340B .work-show card (1px border, 20 px radius) contains the map readout box and four .work-kinds link cards each with their own inset border and 14 px radius; the Tools card nests the big '0' block over a list. Stray empty space: at 1366 the 'What ClinX does.' heading sits alone at left with the lede on the right, and the 'Open data' copy is vertically centred (align-items:center) against the 600 px tall map card, leaving about 170 px of empty column above it (sample1-1366-light.png y~540-700 at display scale).
- src/styles/home.css .work-kinds a: remove box-shadow border, background and radius; render the four reporting groups as rows divided by 1px var(--line) rules like .work-tools.
- src/components/StateMap.astro readout inside .work-show: drop its own filled box; show the hover text as a plain line under the legend.
- .work-row: align-items center -> start so the copy tops align with the card top.

**Q1.** Beside /registry/ (1366 first screen): the hero matches it in type scale and the 2x2 readout grid works as readout cards. Below the fold it falls under: registry uses one dark hero band, ruled readouts and chapter chips, while the home page stacks three white rounded cards with nested rounded cards inside, and at 375 the tile map shrinks to tiles about 18 px wide with unreadable labels (sample1-375-dark.png), a visual that no longer carries the point.
- Apply the S3 de-nesting fixes so the work rows read as ruled lists, as /registry/ does.
- src/styles/home.css / state-map.css: under 640 px give the home map tiles at least 28 px (let the map span the full content width with no .work-show padding) or show the reporting-group list first and the map below it.

**Q2.** Radii in use (measure, 1366): 999px x19 (all .btn, nav current item, skip link), 20px x11 (cards, nav panel, hero-now), 14px x15 (work-kinds, links), 28px x1 (div.prod), 50% x1 (filled kicker dot), 4px x3. Only 4px is on the 4/6/8/10 scale; pill buttons and a filled circle are used outside switches/radios. Control height uniform (all 10 .btn 48 px).
- src/styles/tokens.css: set --r-md 14px -> 8px, --r-lg 20px -> 10px, --r-xl 28px -> 10px, and replace --pill 999px on buttons with --r-sm (6px); keep 999px only for a switch.
- src/styles/layout.css .btn (line ~949): border-radius var(--pill) -> var(--r-sm); .site-nav a[aria-current='page'] (line ~243) pill -> var(--r-sm).
- src/styles/layout.css/.kicker .dot and .nav-menu a[aria-current]::after: drop the filled 50% circle; use a 4px-radius square mark or a plain accent text label.
- src/styles/home.css .prod (ReferralFinderX band): radius var(--r-xl) -> 10px.

**Q4.** Said more than once: zero cookies/trackers/sign-ins appears in the hero tile, again in the .zeros strip ('0 cookies 0 trackers 0 sign-ins'), and again in the footer. The Tools card shows a big '0 requests since you chose a file' on a page where no file can be chosen (a mock readout). 'Each card links to the page that explains one of them' only explains how the page works. 'No grades, and views signed' reads as a neat contrast pair. 'Everything is free to use' repeats About's line.
- src/pages/index.astro: delete the a.zeros strip (keep the hero tile, linked to /privacy/).
- Replace p.work-zero with a plain sentence ('Each tool counts the requests its page makes and shows you the count.') or remove it.
- Cut the ways lede's second sentence ('Each card links...').
- Retitle the About card 'Analysis is signed' (one claim).

