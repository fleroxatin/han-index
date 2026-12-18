# Grouping repeated shapes

[near-variants.json](../data/near-variants.json) maps an ideographic variation
sequence to the same base character or to a retained sequence with that base.
Every key and value is an original Unicode string. Each lookup resolves in a
single step. All registrations remain in the [IVD data](ivs.md) so a user
can still look up a grouped sequence.

The comparison uses the bundled Jigmo and GlyphWiki outlines in `HanFallback`
and `HanIVS`. Results apply to those renderings. An alternate typeface or
regional form can show different distinctions. The grouping leaves Unicode
identities and registration numbers intact.

| Result | Sequences |
| --- | ---: |
| Same outline as the base | 18,751 |
| Same outline as an earlier selector | 1,095 |
| Near match to an earlier selector | 1 |
| Kept as individual variants | 9,795 |
| All registered pairs | 29,642 |

For each base the builder checks selectors in ascending order. It first
compares the base, then previously retained variants. A match requires
identical contour breaks, point counts and on-curve flags in the same order.
Exact matches also have identical coordinates. A near match can move each
point by up to 8 of 1,024 font units, with root mean square displacement
at most 2 units. At 64 pixels per em, those limits are half a pixel and
one eighth of a pixel respectively. Different contour structures stay
separate even when the glyphs look alike at small sizes.

For example, U+4E00 followed by U+E0100 (VS17) is identical to 一.
U+7C13 followed by U+E0103 (VS20) groups with VS19, with tiny shifts in
12 of 277 points. U+990A followed by U+E0105 (VS22) remains distinct.

## Rebuild

Install the [font build dependencies](fonts.md) and run the following
commands from the repository root. The builder reads only local font files
and the local IVS registry.

```sh
python scripts/build-near-variants.py
python scripts/build-near-variants.py --verify
```
