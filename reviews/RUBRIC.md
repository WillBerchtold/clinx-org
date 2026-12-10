# The page rubric

The bar every new or changed ClinX page is scored against before it may be published.
It comes from the ClinX page standards (16 Nov to 1 Dec 2026). Each item is checked on the
built page, at 1366 px and 375 px wide, in light and dark.

**A wording fix never triggers a whole-page review.** A change to shared text, such as a sentence in
`src/lib/states.ts` or `METHODS.md`, re-keys every page that uses that file. The two builds decide what
follows (`tools/output-delta.mjs`; README.md, "Wording changes: carry-forward"):
- A page whose built output is byte-identical keeps its review as it is.
- A page where only the words of some text runs changed keeps its review. Only those runs get a checker
  pass and, for a claims page, the claims verify. A number or date inside a reworded sentence is checked
  against its cited source in that claims verify.
- A page whose only change is its stylesheet tags, and which renders the same in all four views, keeps its
  review (README.md, "Restyled pages and carries within a change"). So does a page reworded on its own branch
  after its review there, when the render shows its layout unchanged; its changed sentences get the checker
  pass and claims verify as above.
- Any other change to markup, a link, a computed figure (a dataset value, count, total or table cell) or the
  file list means a full review, as before.

How to score:

- Each item gets **PASS**, **FAIL** or, only where the item says so, **N/A**, with a note that says
  what was measured or looked at (a figure, a pixel gap, a screenshot name). "Looks fine" is not a note.
- **Any FAIL fails the review.** There is no partial pass and no "pass with notes".
- The gate (`scripts/check-page-reviews.mjs`) reads the item ids below. Adding an item here makes
  every existing review record incomplete, so those pages need a fresh review.

## Usefulness

- **U1.** The first screen at 1366 px says, in plain words, why this data matters and who uses it (a named reader, such as clinic finance staff or a state health center association). A title and a data table alone fail.
- **U2.** The reader can work the data on the page: pick (a state, a center or a year), compare (two or more side by side, or ranked), and see change over time where the data has more than one year. Showing rows alone fails. *N/A allowed* only for a page that is not a data page (an article, a policy page, a tool step), said in the note.
- **U3.** The source of every figure is one step away: one click from the figure or its table to the agency's document or dataset, and downloads are named and dated.
- **U4.** The page leads with headline findings (two to five) drawn from the data it shows. The reviewer recomputes at least one from the page's own figures and writes the result in the note. A total ClinX adds up is labelled as calculated by ClinX. *N/A allowed* for a page that is not a data page.
- **U5.** Nothing reads as a dump: every section and table has a heading that says what it shows, and the words around it give the point, not a restatement of the rows.

## Spacing and layout

- **S1.** One spacing token: the vertical gaps between sibling blocks (cards, sections, tables, figures) come from one step of the site's spacing scale. The reviewer measures every gap between a block and the next in the browser (computed margin or gap) and lists them; all gaps of one kind are equal within 2 px.
- **S2.** Notes sit evenly: every note, caption or source line under a card or table sits the same distance from it as every other note on the page, and no note sits closer to its card than any other note does. A note touching or nearly touching the card above it fails (the 1 Dec 2026 defect). The note gives the measured distances.
- **S3.** One page form: the title, the way back, the side panel and the content sit where they sit on the sibling pages of the section. No box inside a box. Content is placed with care: no stray empty areas, no lone item on a row of a grid without reason.

## Tables and small screens

- **T1.** No sideways scroll at 375 px: `document.documentElement.scrollWidth` is at most 375 at a 375 px viewport, and no table or block scrolls sideways on its own. At 1366 px no table scrolls sideways and no cell is cut.
- **T2.** Tables are designed, not dumped: short headings, with the agency's full titles in a key beside the table; value columns of one table share one width; figures are right-aligned under their headings in tabular numerals; a wide table is split by the agency's own sections or shown as a list of lines. At 375 px a table of more than four value columns is restructured, not squeezed. *N/A allowed* for a page with no table.

## Data display and access

- **D1.** Dollar figures are shown as filed, with no more than two decimals: a whole-dollar or rounded figure that the source filed stays as filed, and a figure filed with more than two decimals is rounded to two (no long decimal tails such as $9,764.98509282327, no figures rounded to thousands without saying so). Where downloads keep figures as filed, the page says so once.
- **D2.** The data does not depend on JavaScript: with JavaScript switched off, every figure, table, finding and source link on the page is in the HTML and readable. The reviewer compares the page with scripts off against the page with scripts on and lists anything missing (nothing may be).
- **D3.** Shallow navigation: the page is in the menu or its section's side panel and reachable from the home page in two clicks or fewer; everything about one thing is on its one page; a page inside a section has the right-side panel with the way back and the sibling choices (other states, other years).
- **D4.** Where the page asks the reader to pick a state, it leads with the site's one tile map (the 340B Scorecard design), with the list as the second way in. *N/A allowed* for a page that does not ask for a state.

## Quality bar

- **Q1.** The page at least matches /registry/ and /writing/whose-pharmacies/. The reviewer puts its 1366 px screenshots beside those pages' and names, in the note, what the page does as well as they do (typography, hierarchy, annotation, readout cards, a visual that carries the point) and confirms nothing on it is plainly below them.
- **Q2.** Sober shapes: corner radii come from 4, 6, 8 and 10 px; no pills or filled circles except a switch or a radio button; no bubbly cards; controls share one height and one family.
- **Q3.** Light and dark are both correct: in each theme all text is readable (body text contrast at least 4.5:1), charts, maps and tables keep their meaning, and no box, image or border is left in the other theme's colours.
- **Q4.** Few words, written plainly: no sentence that only explains how the page works, nothing said twice, no neat contrast pairs that read as AI; every description of the site on the page is current.

## Endpoints (the data files and calendars the site serves)

The lighter class for the `.ts` and `.js` files in `src/pages` that serve ICS, JSON, CSV or text. They
are scored on headers and shape only: no visual items and no screenshots. The `E` items below are the
whole rubric for an endpoint; the items above do not apply to it, and the `E` items do not apply to a page.
The sample is the largest and the smallest file the endpoint builds, and one with empty values.

- **E1.** Headers: each file is served with the content type and charset of its format (`text/csv; charset=utf-8`, `application/json`, `text/calendar`, `text/plain`), as seen with `curl -I` on the served build, and its file name says what it holds (and, for a dated extract, its date).
- **E2.** Shape: the columns or keys are the ones the page that links the file documents (the data dictionary on /data/ or the page's own note), in a stable order, one row or object per documented unit; no `undefined`, `NaN`, `null` written as text, `[object Object]` or column that is empty in every row. Money is in dollars with two decimals (or whole cents, named so) and dates are `YYYY-MM-DD`.
- **E3.** It parses: a CSV has one header row and the same number of fields on every line, with RFC 4180 quoting; JSON parses; a calendar has `BEGIN:VCALENDAR`/`END:VCALENDAR`, and every event has a `UID`, `DTSTAMP` and `DTSTART`. The reviewer parses the sample files and says how in the note.
