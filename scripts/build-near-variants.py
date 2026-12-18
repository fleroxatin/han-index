"""Compare bundled Jigmo IVS outlines to base and same-character alternatives."""

import argparse
from array import array
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from pathlib import Path
import re

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / "fonts"
TABLE = ROOT / "data" / "near-variants.json"


def extract(task):
    path, requested = task
    font = TTFont(path, lazy=True)
    assert font["head"].unitsPerEm == 1024
    glyphs = font["glyf"]
    result = {}
    for cp, name in font.getBestCmap().items():
        if cp not in requested:
            continue
        g = glyphs[name]
        assert g.numberOfContours > 0 and font["hmtx"][name][0] == 1024
        # Preserve contour breaks, coordinate order and on/off-curve flags.
        # Compression and TrueType hint encoding can vary across subsets.
        result[cp] = (tuple(g.endPtsOfContours), bytes(flag & 1 for flag in g.flags),
                      array("h", (v for pair in g.coordinates for v in pair)))
    return result


def tasks(sheet, requested):
    files = re.findall(r"url\('([^']+\.woff2)'\)", sheet.read_text(encoding="utf8"))
    for filename in files:
        yield sheet.parent / filename, requested


def difference(a, b):
    ends, flags, points = a
    if ends != b[0] or flags != b[1]:
        return None
    other = b[2]
    if points == other:
        return "identical"
    # A maximum displacement of 8/1024 em is half a pixel at 64 px.
    # Also impose RMS displacement below 2/1024 em across all vertices.
    sum_sq = 0
    for i in range(0, len(points), 2):
        dx, dy = points[i] - other[i], points[i + 1] - other[i + 1]
        squared = dx * dx + dy * dy
        if squared > 64:
            return None
        sum_sq += squared
    if sum_sq <= 4 * (len(points) // 2):
        return "near"
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    raw = gzip.decompress((FONT / "ivs" / "ivs.bin").read_bytes()).decode()
    refs = {line.partition("\t")[0]: 0xF0000 + i for i, line in enumerate(raw.splitlines())}
    assert len(refs) == 29642
    bases = {ord(text[0]) for text in refs}
    jobs = [*tasks(FONT / "fonts.css", bases), *tasks(FONT / "ivs" / "ivs.css", set(refs.values()))]
    data = {}
    with ProcessPoolExecutor(max_workers=args.jobs) as pool:
        for chunk in pool.map(extract, jobs):
            data.update(chunk)
    assert set(data) == bases.union(refs.values())
    kept, aliases, counts = {}, {}, Counter()
    for text, cp in sorted(refs.items()):
        base = text[0]
        options = kept.setdefault(base, [(base, ord(base))])
        for representative, other in options:
            kind = difference(data[cp], data[other])
            if kind:
                aliases[text] = representative
                counts[kind, "base" if representative == base else "earlier"] += 1
                if kind == "near":
                    print(f"Near match U+{ord(base):X} U+{ord(text[1]):X} to",
                          "base" if representative == base else f"U+{ord(representative[1]):X}")
                break
        else:
            options.append((text, cp))
    assert not aliases.keys() & set(aliases.values())
    assert aliases["\u4e00\U000e0100"] == "\u4e00"
    assert "\u990a\U000e0105" not in aliases
    payload = json.dumps(aliases, ensure_ascii=False, separators=(",", ":")).encode() + b"\n"
    if args.verify:
        assert json.loads(TABLE.read_bytes()) == aliases
    else:
        TABLE.write_bytes(payload)
    print(counts)
    print(f"{len(aliases):,} aliases, {len(refs) - len(aliases):,} retained IVSes, {len(payload):,} bytes.")


if __name__ == "__main__":
    main()
