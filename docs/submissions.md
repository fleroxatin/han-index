# Regional and historical ideograph sources

These tables supply candidate forms from dictionaries and historical submissions. A reference identifies a source record. A sequence of components describes one transcription of the shape. Two records can describe the same shape, and one character can have several descriptions. Some candidates may therefore be variants of characters already encoded or appear under other identifiers.

The [extractor](../scripts/extract-submissions.mjs) produced 11,181 source records with 10,814 distinct ideographic description sequences (IDS). These counts precede the index's checks for overlap with zi.tools and other collections. The tables include structural descriptions and locators only. They contain no scans, definitions or pronunciations.

## Early dictionaries

The [HDIC Project](https://github.com/shikeda/HDIC), chaired by IKEDA Shoju, publishes the Integrated Database of Hanzi Dictionaries in Early Japan. The extraction selects single-character headword fields, validates each sequence and prefixes the original identifier with the dictionary code. For example, `KRM-S00100` means record `S00100` in the Kanchi-in database. Surviving *Yupian* fragments have a provisional transcription.

| Code | Source and local input filename | © HDIC Project | Rows |
| --- | --- | --- | ---: |
| KRM | Kanchi-in manuscript of *Ruiju Myōgishō* · [krm-krm_headword_chars.tsv](https://github.com/shikeda/krm/blob/4338f1eb3f35cec3f0cdff718d3d48a820fb2ec6/krm_headword_chars.tsv) | 2025–2026 | 6,426 |
| TSJ | Tenji copy of *Shinsen Jikyō* · [HDIC-TSJ_entries.tsv](https://github.com/shikeda/HDIC/blob/a339559de8245f3c52badab25fa5a40d8efb7d72/TSJ_entries.tsv) | 2018–2026 | 942 |
| KTB | Kōsanji copy of *Tenrei Banshō Meigi* · [HDIC-KTB_entries.txt](https://github.com/shikeda/HDIC/blob/a339559de8245f3c52badab25fa5a40d8efb7d72/KTB_entries.txt) | 1994–2022 | 71 |
| SYP | Song edition of *Yupian* · [HDIC-SYP.tsv](https://github.com/shikeda/HDIC/blob/a339559de8245f3c52badab25fa5a40d8efb7d72/SYP.tsv) | 2014–2026 | 15 |
| YYP | Original *Yupian* fragments · [HDIC-YYP.tsv](https://github.com/shikeda/HDIC/blob/a339559de8245f3c52badab25fa5a40d8efb7d72/YYP.tsv) | 2026 | 7 |

The source tables and filtered HDIC data are available under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).

## Sawndip and Taiwanese variants

- SAWD records come from [sawndip.txt](https://github.com/cjkvi/cjkvi-dict/blob/b8bf691420ebeb49e1f43f3f46a6f42828bdbeee/sawndip.txt), © 2014 CJKVI Database, based on [Asian Character Tables](http://east-chr-data.sourceforge.net/). The extractor removes dictionary entry markers and preserves identifiers such as `sawd-00125`. It retained 2,411 records.
- TWEDU records come from the Taiwan variant dictionary index in [twedu-dict.txt](https://github.com/cjkvi/cjkvi-dict/blob/b8bf691420ebeb49e1f43f3f46a6f42828bdbeee/twedu-dict.txt). Three records passed the initial filters. All three descriptions also occur in the zi.tools collection.

The Sawndip transcription lacks the column numbers used by Unihan's `GZ` references. The extractor tries different column breaks on each page. It scores them by matches to known characters and their descriptions, then excludes entries at assigned positions in any of the best-scoring arrangements. This heuristic can miss an assignment or omit a genuine candidate. It never assigns code points.

The [CJKVI Dictionary Database](https://github.com/cjkvi/cjkvi-dict/blob/b8bf691420ebeb49e1f43f3f46a6f42828bdbeee/README.md#licence) specifies GPL v2. These filtered tables retain the [GPL v2 terms](LICENSE-GPL2.txt).

## Vietnamese Chữ Nôm

The NOM references point to [nom_qn.txt](https://github.com/cjkvi/cjkvi-data/blob/e634e7da860d703e2e1f54dd2ac2d5aa113b7ac1/nom_qn.txt). Its source note credits *Kho chữ Hán-Nôm mã hoá*, 15 August 2007, © 2007 Viện nghiên cứu Hán-Nôm & Hội Bảo tồn Di sản chữ Nôm. The [Kanji Database Project](https://kanji-database.sourceforge.net/) lists GPL for specific datasets and MIT for the remainder. This file carries an original copyright credit without a separate file-specific license notice.

The extraction retains 1,273 structural facts with line locators. `NOM-L22` points to line 22, counting from one in the linked version. Only rows with historical `V04-` or `V+6` identifiers qualify. The extractor omits a row if a corresponding `V4-` or `VN-F` number appears in Unihan's Vietnamese sources. This check cannot establish character identity.

## Withdrawn and removed submissions

The 33 WITHDRAWN records are reviewer-written descriptions from [mkpoli/ids-input](https://github.com/mkpoli/ids-input/blob/a56b25ef7c240149e17595ca82bf6cd77ed2f3a9/data/glyph-ids.tsv), saved locally as `data-glyph-ids.tsv`. The [data notes](https://github.com/mkpoli/ids-input/blob/a56b25ef7c240149e17595ca82bf6cd77ed2f3a9/data/README.md#glyph-idstsv) release these editorial descriptions under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Only rows with an `ext_` key and the verdict `written` qualify. The identifiers follow [han-input](https://github.com/mkpoli/han-input).

Original IRG documents cover [Extension C removals](https://www.unicode.org/irg/docs/n1330-PDAM5ExtensionCRemovals.pdf), [Extension D G-source withdrawals](https://www.unicode.org/irg/docs/n1531-ExtensionDWithdraw.pdf), [other Extension D withdrawals](https://www.unicode.org/irg/docs/n1250-ExtensionDWithdraw.pdf), [Extension E withdrawals](https://www.unicode.org/irg/docs/n1841-ExtensionEWithdraw.pdf) and [Extension F SAT withdrawals](https://www.unicode.org/irg/docs/n1925-SATWithdrawList.pdf). A historical serial such as `ext_c_pdam5_removals:2AD0B` identifies the submission in that document. It carries no guarantee about a form's current assignment or proposal status.

## Rebuilding the candidate tables

Download the raw files at the linked revisions into one folder, using the local names above and preserving original bytes. Also download [Unihan 18.0](https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip) ([Unicode license](../data/LICENSE-Unicode.txt)). Run from the repository root with Node.js 24 and either Windows `tar.exe` or `unzip` on other platforms.

```sh
node scripts/extract-submissions.mjs path/to/source-folder path/to/Unihan.zip
```

The script verifies each file's Git blob hash and the Unihan version. It filters out exact matches to the encoded index's primary and alternative sequences and skips incomplete expressions and unresolved components. It writes four UTF-8 files in the source folder, with no header. Each row contains the IDS, collection code and source reference separated by tabs.

| Intermediate file | Codes | Records |
| --- | --- | ---: |
| `hdic.tsv` | HDIC | 7,461 |
| `regional.tsv` | SAWD, TWEDU | 2,414 |
| `nom.tsv` | NOM | 1,273 |
| `withdrawn.tsv` | WITHDRAWN | 33 |
