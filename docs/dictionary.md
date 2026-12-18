# English character dictionary

The optional dictionary is adapted from [CC-CEDICT, published by MDBG](https://www.mdbg.net/chinese/dictionary?page=cc-cedict),
with contributions from the [CC-CEDICT editors and community](https://cc-cedict.org/wiki/start#attribution).
The original CEDICT is copyright © 1997, 1998 Paul Andrew Denisowski.
The derived table in `data/dictionary-en.bin` is released under
[Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).
See the [attribution and release notice](../data/LICENSE-CC-CEDICT.txt).

The 2026-12-18 release supplies 13,503 pronunciation entries and 27,948
English senses for 14,376 distinct characters. The builder keeps entries
whose traditional and simplified headwords are each one Han character in
the Unicode catalog. It turns numbered Mandarin Pinyin into tone marks,
preserves separate readings and names, and separates the dictionary’s
slash-delimited senses. Cross-references can still include longer words.
An empty pronunciation means the source marked it as unknown.

`loadDictionary()` in `data/dictionary.js` loads the table on demand and
returns a map keyed by either form. Each key points to a list of entries,
each with `traditional`, `simplified`, `pinyin` and an array of `meanings`.
A character can have multiple entries. Some simplified forms correspond to
several traditional characters, and some characters have distinct readings
for proper names. A missing map key means CC-CEDICT has no qualifying entry.

Run `py scripts/build-dictionary.py` with Python 3.10+ to use the latest
official CC-CEDICT release. To reproduce a specific version, pass the
archived MDBG `.txt.gz` file as the single argument. The builder requires
the existing Unicode catalog shards. It verifies the source format and
license, then writes only the derived table and its release notice.
