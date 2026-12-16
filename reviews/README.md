# Page reviews

Every ClinX page gets a real review. Reviews are kept per source file in `src/pages`, in two classes,
and scored against [RUBRIC.md](RUBRIC.md):

| Class | What | Rubric | Screenshots |
| --- | --- | --- | --- |
| **Page template** | each `.astro` file (51 on 1 Dec 2026, building about 7,460 pages) | the page items U1–Q4, on a sample of the pages it builds | four, kept outside the repository |
| **Shared unit** `site` | the files every page shares: `src/layouts/*`, `src/lib/site.ts`, `src/lib/nav.ts`, and the stylesheets and components more than 29 templates use (see "The shared unit") | the page items, on a fixed sample of six pages | before and after, every view of every sample page |
| **Endpoint** | each `.ts` or `.js` file: the ICS, JSON and CSV files and `robots.txt` the site serves (25 on 1 Dec 2026) | the endpoint items E1–E3: headers and shape only, no visual items | none |

Templates that state figures or claims also need a **claims review** (see "The claims gate" below).

`npm run check:reviews` runs the gate, for all three kinds of record. It runs in `publish.yml` right before "Publish to ClinX.org", in
`refresh.yml` and `bills-refresh.yml` after the rebuild (with the refreshed data in place, so the run
publishes nothing unless it passes), and as a warning on pull requests in `ci.yml`.

## What is here

| Path | What it is |
| --- | --- |
| `RUBRIC.md` | The bar. Item ids (U1, S2, …) are read by the gate. |
| `templates/<template>.json` | One review record per template: `src/pages/health-centers/index.astro` → `templates/health-centers/index.json`, `src/pages/scorecard/[state]/[slug].astro` → `templates/scorecard/[state]/[slug].json`. |
| `claims/<template>.json` | One claims record per template that states figures or claims (see "The claims gate"). |
| `endpoints/<endpoint>.json` | One review record per endpoint: `src/pages/data/[file].csv.ts` → `endpoints/data/[file].csv.json`. |
| `_templates-at-start.json` | Each template's and endpoint's hash when the gate started (main at 133b71e). **Not a pass**: it only tells an unchanged file from a changed one. Frozen: the gate holds its sha256 and blocks if it changes. |
| `_sweep-at-start.json` | The first sweep, frozen (main at c94f2dd): each template's hash and failed items then, and the sha256 of every file it used. A correction is measured against it (see "Corrections"). The gate holds its sha256 (`SWEEP_PIN`) and blocks if it changes. Written once by `tools/sweep-baseline.mjs`. |
| `_history-rewrite.json` | The history rewrite of 5 Dec 2026, frozen: each commit's ID before and after, the digests of the four files it reworded, and the one sentence it changed in the built site, with a checker's review (see "The history rewrite of 5 Dec 2026"). The gate holds its sha256 (`REWRITE_PIN`). |
| `SWEEP.md` | The first sweep: every template's verdict, failed items and fix size. The first batch (the pages outreach sends visitors to) comes first, with its fix lists. |
| `tools/shoot.mjs` | The reviewer's camera and ruler (see below). |
| `tools/sweep-table.mjs` | Writes `SWEEP.md` from the records. |

**Screenshots are not in the repository.** The repository is public and must not grow with images. They
are kept in a folder outside it (wherever
`REVIEW_SHOTS_DIR` points), at `templates/<template>/<hash12>/<key>.jpg`, where `<hash12>` is the 12 hex
characters after `sha256:` in the template hash and `<key>` is `1366-light`, `1366-dark`, `375-light` or
`375-dark` (the first sample page, cut at 4,000 px tall). The record holds each one's path and sha256, so
the evidence can be matched to it. When the gate runs where the folder exists (`--shots <folder>` or
`REVIEW_SHOTS_DIR`), it also checks that every screenshot is there and matches its sha256; in CI it checks
the paths and digests only.

## What a hash covers

`node scripts/check-page-reviews.mjs --hash health-centers/index` (or `--hash data/[file].csv` for an
endpoint) prints it. It is the sha256 of:

- the template or endpoint file;
- every file it imports, followed to the end wherever it lives, `src/data/` included: components,
  libraries in `src/lib`, code under `src/data/`, client scripts, stylesheets (including CSS `@import`),
  fonts and text such as `src/content/*.md`, and files reached by `import.meta.glob`. Code, styles and
  text count in full. **For a page template the shared files are left out**, with whatever is reached
  only through them: they are the shared unit's (below). The data files reached through them still count
  here. **An endpoint keeps everything it imports, shared files included**;
- the **shape** of every data file it reaches (`.json`, `.geojson`, `.csv`, `.tsv`): a JSON file's key
  structure without its values, and a CSV file's header row. Shapes are gathered as a set, with no file
  names. In a JSON file, an object whose keys are data rather than field names (state codes, ids, names,
  or more than 40 keys) counts as a map of its values' shape, and the items of one list are merged into
  one shape, so a record without an optional field, or with a null, adds nothing;
- the shape of the data files in folders a library reads with `node:fs` at build time instead of
  importing them (listed in `FS_READS` in the script: `src/lib/hc-records.ts` reads
  `src/data/health-centers/records/centers/`). A test fails when a file under `src/` uses `node:fs` and is
  not listed;
- the version (from `package-lock.json`) of every package it imports;
- for `tools/schedule-designer/index`, also `scripts/standalone.mjs` and `scripts/single-file.mjs`, which
  make the saved single-file copy of the tool.

