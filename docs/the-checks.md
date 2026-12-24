# The checks

**In short:** six checks run before anything is published. The fifth reads the finished site, file by file, and fails if a page breaks one of the site's promises. A rule that is only written down gets forgotten; a rule that fails the build does not.

## The six checks, in order

| Command | What it confirms |
|---|---|
| `npm run check:data` | The copied dataset is byte for byte what was copied in (each file's fingerprint matches `SOURCE.json`), and it has the files, columns, forms and units the site expects |
| `npm run check` | The types in every page and script are sound. A figure drawn without a source link fails here |
| `npm test` | The tests pass. Many read the whole dataset, not a sample |
| `npm run build` | Every page builds. A form the site does not know, or a drug code with no line in the FDA names file, stops it here |
| `npm run check:dist` | The built site keeps its promises (below) |
| `npm run check:changes` | Against a build of the site as last published: the words and numbers readers see that changed have a review record, or only data moved. See `reviews/README.md` |

## What the scan of the built site fails on

`scripts/check-dist.mjs` reads every file in `dist/`. It has no dependencies and reads HTML with its own careful tag scanner.

**Anything from outside the site**
- A script, image, stylesheet or font loaded from another address.
- A script that opens a network connection. The one exception is the article's demo, whose single call goes to an address that cannot exist, to show that nothing leaves the browser.
- A library file from `vendor/` that differs by one byte from the copy written down in `vendor/vendor.json`, or that a page other than the Fax Desk loads.
- A script that names a store in the browser. There are two exceptions, each for one page, one record and only when a person asks: Schedule Designer may keep where a file is, and Pharmacy Payments may keep the column headings a person chose.

**Anything that weakens the page security policy**
- An inline script or style, a `style` attribute, or an `onclick`-style attribute. One block is let through: the data a page gives search engines, which the browser does not run. The scan reads it and fails on a malformed block or one that names a page the site does not have. See [Being found](being-found.md).
- A page without the policy tag, or with one that differs from `public/_headers`.
- A `form` anywhere but the contact page, or an `iframe`, `object`, `embed` or `base` element.

**Anything that breaks the site's voice**
- The ranking words `highest`, `lowest`, `worst`, `best` or `top` in page text.
- An email address other than the contact address.

**Anything a reader would trip on**
- A link or `#anchor` that leads nowhere.
- A page without exactly one main heading, a title, a description or a language.
- A table without a caption.
- A linked figure touching the word beside it.

**Search engines told two different stories**
- `robots.txt`, each page's own "do not list" tag and the maps that `sitemap.xml` names must agree: either the private preview (nothing listed) or the public site (everything listed once, in the map of its kind, except "page not found" and the contact form's answer pages).
- A "Draft wording" tag on a public build.
- An About page that does not link every page in the main menu and every tool. The About page builds its list from the menu, so this fails only if someone breaks that link.
- A page whose canonical address is not its own, or a missing link-preview picture.

**A stale place to report a security problem**
- `/.well-known/security.txt` tells a person who finds a security problem whom to write to. The scan fails if the file is missing, names no contact, has no end date (its `Expires` line), or has one fewer than 30 days away. The message says which file to open and gives a line to write. The rule is in `scripts/security-txt.mjs`.
- The same file not served as plain text, or naming a page of this site that the build did not produce.

