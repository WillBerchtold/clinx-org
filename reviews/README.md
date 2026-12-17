# Reviews

Before the site is published, one check asks one question: did the words or numbers a reader sees change,
compared with the site as last published? It is `npm run check:changes` (`scripts/check-text-changes.mjs`).

## How it works

1. The commit last published is the one the tag `published` points to. Every job that publishes moves the tag
   after it publishes. `scripts/deploy/build-published.sh` builds that commit beside the new one, on the same day.
2. The check reads both built sites, page by page: headings, sentences, table rows, link text, the text given
   for pictures, charts and controls, page titles and descriptions, and the words of the structured data.
   For downloads it reads the column names only, not the rows.
3. No change: it passes, with nothing to file. A change: it lists the changed sentences, old and new,
   grouped. A change in the shared header, menu or footer is listed once. The same sentence changed on many
   pages is listed once, with examples of its varying numbers, names and dates. Each group has a short id.
4. Publishing is blocked until a record in `records/` names that exact set of changes by its hash. If the
   wording changes after the check, the hash changes and the record no longer matches.
5. Data only: when the code is the commit last published and only data files differ (the daily bills refresh,
   the monthly registry refresh), the changes pass and are listed in the run's log. A changed finding still
   stops the run, because its row in `claims-tables/` no longer matches the page (`npm run check:dist`).
6. A row in `claims-tables/` whose check starts `OWED ` always blocks publishing.
7. It fails closed: no build of the published site, a page it cannot read, or a page with no words blocks.
8. It does not see words drawn by scripts, words inside pictures, calendar event text or download rows.

## The record

One small JSON file per release, in `records/`, merged with the change itself (every push to `main`
publishes). The check prints a skeleton to copy.

```json
{
  "changes": "sha256:…",
  "author": "author-1",
  "checkedBy": "reviewer-2",
  "date": "2026-12-16",
  "checks": {
    "3fa9c2d1": "The count of 67 bills: bills.csv, 16 December 2026, rows with year 2026",
    "8b07e4aa": "wording, no fact"
  }
}
```

- `author` and `checkedBy` are neutral labels, and they must differ: nobody checks their own change.
- `checks` has a note for every group id: what a changed fact was checked against (a source, a file, a
  count), or `wording, no fact`. [RUBRIC.md](RUBRIC.md) is a short list of what to look for.

## Looks

A change to stylesheets, components or layouts never blocks. The check prints a reminder to look at
before-and-after pictures of six sample pages:

    scripts/deploy/build-published.sh ../published
    node reviews/tools/shoot.mjs --before ../published/dist --after dist --out ../shots

## What else is here

`claims-tables/`: each page's factual statements and their sources, checked against the built pages by
`npm run check:dist` (STANDARD.md). `SWEEP.md` and `_sweep-at-start.json`: the first review of every page,
1 December 2026, which /preview/standard/ cites.
