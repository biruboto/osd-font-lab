# OpenGameArt CC0

Select **OpenGameArt CC0** in the Fonts panel to browse 48 faces. **Download
font notice** saves the CC0 terms, creator credits, and links to the original
releases. Each overlay also records its source filename and SHA-256.

| Original release | Faces in Font Lab |
| --- | ---: |
| [Not Jam Font Pack](https://not-jam.itch.io/not-jam-font-pack) | 21 |
| [SG Font Collection by SpicyGame](https://spicygame.itch.io/fonts) | 19 |
| [Nb Pixel Font Bundle 2 by Nimble Beasts](https://nimblebeastscollective.itch.io/nb-pixel-font-bundle-2) | 8 |

## Fit review

The importer reconstructs the original pixel grid from the TrueType outlines.
The file's nominal font size can differ from the visible lettering height. The
import centers the typical capitals at native pixel size in the OSD
cell. Each supplied, supported glyph needs a one-pixel outline margin inside
the 12×18 cell. All selected faces cover A–Z, a–z, and 0–9. Missing punctuation
uses the base font.

Nano Square Outline stores a hollow ring around each glyph body. The importer
recovers the body from inside the ring, including the characters that differ
from regular Nano Square. Font Lab then draws the selected 4- or 8-neighbor
stroke around that body. [SpicyGame's font collection](https://spicygame.itch.io/fonts)

Rechecking the 43 files that originally exceeded the outline margin recovered
**ThickPixels**. Its glyphs have a hollow ring and a one-pixel drop shadow.
Removing both brings the `#` and `%` bodies from 12 pixels wide to 10 and gives
the descenders enough room for the app's stroke. [Nb Pixel Font Bundle 2](https://nimblebeastscollective.itch.io/nb-pixel-font-bundle-2)

The other 42 files exceeded the margin in their glyphs. Four fail on
punctuation alone, with the two Scrawl variants and Faithless exceeding the
width at `#` and NameHereCondensed at `%` and `@`. Third Dimension's faux-3D
artwork combines its face and extrusion into a single drawing. [Not Jam Third Dimension](https://not-jam.itch.io/not-jam-third-dimension-15)

Of the 101 TrueType files reviewed, 42 exceeded the outline margin, 7 produced
glyphs identical to a retained face, and 3 lacked uppercase letters or digits.
GTA2PSX is deferred because the collection's listing leaves the original game
font's provenance unresolved. The report lists each input, and for size and
coverage failures it lists the affected characters. [Per-file audit](opengameart-cc0-audit.json)

## Rebuild

Run from the repository root. The importer defaults to the supplied `cc0 pixel`
folder and accepts another source directory as its first argument.

```powershell
node scripts/import-opengameart-cc0.mjs
python scripts/build-font-previews.py
node scripts/import-opengameart-cc0.mjs --check
python scripts/build-font-previews.py --check
```
