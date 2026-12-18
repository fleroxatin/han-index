# zi.tools forms

The index combines the [zi.tools character sets](https://zi.tools/?secondary=character_set) and a supplied component-lookup export. This is a snapshot compiled on December 18, 2026. These counts describe the imported files. A single shape can occur across multiple collections, and distinct records can describe visually identical forms.

| Input | Scope |
| --- | --- |
| [Set directory](https://zi.tools/api/ma/ma/metadata.json) | 120 listed files, 116 with rows |
| Character set rows | 885,565 references before deduplication |
| Distinct multi-character descriptions in the set files | 77,489 |
| Component lookup export | 181,269 character and structure keys |
| Extra descriptions from the lookup export | 52,732 |
| Combined distinct multi-character descriptions | 130,221 |
| Entries with a local [source image](tiles.md), including the [supplement](extra-tiles.md) | 117,419 |
| Entries without a local tile | 12,802 |

Single-character forms already in Unicode use their assigned records. The component picker includes the 171 additional symbols and character components. A dash used as a missing entry is skipped. Registered variation selectors on single ideographs are tracked separately in the [IVD table](ivs.md). The source reference codes of 6,237 JMJ variants are retained there.

The search index uses the full original description as the identity for a zi.tools record. A Z- identifier is a local short digest of this description. It is neither a Unicode code point nor an official zi.tools number. When multiple sets give the same description, one record retains all their set identifiers. The **zi.tools forms** filter offers a second menu to select a set or isolate forms found only in the lookup export.

The original notation is retained for 3,660 descriptions whose drawings need layout or stroke adaptation. Their normalized representation simplifies annotated positioning and strokes as described in the [Bai IDS documentation](https://nightfurysl2001.github.io/bai-ids/). The display uses the original source glyph. The normalized version supports lookup and stroke estimates. For forms with extended notation, the detail page shows the original expression and omits uncertain component diagrams.

[Z-C523F43](https://fleroxatin.github.io/han-index/?q=Z-C523F43) preserves the Zhuang reading *mbaj* and English meaning “butterfly” from the [source entry](https://zi.tools/zi/⿰%23(◟◜◝◞)%23(◝◞◜◟)). Its GZ-mbaj.0.3 record refers to 𧈢 in GZ-mbaj.0.0.

Stroke estimates sum the available counts of the component leaves, using Unihan and the [component palette](https://zi.tools/api/lookup/difficult_components). Shared strokes, overlaps and cuts can change the actual count. The 123 records without enough information have an unknown count. Source sets do not supply a consistent Kangxi radical for these forms, so an unknown radical sorts last for that count.

## Regeneration

Use Node.js 24 and run `node scripts/build-zi.mjs <snapshot-directory> <lookup-export.lua>`. The directory contains the downloaded directory listing as `ma.json`, component palette as `difficult.json` and the listed character set JSON files under `sets/`, named by set identifier. The optional lookup file contains quoted records, one per line. The script reads text without running Lua. The larger input files are not needed for serving the website.

The generated `data/zi.bin` contains gzip-compressed TSV records. Columns are short digest, original description, stroke estimate, set references, optional simplified drawing and optional related characters. The companion `data/zi-sources.json` contains the set names, component picker, IVS identifiers and record counts.
## Verified unifications

The site links 133 submitted forms to the Unicode characters cited in the [IRG Working Set 2021 discussion records](https://hc.jsecs.org/irg/ws2021/app/minutes.php?irg=57). For example, [WS2021-00007](https://hc.jsecs.org/irg/ws2021/app/?id=00007) was unified with 丽. These entries display the dictionary information for the linked character, retaining the submitted image and source description. A reading on the linked character may not be attested for every occurrence of the submitted form.

The builder accepts a recorded Unified status and a decision naming the matching character and code point. It checks that the submission number and original IDS match the local record. To reproduce the table, save the meeting records for 57 through 62 as irg-57.html through irg-62.html and run `node scripts/build-irg.mjs <directory>`.
