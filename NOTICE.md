# Notices

## Fonts

The site serves two typefaces from its own files. Both are licensed under the SIL Open Font License 1.1.

- Bricolage Grotesque, from the `@fontsource-variable/bricolage-grotesque` package.
- Instrument Sans, from the `@fontsource-variable/instrument-sans` package.

Each package carries the full licence text in its `LICENSE` file.

## Libraries served by the site

The Fax Desk page (`/tools/fax-desk/`) uses three files from `vendor/`, unchanged from the packages their publishers put on npm:

- `pdf-lib` 1.17.1, MIT licence, Copyright (c) 2019 Andrew Dillon. The file also holds pako (MIT and Zlib), tslib (Apache License 2.0), @pdf-lib/standard-fonts (MIT) and @pdf-lib/upng (MIT).
- PDF.js 4.10.38 (`pdfjs-dist`, two files), Apache License 2.0, Copyright 2024 Mozilla Foundation. The worker file also holds OpenJPEG (BSD 2-Clause).

`vendor/LICENSES.txt` has the full text of each of these licenses and every copyright line. The site serves the same text at `/tools/fax-desk/licenses.txt`. `vendor/README.md` and `vendor/vendor.json` give each file's size and SHA-256.

The license of pdf-lib:

> MIT License
>
> Copyright (c) 2019 Andrew Dillon
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Names and logos

The MIT licence covers the code in this repository. It does not cover the names "ClinX" and "ReferralFinderX" or their logos. `public/brand/referralfinderx-mark.svg` is a trademark of its owner and is shown here with permission. Please do not reuse it.

The portrait in `public/founder/` is a photograph of the site's author. It is not covered by the MIT licence. Please do not reuse it.

## Drug names

The names in `reference/fda-ndc/names.csv` are taken from the National Drug Code Directory, a public file of the U.S. Food and Drug Administration (https://www.accessdata.fda.gov/cder/ndctext.zip). `reference/fda-ndc/SOURCE.json` records the day it was downloaded and the SHA-256 of the file. The text is kept as the directory lists it. The FDA has not reviewed or endorsed this site, and a listing in the directory does not mean the FDA has approved a drug.

## Drug prices

The prices in `src/data/nadac/prices.js` are taken from NADAC, the National Average Drug Acquisition Cost, a public file of the Centers for Medicare & Medicaid Services (https://www.medicaid.gov/medicaid/nadac) in the public domain in the United States. `src/data/nadac/about.json` records each file it was made from, with its address, size and SHA-256. No price is changed. CMS has not reviewed or endorsed this site.

## Poverty guidelines

The figures in `src/data/poverty-guidelines/` are taken from the U.S. Department of Health and Human Services' yearly notice in the Federal Register, published at https://www.govinfo.gov and in the public domain in the United States. Each year's file names its notice, the day it was checked and the SHA-256 of the notice's PDF, and stands beside a copy of the notice's text. The copy leaves out the names and telephone numbers of the people to ask. No figure is changed. The Department has not reviewed or endorsed this site.

## Data

The filings dataset shown on the site is published separately under CC BY 4.0.
