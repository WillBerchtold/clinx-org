# Page reviews

Every ClinX page gets a real review. Reviews are kept per source file in `src/pages`, in two classes,
and scored against [RUBRIC.md](RUBRIC.md):

| Class | What | Rubric | Screenshots |
| --- | --- | --- | --- |
| **Page template** | each `.astro` file (51 on 1 Dec 2026, building about 7,460 pages) | the page items U1–Q4, on a sample of the pages it builds | four, kept outside the repository |
| **Shared unit** `site` | the files every page shares: `src/layouts/*`, `src/lib/site.ts`, and the stylesheets and components more than 25 templates use (see "The shared unit") | the page items, on a fixed sample of six pages | before and after, every view of every sample page |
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
| `_templates-at-start.json` | Each template's and endpoint's hash when the gate started (main at 106a1f7). **Not a pass**: it only tells an unchanged file from a changed one. Frozen: the gate holds its sha256 and blocks if it changes. |
| `_sweep-at-start.json` | The first sweep, frozen (main at 10a1e23): each template's hash and failed items then, and the sha256 of every file it used. A correction is measured against it (see "Corrections"). The gate holds its sha256 (`SWEEP_PIN`) and blocks if it changes. Written once by `tools/sweep-baseline.mjs`. |
| `SWEEP.md` | The first sweep: every template's verdict, failed items and fix size. The first batch (the pages outreach sends visitors to) comes first, with its fix lists. |
| `CHECKER-BRIEF.md` | The brief a `checker` agent follows to review a template or endpoint. |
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
(`src/styles/tokens.css`, `src/layouts/Base.astro`, the menu in `src/lib/site.ts`, …) changes only the
shared unit's hash (and the hash of every endpoint that imports it), and needs a fresh PASS of the shared
review.

## The shared unit

A change to a file every page uses used to re-key all 51 templates, so one menu link or one spacing token
blocked every page until each was reviewed again. Those files now form one **shared unit**, `site`, with
its own review record, `shared/site.json`:

- **Which files:** everything under `src/layouts/`, `src/lib/site.ts` (always, whether or not a layout
  imports it), and the stylesheets and components
  (`src/styles/`, `src/components/`) that more than 25 templates use (`SHARED_MIN`; listed in
  `SHARED_FILES` in the script: `tokens.css`, `layout.css`, `Arrow`, `PageHead`, `Wordmark`; a test fails when
  the list no longer matches the usage). With them goes everything reached only through them (the menu's
  libraries, client scripts and fonts). Section stylesheets used by fewer pages (`scorecard.css`,
  `article.css`, …) stay in their pages' hashes, reviewed page by page.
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
  - it is the sweep base (`SWEEP_BASE`: main at 10a1e23, when the gate landed) or later;
  - it is on main (`origin/main`). Main is squash-merged, so a branch's own commits are never on it;
  - it is in the history of the commit being checked, and is not that commit;
  - it is current. On a branch: no commit on main between it and where the branch left main changed a
    shared file, except the landed reviewed change itself: the only such commit, it
    carried `shared/site.json`, and neither the shared files nor that record changed from it to the
    commit being checked. On main: only one did, the change under review.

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
- **Endpoints keep their own review.** An endpoint's hash keeps every file it imports, shared ones
  included, so a change to `site.ts` re-keys the 16 endpoints that read it (`robots.txt` among them), and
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
| **pass (shared; no regression vs sweep)** | The shared unit "site" only: its review still fails, but every target it set out to fix is fixed and every remaining FAIL is a page item that failed at the sweep or measured no worse than main (see "Shared: no regression vs sweep"). | No |
| **block** | It is new, or changed since the gate started, and has no valid PASS for its current hash (no record, a stale one, or a FAIL). | **Yes**, from the moment the gate merges |
| **owes review** | It is unchanged since the gate started and has no PASS yet (no record, or a FAIL from the sweep). | Not yet (see below) |

**"Owes review" ends once the sweep finishes.** It exists so data refreshes and urgent fixes can still
ship while the first sweep's FAILs are being fixed and the endpoints are reviewed. When every template
and endpoint has a PASS, a reviewed pull
request switches `OWES_REVIEW_EXEMPTION` off in `scripts/check-page-reviews.mjs`; from then on every
template and endpoint needs a PASS for its current hash, and the exemption is gone. Fixing a template changes its
hash, so a fixed template blocks until its new version has a PASS: a fix cannot ship unreviewed.

## How a review is run

1. The builder finishes the work and builds the site (`npm run build`). The builder never reviews its own
   template.
2. An independent `checker` agent, with no part in the build, reviews the template, following
   [CHECKER-BRIEF.md](CHECKER-BRIEF.md):
   - serves the build (`npx astro preview --port 4321`) and runs
     `node reviews/tools/shoot.mjs <template> --out <scratch folder> --keep`. For each sample page it saves
     screenshots at 1366 and 375 px in light and dark (full page and first screen) and a `measure.json`:
     page and table widths at 375 px, gaps between stacked blocks and under notes, corner radii in use,
     low-contrast text, dollar figures without cents or with long tails, and figures that disappear with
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
  "builder": { "agent": "git:106a1f7" },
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
- `run` is the id of that agent's run (the agent id Claude Code gives the run, for example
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

## A FAIL means fix and re-review

A FAIL record stays in place. The builder fixes the template (which changes its hash), and a checker
reviews the new version and writes a new record with new screenshots. **Never edit a record by hand** to
change a result, a verdict or a hash, and never edit `_templates-at-start.json`.