So **a data-only refresh passes**: new values, new rows, a new bill or a new state's file of a known
shape leave every hash as it was (checked on six past bills and dataset refreshes, 15 to 25 Nov 2026: no data file's shape moved).
**Any change to code, design or the shape of the data needs a new review**: a new field, a renamed column,
a change to a library in `src/lib` or `src/data`, or a page's own stylesheet. A change to a shared file
(`src/styles/tokens.css`, `src/layouts/Base.astro`, the menu in `src/lib/nav.ts`, …) changes only the
shared unit's hash (and the hash of every endpoint that imports it; none imports the menu), and needs a
fresh PASS of the shared review.

## The shared unit

A change to a file every page uses used to re-key all 51 templates, so one menu link or one spacing token
blocked every page until each was reviewed again. Those files now form one **shared unit**, `site`, with
its own review record, `shared/site.json`:

- **Which files:** everything under `src/layouts/`, `src/lib/site.ts` and `src/lib/nav.ts` (always, whether
  or not a layout imports them), and the stylesheets and components
  (`src/styles/`, `src/components/`) listed in `SHARED_FILES` in the script: `tokens.css`, `layout.css`,
  `search.css`, `Arrow`, `PageHead`, `SiteSearch`, `Wordmark`. The list follows a band, not one line: a file that more than 41 templates
  use (`SHARED_MIN`) must be listed, and a listed file may stay while more than 10 use it (`SHARED_FLOOR`; 20 until 11 Dec 2026); a
  test fails at either edge. A page moving from one component to another (from `PageHead` to the kit, say)
  then moves neither of them into or out of the unit; with one line (28 until 9 Dec 2026, 25 until 4 Dec) the two
  counts met and no line could hold both. With them goes everything reached only through them (the menu's
  libraries, client scripts and fonts). Section stylesheets used by fewer pages (`scorecard.css`,
  `registry.css`, …) stay in their pages' hashes, reviewed page by page.
- **Its hash** covers those files and everything they import, followed to the end, with data by shape
  (`--hash shared/site`). A change to any of them blocks publishing until the shared review is a PASS for the
  new hash. It no longer changes any template's hash.
- **Data stays with the pages.** A data file reached through a shared file still counts, by shape, in the
  hash of every template that uses it, as before.
- **The review** is scored on the full page rubric over a fixed sample (`SHARED_SAMPLES`): `/`, `/registry/`,
  `/scorecard/mn/`, `/health-centers/`, `/writing/whose-pharmacies/` and `/tools/file-check/`. It has screenshots
  of every view of every sample **before** the change (a build of main) and **after** it, at
  `shared/site/<hash12>/<before|after>/<page>/<view>.jpg` in the screenshot folder:
  `node reviews/tools/shoot.mjs shared/site --phase before --commit <main sha> --build <main build folder> --base <its URL> --keep`,
  then `--phase after --build dist --base <the change's build URL>`. The record is like a template's, with
  `"shared": "site"` in place of `"template"`, `samples` exactly the fixed sample, and the 48 screenshots
  under `shots["before/registry/1366-light"]` and so on.
- **The "before" screenshots are proven to come from main.** The record names where each set came from,
  copied from the `measure.json` that `shoot.mjs` writes:

  ```json
  "before": { "commit": "<40-hex main commit>", "build": "sha256:<the build folder's digest>" },
  "after": { "build": "sha256:<the build folder's digest>" }
  ```

  The build digest is the sha256 of every file in the built folder, by path and contents (`buildDigest`);
  the two must differ. The gate checks `before.commit` with read-only git (`provenanceProblems`):
  - it is the sweep base (`SWEEP_BASE`: main at c94f2dd, when the gate landed) or later;
  - it is on main (`origin/main`);
  - it is in the history of the commit being checked, and is not that commit;
  - it is current. On a branch: no commit on main between it and where the branch left main changed a
    shared file, except the landed reviewed change itself: the only such commit, it
    carried `shared/site.json`, and neither the shared files nor that record changed from it to the
    commit being checked. On main: only one did, the change under review. Commits are counted on main's
    first-parent line: a change landed by a merge commit counts once, as the merge, however many commits
    its branch had (since 10 Dec 2026; the count first assumed squash merges).

  Without the history to check (a shallow clone, or no `origin/main`) it blocks: the workflows check out
  with `fetch-depth: 0` and `filter: blob:none` (commits and trees, no old file contents). The build
  digests are what `shoot.mjs` measured; nothing re-builds the commit to compare, so the commit, not the
  digest, is the proof.
- **Text and figures in the shared unit need a claims review too.** The unit has a second hash, its
  **text hash**: the same files without the ones that only hold the look (fonts, and stylesheets
  except the words they put on the page: a CSS `content:` value such as `'Sort by'` counts). A change to `site.ts`, a layout's words, structured data or any library the shared files
  use changes it, and needs a claims record `claims/shared/site.json` (as for a page, with
  `"shared": "site"` in place of `"template"`, keyed on `--plan`'s `shared.textHash`; the unit is live, so
  it needs a dated correction note). A change to `tokens.css` alone needs only the shared review.
- **The menu is in its own file.** The menu and the footer's link lists (`NAV`, `OTHER_PRODUCTS`) are in
  `src/lib/nav.ts`, which the layout reads; `site.ts` keeps the site's name, address and links. Endpoints
  read `site.ts` and none reads `nav.ts`, so a menu or footer link changes the shared unit's two hashes and
  the hash of the About page, which lists the menu's sections as its own content (`PAGE_PRINTED_SHARED`: a
  page that imports `nav.ts` itself keeps it in its hash; through the layout alone it stays the shared
  unit's). No endpoint and no other page is re-keyed. Until 10 Dec 2026 the menu was in `site.ts`, and one
  menu link re-keyed the 17 endpoints that read it although none of them prints the menu. Tests hold it:
  `site.ts` holds no menu, no endpoint reaches `nav.ts`, only the About page's hash holds it, and no file
  of the site, the Worker or the sitemap's script names a module path ending in `/nav` but the layout and
  the About page (so no import form the gate's scanner does not read can reach it). An endpoint that did
  print the menu would import `nav.ts` and keep it in its own hash, as below.
- **Endpoints keep their own review.** An endpoint's hash keeps every file it imports, shared ones
  included, so a change to `site.ts` re-keys the 17 endpoints that read it (`robots.txt` among them), and
  each needs its own endpoint review; the shared review does not cover them. The sitemap is written by
  `scripts/sitemap.mjs` after the build rather than by a file in `src/pages`, so it is reviewed as the
  endpoint `sitemap.xml`, keyed on that script and what it imports (`EXTRA_ENDPOINTS`).

`--plan` lists every template with its hash, the files it covers, its built pages and its review sample.

## What blocks publishing

Each template and endpoint is in one of three states:

| State | When | Blocks publish? |
| --- | --- | --- |
| **pass** | Its record is a valid PASS for its current hash (for the shared unit, `shared/site.json`). | No |
| **pass (correction; owes Q1, Q2)** | A changed template that states figures, published to correct them while its page review still fails (see "Corrections"). Its failed items are still owed. | No |
| **pass (carried, output identical)** / **pass (carried, output reworded)** / **pass (carried, output display)** / **pass (carried, output restyled)** | A template, endpoint or the shared unit re-keyed by a change that its built output shows readers cannot see, or see only as reworded text checked on its own (see "Wording changes: carry-forward"), or only as text made into links under a declared pattern checked across every page (see "Display-only changes"), or a page whose stylesheet tags changed while it renders the same (see "Restyled pages and carries within a change"). | No |
| **pass (plain)** | A page that states no figure and cites no outside source, or a shared change that only adds, renames or removes a link, checked on the light record in "Plain pages: the fast lane". | No |
| **pass (shared; no regression vs sweep)** | The shared unit "site" only: its review still fails, but every target it set out to fix is fixed and every remaining FAIL is a page item that failed at the sweep or measured no worse than main (see "Shared: no regression vs sweep"). | No |
| **block** | It is new, or changed since the gate started, and has no valid PASS for its current hash (no record, a stale one, or a FAIL). | **Yes**, from the moment the gate merges |
| **owes review** | It is unchanged since the gate started and has no PASS yet (no record, or a FAIL from the sweep). | Not yet (see below) |

**"Owes review" ends once the sweep finishes.** It exists so data refreshes and urgent fixes can still
ship while the first sweep's FAILs are being fixed and the endpoints are reviewed. When every template
and endpoint has a PASS, a reviewed pull
request switches `OWES_REVIEW_EXEMPTION` off in `scripts/check-page-reviews.mjs`; from then on every
template and endpoint needs a PASS for its current hash, and the exemption is gone. Fixing a template changes its
hash, so a fixed template blocks until its new version has a PASS: a fix cannot ship unreviewed.

## Plain pages: the fast lane

A page that states no figure and cites no outside source does not need the full rubric, four screenshots
and a claims review. It passes on a light check by an independent checker: three items and two screenshots.
Anything that states a figure, cites an outside source, changes a stylesheet or component, or is a claims
template keeps the full process.

**A plain page** is a record `templates/<template>.json` with `"kind": "plain"` and `"verdict": "PASS"`. The
gate accepts it only when all of these hold; if one fails, the page blocks and the message names it:

- the template is not a claims template (not under `writing/`, `registry/`, `scorecard/`,
  `health-centers/`, `data/` or `laws/`);
- the template imports only modules under `src/components/kit/`, `src/layouts/` and `src/lib/`, has no
  `<style>` or `<script>` block, no inline `style` attribute or stylesheet link, and imports no stylesheet;
  nothing it imports (the shared unit aside) reaches a data file;
- the record names a `base`: a commit on main, in the history of the change. Every file the template imports
  (the shared unit aside) other than the page's own file is as it was at `base`: a change to a kit
  component or library that other pages use goes to the full review. The one exception is a code file under
  `src/lib/` that is new since `base`, has no `<style>` or `<script>` block and is imported by this page
  alone (it is part of the page, covered by the page's own review);
- its claims table in `claims-tables/` exists, and every claim's `source` is `ClinX's statement` or a file in
  this repository (a path under `src/`, `worker/`, `public/` or `scripts/`, or `wrangler.jsonc`, written
  plainly with no `.`, `..` or empty part, and not under `src/data/`, `public/data/` or `public/writing/`,
  nor a `.json`, `.csv`, `.tsv`, `.geojson` or `.xls(x)` file). After the path one note in brackets is allowed: constant names such
  as `(SPONSOR_URL, OTHER_URL)`, or a few plain words with no digit and no web address. A web address, or a
  name such as "HRSA UDS 2024", is an outside source;
- the record has `template`, `hash` (the current one), `date`, `reviewer` (a checker who is not the
  builder), `builder`, and `samples` (one to three built pages of the template);
- `rubric` holds exactly three items, each PASS with a note: **P1** the page reads correctly at 1366 and
  375 px, in light and dark; **P2** it uses the site's kit and matches the neighbouring pages, with nothing
  broken or overlapping; **P3** every sentence is covered by the claims table and none states a figure from
  an outside source;
- `shots` holds exactly `1366-light` and `375-dark`, at the same paths and with the same folder rules as the
  four-shot record.

**A plain shared change** is `shared/site.json` with `"kind": "plain"` and a `base`: the 40-hex commit on
main of the last full shared review. The gate first checks that review as it stood at the base: the shared
review and the shared claims review there must each be valid for the shared unit as it was at that commit
(the same hash, not a carried or plain record), and a review that still fails must pass the "no regression
vs sweep" checks in full. A base that was itself an unreviewed change is refused. It then runs
`git diff <base>` over the shared unit's files, against the working tree, and accepts the record only when:

- nothing in `src/styles/` or `src/components/` changed, no file was added to or removed from the unit, no
  package changed and no data file reads in a new shape;
- every added or removed line is blank, an `<li>` or `</li>` line, an `<a href="/…">…</a>` line (with or
  without the `<li>` around it), or, in `src/lib/nav.ts` (or `src/lib/site.ts`, where the menu was until
  10 Dec 2026) inside the `NAV` or `OTHER_PRODUCTS` list, a `{ href: '/…', label: '…' }` entry. An address is site-relative, never `//` or a full web address; a label is
  at most six words with no digit, number word, `$` or `%`. The added `<li>` and `</li>` lines balance, and so do the
  removed ones. A link to another site, or a label with a figure, goes through the full review;
- `samples` is exactly `/` and `/registry/`, `rubric` holds P1 to P3 as above (read for the footer or
  header change), and `shots` holds the `after` views `1366-light` and `375-dark` of both pages, at
  `shared/site/<hash12>/after/<page>/<view>.jpg`.

A valid plain shared record covers the shared review and the shared claims review: both show as
**pass (plain)**, and no `claims/shared/site.json` is needed. A change to the shared unit that does more
than links needs the full shared review as before.

To take the two shots, run the camera with `--plain`: `node reviews/tools/shoot.mjs <template> --plain --keep`
shoots and keeps only `1366-light` and `375-dark`. For the shared unit,
`node reviews/tools/shoot.mjs shared/site --phase after --build dist --base <url> --plain --keep` shoots `/`
and `/registry/` in those two views. Without `--plain` the same run keeps all four views, and the two can be
picked from it.

## How a review is run

1. The builder finishes the work and builds the site (`npm run build`). The builder never reviews its own
   template.
2. An independent `checker` agent, with no part in the build, reviews the template, following
   the review brief (kept with the team's notes, outside this repository):
   - serves the build (`npx astro preview --port 4321`) and runs
     `node reviews/tools/shoot.mjs <template> --out <scratch folder> --keep`. For each sample page it saves
     screenshots at 1366 and 375 px in light and dark (full page and first screen) and a `measure.json`:
     page and table widths at 375 px, gaps between stacked blocks and under notes, corner radii in use,
     low-contrast text, dollar figures (those with more than two decimals, and the whole-dollar ones for
     the reviewer to read), and figures that disappear with
     JavaScript off. `--keep` also saves the record's four screenshots in the screenshot folder (outside the
     repository) and writes their paths and sha256 to `measure.json` → `keptShots`;
   - the **sample** is the template's largest page, its smallest, and one with "Not confirmed" or empty
     values (all pages when it builds three or fewer);
   - looks at every screenshot, reads the template's source, and puts the 1366 px shots beside those of
     `/registry/` and `/writing/whose-pharmacies/` for Q1;
   - scores every rubric item, each with a note of what was measured. A FAIL item carries a `fix` list
     of specific changes;
   - writes the record:

```json
{
  "template": "health-centers/index",
  "hash": "sha256:…the value --hash prints…",
  "date": "2026-12-01",
  "verdict": "FAIL",
  "reviewer": { "role": "checker", "agent": "checker-sweep-01", "run": "aa5bb4973536754b5", "date": "2026-12-01" },
  "builder": { "agent": "git:133b71e" },
  "samples": ["/health-centers/"],
  "rubric": {
    "U1": { "result": "PASS", "note": "First screen: 'Clinic finance staff use these rates to…'" },
    "S2": { "result": "FAIL", "note": "Note under the Medicare card sits 2 px below it; others 16 px.", "fix": ["Give .hc-note the section gap token (16 px)."] }
  },
  "shots": {
    "1366-light": { "path": "templates/health-centers/index/1a2b3c4d5e6f/1366-light.jpg", "sha256": "sha256:…" },
    "1366-dark": { "path": "templates/health-centers/index/1a2b3c4d5e6f/1366-dark.jpg", "sha256": "sha256:…" },
    "375-light": { "path": "templates/health-centers/index/1a2b3c4d5e6f/375-light.jpg", "sha256": "sha256:…" },
    "375-dark": { "path": "templates/health-centers/index/1a2b3c4d5e6f/375-dark.jpg", "sha256": "sha256:…" }
  }
}
```

**Who reviewed.** `reviewer` names the checker agent's run, not just a role:

- `role` is `"checker"`;
- `agent` is the checker's name (for example `checker-sweep-01`);
- `run` is the id of that agent's run (the id the agent tool gives the run, for example
  `aa5bb4973536754b5`), so the review can be traced to the transcript that produced it;
- `date` is the day of the run.

The doer must be someone else: `builder.agent` (and `builder.run`, when the builder was an agent) names
who built this version, a git commit (`git:<sha>`) or an agent run. The gate rejects a record whose
reviewer name or run is the builder's.

The gate checks that the reviewer is a `checker` with a name, a run id and a run date, and is not the
builder; the dates are not in the future; samples are listed; every rubric item of the class has a result
and a note; every FAIL item has a fix list; a PASS has no failed item; and, for a template, the four
screenshots are named at their path for this hash, with a sha256 each (checked against the files when the
screenshot folder is present).

### Endpoints

An endpoint review is the same record in `endpoints/<endpoint>.json`, with `"endpoint": "<id>"` in place
of `"template"`, the `E` items in `rubric`, and no `shots`. The checker serves the build, fetches the
sample files with `curl -i` (headers) and parses them (shape), and notes what it ran.

## The claims gate

ClinX standard, 1 Dec 2026: nothing that states a figure or a claim goes live without a hostile expert
review and an independent check. It applies to every template under `writing/`, `registry/`, `scorecard/`,
`health-centers/` (with funding and shortage areas), `data/` and `laws/` (`CLAIMS` in the script; 30
templates on 1 Dec 2026), on top of the page review.

The record is `claims/<template>.json`:

```json
{
  "template": "writing/whose-pharmacies/index",
  "hash": "sha256:…the same hash as the page review…",
  "date": "2026-12-02",
  "builder": { "agent": "git:<commit>" },
  "attack": { "id": "attack-2026-12-02-whose-pharmacies", "family": "xai", "sha256": "sha256:…" },
  "verify": {
    "checker": { "role": "checker", "agent": "checker-claims-01", "run": "<agent run id>", "date": "2026-12-02" },
    "verdict": "PASS",
    "points": [
      { "id": "A1", "claim": "28.7% of arrangements cross a state line", "finding": "upheld", "fixed": true, "note": "Recomputed from the export: 27.9% without closed sites." },
      { "id": "A2", "claim": "1 in 3 pharmacies is a chain", "finding": "dismissed", "note": "HRSA's file, column owner_type: 33.4%." }
    ]
  },
  "fixes_commit": "<commit that fixed the upheld points, or null if none was upheld>",
  "corrections": { "date": "2026-12-02", "note": "The live page said 28.7%; it now says 27.9%." }
}
```

- **hash** is the page review's hash: the template, everything it imports, and its data by shape. A
  change to the page's code, words or data shape needs a new claims review. A data refresh that only
  changes values does not; the claims about how a figure is made are reviewed, not each refresh's values.
- **attack** is the hostile expert's review, from a model family other than the builder's and the
  checker's (anthropic), named by a neutral id (`attack-<date>-<slug>`) and kept in a team folder outside this
  repository, with its sha256. One round.
  **A substitute when the other family is unavailable**: when a page's attack from the other family comes back
  empty twice (the first run and one narrower retry, each under `gtimeout 1800` with the result file
  written first), a hostile expert attack by an anthropic model other than the builder's may stand in. The record
  says so: `"family": "anthropic"`, `model` (a neutral label: `model-a`, `model-b` or `model-d`), the attacking `agent` and `run` (neither the builder nor the
  checker), and `substitute`: `why` the other family was unavailable and `emptyRuns`, one entry per empty run with its
  `brief` (an id, `brief-<name>`), its kept `raw` output (an id, `raw-<name>`) and that file's `sha256`, `"timeout": 1800`,
  `"resultFileFirst": true` and `"result": "empty"`. Fewer than two such runs, or a run without its raw
  output, and the gate refuses it. Every other claims check is unchanged.
- **verify** is an independent `checker` agent's verdict on every point of the attack: `upheld` (the
  attack is right; the point must be fixed) or `dismissed` (with the evidence). The checker names its run
  (agent, run id, date) and must not be the builder. `verdict` is PASS only when every upheld point is fixed.
- **fixes_commit** names the commit that fixed the upheld points.
- **corrections** is a dated note, required when the template was already live when the gate started: what
  the review changed on the live page, or that nothing needed correcting.

The gate checks only that a valid record exists and matches the hash (and, where the team folder is
present, `--team` or `REVIEW_TEAM_DIR`, that the attack file matches its sha256), so it adds no time to a
build. The attack and the check run beside the build, one round each, no loops. A changed or new claims
template blocks publishing (`publish.yml`, `refresh.yml`, `bills-refresh.yml`) until its claims record is
valid; an unchanged one owes its claims review under the same exemption as the page review, and the gate
lists what is still owed on every run.

## Corrections

A wrong figure on a live page is worse than a page that still fails the rubric. So a changed template
that states figures may publish while its page review still fails, when **all** of these hold:

1. Its claims record (`claims/<template>.json`) is a valid PASS for the new hash.
2. Its page review (`templates/<template>.json`) is a valid record for the new hash, by a checker, with
   `"kind": "correction"`, and every item it fails also failed in the first sweep
   (`_sweep-at-start.json`). **Nothing may newly fail**: an item that passed in the sweep and fails now blocks.
3. It carries a dated `corrections` note: what the live page said and what it says now.
4. It changes text and data only. Compared with the sweep it changes no stylesheet and nothing under
   `src/styles/`, `src/layouts/`, `src/components/`, `src/scripts/`, `public/` or `node_modules/`, no
   `<style>` or `<script>` block or `style="…"` attribute in any `.astro` file, no package version, and it adds no file to the page and drops none
   (`LAYOUT` in the script). The template's own text, its data and the library code that computes its
   figures may change.

The gate then shows it as **pass (correction; owes Q1, Q2)** on every run, never as a plain pass, and its
failed items stay owed until a checker passes the page. The record adds two fields:

```json
{
  "kind": "correction",
  "verdict": "FAIL",
  "correction": {
    "previous": { "source": "reviews/_sweep-at-start.json", "hash": "sha256:…the template's hash in the sweep…" },
    "owes": ["Q1", "Q2"]
  },
  "corrections": { "date": "2026-12-01", "note": "The live page said 28.7%; it now says 27.9%." }
}
```

`owes` lists every failed item, and the gate checks each against the sweep. A correction is always
measured against the first sweep, also for a second correction of the same page: it can only correct,
never redesign. A page that has had its look changed since the sweep (a shared stylesheet included) can no
longer publish as a correction; it needs a PASS.

## Wording changes: carry-forward

A change to one source file re-keys every template and endpoint that uses it, even when the reader sees
the same page. A reworded sentence in `src/lib/states.ts` or `METHODS.md` re-keys about 50 units. **A
wording fix never triggers a whole-page review.** The builds decide instead:

1. Build the base, which is the commit on main where the records passed, in a worktree
   (`npm run build`). Then build the change here.
2. Run `node reviews/tools/output-delta.mjs --base <commit> --base-dist <base worktree>/dist --out plan.json`.
   For every template and endpoint whose hash changed since the base, and the shared unit, it compares the
   unit's built files (a template's HTML pages, an endpoint's files, the shared unit's pages: every HTML
   page, see below) in the two builds:
   - **identical**: every file is byte-identical. Nothing a reader sees changed, so nothing is reviewed.
   - **reworded**: the files differ only in words, and every changed run is its own hunk. The markup,
     tags and attributes, links and file list are the same. Only these can change:
     - page text;
     - a `description`, `og:`/`twitter:` title or description, `title`, `alt` or `aria-label` value;
     - a JSON string, including JSON-LD in a page;
     - a CSV text cell.

     Each changed run must be a sentence on both sides: four words or more besides its figures, and no
     link. A shorter run (a label, a heading, a table cell, a code or status, a name) is a value: a full
     review. So is any change inside a `<script>` or `<style>` other than JSON-LD.

     A figure is a number with its sign, comparison, unit or scale (`-12%`, `5 mg`, `$1.2 million`), a
     month, a number word, or a word such as "not", "more" or "before". A figure may change only inside a
     reworded sentence, one whose other words changed too; the claims verify then checks it against its
     cited source (`review.claimsVerify`: `{ "verdict": "PASS", "sources": "…", "note": "…" }`). A figure that
     changes on its own is a computed figure (a dataset value, count, total or table cell, a CSV cell,
     a checksum) and needs a full review.
   - **full**: anything else: markup, a link, a figure, a file added or dropped, a JSON or CSV shape,
     or a missing build. It needs a full review, as before.
