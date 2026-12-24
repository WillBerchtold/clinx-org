# The monthly refresh

**In short:** once a month a scheduled job brings two things up to date: the copy of the federal 340B registry and the drug names from the FDA's directory. It rebuilds the site and runs every check. If anything looks wrong it stops, opens an issue and leaves the live site exactly as it was.

The state filings are not part of this job. They change only when a new version of the dataset is released and copied in with `npm run sync`.

## When it runs

At 09:17 UTC on the 3rd of each month, or when a person starts it by hand. The schedule is in `.github/workflows/refresh.yml`.

## The five steps

The steps live in one script, `scripts/refresh/refresh.sh`. The script never publishes and never commits; it only says whether the run passed.

| Step | What happens | If it goes wrong |
|---|---|---|
| 1. Pull the export | The [clinx-radar](https://github.com/WillBerchtold/clinx-radar) tool downloads the registry's public daily export, once | No export: the run stops (exit 4) |
| 2. Make the snapshot | The export is cut down to a small dated file for one state, with every personal field left out | |
| 3. Compare | The new snapshot is compared with last month's and a change report is written | An unusual amount of change: the run stops so a person can read the report (exit 3) |
| 4. Drug names | The FDA's National Drug Code Directory is downloaded once and the names file is rebuilt | Directory not reachable (exit 5), or an unusual amount of change (exit 3): the run stops and nothing is written |
| 5. Rebuild and check | The site is built and every check runs, the same checks as before any publish | Any failed check stops the run |

"Unusual" has a plain meaning in each case: for example, the FDA directory shrinking by more than a tenth, or many codes changing at once. A big change may be real. It may also be a broken download. A person decides, not the script.

## What happens after the steps

```mermaid
flowchart LR
  refresh["refresh<br>the five steps"] -->|full pass| publish["publish<br>only if switched on"]
  publish --> record["record<br>keep the snapshot<br>and the names"]
  refresh -->|anything else| issue["open an issue<br>live site unchanged"]
```

- **publish** runs only after a full pass, and only when the repository variable `PUBLISH_ENABLED` is `true`. It publishes the very files the checks passed on.
- **record** runs only after a publish. It commits the new snapshot, the day of the refresh and the drug names, so next month has something to compare with.
- **report-failure** opens an issue that says the refresh did not pass, nothing was published and the live site is unchanged.

## The raw export never enters the repository

The registry's export names people: each entity's contacts. The site has no use for them.

- The export is kept in a temporary folder outside the repository and deleted however the run ends.
- It is never uploaded, logged or committed.
- Only the snapshot leaves the job. It holds no person's name, phone number or email. `refresh/snapshots/` is where the snapshots are kept.

## Proving that a failure publishes nothing

A safety rule that has never been tried is a hope. The job can be started by hand with a "force a failure" box ticked. Every step and check then runs and passes, and the run fails on purpose at the end (exit 9). The drill shows that a failed run publishes nothing and opens its issue.

## The clinic picture

The clinic picture (`/health-centers/picture/`) is no part of the monthly job. Nothing is kept for a single health center: the build cuts each page from the yearly reports in `src/data/health-centers/records` and the national files in `src/data/health-centers/picture`. `SOURCE.json` there names each source, its date and the fingerprint of each file, and `npm run check:data` compares them.

| When | What to do |
|---|---|
| HRSA publishes a new year of reports | Copy the reports in as for the other health center pages. Move the years on in `PICTURE_YEARS` (`src/lib/clinic-picture-shared.ts`); a test fails until that is done. Who has a page follows by rule. |
| HRSA's list of sites changes | Save the list and run `node scripts/picture-sites.mjs <the file>`. It makes `sites.csv` again. Sites without a point are counted under the map. |
| The Census Bureau publishes a new five-year survey (most Decembers; the one for 2021 to 2025 is due in January 2027) | `node scripts/picture-people.mjs --list 2025` prints the address of each file. Save them in one folder and run `node scripts/picture-people.mjs <folder> 2025`. It makes `people.json` and the survey's columns of `zip-areas.csv` again. Then change the survey's years in `src/scripts/clinic-picture/draft/need.ts`; a test fails until that is done. |
| The Census Bureau draws new ZIP areas (after each ten-year census) | Make the files below again, from the same edition. |

Both scripts work from saved files and fetch nothing. They bring `SOURCE.json` up to date, and stop if a column is not what it was.

The other files were made outside this repository and change about once in ten years. Their sources are in `SOURCE.json`: `zcta` and `rel` for `outlines.br` and the first eight columns of `zip-areas.csv`; `map-lines`, `land` and `map-abroad` for `surroundings.br`; `towns` for `towns.csv`. The Census Bureau has new water, roads and town lists each year, but no count on the page needs them.

After any change to these files, `tests/clinic-picture/national.test.ts` fails, because it holds fingerprints of three pages. Look at the three pages, then set the new fingerprints.

## The FDA names, by hand

After a new dataset version with new drug codes, the names file can be rebuilt without waiting for the month:

1. Download https://www.accessdata.fda.gov/cder/ndctext.zip and unpack it into a new, empty folder outside this repository.
2. Run `node scripts/reference/build-fda-ndc.mjs <that folder> <today, YYYY-MM-DD> <the zip> [--report <file.md>] [--accept-changes]`.
3. Read the counts and the changes it prints, then run the checks.

Every added, changed, kept and dropped name is listed in the report. `--accept-changes` is for the case where a person has read the report and the unusual change is real.

The directory's files are data. The script copies their text as listed and runs nothing from them.

## Record Reader, by hand

[Record Reader](https://clinx.org/tools/record-reader/) is held to published rules that change, so it has checks of its own. No job runs them.

| When | What to do |
|---|---|
| After any change to the page | Build, then run `node tests/browser/record-reader.mjs <folder with playwright-core>`. With `--samples <list.json>` it also opens every record in a list. |
| January and July | Look at the current version of [C-CDA](https://hl7.org/cda/us/ccda/) (5.0.0 in December 2026) and of [HL7 Terminology](https://terminology.hl7.org/) (7.5.0). If one has moved, read the four guidance pages the tool names again, then the lists in `engine/words.ts` and `engine/entries.ts`. |
| January | Fetch the public sample records again, outside this repository, and run the browser test over them. Compare how many flags and unmatched entries it finds with the year before. |
| January, and after a large browser release | Print the invented record and one with a wide table in Chrome, Safari and Firefox. Look for the patient on every page, the page numbers, and whole words at the right edge. |
| When the [test method for transitions of care](https://healthit.gov/test-method/transitions-care/) changes | Read the sentence about showing a record again. The page points to it. |

## Who can act when a state law is broken, by hand

`/laws/when-broken/`, the part of each state's page with the same name and the letters in Word rest on two things a person reads: the dataset's table `state-laws-who-can-act.csv`, and `src/data/when-broken/when-broken.json` in this repository. No job reads them.

**Each month**

1. **The complaint pages.** Open each `complaint_url` of the table. Is it still the page where this office takes complaints? A page that moved is corrected in the dataset, and comes here with `npm run sync`.
2. **The courts.** For each entry under `standings`, look for a later ruling, and look for a first one on the laws that have none. Print a ruling only after reading the paper itself. A new entry needs the day, one line for the table (`cell`), one for the state's page (`lead`, `say`), the paper under `papers`, and the words it rests on. An order that stops a law for some companies has `standing` set to `ordered`; the rules on deliveries and payment take it from there too. Then set `courts` to the day you looked, even when nothing changed.

**Once a year, in December**

1. **The sections of the state codes** are reread in the dataset, as its Methods describe.
2. **The federal part.** Open 42 CFR part 10, the list of penalty amounts and 42 CFR part 423, compare each passage under `federal`, and set `read` to that day. The penalty amount changes every year. Open [HRSA's page on the dispute process](https://www.hrsa.gov/opa/340b-administrative-dispute-resolution) in a browser, since it refuses software, and compare the two passages under `start` and the date at its foot.

Three lists in the file follow the dataset's table, so look at them when it changes. `notEnforcing` names the laws whose office writes rules or decides a detail and is not said to enforce the law: a new one of that kind goes in, and one leaves when its rule has been read. `whole` holds a sentence in full where the table has it in parts. `letters` holds the passage each letter quotes, with its section under `at`. When a later act in the table sets a section that a letter quotes, the build stops until the entry says what became of the words: `rewrittenBy` names the act that wrote them again, and that law then has no letter; `stands` names the act that left them alone, with the saved text they stand in.

The build stops when a law's own words or its open points change under an entry of the file, and says which law. Read the law again, correct the entry, and only then set its new fingerprint.
