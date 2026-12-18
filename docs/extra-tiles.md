# Additional source glyphs

This supplement uses the named [zi.tools](https://zi.tools/) sets in the
provided 64-pixel atlas export. Each lookup key is the original source
description, including any extended stroke notation. The cells are
losslessly repacked from existing images.

Of the 130,221 source descriptions in the indexed snapshot, the first
[lookup sheets](tiles.md) cover 96,919. The additional sheets cover
20,500 distinct descriptions. These two local exports together provide
117,419 images, leaving 12,802 descriptions without a verified local cell.
The largest gaps are in KWHJ, JMJP and KC, whose named sheets were absent.

## Matching source rows

1. The builder checks the source set name, reference number and raw
   description together. It preserves blank rows and the original order
   of each set. Numeric reference values need not match row positions.
2. Some source lists changed between exports. The builder compares
   neighboring cell hashes against an independent index of 108,207 known
   glyphs. It accepts a local shift only when neighboring matches agree.
   This realigned 11,817 references, including repeated references to the
   same description.
3. The builder skips empty cells, possible placeholders, ambiguous
   boundaries and conflicting versions. It excludes the unverified hidden
   lookup order. Only remaining, previously uncovered descriptions are
   written to the supplement.

For example, Z-C523F43 has the same pixels at GZ-mbaj.0.3, G_GZW-21722 and
G_GZW-22D26. All three match the output tile at x=64 and y=64 on sheet 80.
An independent check compared 43 crops with the source pixels, including
examples from shifted sections. These checks cannot guarantee that every
original source identifies its glyph correctly.

## Using and rebuilding

Call `await loadExtraTiles()` from `tiles/extra/load.js`. Its map returns
`[url, x, y]` for each original description. The 81 transparent PNGs use
the same 16-column, 64-pixel grid as the first sheets. Records are ordered
by estimated strokes and then by the lowercase hexadecimal Z identifier.
The 120,834-byte compressed manifest loads separately from the images.

Run `node scripts/build-extra-tiles.mjs <export-root> <sets-directory>` with
Node 22 or newer after building `data/zi.bin` and `tiles/index.bin`.
The export root contains `CJKVIdeographIdsLookupData.lua` and the
`cjk-atlases` folder. The second argument points to the matching zi.tools
source-set JSON files. The builder uses local sources and never executes
the Lua file.
