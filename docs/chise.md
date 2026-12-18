# CHISE and CJKVI reference forms

The [reference table](../archive/chise.bin) lets a source number find an
ideographic description sequence (IDS). An entry may already have a Unicode
encoding, particularly when a source predates a recent extension. A structural
match is evidence of shared components. It does not establish the identity of
two characters or their readings.

| Source | Example query | References |
| --- | --- | ---: |
| [CHISE HZK tables](https://github.com/chise/ids/blob/705448fa48702f98de8a23bd69349028270c9814/IDS-HZK01.txt) | HZK01-D245 | 24,660 |
| [CHISE CDP](https://github.com/chise/ids/blob/705448fa48702f98de8a23bd69349028270c9814/IDS-CDP.txt) | CDP-88EB | 179 |
| [CHISE Dai Kan-Wa Jiten](https://github.com/chise/ids/blob/705448fa48702f98de8a23bd69349028270c9814/IDS-Daikanwa-01.txt) | M-01001 | 3 |
| [CHISE CBETA](https://github.com/chise/ids/blob/705448fa48702f98de8a23bd69349028270c9814/IDS-CBETA.txt) | CB02167 | 302 |
| [CJKVI Hanyō](https://github.com/cjkvi/cjkvi-ids/blob/86b4d16159f0079437870408f0ca186e529015db/hanyo-ids.txt) | TK01000490 | 4,692 |
| [CJKVI Japanese kokuji](https://github.com/cjkvi/cjkvi-ids/blob/86b4d16159f0079437870408f0ca186e529015db/waseikanji-ids.txt) | WASEI-702 | 1,183 |

The table contains 31,019 unique reference numbers and 30,854 distinct IDS
after normalization. Of these sequences, 4,558 were absent from the original
Han Index Unicode, BabelStone and zi.tools tables. Other collections in this
release overlap. The source counts cannot be added together to obtain a
unique character count.

## Selection and normalization

- Retain unambiguous descriptions with visible components and a complete
  grammar. Omit placeholders, unresolved references and descriptions built
  only from a single encoded character.
- Skip records with direct Unicode assignments in the checked mappings, as
  well as direct aliases of encoded glyphs. The mappings are incomplete.
  The Japanese MJ spreadsheet is used only to exclude known assignments.
- Resolve direct component references, including Big5 characters, dictionary
  entries and Unicode aliases. Prefer current CBETA compositions where
  available. The CHISE CBETA supplement covers other references.
- When a structure is absent from the prior catalog, try the Unicode
  equivalent of a radical or the canonical spelling of a compatibility
  ideograph. Use the alternative only if it matches an existing record.
  This consolidated 4,956 references. For instance, ⺅ and 亻 are alternate
  code points for the left person radical.
- The site can draw a structural preview for new forms without a supplied
  glyph. A source may use a different stroke shape or spacing.

## Credits and license

Han Index adapted and combined these reference records on December 18, 2026.
The separately packaged table and its [extraction script](../scripts/extract-chise.py)
are distributed under the [GNU GPL version 2](LICENSE-GPL2.txt), without
warranty. The [CHISE IDS project](https://github.com/chise/ids/tree/705448fa48702f98de8a23bd69349028270c9814)
offers its data under GPL version 2 or later. The
[CJKVI Database](https://github.com/cjkvi/cjkvi-ids/tree/86b4d16159f0079437870408f0ca186e529015db)
by kawabata and contributors distributes the Hanyō and Japanese kokuji tables
under GPL version 2. The [GlyphWiki data license](../strokes/LICENSE-GlyphWiki.txt)
and [Unicode license](../data/LICENSE-Unicode.txt) cover the respective mapping
inputs.

## Rebuild

Use Python 3.10 or newer. Place the following files in the `chise/` directory
of the archive build folder.

1. Download the [CHISE IDS ZIP](https://github.com/chise/ids/archive/705448fa48702f98de8a23bd69349028270c9814.zip)
   as `chise-ids-705448fa48702f98de8a23bd69349028270c9814.zip` and
   the [CJKVI IDS ZIP](https://github.com/cjkvi/cjkvi-ids/archive/86b4d16159f0079437870408f0ca186e529015db.zip)
   as `cjkvi-cjkvi-ids-86b4d16159f0079437870408f0ca186e529015db.zip`.
2. Obtain `hducs2ivs.txt`, `hducs2juki.txt`, `hducs2koseki.txt`, `hd2cid.txt`,
   `hanyo_chimei.xml` and `hanyo_nondic.xml` from
   [CJKVI Data](https://github.com/cjkvi/cjkvi-data/tree/e634e7da860d703e2e1f54dd2ac2d5aa113b7ac1)
   and [dkw2ucs.txt](https://github.com/cjkvi/cjkvi-dict/blob/b8bf691420ebeb49e1f43f3f46a6f42828bdbeee/dkw2ucs.txt)
   from CJKVI Dictionary.
3. Save [MJ table 006.02](https://moji.or.jp/wp-content/uploads/2024/01/mji.00602.xlsx)
   as `mj.xlsx`. Also obtain
   [cbeta_gaiji.csv](https://github.com/cbeta-org/cbeta_gaiji/blob/7b5c279ab4f7cc40e7e9268fb6dadd0d3ed01802/cbeta_gaiji.csv)
   and [EquivalentUnifiedIdeograph.txt](https://www.unicode.org/Public/18.0.0/ucd/EquivalentUnifiedIdeograph.txt).
4. Generate `raw/cbeta.tsv` with [extract-records.mjs](../scripts/extract-records.mjs)
   and use the [GlyphWiki dump](strokes.md) for direct aliases.

From the repository root, run the following commands with the paths to your
copies of the files. The first pass writes a temporary alias map. The second
creates `chise.tsv`, with columns for the IDS, source and reference ID.

```sh
python scripts/extract-chise.py /archive/chise /dump/dump_newest_only.txt
python scripts/extract-chise.py /archive/chise
```

The SHA-256 of the intermediate table is
`4f8074321d13de6dd2ace4ddb4aa19d55c665f0bfdc26de8abdd34404250750d`.
[build-archive.mjs](../scripts/build-archive.mjs) compiles the separate table.
The shipped file is gzip-compressed JSON. Each row starts with the catalog
key, the IDS, the source code and the reference number, followed by the
estimated stroke count.
