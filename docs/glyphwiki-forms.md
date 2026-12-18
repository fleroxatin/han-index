# GlyphWiki reference forms

The [GlyphWiki dump](https://glyphwiki.org/dump.tar.gz) from December 18, 2026
contains drawings and aliases, including historical versions of components.
The [data license](../strokes/LICENSE-GlyphWiki.txt) permits redistribution
and modification. Copyright 2009 GlyphWiki Project. The drawings in this
collection retain their source names. For instance, [⿰⺌乚](https://glyphwiki.org/wiki/u2ff0-u2e8c-u4e5a)
is an IDS name and [ebag_s001-002](https://glyphwiki.org/wiki/ebag_s001-002)
is a historical reference.

An entry here represents a source drawing. Its Unicode status is unverified.
GlyphWiki's generic related value, U+3013, means no specific relation was
given. Several forms may represent one character. Historical forms may have
gained a code point since their original publication. Ebag's [project
notes](https://ebag2007.blogspot.com/2026/12/20261204.html) explicitly
discuss encoded forms in the wider collection. Some contributor drawings
are proposals, components or personal designs. The source name alone cannot
establish usage or antiquity.

## Coverage before cross-source matching

| GlyphWiki group | Drawings retained |
| --- | ---: |
| Names with an explicit IDS | 28,741 |
| Ebag historical and reference series | 18,578 |
| SAT names beginning with `sat_g` | 6,317 |
| Zihai | 2,359 |
| Sawn | 883 |
| CDP | 201 |
| Total | 57,079 |

The 28,741 IDS entries include 1,688 names in contributor namespaces.
Of these 28,741 entries, 14,719 descriptions exactly match descriptions
already present in the zi.tools snapshot. The other 28,338 drawings
are searchable by name. No IDS was inferred from the appearance of a
named drawing.

## Selection and checks

1. Keep complete names with a parseable IDS or ones in the selected
   reference series. For a CDP component in an IDS, require a chain of
   identity references ending in a valid Unicode component. Check that
   the description round-trips through the site parser.
2. Reject entries with a specific related assignment. Check whole-glyph
   references in both directions against Unicode Han and registered
   variation sequences. Exclude known Unicode structure matches and
   reusable aliases from the historical groups.
3. Follow current and versioned components. Reject recursion, missing
   components, known placeholders and invalid coordinates. Convert the
   drawing to a self-contained list of [KAGE strokes](strokes.md) with
   coordinates rounded to design units. Render each candidate and check
   its bounds, ink area and nonempty geometry.
4. Compare stroke-list digests with the bundled base characters, IVD
   drawings and earlier candidates. Keep one drawing per description,
   preferring a plain IDS name over a contributor name, then process
   the named series. This catches exact duplicates. Different stroke
   data can still produce visually similar forms.

## Rebuild

Use the [same dump as the stroke sheets](strokes.md). The extractor
requires the two text files in its input directory plus the existing
catalog, stroke sheets and IVD registry in this repository. From the
repository root with Node.js 22 or newer run

```sh
node scripts/extract-glyphwiki.mjs /path/to/dump kage/engine.js /path/to/output/gw
```

The two UTF-8 intermediate files are tab-separated without headers.

| File | Fields | SHA-256 |
| --- | --- | --- |
| glyphs.tsv | IDS, name, KAGE strokes | 88c9820333b64c7f6d7e9c6317dc84c704a093f58cdab907b512ef16bb1f333b |
| named.tsv | Name, KAGE strokes | a9d7180dea58fe93888b9c78898aead35592faa500d2e4b646d678d27715efab |
