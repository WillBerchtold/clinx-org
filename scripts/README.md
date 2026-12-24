# Tools that run outside the pages

None of these ship to a reader's browser. They run when the site is built, checked, refreshed or published.

| File | When it runs | What it does |
|---|---|---|
| `sync-data.mjs` | `npm run sync` | Copies a dataset version in and records a fingerprint of each file |
| `dataset-shape.mjs` | Used by the two scripts around it | The files, columns, forms and units the site expects. Refuses a copy that holds a claim count of 1 to 5 |
| `check-data.mjs` | `npm run check:data` | Confirms each copy (the dataset, the bills tables, the program for assistants) is byte for byte what was copied in |
| `sync-bills.mjs` | `npm run sync:bills` | Copies the bills table and the calendar table in from the `clinx-340b-bills` folder and records a fingerprint of each file |
| `bills-shape.mjs` | Used by `sync-bills.mjs` and `check-data.mjs` | The columns, roles, steps and links the site expects of the bills table, and the columns, kinds and links it expects of the calendar table |
| `bill-family.mjs` | `node scripts/bill-family.mjs <bills folder> <laws folder>` | Compares the saved texts of the state contract pharmacy bills and laws and writes the bill family tree (`src/data/bill-family/340b-bill-family.json`) |
| `saved-text.mjs` | used by `bill-family.mjs` | Leaves a saved page's menus, headers, footers and margin numbers out of a bill's or a law's text before its words are counted |
| `save-congress.mjs` | By hand | Saves the bills table's rows of the 119th Congress to `src/data/congress-119/bills.json`, which `/bills/congress-119/` uses if the table ever stops holding them |
| `sync-mcp.mjs` | `npm run sync:mcp` | Copies the program that answers AI assistants in from the `clinx-mcp` folder and records a fingerprint of each file. Refuses a file a web host could not run |
| `make-mcp-engines.mjs` | By hand, with the `clinx-mcp` folder, after a change to the arithmetic of Rebate Cash or Sliding Fee | Writes the pages' arithmetic as plain JavaScript for the program that answers AI assistants, so there is one arithmetic and not two |
| `usage/mcp-usage.mjs` | `npm run usage:mcp` | Prints how the door for assistants is being used: counts by kind, read from the host with a read-only token. No words typed and no addresses are in them |
| `check-live-mcp.mjs` | `npm run check:live`, by hand after a publish | Asks the published door for assistants real questions through each of its tools and fails if an answer disagrees with the published tables or health centers files |
| `sitemap.mjs` | After every build | Writes the list of pages search engines may read: an index and its two maps. Writes none while the site is a private preview |
| `sitemap-dates.mjs` | In the jobs that publish, after the checks | Puts into the two maps the day each page's own words last changed, from the live maps and the site as last published. A page with no known day has none (`docs/being-found.md`) |
| `sitemap-files.mjs` | Used by `sitemap.mjs`, `sitemap-dates.mjs`, `indexnow.mjs` and `check-dist.mjs` | How the site map's files are named, written and read, and which pages are single records |
| `indexnow.mjs` | Around every publish (`deploy/publish.sh`), or by hand | Tells Bing and the other IndexNow engines about new pages, with the public key in `public/<key>.txt`. `send --all` sends every page once |
| `standalone.mjs` | After every build, and `npm run standalone` | Writes the standalone copy of Schedule Designer (one HTML file with its styles, script and fonts inside it) and its checksum file |
| `check-dist.mjs` | `npm run check:dist` | Reads the built site and fails if a page breaks one of the site's promises |
| `single-file.mjs` | By hand, after a build: `node scripts/single-file.mjs file-check` | Packs a tool page into one file that holds the whole tool and can open no connection. With `--version`, `--made` and `--write` it makes the saved copy in `public/` and records its fingerprint in `src/lib/saved-copies.json`. Without them it says whether the copy on record is what the build gives now. The copy is not remade by a build, so it stays the same until someone replaces it on purpose |
| `security-txt.mjs` | Used by `check-dist.mjs` | The rule for the file that says where to report a security problem: it is there, names a contact, and its end date is at least 30 days away |
| `check-drug-pages.mjs` | `npm run check:dist` | The same, for the drug pages: no small claim count, rows match the download |
| `check-table-head.mjs` | `npm run check:dist`; with `--browser <folder with playwright-core>`, by hand | Fails if the header cells of a table that can be sorted and of one that cannot would differ in size, weight or colour. From the stylesheets of two built pages; with `--browser` it also compares what a browser computes, in the light and the dark scheme |
| `registry-reach.mjs` | By hand; nothing runs it on a schedule | Counts where each contract pharmacy is, against the site that uses it, from one full day of the public registry history, and writes `src/data/registry/reach.json`. It keeps counts and pharmacy names, and no person's name. To count a newer day: in a copy of [the registry history](https://github.com/WillBerchtold/clinx-340b-registry) run `python3 -I tools/history.py latest day.json`; here run `node --max-old-space-size=8192 scripts/registry-reach.mjs <path to day.json>`; read the rows that changed; then bring the totals in `tests/reach.test.ts` and the figures in `reviews/claims-tables/registry-reach.json` to the new day |
| `refresh/` | Once a month | Pulls the federal registry export and the FDA directory, compares, rebuilds |
| `cost-reports.mjs` | By hand, when CMS replaces its file of health center cost reports (every quarter) | Writes `src/data/medicare-cost-reports/` from CMS's tables and its area factor files, both unpacked beforehand: a few figures of every full report since 2019, with the name and city on it, for `/health-centers/cost-per-visit/`. It never reads the worksheet with people's names. `check:data` checks the result |
| `ohio-grants.mjs` | By hand, when Ohio replaces a health center's workbook | Writes the federal grant number that goes with each Ohio health center's 340B ID, from a saved copy of HRSA's 340B list. The page `/scorecard/oh/health-centers/` joins on it, and the build stops if a workbook has no row |
| `ri-grants.mjs` | By hand, when Rhode Island adds a health center's filing | Writes the federal grant number that goes with the 340B IDs on each Rhode Island health center's form, from a saved copy of the same list. The filing and the health center's record link to each other by it, and the build stops if a filing has no row |
| `picture-sites.mjs` | By hand, when HRSA's list of sites changes | Makes the clinic picture's `sites.csv` again from a saved copy of the list ([how](../docs/the-monthly-refresh.md#the-clinic-picture)) |
| `picture-people.mjs` | By hand, once a year, when the Census Bureau publishes a new five-year survey | Makes the clinic picture's figures for the people of each ZIP area, each state and the country again from the survey's saved files. `--list <last year>` prints their addresses |
| `reference/build-fda-ndc.mjs` | Once a month, or by hand | Rebuilds the drug names file from the FDA directory |
| `nadac-prices.mjs` | By hand, about once a month: `--get <empty folder>`, then the saved files | Makes the copy of Medicaid's public drug price list (NADAC) that Pharmacy Payments reads, in `src/data/nadac/`, with a record of the files it came from. `--check` compares the copy with its record |
| `deploy/publish.sh` | Only when a person publishes | Publishes `dist/` with one pinned tool |
| `brand/build.mjs` | By hand, and when the site is built | Draws the ClinX wordmark, mark and tab icon from one set of letter shapes ([how](brand/README.md)) |
| `brand/make-share-cards.mjs` (with `share-cards.json` and `share-cards.html`) | A script, by hand, when a card's words or look change; the bills refresh, when its figures move | Draws the link-preview pictures of the site's sections into `public/brand/share/` |
| `brand/repo-cards.html` | By hand | The drawing behind the three repository pictures |

The check scripts have no dependencies on purpose: a check should not rest on the thing it checks.

More: [The checks](../docs/the-checks.md), [The monthly refresh](../docs/the-monthly-refresh.md), [Publishing](../docs/publishing.md).