3. `--write` carries each identical and reworded unit's records forward to the new hash. That covers the
   page or endpoint record and, for a claims template, its claims record. Everything in the review stays
   as it was: rubric, reviewer, screenshots, claims points. The record gains `carry`:

   ```json
   "carry": {
     "from": "sha256:…the hash the record passed at…",
     "reviewedAt": "sha256:…the hash the review and screenshots were made at…",
     "base": "…40-hex commit on main…", "head": "…the change's commit…",
     "output": "reworded",
     "baseDigest": "sha256:…", "digest": "sha256:…", "context": "sha256:…",
     "rerun": { "role": "checker", "agent": "…", "run": "…", "date": "2026-12-04", "outcome": "sha256:…" },
     "hunks": [{ "file": "scorecard/me/index.html", "old": "…", "new": "…" }],
     "review": { "role": "checker", "agent": "…", "run": "…", "date": "2026-12-04", "verdict": "PASS",
                 "note": "…what was checked…", "hunks": "sha256:…of carry.hunks…",
                 "claimsVerify": { "verdict": "PASS", "sources": "…", "note": "…" } }
   }
   ```
4. An independent checker re-runs the tool on the same two builds and gets the same outcome. That is
   `rerun`, on every carried record: the gate cannot build the base commit itself. `rerun.outcome` is the
   `outcome` the checker's own run printed for the unit (the sha256 of its output, both digests and the
   hunks). The gate recomputes it from the carry, so the checker's attestation is bound to those exact
   values. The gate still cannot see the base build: the base digest and the list of hunks rest on that
   checker's re-run, as a review rests on its reviewer.
