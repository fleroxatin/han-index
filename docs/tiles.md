# Glyph tiles

The supplied [zi.tools](https://zi.tools/) atlas export contains 181,269
lookup records on 709 sheets. The tile builder extracts only the entries
whose original descriptions contain multiple Unicode scalars. It preserves
the original 64 × 64 pixels, transparent background and ink color.

| Item | Count |
| --- | ---: |
| Multi-character descriptions | 97,613 |
| Blank cells excluded | 694 |
| Descriptions with a glyph tile | 96,919 |
| Distinct glyph tiles | 96,912 |
| Output sheets | 379 |

Seven pairs of descriptions share identical pixels. Each pair points to one
tile while keeping both lookup keys. The builder checks for repeated placeholder
images and rectangular missing-glyph frames. These checks cannot certify that
every source glyph is accurate. A sample of 43 output crops, including both
ends of the index and a duplicate pair, matched the source pixels exactly.

## Using the index

Call `await loadTiles()` from `tiles/load.js`. Look up an original description
before normalizing any layout syntax. For example, the entry for `⿱〇一`
returns the URL for `378.png` and the top-left coordinates 320 and 384.
Each value is an array `[url, x, y]` in source pixels. The caller can use
the composition renderer when no tile is available.

The first call loads a gzip-compressed manifest of about 574 kB. The map
stores URLs so individual sheets can load only as needed. Each sheet is
a 1024 × 1024 indexed PNG with 16 columns and 16 rows. A manifest line
represents one cell in row order, and tabs separate aliases. Cells are
grouped by estimated strokes and then by Z identifier, putting unknown
stroke counts last. The sheets average about 40 kB each.

## Rebuilding

Run `node scripts/build-tiles.mjs <export-directory>` with Node 22 or newer
after generating `data/zi.bin`. The input directory should contain the
original `CJKVIdeographIdsLookupData.lua` and a `cjk-atlases` folder containing
`zitools_ids_lookup_p1_b1_64px.png` through `zitools_ids_lookup_p709_b1_64px.png`.
Both inputs must come from the same export in matching order. The builder
extracts quoted description lines without executing Lua. Only the repacked
glyphs and lookup manifest are needed on the website.