**Anything that would slow moving between pages** (`scripts/speed-rules.mjs`)
- The year-long caching rule for `/_astro/*` missing or changed, a file there not named after its contents, a `Cache-Control` on any path but those files, the icons and pictures, and the search index, or the search index without its `no-cache` (its name never changes, so a browser must ask each time; the host joins the values of two rules, so a wider rule would reach them too).
- The rules for fetching a page ahead (`public/speculation-rules.json`) asking for anything but a fetch or a page prepared on pointing, preparing a Scorecard drug list, reaching a tool page, the no-PHI article or its demo, the check-a-page article, a contact page, the search page, a preview, an unlisted page, `/api/`, `/mcp`, `/give`, a download, an address with a query or any file that is not a page, or no longer reaching ordinary pages. `_headers` must name the rules on every page and remove them on the pages that must not start a fetch.
- A rule that fetches without the reader pointing, unless it picks links marked `data-fetch-ahead`; a page in `src/lib/fetch-ahead.json` naming more than two pages, a page outside the site or one that is never fetched ahead, or a page the build does not have or that the page's content does not link.
- The search box's output holding anything as built (its script fills it from what is typed, so the standard's check skips its text).
- A page over the ceiling for its kind: its HTML in kilobytes, or the number of files it asks for as it loads. The ceilings are in the same file, about a fifth above the largest page of each kind when they were set, with what main measured beside each.

## The drug pages get their own scan

`scripts/check-drug-pages.mjs` reads every built drug page. It fails if a page shows a claim count of 1 to 5, if its rows do not match its download, or if the search tools are not hidden for readers without scripts.

`scripts/check-table-head.mjs` reads the stylesheets of two built pages, one whose tables cannot be sorted and one with a table that can. It fails if the header cells would not share one type: small, weight 600, muted. Run by hand with `--browser <folder with playwright-core>`, it also opens both pages in a browser, light and dark, and compares what the browser computes.

## Checks that are run by hand

Before a release the pages are also put through Lighthouse and axe-core (accessibility and speed, light and dark, phone and desktop), walked through with a keyboard, and opened in Firefox and in Safari's engine. These need a browser, so they are not part of the build.

`node tests/browser/fax-desk.mjs <folder with playwright-core>` runs the Fax Desk in a browser after a change to the tool, or to a library it uses. No server runs: the browser asks for an invented address and the test answers from the build. It splits, joins and saves invented files by keyboard and by mouse and reads what was saved with other programs. It fails if the page makes a request once it is ready, writes to storage or the console, still holds a file name or a word of a page in memory after the desk is cleared, takes away a page nobody chose, calls a page it could not draw blank, or brings a fax back when the page is opened again with the Back button.

`node tests/browser/rebate-cash.mjs <folder with playwright-core>` does the same for Rebate Cash. It fills the boxes from the keyboard alone, for a clinic that buys first and for one that restocks a pharmacy later, and compares the answer, the copied text and the printed sheet with a sum worked out by hand. It fails if a wrong box is not marked, if a page the browser kept shows the last figures again, if the page makes a request once it is ready or writes to storage or the console, or if the page is wider than a phone's screen.

`node tests/browser/sliding-fee.mjs <folder with playwright-core>` does the same for Sliding Fee. It types a family from the keyboard alone and compares the percent, the class and the printed sheet with a sum worked out by hand. It sets up a schedule, saves its file, opens the file again, and gives the page a damaged file and one that is not its own. It types schedules that differ from HRSA’s manual on each point the page compares, and fails if a note is missing, shows where nothing differs or stops the saving. It types the slips a clerk can make (every pay of a kind read the wrong way, an hourly rate, another place than the file’s, limits such as 10 for 100) and sets the clock past the end of the year, and fails if one goes by without its question or an ordinary family gets one. It fails if the sheet runs past one page with every box full, if a page the browser kept shows the last family again, if the page makes a request once it is ready or writes to storage or the console, or if the page is wider than a phone's screen.

`node tests/browser/presses.mjs <folder with playwright-core and browsers>` presses a result in the box that finds a health center’s picture, and a line in the contents bar of a long page, in Safari’s engine, with a mouse and with a finger. Run it after a change to either, or to anything else that closes when focus leaves it. A press there hands focus to the page and not to the link, so a list that closes when focus leaves can be gone before the press ends.

`scripts/poverty-guidelines.mjs` holds the poverty guidelines to the saved copy of their notice: every figure, date and quotation. It is part of `npm run check:data`, and its first lines say how to add a year.
