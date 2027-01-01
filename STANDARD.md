# The ClinX design standard

One kit, six page types, one set of automatic checks. A page is composed from the kit, the checks hold
what a script can measure, and a review judges only what needs a person: U1, U2, U4, D4, Q1 and Q4 of
`reviews/RUBRIC.md`.

See every part and type with real data at `/preview/standard/` (not listed, not in the menu).

## How a page pass runs

1. **Pick the type** of the template from the table below (`src/lib/kit-types.ts` holds the same map).
2. **Compose from the kit**: `<KPage type="…">` with `KHead`, then the parts the type needs. Copy the
   reference page of that type. Write no page stylesheet; if the page needs a part the kit lacks, stop
   and add the part to the kit (that is design work for the model that keeps the standard).
3. **Write the claims table**: every factual statement on the page with its source, in
   `reviews/claims-tables/` (see "The claims table").
4. **Run the checks**: `npm run build`, then
   `node scripts/check-standard.mjs --phrases --browser "<folder with playwright-core>" --only /your/path/`.
   Fix until it prints "All checks pass". A missing part, a page without the side panel its section's
   pages carry, the same words in three places, and a claims-table row that is not on the page all
   fail here, before anyone reviews.
5. **One full review**: someone other than the builder confirms the checks pass, checks the claims
   table and the page against each other, judges U1, U2, U4, D4 and Q1, and reports every finding in
   one pass, each marked blocking or low. Before publishing, `npm run check:changes` lists the
   sentences that changed, and the reviewer files one record for them (`reviews/README.md`).
