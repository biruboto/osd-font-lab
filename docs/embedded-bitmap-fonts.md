# Embedded Bitmap Fonts

Select **Embedded Bitmap Fonts** in the Fonts panel. The library includes 64
overlays from 11 upstream families. Select a face to preview it in the sheet
or HUD and use **Download font notice** to save its licenses and credits.
If you share an exported font, include the downloaded notice with it. The
MCM and PNG exports contain the bitmap and the notice is a separate file.

The ecklf repository credits Tecate/bitmap-fonts for its BDF collection. The
Apache-2.0 declaration covers the Rust crate. The overlays follow the terms
of the original fonts listed below. Each overlay records the source BDF,
revision, license, and path to the local notice. [Pinned ecklf collection](https://github.com/ecklf/embedded-bitmap-fonts/tree/28dd117914b64345abfbe7dff7ce96150bfed593), [Tecate/bitmap-fonts](https://github.com/Tecate/bitmap-fonts)

| Source family | Faces | License and notice |
| --- | ---: | --- |
| Creep | 1 | [MIT](../fonts/data/embedded-bitmap-fonts/licenses/creep.txt) |
| Dina | 13 | [MIT, including Proggy](../fonts/data/embedded-bitmap-fonts/licenses/dina.txt) |
| Dylex | 8 | [CC0 1.0 and the Proggy MIT notice](../fonts/data/embedded-bitmap-fonts/licenses/dylex.txt) |
| Envypn | 2 | [MirOS](../fonts/data/embedded-bitmap-fonts/licenses/envypn.txt) |
| Gohufont | 4 | [WTFPL v2](../fonts/data/embedded-bitmap-fonts/licenses/gohufont.txt) |
| M+ Bitmap | 11 | [M+ Bitmap license](../fonts/data/embedded-bitmap-fonts/licenses/mplus.txt) |
| Orp | 4 | [Public-domain statement and the ProFont MIT notice](../fonts/data/embedded-bitmap-fonts/licenses/orp.txt) |
| Lemon and Uushi | 3 | [WTFPL v2](../fonts/data/embedded-bitmap-fonts/licenses/phallus.txt) |
| Progsole | 1 | [MIT, including Proggy](../fonts/data/embedded-bitmap-fonts/licenses/progsole.txt) |
| Spleen | 3 | [BSD 2-Clause](../fonts/data/embedded-bitmap-fonts/licenses/spleen.txt) |
| Tamzen | 14 | [Tamzen and Tamsyn permissions](../fonts/data/embedded-bitmap-fonts/licenses/tamzen.txt) |

## Selection

The importer extracts the 89 characters supported by the lettering overlay,
including both cases, digits and the supported punctuation. It keeps the source
pixels and centers the visible capitals using the same baseline rule as the
Hoard of Bitfonts import. Every retained face fits the 10×16 ink area inside
the 12×18 cell. Dylex at 10×20 and 14×14 and Spleen at 12×24 and larger exceeded
the outline margin. The labels can show a larger BDF bounding box where its
extra rows or columns contain padding or characters outside the OSD subset.
Creep's four-pixel capitals sit near the left of its seven-pixel advance.
The importer moves the face two pixels right in the OSD cell to center those
capitals while preserving each glyph's position relative to the rest of the face.

The initial selection leaves several groups open for a later review.

| Upstream families | Reason |
| --- | --- |
| Bitocra, Terminus | OFL with Reserved Font Names. A converted release needs distinct names and an OFL distribution workflow. |
| Gomme | The BDF declares CC BY-NC-SA 4.0. |
| JMK, Tewi, Xbmicons | The reviewed source materials identify GPL terms. Tewi lists a font exception and Xbmicons supplies icons. |
| Artwiz, Cherry, CtrlD, Haxor, Kakwa, Knxt, Lokaltog, Peep, Scientifica, Trisk | The exact upstream version or all applicable permissions still need verification. |

## Rebuild

Check out the pinned ecklf revision and pass the checkout path to the importer.
The importer verifies each reviewed BDF using SHA-256 with normalized line
endings. Builds use local inputs. [Reviewed source list](../fonts/embedded-bitmap-sources.json)

```powershell
$checkout = 'path/to/embedded-bitmap-fonts'
python scripts/import-embedded-bitmap-fonts.py $checkout
python scripts/build-font-previews.py
python scripts/import-embedded-bitmap-fonts.py $checkout --check
python scripts/build-font-previews.py --check
```
