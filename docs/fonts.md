# Rendering Han characters

## Song-style face

[song.css](../fonts/song/song.css) declares `HanSong` at regular weight 400.
Use `HanSong, HanFallback, serif` for a glyph display. The 30 Song subsets cover
30,648 code points, including 20,991 base Han characters, all 6,592 Extension A
characters, 214 Kangxi radicals and 115 additional radicals. The first 74 KB
file contains 817 glyphs. A browser downloads further files only as needed.
The complete Song set occupies 8.7 MB.

These subsets derive from [Noto Serif CJK SC Regular 2.003](https://github.com/notofonts/noto-cjk/blob/f8d157532fbfaeda587e826d4cd5b21a49186f7c/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Regular.otf),
© 2017–2024 Adobe. The renamed subsets are distributed under the
[SIL Open Font License 1.1](../fonts/song/OFL.txt) and retain the source
copyright and license records. They omit Latin letters, Greek letters,
hinting, script-specific layout rules and variation sequences. Their source
predates the Unicode 18 split of 欥 and 𫠞, so both characters use the
updated outlines in the fallback family.

## Full Han fallback

[fonts.css](../fonts/fonts.css) declares the local family `HanFallback`. Its
Unicode ranges cover every one of the 102,999 [Unicode 18.0](https://www.unicode.org/versions/Unicode18.0.0/)
Han records and 400 additional characters used in descriptions, including
radicals, strokes, structure operators and Hangzhou numerals. These ranges
leave English text and Latin characters to the browser. The separate
[BabelStone private-use data](data.md) has its own font.

The browser requests the WOFF2 subsets needed for the current text. One
81 KB subset covers all one- to three-stroke Han characters, the structure
operators and common components such as 日, 月 and 木. The other 67 subsets
follow the index's stroke and radical order to keep adjacent pages together.
All 68 files together take about 24.7 MB. These fonts are served from the repository.

### Fallback sources

- [Jigmo, September 12, 2025](https://kamichikoichi.github.io/jigmo/) by
  Koichi Kamichi and GlyphWiki contributors provides the base outlines under
  [CC0 1.0](../fonts/CC0.txt). These web subsets keep one base glyph per
  code point. Regional variants may differ from those in local fonts.
  Ideographic variation sequences and vertical layout tables are omitted.
- [Unicode 18.0 separated two characters](https://www.unicode.org/irg/disunified.html)
  after this Jigmo release. The build uses the [U+6B25](https://glyphwiki.org/glyph/u6b25.svg)
  and [U+2B81E](https://glyphwiki.org/glyph/u2b81e.svg) outlines by
  [GlyphWiki](https://en.glyphwiki.org/wiki/GlyphWiki:License) contributors
  to distinguish the 曰 and 日 components. The SVG sources are included in
  `fonts/`. GlyphWiki permits copying and modifying glyphs for use in fonts.
- [Unicode data](https://www.unicode.org/Public/18.0.0/ucd/) determines the
  repertoire and ordering. See the [Unicode license](../data/LICENSE-Unicode.txt).

## Rebuild and check

Use Python 3.11 or later in a virtual environment. Run these commands from the
project directory. The optional cache path stores the pinned input files
outside the site for use on subsequent runs.

```sh
python -m pip install fonttools==4.69.1 brotli==1.2.1
python scripts/build-fonts.py --cache ../han-font-cache
python scripts/build-fonts.py --cache ../han-font-cache --verify
python fonts/song/build.py
```

The builder verifies the source hashes and checks every generated font's
character map and visible outline bounds. The verification command also
checks that each file's content hash matches its name and that the CSS
ranges match the generated groups. After changing the source data or the
first subset, update the matching preload URL in `index.html` and keep the
WOFF2 files referenced by the regenerated stylesheet.

The Song builder uses the group ordering from `fonts/fonts.css` and a
SHA-256-pinned upstream OTF. To run it offline, pass the original file with
`--source path/to/NotoSerifCJKsc-Regular.otf`. It checks every resulting
character map, glyph bound and font weight.
## Mixed-script lettering

The optional letter styles use [STIX Two Text](https://github.com/google/fonts/tree/main/ofl/stixtwotext) by the STIX Fonts Project Authors and [Noto Serif](https://github.com/google/fonts/tree/main/ofl/notoserif) by the Noto Project Authors. Both use the SIL Open Font License 1.1. See [STIX](../fonts/letters/OFL-STIX.txt) and [Noto](../fonts/letters/OFL-Noto.txt). The web files are WOFF2 conversions at regular weight 400 and default width. The Times option uses a local serif font. The UI uses the device's system font at regular weight.
