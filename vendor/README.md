# Libraries the site serves itself

Three files, each byte for byte the file its publisher put on npm. Only the Fax Desk page
(`/tools/fax-desk/`) loads them, from this site, and nothing is loaded from anywhere else.

`vendor.json` holds the package, version, license, size and SHA-256 of each file. A test and
`scripts/check-dist.mjs` both stop if a file no longer matches its line. Two files of PDF.js are renamed from
`.mjs` to `.js`, so that the server gives them a script's type. Nothing inside them is changed.

| File | From | License |
| --- | --- | --- |
| `pdf-lib.min.js` | `pdf-lib` 1.17.1, `dist/pdf-lib.min.js` | MIT, Copyright (c) 2019 Andrew Dillon |
| `pdfjs.min.js` | `pdfjs-dist` 4.10.38, `build/pdf.min.mjs` | Apache License 2.0, Copyright 2024 Mozilla Foundation |
| `pdfjs.worker.min.js` | `pdfjs-dist` 4.10.38, `build/pdf.worker.min.mjs` | Apache License 2.0, Copyright 2024 Mozilla Foundation |

The pdf-lib file holds four more libraries: pako 1.0.11 (MIT and Zlib), tslib 1 (Apache License 2.0),
@pdf-lib/standard-fonts 1.0.0 (MIT) and @pdf-lib/upng 1.0.1 (MIT). The PDF.js worker file holds OpenJPEG
(BSD 2-Clause).

`LICENSES.txt` has the full license texts and copyright lines of all of them. The site serves it at
`/tools/fax-desk/licenses.txt`, and the Fax Desk page links to it.

To move to a newer version: take the file from the npm package, replace it here, change its line in
`vendor.json`, and bring `LICENSES.txt` up to date. Then run `npm test`, `npm run build`, `npm run check:dist` and the browser test in
`tests/browser/fax-desk.mjs`.