5. For each **reworded** unit, a checker reviews the hunks alone: the changed sentences on the pages that
   print them. That is `review`. It always includes the claims verify of those sentences, and of any
   figure in them, against their cited sources: `review.claimsVerify`. Every other part of the page keeps its PASS.
   A unit whose output is identical keeps its PASS untouched.

The gate then shows the unit as **pass (carried, output identical)** or **pass (carried, output
reworded)**. It checks the carry against git and against the build, and fails closed when either is
missing:
- `base` is on main and in the history of the commit being checked, and the record there passed at `from`.
- On main, the record is still the same record (as JSON) as the one at `base`, or already this carry: a carry never
  replaces a newer review on main, even one at the same hash, whether the change rebased onto main or
  merged it.
- The record at `base` is this record apart from `hash` and `carry`.
- The unit's hash at `base` is `from`.
- `context` is the shared unit's hash and the content of the unit's data files where the record was
  written (the working tree, or the last commit that changed the record).
- `dist/` is there. While those are unchanged, the unit's files in it digest to `digest`, and each hunk's
  new text is in its file. If they changed in the same change that wrote the carry, it blocks: compare the
  builds again. Once the carry is on main, what it depends on may change as for any record, under its own
  checks (a shared carry still gets its landing check, below).

A later data refresh or shared change is then governed by its own checks, as for any record. A carry can
be carried again; `reviewedAt` keeps pointing at the review and its screenshots.

