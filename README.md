# Han Index

[Open Han Index](https://fleroxatin.github.io/han-index/) · [Try the stroke composer](https://fleroxatin.github.io/han-index/?ids=LR%E5%B9%BF%E7%BA%9F) · [Try a mixed-script glyph](https://fleroxatin.github.io/han-index/?ids=RD%E5%B9%BFLRKO) · [Browse zi.tools forms](https://fleroxatin.github.io/han-index/?block=15)

An English browser for Han ideographs, unencoded structures and written variants. The default order is total strokes, then radical, then the original CJK Unified Ideographs block first within ties. Unknown counts come last. The index shows 307,734 entries before personal additions. Another 19,847 registered variants share entries with matching shapes. Their identifiers remain searchable.

| Collection | Records |
| --- | ---: |
| Unicode 18.0 unified and compatibility ideographs | 102,999 |
| BabelStone Han private-use records | 4,736 |
| Distinct zi.tools structure records | 130,221 |
| Registered variants shown separately | 9,795 |
| [Additional forms](https://fleroxatin.github.io/han-index/?block=17) from multiple collections | 59,983 |

## Search and composition

- Search for `明`, `U+660E`, `ming`, `bright`, `日月` or `LR日月`. Use `+木` to find structures containing 木. Type `WS2024-00003` or `MJ068101` for a source reference.
- Choose **Additional forms** and a collection to browse the supplemental records. Try `ebag_s001-002`, `CB00021` or `R+0002`. **Unencoded & source forms** includes the supplemental records, zi.tools structures and BabelStone private-use entries. Some of these are variants or proposals, and Unicode status can change.
- In **All blocks**, choose **zi.tools forms** or **IVD variants** to browse them separately. A label like `990A·22` denotes U+990A plus variation selector 22. Copying a distinct variant preserves both characters. Search for `4E00-17` to open 一. Its matching variants appear under References.
- Choose a layout, or type a nested description like `RD广LRKO` or `UD木LR木木`. New designs use KAGE to draw Han strokes according to component position. The **Aa** control sets the typefaces for letters and font-based glyphs. Use the palette for black or multicolor custom compositions. Matches such as `LR冫石` show the actual catalog glyph.
- Select any glyph for its component diagram, English meanings when available, full record, related forms and PNG download. Shift-click a tile to insert it into the composer. Press `/` to search. Use the arrow keys to turn pages, or step through entries in the details window.

## Add records

Use **Add ideograph** for a new structure or an image. Add Pinyin, one English meaning per line, and notes. Both `ming2` and `míng` are accepted. Use **Add information** on an existing entry to keep your own Pinyin, meaning and notes on this browser. These annotations are private to the browser and searchable under **My ideographs**. Saving writes it to the browser's Han Index database and immediately includes it in search, stroke order and **My ideographs**. A new entry gets an H- identifier. It does not assign a Unicode code point.

Personal entries and bookmarks are specific to the browser profile and site. Clearing site data can delete them. To make an entry available to everyone, open its details and choose **Publish to GitHub**. Review the generated JSON and commit it to `_data/entries/<id>.json` on main. Large image records need the **Copy record** button and a paste into the GitHub editor. Only authorized repository contributors can publish directly. GitHub Pages uses Jekyll to compile the shared entries into the site's own catalog. This process requires no tokens in the page and no external database.

### Custom blocks

Enter a **Group** when adding or editing an ideograph. Saving a new name creates a custom block in **All blocks**. Select an existing block to browse it or add another member with the same group prefilled. Names ignore case, extra spaces and Unicode normalization differences. Clear the field to ungroup a record. A block disappears when its last entry leaves. Publishing an entry also publishes its group name.

## Development

Use Node.js 24. Run `npm start` at the repository root and visit [localhost](http://127.0.0.1:4186/). Run `npm test` to test the index and parser. No package installation is needed. Deploy from the main branch root using GitHub Pages with Jekyll enabled. Bump the catalog cache version in `database.js` after changing the imported data.

## Sources and limits

This is an independent implementation inspired by [zi.tools](https://zi.tools/). It covers the snapshots described below. Changes to the live database and records outside the imported sources are not automatically included. For existing glyphs, the site requests zi.tools vector outlines in batches and caches them locally. Only visible public characters or their original descriptions are requested. Typed drafts, custom images and notes are excluded. Vector downloads are available under References. The index can fall back to bundled fonts and 117,419 small source images. If every source is unavailable, the original description stays visible. The composer approximates spacing and stroke combinations for custom designs. Only some records have definitions, readings and radicals.

- [Additional forms, overlap checks, source credits and licenses](docs/archive.md)
- [Unicode, BabelStone and IDS data](docs/data.md)
- [English dictionary, CC-CEDICT via MDBG, CC BY-SA 4.0](docs/dictionary.md)
- [zi.tools sources and estimates](docs/zi.md)
- [Image provenance and coverage](docs/tiles.md)
- [Variation sequence registry](docs/ivs.md) and [grouping rules](docs/near-variants.md)
- [Fonts and licenses](docs/fonts.md)
- [Composition syntax](docs/ids.md) and [GlyphWiki strokes and KAGE](docs/strokes.md)
- [Lucide icon license](docs/LICENSE-Lucide.txt)
