# Ideographic variation sequences

An ideographic variation sequence (IVS) pairs an ideograph with a variation
selector to request a particular written form. For example, 養 followed by
U+E0105 is registered as Moji_Joho MJ068101. Copying a sequence preserves
both code points. Applications without appropriate font support may show
the base glyph alone.

## Coverage

The [August 3, 2026 Unicode IVD](https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt)
contains 39,509 registrations across 15,304 base characters. Grouping
registrations for the same pair gives **29,642 unique sequences**. Each row
retains all collection names and identifiers for its pair. Different
sequences can have the same shape. See [Unicode Technical Standard
37](https://www.unicode.org/reports/tr37/) for the registration model.

- [Jigmo, September 12, 2025](https://kamichikoichi.github.io/jigmo/) by
  Koichi Kamichi and GlyphWiki contributors supplies 29,635 sequences under
  [CC0 1.0](../fonts/CC0.txt). The builder reads its format 14 character maps.
  An explicit default mapping selects the base outline from that font.
- The [August 2026 additions](https://unicode.org/ivd/pri/pri546/) include
  seven new pairs. Their sequence-specific SVG paths come from
  [GlyphWiki](https://en.glyphwiki.org/wiki/GlyphWiki:License) contributors,
  who permit reuse and modification in fonts. The source files are bundled
  in [fonts/ivs](../fonts/ivs/).
- The registry and ordering data are distributed under the
  [Unicode license](../data/LICENSE-Unicode.txt).

| New sequence | Moji_Joho identifier | Source outline |
| --- | --- | --- |
| U+7CA4 U+E0103 | MJ058288 | [GlyphWiki](https://glyphwiki.org/glyph/u7ca4-ue0103.svg) |
| U+805A U+E0104 | MJ058367 | [GlyphWiki](https://glyphwiki.org/glyph/u805a-ue0104.svg) |
| U+20509 U+E0103 | MJ057273 | [GlyphWiki](https://glyphwiki.org/glyph/u20509-ue0103.svg) |
| U+23AA3 U+E0100 | MJ038918 | [GlyphWiki](https://glyphwiki.org/glyph/u23aa3-ue0100.svg) |
| U+23AA3 U+E0101 | MJ057925 | [GlyphWiki](https://glyphwiki.org/glyph/u23aa3-ue0101.svg) |
| U+26BE7 U+E0100 | MJ046446 | [GlyphWiki](https://glyphwiki.org/glyph/u26be7-ue0100.svg) |
| U+26BE7 U+E0101 | MJ046463 | [GlyphWiki](https://glyphwiki.org/glyph/u26be7-ue0101.svg) |

## Browsing

The catalog shows 9,795 separately drawn variants. The other 19,847 sequences
resolve to their corresponding shapes as [search aliases](near-variants.md).
For example, `4E00-17`, `4E00·17` and `U+4E00 U+E0100` open 一.
References on that entry include its grouped selectors and their registry IDs.
Copying the displayed entry copies the surviving form.

## Rendering

The browser downloads a 221 KB compressed registry and retrieves only the
needed subsets from 23 local WOFF2 files. All sequences for one base appear
in the same file. The complete IVS font takes about 5.1 MB.

Call `loadIVS()` from [load.js](../fonts/ivs/load.js) to get rows with
`char`, `sources` and `glyph`. Use `char` for storage, links, labels, search
and copying. Use `glyph` only for drawing with the `HanIVS` font declared
in [ivs.css](../fonts/ivs/ivs.css). These rendering aliases occupy the
private-use range U+F0000 through U+F73C9 and can change between builds.
After loading, `glyphForIVS(text)` maps a complete sequence to its alias
and leaves unregistered input unchanged.

## Rebuild

With the [font dependencies](fonts.md) installed, run the following
command from the project root. The optional cache directory allows offline
rebuilds after the first download.

```sh
python fonts/ivs/build.py --cache ../han-font-cache
```

The builder verifies pinned SHA-256 digests, counts all registrations,
checks every alias in the resulting fonts and compares its decompressed
outline coordinates with the source. Update the registry file and font
subsets together so their indices remain aligned.