**The shared unit `site`** takes the same path. Its layout is on every page, so its built files are every
HTML page. When the shared code is as it was at `base` (only the synced dataset's data and text files in
`src/data/dataset/` changed, its CSV, JSON, Markdown and SVG files, with the same packages and data shapes;
any other file there counts as code), the pages of the templates this change re-keys that are not
identical are left out: each of those has its own full review or reviewed hunks. They are listed in
`carry.covered`. When any other shared file changed (the layout, a stylesheet, a component), `carry.covered`
is empty and every page counts, since a layout change reaches the covered pages too. The gate checks each
covered template: it must be a template, re-keyed since `base`, with a record at its current hash that is a
PASS review, a correction (a page review that still fails only on items that failed in the first sweep; the
template's own entry checks it as a correction, and an invalid one blocks a template changed since the gate
started or leaves an unchanged one owing a review), a reworded carry of either (not an identical carry), or a
reworded carried start;
a reworded carry or carried start counts only with its hunks reviewed (the checker's PASS and claims verify on
those hunks). Its claims record is keyed on
its text hash.
When the pages are identical or only reworded, `--write` carries `shared/site.json` and
`claims/shared/site.json` forward like any record, with the same `rerun`, `review` and claims verify. A shared
change that alters what any page shows beyond words still needs its own review. A carried shared record
keeps its "before" screenshots, so once another shared change lands on main after them, the shared
review is due again (see "Shared: no regression vs sweep"). Their provenance is checked at `carry.base`,
where the record passed on main, over the shared files there and here: the carry's own change touches the
shared files and the record. A second carry moves `base` past the review, so that check fails and the shared
review is due; the gate reports the provenance failure, not the second carry, as the cause.

**The dataset stamp.** Every page's footer prints the dataset version and commit
(`Dataset version 0.9.0 (ae3f598)`). A dataset sync changes that stamp on every page. So the comparison
allows one change to it, on pages that show it once and inside `<footer>`. The change must go from the
dataset in `src/data/dataset/SOURCE.json` at `base` to the one in `SOURCE.json` now. The record then
carries `carry.stamp`:
`{ "from": { "version": "0.8.0", "commit": "3338c8a" }, "to": { "version": "0.9.0", "commit": "ae3f598" } }`.
The gate allows it only when:
- `to` is the version and commit in `SOURCE.json` now;
- `from` is the version and commit in `SOURCE.json` at `base`, and the two differ;
- in the same check:reviews run, the dataset copy passes the dataset checks `npm run check:data` makes,
  run by the gate itself on the tree where the carry was written (below):
  - every file `SOURCE.json` lists matches its sha256 in `src/data/dataset/`, and nothing unlisted is there;
  - every file in `public/data/` is listed and has the same sha256, apart from the bills table and the
    health center folder, which have their own records;
  - each CSV and JSON file is there;
  - the shape and value checks (`shapeProblems` and `valueProblems` in `scripts/dataset-shape.mjs`): the
    files, the columns, the forms and the units.