6. **At most one delta review**, and only when the full review had a blocking finding (see "How a
   review runs").

## The claims table

A reviewer does not hunt a page for statements that say more than is true. The builder lists them,
and the reviewer checks the list and the page against each other.

`reviews/claims-tables/<name>.json` holds, for one template:

```json
{
  "template": "health-centers/index",
  "covers": ["/health-centers/"],
  "pages": ["/health-centers/"],
  "claims": [
    { "id": "C1", "page": "/health-centers/", "text": "the statement, as the page words it",
      "source": "the file, column or document it comes from", "check": "how to verify it in a minute" }
  ]
}
```

- `covers` is the built pages the table speaks for: a path, or a path ending in `*` for everything
  under it. Every kit page must be covered by exactly one table.
  A page off the kit may have a table too, and its rows are then checked against it in the same way.
- `pages` is the pages its rows are checked against: every page of a small template, or the sample
  pages of a template that builds many.
- A row is one factual statement: a figure, a count, a date, a name, what something does, what a
  rule is. A row for a table or a chart quotes its title or key and says how its cells are checked.
  Purpose and opinion get a row too, with the source "ClinX's statement" and no figure.
- `text` is quoted from the page. The check compares it with digits blanked, so a data refresh that
  changes a figure does not break it. Quote up to a date, not through it, where the date refreshes.
- `"live": true` marks a row whose words are made from the bills, notices or calendar tables, which
  are refreshed every day. When those words move, the check prints the row, and any finding on that
  page with no row, and does not fail. `npm run check:changes` still stops a change of wording that
  comes from code until it is reviewed.
- The check fails when any other row's words are not on its page, when a finding on a page has no row, and
  when a kit page has no table. A statement on the page with no row is the reviewer's to find, and
  it is blocking when it is a factual claim.

## How a review runs

Review rule, 2 December 2026, after the home page took five review rounds: structure and
repetition are for scripts, accuracy is checked against a table, and a review is one pass.

1. **One full review.** The reviewer reports every finding in a single pass. Each is marked
   `blocking` or `low`.
2. **Only four things block**: a false or unsupported claim; a broken layout (overlap, cut-off or
   unreadable content, sideways scroll, a part out of its place); an accessibility fault (contrast,
   keyboard, a missing name or caption, content lost with scripts off); a required part that is
   missing or does not work. Everything else is `low`: wording taste, a sentence that could be
   shorter, a preference between two sound layouts. A rubric item is FAIL only when it has a
   blocking finding, and the verdict is FAIL only when an item is. Lows are listed and do not block.
3. **The fixer shows `git diff` for every fix** before asking for a re-review, in the brief the
   reviewer gets. A fix that is not in the diff was not made.
4. **A re-review is a delta review.** It confirms each earlier blocking finding is fixed and reviews
   only the lines the diff changed. A new finding on unchanged text is `low`, unless it is a false
   claim. Items untouched by the diff keep their result from the full review.
5. **The cap is one full review and at most one delta review.** After that the editor decides from the
   records; no third review is run.

Accuracy stays blocking throughout. The rubric's item names (U1 to Q4) do not change.

## Page types

Each type fixes where the parts sit. `KPage` stops the build when a required part is missing. The
side panel is required on every type but a hub; a page outside every section says `alone`, and the
check then fails if other pages of its section carry the panel.

| Type | For | Required | Usual parts |
|---|---|---|---|
| hub | The home page, a section's front page | head | KChoice, findings, KSplit with KLinks, the state map |
| report | One state, one filer, one measure | head, the evidence (KEvidence, KFindings, or a lead in KHead), side panel | KSteps, then the details: tables, downloads |
| record | One bill, law, notice, date, grant, year | head, side panel | KEvidence, KSteps, then the details: KFacts, a picker of siblings, sections |
| directory | A long list to search | head, side panel | KBar with KFilter, KLinks or KTable, the state map |
| story | An article, a method, a policy, a message | head, side panel | lead figure, `k-prose` |
| tool | A form, a checker, a look-up, a working tool | head, side panel (none on a working tool) | KBar, the tool, one section of plain words; on a working tool KPromises, KTool, then KSplit |

Every page opens the same way: its answer in a sentence or two, one picture of the evidence, then what to do
next. Methods, tables and sources come after, under "The details", each in a row that opens; the
switch "Show all sources" opens them all and keeps that choice in the reader's browser. What changes a
figure's meaning is always in view, beside the answer or under the picture. The rows are in the page with scripts
off, and an address that names a part inside one opens it.

The opening stands on the blue band, from the site header down to the end of the picture, and the page is light
below it. The band runs to both edges of the window and hands its own colours to the parts inside it (`kit.css`,
"The blue top"), so a part needs no rule of its own there. A page with no picture carries its title and answer on the
band. On paper there is no band.

A page outside every section (the home page, a page that is not listed) passes `alone` and needs no side panel.

A working tool is a page where a person puts something in (a file, pasted text, choices), sees it
worked on in the page, and takes something away. Its page says `wide` on `KPage`: the working surface
(`KTool`) comes first and takes the whole width of the page, the head is short, and what explains the
tool sits after it, in `KSplit` sections of ruled rows. A wide page carries no side panel; the trail in
its head is the way back, and the check on side panels leaves it out.

Corrections go in the log, never on the page. When a page is corrected, the page carries only the
corrected text. The log, `src/data/corrections/log.json`, takes an entry when a source revises a figure
the site shows, when someone sends a correction that proves right, or when a figure we had already sent
or posted elsewhere changes. What our own checks and reviews find is otherwise fixed on the page with no
entry. `/corrections/` draws the log by section and page: the date, what the page said, what it says now,
and the source to check it against. No page carries a correction note, a "Corrections" section or a link
to its own entries.

## The kit

Parts are in `src/components/kit/`, styles in `src/styles/kit.css`, types and helpers in `src/lib/kit.ts`.

A rule goes in the narrowest sheet that serves it. The kit's sheets hold what every page with that part
needs: `kit.css` the parts of every page, `kit-choice.css` the choice cards, `kit-tool.css` the working
tool. A rule for one page goes in a sheet only that page imports, named for what it styles:
`file-check.css` holds the list File Check draws of what it found, `schedule-designer.css` the week
Schedule Designer draws. Such a sheet is held to the same tokens as the kit's, and holds nothing a
second tool needs. A change to a sheet many pages load changes the look of each of those pages, though
most of them need nothing new.

| Part | Holds |
|---|---|
| `KPage` | The frame: head, evidence, findings, controls, what comes next (`next`), the sections, downloads, what follows them (`after`), the rest of the section. On a report or a record the sections are rows that open, under "The details"; `fold` says otherwise for one page |
| `KHead` | The way back, the title, and the page's answer in one or two plain sentences beside it. `caveat` holds what changes the answer's meaning where no picture carries it. Date and source stand under the answer, or at the head of the details. It may hold the page's findings as a `lead`: one figure large, two to four beside it, each with its sentence and source. A page with a lead has no `KFindings` |
| `KEvidence` | The picture the answer rests on, straight under the head: a grid of answers, blocks, the state map, a trend, ranked bars. Its `note` is the caveat that changes what the picture means, and it is never in a row that opens |
| `KGrid` | A question asked of three to ten parties: Yes, No or a dash for each, as a table with a key |
| `KBlocks` | Two to four blocks whose width and height are two figures of the data, with a line at one unit |
| `KSteps` | What to do next, or where to look further: two to four items side by side, each with a short title, a sentence and, where it leads somewhere, one action |
| `KFindings` | Two to five figures, each linked to its source; "Calculated by ClinX" where ClinX did the sum |
| `KSection` | A heading that says what the section shows, and its point in a sentence. In a page's details it is a row that opens (the browser's own `<details>`), with a few words at its right (`meta`); `open` keeps it out of the rows |
| `KFigure`, `KTrend`, `KBars` | The lead chart in its frame, drawn on the server, with a note and source line. Its heading is a level 3; where it stands straight under the page's title it takes `level={2}` |
| `KTable` | Short headings, the agency's full titles in a key, one width for value columns, right-aligned tabular figures, a source line (a run of tables from one source may share one, under the last of them: `sourceAt` is its id); where its own box is too narrow for its columns beside a name of 7rem (on a phone, at 200% zoom, beside a side panel), a table of more than two value columns becomes a list of lines. A column may draw a bar beside each figure (`bar`: the cell's share of the column's largest value, or of 100), on the server. A column may be sortable (`sort`): the server draws one order, the table says which (`sorted`, checked against the rows at build time, shown as `aria-sort` and a mark on the heading), and the script turns the headings into buttons; on a phone, where a wide table has no heading row, one select sorts it. The name and the columns of words share the width equally unless a column says the room it needs (`room`): `sentence` for the column that carries the row's content in a sentence, which takes the room the others leave while the name is as wide as a name with a tag and the other columns of words are short; `short` for a name, a date or a few words. Where the table becomes lines, room changes nothing. A cell may hold a link and a tag. Where a name and a figure open different things, a line above the table says what each opens (`opens`), and a linked figure may carry its full name for a screen reader, page included (`label`); on a phone a linked figure is a 44 px target. A cell that only repeats another of its row may be left out of the lines (`columnsOnly`), and the row is then one line |
| `KSideNav`, `KParts` | The rest of the section, at the end of the page: the sibling pages in columns and the section's front page. A group of links into the page itself is not drawn. On a page of four or more sections that are not rows, `KPage` draws `KParts` under the head on a narrow window: the parts of the page, in a bar that stays at the top |
| `KBar`, `KPicker`, `KFilter` | The controls: one family, one height. A picker is links to pages. The filter is a search box, up to two selects or one group of radio buttons (two to four choices beside "All"), a Clear button and a live count ("Showing 42 of 310 files"); it narrows a `KLinks` list or the rows of a `KTable` by their text and their `facets` (a row may be filed under two choices of one select, a line and its group), and by the words a grouped row stands for and does not show (`search` on a `KTable`), and is drawn only when its script runs |
| `KNoted` | Any block with a note one fixed gap below it |
| `KDownloads` | Named, dated files, and one sentence that the files keep figures as filed. A file may carry its `sha256`, shown as one fixed-width line under it; a long list is split into `groups`, each with a heading and a note. A file's row and a group's heading may carry an address (`id`) for links from other pages, each used once on the page; a row reached by its address is marked with an edge. A group's heading may link to the page of this site that tells more of its files (`href`) |
| `KLinks`, `KSplit`, `KFacts` | Ruled rows of links; words beside what they point at; the facts of one record. A row of `KLinks` whose line is a source's own words, or the names of files, says so (`quoted`), and the check for repeated words leaves that line out. A row may carry an address of its own (`id`) |
| `KChoice` | Two to four main choices. Each card is one link, led by a sample drawn from the destination’s data, with its name, one sentence and a named action. The first card leads the group. The link’s name is its action, which names the card’s subject; its sentence and the sample’s text (its caption and drawing’s text equivalent) are the link’s description. |
| `KActions` | One to three links drawn as buttons, the first the main one. One height; on a phone each takes the row |
| `KTag`, `KTagKey` | A small label on a thing ("Draft", "Estimated", "Firm", a bill's status) in one of four tones, and the one line that says what each tag on the page means. A row of `KLinks` and a value of `KFacts` take a `tag` |
| `KCode` | An address, a command or a snippet to copy: fixed-width, wraps inside its frame, labelled. The Copy button is drawn only when its script runs. A word or two of code in a sentence or a cell is `<code>` (a table cell says `mono`) |
| `KMore`, `KMoreList` | Detail a reader opens, in the row style. The browser's own `<details>`: the content is in the page with scripts off, and with its script every one opens for printing |
| `KForm`, `KField`, `KTrap` | A form that posts to a path on this site: fields on a two-column grid (one column on a phone), each with its label above and its hint below, one Send button, and a line beside it that says where what is typed goes. It is an ordinary form and works with scripts off. A field is required unless it says "optional" in its label; a field the browser finds wrong after the reader has used it gets a warning edge and, once its script runs, a line under it that says what to do; with scripts off the browser's own message says what is wrong. A long text may show how much of its limit is used, once its script runs. `KTrap` is the box people never see, for a server that drops what automated senders put in it. The page says `postsForm` on `KPage`. Hidden fields that a page's own script fills in go in the `hidden` slot. `sample` draws the fields as a group that is not a form and sends nothing, for a reference page |
| `KEvents` | A dated list under a heading (a month): a day on the left, what happened on the right, in the order given. A row holds the kind of event, up to two links (the place, the bill or the notice), a title, the official words, short details and a link to the official page, which a table cell cannot. The official words are a quotation (`<blockquote>`); a line in ClinX's own words (`ours`) is a paragraph. The title is the source's own title, word for word, and is marked as quoted (`data-k-quoted`), so the check for repeated words leaves it out as it does a quotation: two bills may carry one title. A second event on the same day sits under the first; the day is drawn once and read out for each. `datedEvents` in `src/lib/kit-calendar.ts` turns calendar events into its rows |
| `KEntries` | A list of documents (rules, notices, filings), ruled as one list, in the order given. An entry holds the document's own number as its heading, up to three tags, the official title, one sentence in ClinX's words, one to six facts on four columns of one width (two on a phone), the other days the document sets, a passage a reader can open (the browser's own `<details>`, a quotation), and one to three links, the official page first. The title is the source's own, word for word, and is marked as quoted (`data-k-quoted`), so the check for repeated words leaves it out: two documents may share most of a title. That check reads the whole list as one place, because its entries are records: an agency named on many of them, or two related documents described in like words, is not the page saying a thing again, and words the list shares with the rest of the page still count. A page whose entries carry more than one tag says what each means (`KTagKey`). A `KFilter` narrows the entries by the list's id. `noticeEntries` in `src/lib/kit-notices.ts` turns Federal Register documents into its entries, and `noticeTagKey` gives their legend |
| `KDiffs` | Pairs of figures that differ: what was compared, both figures as printed and the gap side by side, a note, whether the source itself says they agree, and the rule that found the pair. With nothing to list, one sentence says so |
| `KReasons` | Cases a link can name. All are shown until the address names one (`#id`); then that one is shown alone and marked, with a link back to all. Styles only: with scripts off it works the same |
| `KStory` | A scroll story: one figure and three to nine steps, an ordered list of plain sentences. With its script the figure stays in view while the steps pass, the step in play is marked, and the part of the figure that carries the step's value (`data-k-at`; `KTrend` with `marks`) is lit. With scripts off it is the figure and then the list |
| `KLapse` | A time-lapse control for one block: a slider over named frames (years, months), a Play button and the frame in play in words. It marks the block's parts the way `KStory` does. Drawn only when its script runs; with scripts off the block shows the frame the server drew, and every frame's values stay in a table or a file on the page. A reader who asked for less motion gets the slider without Play |
| `KMap` | The state map: a grid of tiles for the states and the District of Columbia (a row of territories when a section asks), a key of one to three entries that says what each way of drawing a tile means, and one line under it. The line opens with a sentence about the whole map; while the pointer or the keyboard is on a tile it gives that state's name and a sentence, with no script. A touch screen keeps the opening sentence. The tiles stand still. On a phone the map runs the full width of the screen. The lines for the states repeat each tile's label, so a screen reader skips them and the repeat check does not count them |
| `KCallout` | One figure met part way down a page, set large, with the sentence it supports and its source. No box |
| `KMultiples` | Small multiples: the same small line chart for each of many things on one grid, drawn on the server. Each has its name, a short fact, an optional marked point, its largest value, the two ends of its scale in words and one line under it. The part says whether the charts share a scale and what the mark means |
| `KPager` | At the end of a record: the record before and the record after, each named, and a link to the list they belong to. At the first or last record that side stays empty |
| `KDoc` | An outside document in its own words: a section of a markdown file ClinX publishes unchanged. Paragraphs, sub-headings and lists are running text; each markdown table is a `KTable` whose title is spoken, not shown (`quiet`), because the document's own line leads into it, and whose source line names the document. The part carries the file's path (`data-k-doc`), and the page says once, above the first of them, whose document it is |
| `KQuote` | A quotation from an outside document: its words exactly as it printed them, one paragraph for each of the document's, set behind a rule with no quotation marks of the page's own and no box; a line the document sets as a title is set strong. Under the words, one gap below, the source line: the document's name as a link to it (a PDF or a page), where in it the words stand when the page says so (a page number, a section), and the document's date. The part carries the document's address (`data-k-quote`). The words are a `<blockquote>`, and the source line is the page's own text |
| `KAnswers` | Questions, each with what a state's documents answer: the answer, the document and its date, and the document's words with their pages in a row that opens; or that they do not say, and where to look. The check for repeated words reads the whole list as one place, as it reads `KEntries`: its answers are records |
| `KSearch` | The site search box in a page (`/search/`): a label, one box with Clear, the line that says the search stays in the browser, and the results under it, grouped. Drawn only when its script runs; with scripts off the page's lists of links are the search. Nothing is sent: the box is matched in the browser against an index built with the site. Any link to `/search/` marked `data-search-open` opens the same search in a dialog on pages that carry its script |
| `KTool`, `KToolStep` | The working surface of a tool: one frame, hidden until the tool's script shows it, with a line in its place for a reader whose scripts are off (`off`). Along the top a rail holds the steps (two to five; a number in a square, the name beside it, a check mark once a step is done; on a phone the numbers alone, with one line that names the step in play) and the lines the page keeps true while it works, each with a square mark ("No connection can be opened from this page"). Under the rail the body shows one `KToolStep` at a time: its name as a heading that takes the focus when the step opens, one sentence, and the work. At the foot a bar stays in view with the way back, where things stand and the next step. On the first step it rests at the end of the step until there is something to go on with, so it covers no control. A tool with one step leaves the steps out. What a tool's script draws inside the surface it makes from the parts in `kit-tool.css`, so every tool shows its states the same way: the file it was given as a ruled row (`k-tool-file`), counts as figures in columns ruled apart (`k-tool-stats`), a verdict with an edge in the colour of its kind (`k-tool-verdict`, `is-warn`), a problem (`k-tool-problem`, an alert), work under way (`k-tool-working`), sheets beside one sheet's work (`k-tool-chooser`), two or three things to take away as cards (`k-tool-actions`), detail to open (`k-tool-fold`), and a short ruled list of limits (`k-tool-limits`) or numbered points (`k-tool-points`). A state is a class the script sets: `is-current` and `is-done` on a step, `is-counting` and `is-warn` on a line of the rail, `is-problem` on the tally. Three older names stay, because tests and the scripts that make the saved copies find parts by them: `cc-off` on the scripts-off line, `cc-wire` on a line of the rail, `cc-read` on the link to what was written about the tool |
| `KDrop` | Where a file goes into a tool: a place to drop it, the browser's own file chooser laid over its label (so the keyboard reaches it and a screen reader names it), a button for the sample, and one line of help. `is-over` while a file is held over it, `is-busy` while one is read. On a phone the buttons take the row and the line about dropping is left out |
| `KPromises` | Two to four short promises under a tool's head, each a few words with a check mark: "Runs in your browser", "Opens no connection" |
| `KImage`, `KPerson` | A picture in a fixed shape (square, portrait, wide) with required alt text, its stored size and `srcset`; a logo is shown `whole`, at one small size (`size="mark"`) and, when it is drawn in light colours, on a ground that is dark in both themes (`ground="dark"`); a person as one ruled block: portrait, role and name, one to four facts, one to three actions |

Rules of the kit:

- A working tool feels like an application: the surface is on the first screen at 1366 by 768 with its
  first control in reach, nothing in it is a box inside a box, and its empty, working, done and error
  states are each drawn by a part. Inside the surface, cards are for a choice among two to four things
  (ways to begin, things to take away); what a tool found is ruled rows. A picture in a tile is used for
  a state (a verdict, nothing found), never as a row of ornaments over cards.
- With scripts off a working tool shows one line that says so, and the sections after it. What its
  script draws from what a person puts in is not content of the page: the check that compares a page
  with scripts on and off (D2) leaves the surface out, as it does a search box's results.
- Use cards for two to four main choices and ruled rows for lists, even short ones. Each
  `KChoice` sample is a server-rendered component with a text equivalent and no links or controls.
  Show at most one dated figure with its source per card. Give the samples different shapes and
  align the names, sentences and actions across a row. Pointer hover and keyboard focus pick out
  the relevant part of the sample within 150 ms, instantly with reduced motion.
- Spacing, radii and colours are tokens only (`src/styles/tokens.css`). Blocks have no margins; the
  parent sets the gap. Five gaps exist: section `--s7`, block `--s6`, part `--s4`, note `--s3`, line `--s2`.
- No `style=` on a tag (the site's content policy refuses it) and no page stylesheet on a kit page.
- A dollar figure is shown as its source filed it: a whole-dollar or rounded figure stays as filed, and
  a figure filed with more than two decimals is rounded to two. No figure on a page has a longer decimal
  tail. `usd()` from `src/lib/kit.ts` is the helper for the figures ClinX computes.
- A tag's words carry its meaning. The tone (plain, accent, ok, warn) adds a square mark and an edge,
  never the meaning alone. A page that uses more than one tag says what each means in a `KTagKey`.
- A picture has alt text that says what it shows; a button row has one main button at most; a
  disclosure never holds the only copy of a headline finding.
- An outside document shown in its own words is drawn by `KDoc`, which marks it with the path of its
  file (`data-k-doc="src/data/…/NAME.md"`). Inside that part, and nowhere else, two rules are left aside,
  because the words are the document's: a dollar figure stands as the document printed it, and the
  document's repeated phrases and sentences are not counted. In return a guard in the check compares
  the text `KDoc` writes with the file and fails on drift it can see: a paragraph, heading or list
  item that is not one of the file's, a table row that is not one whole row of the file, or pieces
  out of the file's order; a tag outside the few the part is made of (a picture, a form control, a
  script) or an attribute outside a short list; a tag left unclosed; a part that names no such file.
  One tag inside a part is set aside: the build puts the table's own script where a page first draws
  a table, and on a page whose first table is a document's that is inside the part. It is set aside
  only in that exact form, the build's file for `KTable` with nothing between its tags; any other
  script fails. The guard is not a proof, and no page says it is. It does not compare case,
  punctuation or symbols; it skips empty cells; it lets a part leave pieces out and does not hold a
  table of the part to one table of the file; it reads the markup and not the drawn page; it leaves
  out every caption and every paragraph marked as a source line; it finds the part's end by counting
  `div` tags, those inside a comment included, and takes `data-k-doc` written inside another
  attribute's value for a part; it compares loose text after the elements beside it and does not
  refuse a paragraph inside another; and among the attributes it allows, it does not read the words
  of a `data-k-` attribute, and holds a cell's phone label to any piece of the file, not to its own
  column's heading. What a page may say of the part is that it is drawn from the file when the site
  is built.
- A quotation from an outside document is drawn by `KQuote`, which marks it with the document's
  address (`data-k-quote="…"`). Inside its quoted words, and nowhere else, the rule on decimals
  (D1) and the rules on repeated sentences and phrases are left aside, because the words stand as the
  document printed them: a figure it prints as "$9,764.985" is shown as "$9,764.985". The quoted words are the
  `<blockquote>` that opens the part. The source line under them is the page's own text and stays
  checked, as does anything else in the part and everything outside it. The check reads the mark
  narrowly: `data-k-quote` must be an attribute of the part's own `div`, so the same letters inside
  another attribute's value (a class, a title) or in a longer name are not the mark; the `div` and
  the `<blockquote>` must each close, counting the ones nested inside them, and a part left open has
  nothing left aside; a second `<blockquote>` in a part is checked. Nothing compares the quoted words
  with the document, because the check cannot read it: the builder copies them from the document and
  the reviewer reads them against it. The check finds the ends by counting tags, those inside a
  comment included.
- A part of the site not yet on the kit may sit in a kit page inside `<div data-k-legacy="name">`. The
  browser checks skip inside it and print it as owed. Today that is the older state map (`StateMap`) on
  pages not yet moved to `KMap`.

## Rubric item by item

"Kit" means the part does it and the build fails without it. "Check" means `scripts/check-standard.mjs`
fails. "Eye" means the reviewer judges it. The check also holds every built page, on the kit or not, to what a
screen reader and a voice command go by (`scripts/standard/access-rules.mjs`): an id is used once, two regions
never share a name, a control's name holds the words it shows, one link in a list is the current page, and no
heading level is skipped.

| Item | What holds it | How a builder proves it |
|---|---|---|
| U1 answer first | Kit: `KHead` requires `answer`. Check: the head gives it, and a picture of the evidence is never in a row that opens. **Eye**: is it the page's answer, in plain words | Build passes; the review reads the first screen |
| U2 work the data | Kit: `KPicker`, `KFilter`, `KTrend`, `KBars`; the type's reference page shows which a data page carries. **Eye**: does the page carry the ones its data needs; no part or check makes it | The page has a picker or filter, a ranked or side-by-side view, and a trend where there is more than one year |
| U3 source one step away | Kit: findings, figures, tables and downloads each require a source or a date. Check: every finding has a link, every table a source line of its own or the one its run shares, which is on the page | Check passes |
| U4 findings lead | Kit: a report cannot build without its findings, as `KFindings` (two to five) or as the head's `lead` (three to five), never both. **Eye**: are they the findings that matter, and does one recompute | Build passes; the review recomputes one |
| U5 no dump | Kit: `KSection`, `KTable` and `KFigure` require a title and take a `point` | Every section and table has its point filled in |
| S1 one spacing scale | Kit: gaps come from the five gap tokens. Check: tokens only in kit styles; computed paddings, gaps and vertical margins are steps of the scale | Check passes |
| S2 notes sit evenly | Kit: every note is drawn by a part, one `--k-gap-note` below its block. Check: all note gaps on the page are equal | Check passes |
| S3 one page form | Kit: `KPage` places every part; cards are for two to four main choices, lists are ruled rows; `KSplit` columns start at the top | The page uses no layout of its own |
| T1 no sideways scroll | Check: `scrollWidth` is no wider than the window at 375 and 1366 px, and no block scrolls on its own | Check passes |
| T2 designed tables | Kit: `KTable` | Every table is a `KTable` (the check fails on a bare `<table>`) |
| D1 dollar figures as filed | Kit: `usd()` for the figures ClinX computes; a filed figure is shown as filed. Check: no dollar figure with more than two decimals ("$9,764.98509282327"), unless it stands inside an outside document (`KDoc`) or the quoted words of a quotation (`KQuote`) as that document printed it. The source line of a quotation is checked | Check passes |
| D2 works with scripts off | Kit: charts are drawn on the server, pickers are links, the filter appears only with its script, a working tool shows a line in its place. Check: every figure is there with scripts off; what a tool's surface (`KTool`) draws is left out | Check passes |
| D3 shallow navigation | Kit: every page but a hub cannot build without `KSideNav`, unless it stands `alone` or is a working tool's (`wide`). Check: when one page of a section has the side panel, every page of it that is not a hub or wide has it | Build and check pass |
| D4 the state map | Kit: `KMap`, the site's one map, on the kit's tokens. A page not yet moved keeps the older `StateMap` inside `data-k-legacy`, where the checks skip it and list it as owed. **Eye**: does a page that asks for a state lead with it | A page that asks for a state leads with it |
| Q1 visual quality | **Eye**. The kit sets the floor; the reviewer compares with the reference pages | The review |
| Q2 sober shapes | Check: corner radii are 4, 6, 8 or 10 px; every control is 44 px high | Check passes |
| Q3 light and dark | Kit: token colours only. Check: contrast at least 4.5:1 (3:1 large text) in light and in dark. Every page opens in light; dark is the reader's choice (`public/theme.js`, `src/scripts/theme.ts`) | Check passes |
| Q4 few plain words | Check (repetition): no sentence said twice, and no run of five words in three or more places. The words of an outside document (`KDoc`) are not counted; a guard compares them with their file. The quoted words of a quotation (`KQuote`) are not counted either; its source line is. Check (table): every claims-table row is on the page, and every finding has a row. **Reviewer** (accuracy): each row is true and its source says so, and no factual statement on the page lacks a row | Check passes; the review checks the table and the page against each other |

## Which type each template is

| Template | Type |
|---|---|
| `340b/index` | hub |
| `for-clinics/care-interrupted/index` | tool |
| `for-clinics/equipment-stuck/index` | tool |
| `for-clinics/index` | hub |
| `for-clinics/no-doctor-in-time/index` | tool |
| `for-clinics/plan-rules/index` | tool |
| `patients/care-interrupted/index` | tool |
| `patients/equipment-stuck/index` | tool |
| `patients/index` | hub |
| `patients/no-doctor-in-time/index` | tool |
| `patients/plan-rules/index` | tool |
| `patients/what-happened/index` | hub |
| `patients/what-happened/[what]/index` | tool |
| `patients/what-happened/cant-get-there/index` | tool |
| `patients/what-happened/state-rules/[st]/index` | record |
| `your-role/index` | hub |
| `your-role/[role]/index` | hub |
| `your-role/[role]/[st]/index` | record |
| `your-role/questions/[q]/index` | report |
| `your-role/states/[st]/index` | record |
| `404` | story |
| `about/index` | story |
| `ai/index` | hub |
| `ai/labels/[tool]/index` | record |
| `ai/note-taking/texas/index` | record |
| `ai/policy/index` | record |
| `ai/who-pays/index` | record |
| `bills/119-hr-2290/index` | report |
| `bills/[slug]/index` | record |
| `bills/congress-119/index` | report |
| `bills/family/index` | story |
| `bills/index` | directory |
| `calendar/[slug]/index` | record |
| `calendar/index` | directory |
| `contact/index` | tool |
| `copilot/index` | story |
| `copilot/it/index` | story |
| `contact/problem/index` | story |
| `contact/sent/index` | story |
| `corrections/index` | story |
| `data/assistants/index` | story |
| `data/dictionary/index` | story |
| `data/index` | hub |
| `for-clinics/insurer-says-no/index` | tool |
| `health-centers/federal-grants/[st]/index` | directory |
| `health-centers/federal-grants/index` | report |
| `health-centers/care/centers/index` | directory |
| `health-centers/care/index` | report |
| `health-centers/cost-per-visit/[st]/index` | directory |
| `health-centers/cost-per-visit/index` | report |
| `health-centers/insurance/[st]/index` | directory |
| `health-centers/insurance/index` | report |
| `health-centers/payers/[st]/index` | directory |
| `health-centers/payers/index` | report |
| `health-centers/patients/index` | report |
| `health-centers/opioid-use-disorder/index` | report |
| `health-centers/peers/[key]/index` | record |
| `health-centers/peers/index` | tool |
| `health-centers/record-systems/centers/index` | directory |
| `health-centers/record-systems/index` | report |
| `health-centers/report-changes/index` | report |
| `health-centers/sites/centers/index` | directory |
| `health-centers/sites/index` | report |
| `health-centers/funding/[id]/index` | record |
| `health-centers/funding/index` | directory |
| `health-centers/index` | hub |
| `health-centers/medicaid/[st]/index` | report |
| `health-centers/medicaid/index` | report |
| `health-centers/medicare-medicaid/index` | report |
| `health-centers/records/[key]/[year]/index` | report |
| `health-centers/records/[key]/index` | report |
| `health-centers/records/index` | directory |
| `health-centers/shortage-areas/[st]/index` | report |
| `health-centers/shortage-areas/changes/index` | report |
| `health-centers/shortage-areas/index` | hub |
| `health-centers/work-rule/[st]/index` | report |
| `health-centers/work-rule/index` | report |
| `health-centers/zip-codes/index` | tool |
| `index` | hub |
| `laws/[slug]/index` | record |
| `laws/delivery-and-payment/index` | report |
| `laws/index` | directory |
| `laws/when-broken/index` | directory |
| `methods/index` | story |
| `notices/index` | directory |
| `health-centers/picture/[key]` | tool |
| `health-centers/picture/index` | tool |
| `patients/insurer-says-no/index` | tool |
| `preview/standard/[...type]` | hub |
| `privacy/index` | story |
| `products/index` | hub |
| `rebate-pilot/index` | story |
| `registry/index` | directory |
| `reporters/index` | story |
| `registry/reach/index` | report |
| `scorecard/[state]/[slug]` | report |
| `scorecard/[state]/[slug]/drugs` | report |
| `scorecard/[state]/[year]` | report |
| `scorecard/[state]/drugs` | report |
| `scorecard/[state]/index` | report |
| `scorecard/in/index` | report |
| `scorecard/index` | hub |
| `scorecard/laws-compared/index` | report |
| `scorecard/mn/two-years/index` | report |
| `scorecard/oh/[slug]` | report |
| `scorecard/oh/accounting/index` | report |
| `scorecard/oh/health-centers/index` | report |
| `scorecard/oh/money/index` | report |
| `scorecard/oh/index` | report |
| `scorecard/reporting-laws/index` | report |
| `search/index` | directory |
| `sponsors/index` | story |
| `terms/index` | story |
| `tools/cleaner-copy/index` | tool |
| `tools/fax-desk/index` | tool |
| `tools/rebate-cash/index` | tool |
| `tools/file-check/index` | tool |
| `tools/index` | hub |
| `tools/pharmacy-payments/index` | tool |
| `tools/sliding-fee/index` | tool |
| `tools/record-reader/index` | tool |
| `tools/schedule-designer/index` | tool |
| `writing/check-a-page/index` | story |
| `writing/cleaner-copy/index` | story |
| `writing/index` | hub |
| `writing/inside-a-workbook/index` | story |
| `writing/no-phi/demo` | tool |
| `writing/no-phi/index` | story |
| `writing/saved-as-a-workbook/index` | story |
| `writing/what-are-we-renting/index` | story |
| `writing/whose-pharmacies/index` | story |

## Keeping the standard

- A new part or a change to a part is design work: it is reviewed on the reference template
  (`preview/standard/[...type]`), which shows every part, with before-and-after pictures of the six
  sample pages (`reviews/tools/shoot.mjs`).
- Owed, outside this standard for now: `src/styles/state-map.css` and the shared `.btn`, `.seg` and
  chip styles in `src/styles/layout.css` still carry spacing that is not on the scale. The kit sets
  them right inside a kit page; moving the fix into the shared files is one review of the pictures.
  The segmented controls and switches a tool draws after its first screen are those shared styles.
