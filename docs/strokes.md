# Component stroke data

The composer can draw components on a 200 by 200 design grid using local
stroke data from [GlyphWiki](https://glyphwiki.org/). This keeps forms such
as 纟 sensitive to their position. In `LR广纟`, the left side uses
the mainland `u5e7f-g` roof and the right side uses `u7e9f-02` with a horizontal final
stroke. At the left of a character, `u7e9f-g01` has a rising final stroke.
The standalone form uses a centered skeleton.

The bundled data covers 102,999 Unicode Han characters and 383 additional
radicals, strokes and symbols. The 207 compressed files together occupy
10,937,339 bytes. The largest is 75,139 bytes. A character's file name is
`(character.codePointAt(0) >> 9).toString(16) + '.bin'` in `strokes/`.
Each file is gzip-compressed UTF-8 JSON keyed by the literal character.
Values are objects of self-contained KAGE stroke strings. They contain no
external glyph references. Position forms already include their placement
on the design grid.

| Key | GlyphWiki suffix | Forms |
| --- | --- | ---: |
| 0 | Standalone | 103,382 |
| 1 | 01, left | 1,393 |
| 2 | 02, right | 1,705 |
| 3 | 03, upper | 574 |
| 4 | 04, lower | 413 |
| 7 | 07, alternate component | 310 |

The builder prefers the mainland Chinese G glyph if available. For a
strongly off-center G form, it checks for a better centered standalone
glyph. The position keys use the G form first and the unsuffixed regional
default second. A missing key means the position has no distinct usable
form. The renderer can still position the standalone shape. Composition
is an approximation of a typeset glyph.

## Sources and verification

The data comes from the [GlyphWiki dump](https://glyphwiki.org/dump.tar.gz)
of December 18, 2026, © 2009 GlyphWiki Project. Its
[license](../strokes/LICENSE-GlyphWiki.txt) permits reuse and modification.
The snapshot's SHA-256 is
`ab8b623cebaac18cbb172028349e4621338181d2eb560714f154be4285f33ffb`.
The public URL updates over time. Later dumps may change outlines and
coverage.

Use Node.js 22 or newer with the extracted `dump_newest_only.txt`,
`dump_all_versions.txt` and `LICENSE.txt` in the same directory and
the published [KAGE engine 0.7.0](https://www.npmjs.com/package/@kurgm/kage-engine/v/0.7.0)
ES module. The script checks the engine's SHA-256 before importing it.
Run these commands from the site root, using the local paths to the
extracted data and module.

```sh
node scripts/build-strokes.mjs /path/to/dump /path/to/dist/kage.min.mjs
node scripts/build-strokes.mjs /path/to/dump /path/to/dist/kage.min.mjs --verify
```

The builder follows references to current and explicitly versioned
components. It flattens their scale and stretch transforms to the nearest
design unit, removes drawing separators and preserves stroke options.
Missing references, cycles and placeholder glyphs are rejected. Every
included form passes a round trip through the KAGE parser and renders
nonempty polygons with finite coordinates. One optional upper form,
`u9149-03`, failed the round trip with an unsupported negative stroke
option. Its standalone character 酉 remains available.
## Rendering

The browser loads only the stroke files for components in the design.
It selects a positional form where possible and moves stroke coordinates
into the space each component occupies. For 广 and 厂 the available space
above the next component can accommodate part of the roof. The composer
samples the neighboring strokes to find that opening.

The [worker](../kage/worker.js) accepts KAGE stroke strings and returns
groups of polygons. The separate groups preserve the optional component
colors. The preview and PNG renderer share those paths. The display uses
a font fallback for unsupported control commands, extremely small
components, unusually large compositions and load failures. Positions
are estimated locally and can differ from zi.tools or a typeset glyph.

The worker uses the unmodified ES module from
[@kurgm/kage-engine 0.7.0](https://github.com/kurgm/kage-engine/tree/v0.7.0),
derived from the KAGE engine by Koichi Kamichi and contributors, with
modifications by @kurgm. Both the engine and this worker are distributed
under the [GNU GPL version 3](../kage/COPYING.txt). The
[corresponding source archive](../kage/source-0.7.0.zip) includes the
TypeScript source, dependency lockfile and build configuration from
upstream commit `653dad664e0b0da3bb1e6ff262d10dae91fcedae`.
To rebuild the module with Node.js, run `npm ci` and `npm run build`
in the extracted source directory. Copy `dist/kage.min.mjs` to
`kage/engine.js`. The worker is served directly in source form.