The gate also checks, beyond `npm run check:data`, that the copy was not taken with uncommitted changes.
The publish job also runs `npm run check:data` on the commit it publishes, before `check:reviews`.

Any other change to the stamp, or a stamp change with no change to `SOURCE.json`, is a value change: a full
review. So is the stamp anywhere else on a page. The rule covers the footer stamp only, never a version inside
a link. The footer's "Filings retrieved" date beside it is a value too: a sync that moves it sends the pages
to a full review.

**Derived checksums.** A page that links to a file and prints its sha256 (each download on `/data/`) prints a
new checksum whenever that file changes, even when only a sentence in it changed. Such a checksum is
derived, not a value. The comparison allows it when all of these hold:
- the page links to the file (`href="/…"`, the same link in both builds, inside the build folder). The
  checksum may be anywhere on the page, not only next to the link: what counts is that it is the file's true
  sha256;
- the old checksum is the sha256 of that file in the base build, and the new one is its sha256 in this
  build. The tool computes both from the built files; a printed hex string is never taken on trust;
- each appears the same number of times on its side, so a checksum cannot stand in for a value printed
  elsewhere.

Each one is replaced by the same mark on both sides, and the rest of the page is compared as before. Any
other change on the page stays a hunk to review, or a full review. The record carries
`carry.checksums: [{ "file": "data/index.html", "of": "data/340b-reporting-states.json", "old": "…", "new": "…" }]`,
which is part of the outcome the checker's re-run attests. The gate then checks, on the build:
- `new` is the sha256 the gate computes from the built file `of`, and the page prints it;
- an endpoint unit builds `of`;
- that endpoint passes (a review, or a valid carry) at its current hash. A changed file is reviewed as its
  own endpoint; the checksum of it is derived only from a reviewed file.

If any of these fails, the unit blocks, and so does a carry this change adds. A page whose only change is
such a checksum carries as identical with `checksums`, as the dataset stamp does. That also holds for the shared
unit's pages, and for the shared claims record's carried start.

The stamp and `carry.covered` are checked against the tree where the carried record was written: the
working tree while the record is not committed, else the last commit that changed it, read from git. So they
hold in every later run, on a branch or on main, after any number of later commits.

The shared unit's all-pages output is compared with the build while no tracked file outside `reviews/` has
changed since the record was written. Within the change, any later edit means comparing the builds again.
Once the carry is on main, the gate checks instead that the pages compared are the pages main got: the
commit that landed the carry (the last commit on `HEAD`'s first-parent line that changed the record) must
come straight after `base`, apart from `reviews/`, and hold the same files as the commit the carry was
written on. So land a shared carry by squash or by a merge commit, from a branch whose `base` is main's top
at the time. When another change lands on main first, or the change is rebase-merged with earlier commits
before the carry, rebase onto main, rebuild and carry again. The landing check runs whenever the carry is on
main, also after what the pages depend on changed.

**A failed carry fails the pull request run.** `check:reviews --warn` (the pull request run) reports owed
and missing reviews as warnings. But a carried record (one with `carry`) or a carried start that this change
adds or changes (its file differs from main's) and whose carry fails its checks (or a carried start that is
not valid JSON) makes it exit 1, as the blocking runs do. A carried record that fails only its own record
checks (its reviewer, its claims verify, its correction) is reported as before, a warning here and blocking
in the publish run: that fault may sit on main, where the record was first written. A template's carried start counts for its claims review too. A pull request's run
builds the merge with main's top, the pages main will get, so a carry is confirmed against them before it
can land with the checks green; the landing check above then ties what main got to that tree. Before it
lands, a shared carry's `base` must also be main's top apart from `reviews/`, as the landing check will
require: when main moves on, rebase, rebuild and carry again. A carry
already on main is governed as before: a warning in the pull request run, blocking in the publish run.
(Run locally on a branch that merged main in, the landing check reads the branch's own merge commit: rebase
instead.)

The `base` check holds in the run that tested it. If main moves on after that run and the change is merged
without a new run, the landing check in the publish run fails (main got a tree the carry was not written on)
and publishing stops until the carry is redone. So before merging a pull request that carries the shared
unit, re-run its checks, or rebase it, whenever main has moved since they ran.

**A unit that still owes its review** (unchanged since the gate started, under the sweep exemption) has
no passing record to carry. A correction record carries like a PASS. When such a unit was unchanged since
the gate started at `base`, `--write --builder <agent>` gives it a **carried start** instead, at
`reviews/carried/templates/<id>.json` or `reviews/carried/endpoints/<id>.json`:

```json
{ "template": "scorecard/[state]/index", "hash": "sha256:…the new hash…",
  "builder": { "agent": "…who made the change…" },
  "carry": { "from": "…", "base": "…", "head": "…", "output": "reworded", "baseDigest": "…", "digest": "…",
             "context": "…", "rerun": { … }, "hunks": [ … ], "review": { … } } }
```

It has the same `rerun` and, when reworded, the same `review` of the hunks; for a claims template that
review includes the claims verify of those sentences. The gate checks it as above, except that `from` must
be the unit's hash in the start list or in the carried start at `base`. The unit then keeps owing its
review, not blocking, and a carried start on main is the start for the next change.

The shared unit's claims record can owe its review in the same way. It gets a carried start at
`reviews/carried/claims/shared/site.json` (`"shared": "site"`, its text hash) only when its pages (above) are
**identical**, apart from the dataset stamp. A covered template's pages stand in for this comparison only
when that template has a claims review at its current hash (`reviews/claims/<id>.json`, with its attack and a
verify PASS, checked as any claims record), even a template that otherwise needs none: so changed shared
text on its pages always gets a claims check. A claims record carried to that hash stands in only when its
hunks have their claims verify and are the hunks of the template's own carry or carried start. When the pages were reworded, the
claims review is due. The shared review record itself never gets a carried start. The claims record still
owes its review in the sweep: with the exemption off, it blocks.

## Restyled pages and carries within a change

Two cases the wording path above did not cover, both seen on 10 Dec 2026.

**A page's second round on its own branch.** A new or reworked page gets its page review on its branch; the
claims review then fixes a few sentences, which re-keys the page. Its review was written on the branch, not on
main, so it could not be carried, and the page went back for a whole new page review although only words
changed. Now `carry.base` may also be a commit earlier in the same change, where the record was written:

- Only a template's or endpoint's own records carry from there (the page review and the claims record), never
  the shared unit's, a carried start or a display change: those carry only from main.
- An identical page carries as it is. A reworded page carries only with the **render comparison** showing its
  layout unchanged (`carry.render`, mode `layout`, below), on top of everything a reworded carry needs: the
  checker's review of the changed sentences and their claims verify (`carry.review`, `review.claimsVerify`).
- On main, the record is still the one the change started from (none, or the same): a carry never lands over a
  review main got meanwhile.
- The record is checked again as any record is: it is the review at `carry.base`, apart from its hash and carry.
- Land the change by a merge commit (as every pull request is), so `carry.base` is in main's history.

**A page whose stylesheets were regrouped.** The build names each CSS file by its content and groups the CSS
of pages that share it. A stylesheet change on one page can then rename or regroup the files another page
links to, so that page's HTML differs only in its `<link rel="stylesheet">` lines, while it looks exactly the
same. The comparison now calls such a page **restyled** when:

- its only difference is in `<head>`, and only in its stylesheet tags (`<link rel="stylesheet" href="/…">`
  to a file of this site, and `<style>` blocks), with the whitespace after each; the rest of `<head>` and the
  whole `<body>` are byte-identical;
- no other file of the unit changed its words (a change that restyles one page and rewords another is a full
  review), and nothing else changed (no dataset stamp, no checksum);
- every page of the unit **renders the same** in all four views (`carry.render`, mode `same`).

A restyled record carries forward with the comparison as its proof, with nothing to review: the page review
and, for a claims template, the claims record. It lists each page's old and new stylesheet tags
(`carry.styles`), and the gate checks that the new tags are in the build.

**The render comparison** (`tools/render.mjs`, run by `tools/output-delta.mjs` when a unit needs it; it needs
playwright-core and a Chromium, see the file). It serves both builds and opens every page of the unit, at most
60, from each, at 1366 and 375 px wide, in light and dark. For each view it records the number of elements; the
sha256 of every element's tag and computed style without the sizes that follow the text (`rules`: width,
height, block and inline size, top, right, bottom, left, insets, transform and perspective origins, grid
tracks); the same
with every property (`styles`); every element's box (`boxes`); the full-page screenshot (`png`); and the page's
scrolled width (`scroll`). It also records the sha256 of the stylesheet files the pages link to in the
change's build (`sheets`), which the gate recomputes, so a later edit to a stylesheet is seen even where the
file keeps its name.

