# Han Index data

The Unicode and private-use tables have 107,735 records. The [zi.tools forms](zi.md) and [IVD variants](ivs.md) are indexed separately. It covers the assigned CJK unified
and compatibility ideographs in [Unicode 18.0.0](https://www.unicode.org/versions/Unicode18.0.0/)
and the unstarred entries in a specific version of the BabelStone private-use
table. Unencoded ideographs have no exhaustive worldwide registry.

| Collection | Records | Records with a complete IDS |
| --- | ---: | ---: |
| Unicode 18.0.0 | 102,999 | 102,641 |
| BabelStone Han PUA 1.473 | 4,736 | 4,496 |
| Total | 107,735 | 107,137 |

## Unicode data

The builder expands the assigned ranges in [UnicodeData.txt](https://www.unicode.org/Public/18.0.0/ucd/UnicodeData.txt)
and checks the exact set against both `kTotalStrokes` and `kRSUnicode` in
[Unihan.zip](https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip). It preserves
each compatibility character as its own record. Each entry uses the total
stroke count and first listed radical number. The radical number groups
variant forms under their Kangxi radical.

The [Unihan field descriptions](https://www.unicode.org/reports/tr38/) explain
the scope of each property. All 102,999 entries have a stroke count and radical,
44,355 have Mandarin readings from `kMandarin`, and 23,310 have English glosses
from `kDefinition`. The optional readings table covers 59,091 characters with
at least one of `kJapanese`, `kCantonese`, `kHangul` or `kKorean`. Korean
readings use Hangul without source tags when available, with romanized
`kKorean` as a fallback. Missing text fields are empty strings.

Copyright © 1991–2026 Unicode, Inc. See the [Unicode License v3](../data/LICENSE-Unicode.txt).

### Variant navigation

The optional [Unihan variant table](https://www.unicode.org/reports/tr38/#N10211)
links 18,215 characters through 22,096 directed, labeled links. A pair can be
related in several ways. For example, 龍 links to 竜 as both a modern Japanese
form and a character with overlapping meaning. Each label retains its own
targets. A look-alike can have a different meaning.

The builder reads all eight fields in `Unihan_Variants.txt` and the
`kCompatibilityVariant` field in `Unihan_IRGSources.txt`. It omits links back
to the current character and adds reverse links from unified forms to their
compatibility forms. The remaining relations are already reciprocal in Unihan.
The tests check that every link has a matching reverse link in the catalog.

`loadVariants()` in `data/load.js` returns a map keyed by character. Each value is
an array of groups with a `label` and a `chars` array of target characters.
Characters without links have no map entry. Run
`py scripts/build-data.py --variants-only` to refresh this file independently.

## Character structure

The catalog contains 145,173 primary and alternative ideographic description
sequences (IDS). A sequence captures an arrangement of components. Details of
the glyph can vary with the region, typeface and context.

1. Andrew West’s [BabelStone IDS](https://github.com/babelstone/IDS/blob/136d715d3cf010e846e21f2bf44a67debf187332/IDS.TXT)
   from 2025-06-27 supplies the first candidate forms. Its header permits reuse
   and provides replacements for numbered components. The builder expands
   these where possible and removes regional tags and variation indicators.
2. [Yi Bai’s level 2 IDS](https://github.com/yi-bai/ids/tree/2f5edf58fe49e4a0dcaba73097756c5f0172da07)
   supplies further forms, including Extension J. The builder removes variant
   labels and placement hints. Copyright © 2021 Yi Bai.
   See the [MIT license](../data/LICENSE-Yi-Bai.txt).
3. A form must parse as one complete prefix tree. The first usable form
   becomes the primary IDS. Distinct remaining forms are searchable alternatives.
   Compatibility entries without an independent structure can use the IDS
   of their `kCompatibilityVariant` target. Unresolved placeholders are omitted.
4. The builder applies the [Unicode 18 disunification of U+6B25](https://www.unicode.org/irg/disunified.html).
   It assigns ⿰曰欠 to U+6B25 and ⿰日欠 to U+2B81E.

## Private-use entries

[BabelStone Han PUA 1.473](https://www.babelstone.co.uk/Fonts/PUA.html)
lists 6,030 ideographs and components. The builder omits the 1,294 starred
entries now represented in Extension J. Private-use numbers are specific to
the table version and can be reassigned in future releases. Record the
version with the code point when sharing one of these characters.

The [PUA IDS table](https://www.babelstone.co.uk/CJK/IDS_PUA.TXT) supplies
the compositions. When component counts are known the builder estimates
strokes by adding them, or subtracting the second operand for ㇯. Estimates
can differ from the drawn form, especially for overlays. There are 4,451
estimates. A zero means unknown for the 285 remaining counts and for
private-use radical numbers.

The [original web font](https://www.babelstone.co.uk/Fonts/WOFF/BabelStoneHanPUA.woff)
is hosted unchanged under the publisher’s [web-hosting permission](https://www.babelstone.co.uk/Fonts/PUA.html#Download).
Its internal version is 1.472. It covers 4,730 of the selected records. For
U+E87B, U+E87C, U+E87D, U+E87F, U+F55A and U+F55B the loader sets
`drawFromIDS` to flag missing font outlines. The catalog looks up the
original structure in the glyph data. Five of these entries have
bundled zi.tools vectors. For U+E87C, [GlyphWiki’s PUA entry](https://glyphwiki.org/wiki/unstable-bsh-e87c)
references [⿰革聶](https://glyphwiki.org/glyph/u2ff0-u9769-u8076.svg),
whose original path is bundled in [glyphwiki.js](../data/glyphwiki.js)
under the [GlyphWiki data license](../strokes/LICENSE-GlyphWiki.txt).
Copyright © 1994–1999 Arphic Technology Co., Ltd. and © 2009–2025 Andrew West.
See the [Arphic Public License](../data/ARPHICPL.TXT).

## Rebuilding

Run `python3 scripts/build-data.py` or `py scripts/build-data.py` from the
project directory with Python 3.10 or newer and internet access. The script
uses the standard library, verifies SHA-256 digests before processing the
sources, and leaves user entries untouched. If a publisher replaces a file,
check its version, contents, license and coverage before updating the digest.

Each `.bin` file contains gzip-compressed UTF-8 with tab-separated columns.
An `@HEX` line sets the scalar value of the next record. Every data row,
including a blank one, advances it by one. The browser decodes these files
with `DecompressionStream`. Serve them as ordinary binary files so that
the browser receives the gzip bytes.

| File | Columns |
| --- | --- |
| `basic.bin` | Strokes, radical, primary IDS and alternatives for the Unicode BMP |
| `supplementary.bin` | Same fields for the supplementary planes followed by the private-use records |
| `dictionary.bin` | Mandarin and English glosses in Unicode record order |
| `readings.bin` | Japanese, Cantonese and Korean readings, loaded on demand |
| `variants.bin` | Simplified, traditional, modern and old Japanese, semantic, specialized semantic, Z, spoofing, unified and compatibility forms, loaded on demand |
