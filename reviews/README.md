# Reviews

Before the site is published, one check asks one question: did the words or numbers a reader sees change,
compared with the site as last published? It is `npm run check:changes` (`scripts/check-text-changes.mjs`).

## How it works

1. The tag `published` marks the commit last published; only a publish that succeeded moves it, and a publish
   stops if main or the tag moved after it built. `scripts/deploy/build-published.sh` builds that commit.
2. The check reads both built sites, page by page: headings, sentences, table rows, link text, the text given
   for pictures, charts and controls, page titles and descriptions, and the words of the structured data.
   For downloads it reads the column names only, not the rows.
3. No change: it passes. A change: it lists every changed sentence, old and new, grouped; a change in the
   shared header, menu or footer is listed once. Only where nothing but numbers and dates differ does it show
   three examples. The full list, with the pages of each pair, goes to a file whose path it prints. A pattern with
   more than 40 versions, such as a row of figures on thousands of pages, lists 40 and counts the rest. A changed name is always listed.
4. Publishing is blocked until a record in `records/` names that exact set of changes by its hash. The hash
   covers every change on every page, listed or only counted. If the
   wording changes after the check, the hash changes and the record no longer matches.
5. Data only: when the code is the commit last published and only data files differ (the daily bills refresh,
   the monthly registry refresh), the changes pass and are listed in the run's log. A changed finding still
   stops the run (`npm run check:dist`), unless its row in `claims-tables/` says `"live": true`: those words are
   counted from the daily tables, so a new day may change them, and the run's log lists them.
6. A row in `claims-tables/` whose check starts `OWED ` always blocks. It fails closed (no published
   build, an unreadable page, a page with no words). It does not see words drawn by scripts, words inside
   pictures, calendar event text or download rows.

## The record

One small JSON file per release, in `records/`, merged with the change itself (every push to `main`
publishes). The check prints a skeleton to copy; [RUBRIC.md](RUBRIC.md) says what to look for. A bills
refresh that stops on a claims row writes its own record into the proposal it opens.

```json
{
  "changes": "sha256:…",
  "author": "author-1",
  "checkedBy": "reviewer-2",
  "date": "2026-12-16",
  "checks": {
    "3fa9c2d1": "bills.csv of 16 December 2026: 67 rows with year 2026",
    "8b07e4aa": "wording only"
  }
}
```

- `author` and `checkedBy` are neutral labels, and they must differ: nobody checks their own change.
- `checks` has a note for every group id. A group that holds a number, date, name or claim needs a note that
  names its source, a file path or an address. Plain navigation words may say `wording only`.
- `pages` is optional, for a new layout of pages that one template makes from a data file. One note may cover the
  rows and labels under an address, such as `"health-centers/records/": "…"`, when 1,000 or more changed patterns
  lie there. It names the template that was read and what showed that the figures are the same:
  `node reviews/tools/same-figures.mjs` finds each old row's name and figures on the new page, and prints the
  rows it cannot find. A changed sentence is never covered: it needs its own note in `checks`.

Merge one pull request at a time: a publish stops if main or the tag moved while it built. Run a stopped
or cancelled publish again (Actions, Re-run). If a refresh published and its record step failed, its data is
live but not on main: run that refresh again before merging anything else, or the next publish undoes it.

## Looks

A change to stylesheets, components or layouts never blocks. The check prints a reminder to look at
before-and-after pictures of six sample pages:

    scripts/deploy/build-published.sh ../published
    node reviews/tools/shoot.mjs --before ../published/dist --after dist --out ../shots

Also here:
`claims-tables/`: each page's factual statements and their sources, checked against the built pages by
`npm run check:dist` (STANDARD.md). `SWEEP.md` and `_sweep-at-start.json`: the first review of every page,
1 December 2026, which /preview/standard/ cites.