- mode `same` (restyled): every value the same on both sides, in every view.
- mode `layout` (reworded within the change): the same number of elements with the same `rules` in every view,
  and no sideways scroll in the change's build; the words may reflow, so boxes and screenshots may differ.

```json
"render": { "mode": "same", "views": ["1366-light", "1366-dark", "375-light", "375-dark"], "sheets": "sha256:…",
  "pages": [{ "file": "writing/whose-pharmacies/index.html", "views": [
    { "view": "1366-light", "base": { "elements": 604, "rules": "sha256:…", "styles": "sha256:…", "boxes": "sha256:…", "png": "sha256:…", "scroll": 1366 },
      "head": { …the same… } }, … ] }] }
```

The gate has no browser. It checks the comparison's shape and verdict, that it covers every built page of the
unit, and that it is part of the outcome the checker's re-run attests (`rerun.outcome`): the checker re-runs
`output-delta.mjs`, render included, on the same two builds and must get the same values, as for the base
build. Anything else stays a full review: a changed element or style rule, a sideways scroll, a page that
renders differently by one pixel, or a comparison that could not run.

## Display-only changes: a declared pattern

Turning text into links changes markup, so the wording path sends it to a full review. A change that only
alters how existing text is displayed may instead **declare the one pattern its output follows**, and the
builds decide again, across the whole site.

**The first pattern, `link-wrap`.** A whole `http` or `https` URL in a page's text becomes a link to itself,
with the same visible text: `https://…` → `<a href="https://…">https://…</a>`.

- The anchor is exactly `<a href="…">`: one attribute, double quotes, nothing else; its href is its text
  once entities are read, and every `&` in either starts one of `&amp;`, `&lt;`, `&gt;`, `&quot;`,
  `&apos;`, `&nbsp;` (exactly so: entity names are case-sensitive, `&Amp;` is none) or a numeric reference
  to a code point a browser keeps as itself (not 0–31, 127–159, a surrogate or past U+10FFFF).
- The URL is printable ASCII only (no space, quote, `<`, `>` or backtick, nothing invisible); a URL with any
  other character is a full review.
- It wraps the **whole** URL as a reader sees it: no URL character runs on before it, and after it at most
  the punctuation that ends a sentence (a `)` only when the URL has no `(` of its own left open). The text
  is read on across every tag, comment and script except block tags and `<br>` (so across `<wbr>`, `<span>`,
  `<label>`, `<!-- -->`…): a URL that continues past one is a full review. Only HTML whitespace (space,
  tab, line feed, form feed, carriage return) ends it: a no-break space, a zero-width or other invisible
  character after it reads as part of it, so that too is a full review (and so does a form feed). Each
  text between tags is read for entities by itself, as a browser does. The tool reads markup, not CSS: a
  block tag ends the run as the default style shows it, and a stylesheet that makes one inline is not seen.
- A markdown autolink `<https://…>` counts only with its angle brackets still shown
  (`&lt;<a href="…">…</a>&gt;`): dropping them changes the visible text, so that is a full review. A
  markdown link `[T](U)` drawn as `<a href="U">T</a>` is not this pattern either (its text is not its URL):
  a full review.
- No link is added in `<head>`, or inside a link, button, label, summary, select, option, textarea, title,
  object or SVG.
- **A strict grammar.** The tool does not imitate a browser's parser. It reads a page only if the page's
  markup (base and change) fits the narrow grammar below, which leaves out the HTML parsing cases known to
  move text, close elements or split tags otherwise than the tool reads them (the list is the tool's, not a
  proof); any page outside it is a full review, whatever changed on it:
  - every `<` in text begins `<!doctype html>`, a comment, a start tag or an end tag; a raw `<` in text is
    outside it;
  - a tag is `<name attr="…" attr='…' attr>` or `</name>`, the name letters, digits and `-`; every
    attribute has a plain name (letters, digits, `-`, `_`, `:`, `.`, `@`) and a quoted value or none (no
    unquoted values, no bare `=`); only HTML whitespace separates them; an end tag has no attributes;
  - a comment is `<!-- … -->` with no `--` inside and not starting `>` or `->` (so never `<!-->`, `<!--->`
    or `--!>`); `<?…>`, `<![CDATA[…]]>` and every other `<!…>` are outside it;
  - tags nest strictly: each end tag closes the innermost open element, every element is closed
    explicitly, void elements have no end tag, and `/>` appears only on void elements and inside SVG;
  - no start tag a browser would let close an open element: no block element (`div`, `table`, `ul`, a
    heading…) inside an open `<p>`; no `li` whose nearest list ancestor is an `li`; no `a`, `button`, `form`,
    `nobr`, `dd` or `dt` inside another of its kind; no heading directly inside a heading;
  - tables are whole: `table` holds only `caption`, `colgroup`, `thead`, `tbody` or `tfoot`; those hold
    only `tr` (or `col`); `tr` holds only `td` or `th`; each sits only in its own parent; and no text but
    whitespace sits directly in a table, section or row (a browser moves it out of the table);
  - `script` and `style` appear only outside SVG, end at an exact `</script>` or `</style>`, and hold no
    `<!--`; `title`, `textarea`, `option` and `desc` hold only text; `select` holds only options; inside SVG
    no HTML tag that ends SVG in a browser (`<p>`, `<div>`, `<span>`, `<b>`…);
  - MathML, `template`, `iframe`, `noscript`, `embed`, `applet`, `marquee`, `frameset`, `foreignObject`,
    `optgroup`, `datalist` and the raw-text elements (`xmp`, `plaintext`, `noembed`, `noframes`,
    `listing`) never appear.

  The built site fits it today (every page of the build checked when the tier was added); a page that stops
  fitting is a full review, never a looser reading.
