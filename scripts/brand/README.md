# The brand drawings and how to redraw them

The rules for using them are in [`docs/brand.md`](../../docs/brand.md). This page is about making the files.

| File here | What it is |
|---|---|
| `outlines.mjs` | The shapes of the five letters of "ClinX", read once from Bricolage Grotesque at weight 800. Data only |
| `build.mjs` | Draws the wordmark, the mark and the tab icon from those shapes. The site's header uses it too (`src/components/Wordmark.astro`) |
| `share-cards.json`, `share-cards.html`, `make-share-cards.mjs` | The pictures a link to a page of clinx.org shows when shared: the words of each card, the one template that draws them, and the script that saves them |
| `repo-cards.html` | The pictures the three repositories show when shared |

## The drawings (SVG)

```bash
node scripts/brand/build.mjs
```

It needs nothing installed and writes `public/favicon.svg` and, in `public/brand/`, the two wordmarks, the two marks and the square mark. Change a colour or a shape in `build.mjs`, run it again, and every drawing follows.

## The pictures (PNG)

These are made from the drawings by hand, with any tool that turns an SVG into a PNG. With `rsvg-convert`:

```bash
cd public/brand
rsvg-convert -w 512  clinx-mark.svg        -o clinx-mark-512.png
rsvg-convert -w 1024 clinx-mark.svg        -o clinx-mark-1024.png
rsvg-convert -w 1024 clinx-mark-square.svg -o clinx-mark-square-1024.png
rsvg-convert -w 180  clinx-mark-square.svg -o ../apple-touch-icon.png
rsvg-convert -w 32   clinx-mark.svg        -o ../favicon-32.png
rsvg-convert -w 192  clinx-mark-square.svg -o ../../src/copilot-agent/color.png
sed 's/fill="#[0-9a-fA-F]*"/fill="#ffffff"/g' clinx-mark.svg | rsvg-convert -w 32 -o ../../src/copilot-agent/outline.png
```

The last two are the icons of the agent file for Microsoft Copilot: the mark on its square, and the mark alone in white on nothing.

`public/favicon.ico` holds the mark at 16, 32 and 48 pixels for older browsers; ImageMagick joins three PNGs into one: `magick 16.png 32.png 48.png favicon.ico`.

## The cards

Run `npm ci` first, because the cards load the typefaces from `node_modules`. The share cards are drawn by a script; the repository cards are opened in a browser window of the stated size and saved by hand.

- The share cards: one for the home page, one for each section of the site, and one for a page that needs its own (the list and the words are in `share-cards.json`). The first card in the list whose path fits a page is used, so a page's own card stands above its section's. `"size": "large"` draws a card with larger words, for a phone. The home card is the top of the home page: its dark band, its headline and its map, drawn by the page's own code (`src/lib/home-pictures.ts`); draw it again when the health center reports or the list of sites change, or when the home page's headline does. Run `node scripts/brand/make-share-cards.mjs <folder with playwright-core>` and the pictures, 1200 by 630, are written to `public/brand/share/<id>.png`. The note at the top of the script says what it needs: Node, `npm ci`, a folder with `playwright-core`, and a Chromium headless shell. Nothing of this becomes a package of the site; the pictures are committed. When the bills, notices or calendar tables move a figure a card prints, the daily bills refresh draws the cards again on its own (with the locked `playwright-core` in `scripts/brand/tools`) and commits them with the tables. The figures of the two AI in Healthcare cards come from that section's records in `src/lib/`: when a label, law or document is added there, draw the cards again in the same change. A page uses the card of its section (`src/lib/share-cards.ts`), and `npm run check:dist` fails if a page names a picture that is not one of the cards, or one that is not 1200 by 630.
- `repo-cards.html#clinx-340b`, `#clinx-radar` and `#clinx-org` at 1280 by 640 become `public/brand/card-clinx-340b.png` and so on. Each is then uploaded by hand in that repository's settings on GitHub, under Social preview.

## Check by looking

After any change, look at the mark at 16, 32 and 64 pixels on a light and a dark background, and at the header on a phone and a desktop in both themes. A drawing that passes every check can still look wrong.
