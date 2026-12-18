# Composing a glyph

Type a layout first, followed by its parts in reading order. For an enclosure, type the outer part first. A part can itself be another layout. Spaces between parts are optional.

| Input | Expanded form | What it draws |
| --- | --- | --- |
| `LR日月` | ⿰日月 | 日 beside 月, as in 明 |
| `UD木LR木木` | ⿱木⿰木木 | One tree above two more, as in 森 |
| `RD广LRKO` | ⿸广⿰KO | 广 around the letters K and O |
| `OD門日` | ⿵門日 | 日 inside 門 |
| `LLπЖ☆` | ⿲πЖ☆ | A Greek letter, a Cyrillic letter and a star |
| `RP明月木` | 🔄明月木 | Replace 月 in 明 with 木 |
| `SU明日` | ㇯明日 | Remove 日 from 明 to leave 月 |

The two-letter shortcuts are case-insensitive. To draw letters that form a shortcut, separate them with a space or put a backslash before the first one. Both `LR L R` and `LR\LR` put L next to R. Use `\⿰` for a literal layout mark and `\\` for a literal backslash.

## Layout reference

| Shortcut | Symbol | Parts | Layout |
| --- | --- | --- | --- |
| LR | ⿰ | 2 | Left, right |
| LL | ⿲ | 3 | Left, middle, right |
| UD | ⿱ | 2 | Top, bottom |
| UU | ⿳ | 3 | Top, middle, bottom |
| RD | ⿸ | 2 | Surround from the upper left |
| RU | ⿺ | 2 | Surround from the lower left |
| LD | ⿹ | 2 | Surround from the upper right |
| LU | ⿽ | 2 | Surround from the lower right |
| OD | ⿵ | 2 | Surround from above |
| OU | ⿶ | 2 | Surround from below |
| OR | ⿷ | 2 | Surround from the left |
| OL | ⿼ | 2 | Surround from the right |
| OC | ⿴ | 2 | Enclose on all four sides |
| XX | ⿻ | 2 | Overlay both parts |
| MI | ⿾ | 1 | Mirror left to right |
| RO | ⿿ | 1 | Rotate 180° |
| SU | ㇯ | 2 | Base, part to remove |
| RP | 🔄 | 3 | Base, part to replace, replacement |

## How the preview works

The composer arranges glyphs inside a square using the [Unicode ideographic description grammar](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-18/#G28626). The shortcuts follow [zi.tools](https://zi.tools/?secondary=ids). Mixed-script compositions, escapes and the [replacement operator](https://nightfurysl2001.github.io/bai-ids/) extend the Unicode grammar. Sharing a sequence preserves its structure. Creating an entry does not assign a new Unicode code point.

The catalog looks for an existing entry first. A match such as `LR冫石` displays the finished 㓈 (U+34C8). Component colors apply to new compositions.

For custom designs the composer places [GlyphWiki strokes](strokes.md) and draws their outlines using KAGE. A component can change shape depending on its position. Compare [LR广纟](https://fleroxatin.github.io/han-index/?ids=LR广纟) with [LR纟广](https://fleroxatin.github.io/han-index/?ids=LR纟广). On the right, 纟 ends with a horizontal stroke. On the left, it ends with a rising stroke. For compositions made entirely of KAGE paths, the saved entry includes a **Download SVG** link in References.

For letters, symbols and components without usable stroke data, the composer measures ink in the selected typeface. Each part fits its own area of the square, including inside nested or mirrored layouts. If the typeface is still loading, the preview adjusts once it arrives. PNG export waits for the selected fonts and uses the same measurements. Unusual symbols outside the bundled fonts depend on installed font coverage. A PNG preserves the appearance on other devices.

Replacement and subtraction search one matching component at a time, starting with explicit parts and then consulting the catalog. If replacement cannot find the part, spell out the base, for example `RP⿰日月月木`. When a stroke group cannot be separated structurally, subtraction approximates it using a cutout. The preview can be inaccurate when the deleted part differs in size or position from its standalone shape.

To keep previews responsive, the composer accepts up to 255 nodes, 32 nested levels and 2,048 UTF-16 code units in a single expression.
