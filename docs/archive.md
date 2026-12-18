# Additional forms

[Browse the 59,983 additions](https://fleroxatin.github.io/han-index/?block=17) or [include zi.tools and BabelStone private-use records](https://fleroxatin.github.io/han-index/?block=18). Choose a collection under the search bar to narrow the list. With all filters cleared, search by source ID to include references that match encoded characters.

The December 18, 2026 snapshot adds 59,983 entries to the previous 247,751. The 307,734 displayed entries include encoded characters, variants, historical spellings, proposed forms, components and other designs. The 194,940 entries in **Unencoded & source forms** are a browsing category. Some may already have Unicode assignments. The catalog cannot establish which are unique characters or cover every manuscript, regional dictionary or unpublished form.

## How to read an entry

- **41,187** additions have a GlyphWiki drawing. Of these, **28,329** have no structure recorded. Search for a name like `ebag_s001-002` to see one. A drawing alone does not establish its composition.
- **18,796** additions have an ideographic description sequence (IDS) and a reconstructed preview. Try `R+0002`. Component shapes, spacing and overlapping strokes can differ from a source image. Stroke counts may come from a source, an estimate from components or the number of drawing commands. Unknown counts sort last.
- **117,586** references link the records below to new and existing entries. For example, `R+1854` leads to the private-use record U+E87C. References may describe different forms with a shared structure. Select **References** in a record to inspect these links.
- An `F-` identifier belongs to Han Index. The builder derives it from a description or a GlyphWiki name. It confers no Unicode or private-use assignment.

## Sources and reuse

The tables have separate terms. The application joins the references for browsing. See the linked notes for contributors, source revisions, scripts and selection criteria.

| Table | References | Attribution and terms |
| --- | ---: | --- |
| [GlyphWiki](../archive/glyphwiki.bin) and [drawings](../archive/art) | 57,079 | © 2009 GlyphWiki Project. [Data license](../strokes/LICENSE-GlyphWiki.txt) and [selection notes](glyphwiki-forms.md). Includes Ebag, SAT, Zihai, Sawn, CDP and IDS-named drawings. |
| [Rare Character Compendium](../archive/atlas.bin) | 7,196 | [Rare Character Compendium](https://rare.glyphatlas.org/), downloaded December 18, 2026. [Open data](https://rare.glyphatlas.org/en/data) and this adapted table are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). |
| [CBETA](../archive/cbeta.bin) | 11,149 | [CBETA Foundation](https://cbeta.org/copyright), [gaiji table](https://github.com/cbeta-org/cbeta_gaiji), downloaded December 18, 2026. This adapted table is shared for noncommercial use under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). |
| [CHISE and CJKVI](../archive/chise.bin) | 31,019 | [CHISE, Hanyō, Wasei and related credits](chise.md), [GPL v2](LICENSE-GPL2.txt). |
| [Sawndip and Taiwan variants](../archive/regional.bin) | 2,414 | [CJKVI Dictionary Database](submissions.md#sawndip-and-taiwanese-variants), [GPL v2](LICENSE-GPL2.txt). |
| [HDIC](../archive/hdic.bin) | 7,461 | [HDIC Project, IKEDA Shoju](submissions.md), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). |
| [Chữ Nôm](../archive/nom.bin) | 1,235 | [Structural facts and locators](submissions.md#vietnamese-chữ-nôm) from Kho chữ Hán-Nôm mã hoá, © 2007 Viện nghiên cứu Hán-Nôm & Hội Bảo tồn Di sản chữ Nôm. See the notes on reuse. |
| [Withdrawn submissions](../archive/withdrawn.bin) | 33 | [Editorial descriptions by mkpoli/ids-input and original IRG documents](submissions.md#withdrawn-and-removed-submissions). The editorial descriptions are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). |

## Processing

The [record extractor](../scripts/extract-records.mjs) retains parseable descriptions from the Compendium's 8,068 records, excluding records marked as encoded, merged, hidden or outside the selected status categories. It keeps source numbers, variants, available stroke and radical data and selected Mandarin readings with normalized tone marks. It excludes photographs, prose and edit histories.

For CBETA the extractor skips rows with a direct Unicode value. It converts [bracket notation](https://cbeta.org/character-composition-rules) for horizontal and vertical arrangements, recognized enclosures and verifiable component replacements or subtractions. It skips ambiguous descriptions. The Nôm intermediate table contains 1,273 rows. The final validation omits 38 descriptions with unsupported components.

The [builder](../scripts/build-archive.mjs) checks the original index, including alternative structures, before allocating a new key. It tries direct matches, unique nested matches and equivalent radical or compatibility spellings. It also checks shared CDP names. The first matching drawing is displayed where several match one entry. This process can group visually different forms and miss equivalent forms. Source filters overlap. See the [machine-readable counts](../archive/counts.json).

## Rebuilding

Use Node.js 24 from the repository root. The working directory below is called `/archive-input`. Keep source downloads outside the public site.

1. Place the three downloads below in `/archive-input/raw/`. Upstream snapshots can change. Run `node scripts/extract-records.mjs /archive-input`.
2. Follow the [GlyphWiki extractor](glyphwiki-forms.md#rebuild) for `gw/`, [CHISE instructions](chise.md) for `chise/` and [regional extractor](submissions.md) for `irg/`. Keep the Unicode equivalent-ideograph mapping in `chise/`.
3. Run `node scripts/build-archive.mjs /archive-input`. Review changed counts and check the source licenses when updating the snapshot. Run `npm test`.

| Input | SHA-256 |
| --- | --- |
| [rare.json](https://rare.glyphatlas.org/api/export?format=json) | `863bf7bdc8c77c5664a5749dbe9055926a6c002893fa94be035e17b0313caafe` |
| [cbeta.csv](https://raw.githubusercontent.com/cbeta-org/cbeta_gaiji/7b5c279ab4f7cc40e7e9268fb6dadd0d3ed01802/cbeta_gaiji.csv) | `d76c38ecda6e79d3d089e882299f4a345f20fd552c6e19b8015e15c3ba877de7` |
| [difficult.json](https://zi.tools/api/lookup/difficult_components) for stroke estimates | `9f161cfa8ab386a0fffc0ad7794a1a848f47667431cc8e4f8c8002b71d131ebb` |

Each table is gzip-compressed JSON. Fields in order are the catalog key, IDS, collection code, reference, strokes, status, related character, reading, radical and drawing number. Trailing empty fields can be omitted. Each page of the [drawing data](../archive/art) stores up to 256 self-contained KAGE stroke lists. The [loader](../archive/load.js) fetches drawings as needed.