- Every other byte of the page is the same.

1. Build the base (main) and the change, as for a wording change.
2. Run `node reviews/tools/output-delta.mjs --base <commit> --base-dist <base worktree>/dist --pattern link-wrap --out plan.json`.
   It first compares **the two whole builds**: the same files, every non-HTML file byte-identical, and every
   difference on every HTML page the pattern; and what serves the site besides `dist/` as at base: the
   Worker (`worker/`, `functions/`), every file it imports from elsewhere in the repository, its
   configuration (`wrangler.jsonc`: headers, CSP, routes) and the deploy files (`deploy/`). If anything else differs anywhere (a reworded
   sentence, a figure, an attribute, an element, a script or style, a file added, dropped or changed, the
   dataset stamp, the Worker),
   the pattern does not hold and the plan is made as without it: the links are markup, a full review.
   When it holds, each re-keyed unit is **identical** or **display**, with the links on its pages
   (`wraps`), and the whole-site comparison (`site`).
3. `--write` carries each record forward as for a wording change. A display record's `carry` has
   `output: "display"`, `pattern`, `wraps` (`{ file, form: "url", text, href }` for each link on the unit's pages)
   and `site`: `{ pattern, files, changed, count, wraps: <sha256 of every link added across the site>,
   baseDigest, digest }` (the two builds' digests). It has no `hunks` and no dataset `stamp`. `--write` also
   writes the change's list of every link it added, `reviews/display/<sha256>.json` (`{ pattern, wraps }`,
   named by `site.wraps`).
4. An independent checker re-runs the tool, with the same `--pattern`, on the same two builds: `rerun`, as for
   any carry. `rerun.outcome` binds the output, both digests, the pattern, the links and the whole-site
   comparison.
5. **One look.** An independent checker opens **one sample page** of the change (a page in the list of links) and
   confirms the links read and go as declared. The same `review` goes on every display record of the change:

   ```json
   "review": { "role": "checker", "agent": "…", "run": "…", "date": "2026-12-04", "verdict": "PASS",
               "note": "…what was looked at…", "sample": "methods/index.html", "site": "sha256:…carry.site.wraps…" }
   ```

   No claims verify: the visible text is unchanged, and a link's target is its own text.

The gate shows the unit as **pass (carried, output display)** and checks it as any carry (base on main, the
record at base, the hash at base, never over a newer review on main, the context, the unit's digest in
`dist/`), and also: `pattern` is a declared one; the list of links is there and its sha256 is
`carry.site.wraps`; each of the unit's links is in that list, on one of the unit's own pages, and in `dist/`
exactly as `<a href="href">text</a>` with the same text and href; `review.site` is `carry.site.wraps`; the sample page is
in the list and built; the reviewer is not the builder. Until the change lands on main, the whole build is
the one compared (`dist/`'s digest is `carry.site.digest`, every listed link in place) and what serves the
site besides `dist/` (the Worker, what it imports, its configuration and deploy files) is as at `carry.base`: a later commit that changes anything else needs the builds compared
again. The text-only path and the
dataset stamp rule are unchanged. A display carry counts as reviewed where the shared unit's `carry.covered`
names its template, as a reworded carry with reviewed hunks does; the shared claims record's carried start
still needs every page identical.

## Shared: no regression vs sweep

Since 1 Dec 2026, a review of the shared unit `site` that still fails passes as
**pass (shared; no regression vs sweep)**, never as a plain pass, when its record's `noRegression` shows
**all** of:

- **(a) targets**: every target the change set out to fix, each `fixed: true` with its `evidence`.
- **(b) fails**: a row for every failed item and no other, each `scope: "page"` (a shared-scoped FAIL
  blocks) and `vsMain` "same" or "better" (worse blocks), naming each page it fails on with its template.
  For each page either (1) the template failed that item in the frozen sweep (`_sweep-at-start.json`), or
  (2) the page carries `measured`: numbers for main and the change, a unit, `vsMain` the same or better,
  and `confirmedBy` the independent check's run. A page passing on (2) puts the item in `owes` under its
  template, so that page's own review picks it up.
- **(c) check**: an independent checker (`role`, `agent`, `run`, `date`, `model`) on a model other than
  `reviewer.model`, neither the reviewer nor the builder, with `verdict: "UPHELD"`.

Anything missing or failing refuses the path, and a page template or endpoint cannot use it. The page items
stay owed on each page's own review.

```json
"noRegression": {
  "targets": [{ "target": "Header type on every table", "fixed": true, "evidence": "…" }],
  "fails": { "T1": { "scope": "page", "vsMain": "same", "pages": {
    "/registry/": { "template": "registry/index" },
    "/scorecard/mn/": { "template": "scorecard/[state]/index", "measured": { "main": [348, 341], "change": [348, 341], "unit": "px", "vsMain": "same", "confirmedBy": "<check run>" } } } } },
  "owes": { "scorecard/[state]/index": ["T1"] },
  "check": { "role": "checker", "agent": "…", "run": "…", "date": "2026-12-01", "model": "model-b", "verdict": "UPHELD" }
}
```

## The history rewrite of 5 Dec 2026

The repository's history was rewritten on 5 Dec 2026. Every commit was written again with the same author,
dates, message and parents, so each has a new ID, and four files were reworded: a code comment in
`src/lib/site.ts` and in `src/components/Draft.astro`, one sentence on the About page
(`src/pages/about/index.astro`) and its claims table (`reviews/claims-tables/about.json`). The records keep
the commit IDs and hashes they were written with: the IDs in this folder (for example `c94f2dd` above) are the
ones from before the rewrite.

`_history-rewrite.json` holds what the gate needs to read them:
- `commits`: each commit's ID before the rewrite and after it. A record's commit (`carry.base`, `before.commit`,
  the sweep base and the like) is read as its rewritten commit, wherever the gate asks git.
- `files`: each version of the four files that the rewrite changed, by its sha256 before (`from`) and after
  (`to`). When the gate hashes a template, an endpoint or the shared unit, here or at any commit, a file at a
  `to` digest counts at its `from` digest. Any other version of the file counts as itself, so the next change
  to it re-keys what uses it, as always.
- `output`: what the rewrite changed in the built site. The two builds differ in one file, `about/index.html`,
  in one sentence (`hunks`; the old text only by its sha256). An independent checker compared the two builds
  (`rerun`) and reviewed the changed sentence on its own, with its claims verify (`review`), as for a reworded
  carry. While the page is that version, a carry's output digest takes it at its digest from before.

The map is used only while the file is as pinned (`REWRITE_PIN`) and valid; otherwise nothing is mapped, the
file blocks publishing, and so does every review that rests on it.

## A FAIL means fix and re-review

A FAIL record stays in place. The builder fixes the template (which changes its hash), and a checker
reviews the new version and writes a new record with new screenshots. **Never edit a record by hand** to
change a result, a verdict or a hash, and never edit `_templates-at-start.json`.
