"""Build private rendering aliases for the Unicode IVD of 2026-08-03."""

import argparse
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from xml.etree import ElementTree
from zipfile import ZipFile

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph

HERE = Path(__file__).resolve().parent
FIRST = 0xF0000
INPUTS = {
    "https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt":
        "2b466659c2bfde1c52e60bd9fc883ab14dfa5c583df024b80352420265d2cd87",
    "https://kamichikoichi.github.io/jigmo/Jigmo-20250912.zip":
        "5744c7386d129475d87607ca66d043c8793c65448adeaedc921b6931890e5d0b",
    "https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip":
        "4c93ea9c1f636451729a840978f1667a53886af37ba854fdcce109721c63d43e",
}


def sources(cache):
    for url, digest in INPUTS.items():
        path = cache / url.split("/")[-1]
        if path.exists():
            payload = path.read_bytes()
        else:
            with urlopen(url, timeout=120) as response:
                payload = response.read()
        if sha256(payload).hexdigest() != digest:
            raise ValueError(f"Unexpected data for {url}")
        if not path.exists():
            path.write_bytes(payload)


def registry(cache):
    sources = defaultdict(list)
    for line in (cache / "IVD_Sequences.txt").read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        pair, collection, identifier = line.split("; ")
        base, selector = (int(cp, 16) for cp in pair.split())
        assert 0xE0100 <= selector <= 0xE01EF
        sources[base, selector].append(f"{collection} {identifier}")
    assert len(sources) == 29642 and sum(map(len, sources.values())) == 39509
    # Keep one base and its selectors together, near other characters of
    # the same stroke count and radical in the default catalog ordering.
    with ZipFile(cache / "Unihan.zip") as z:
        lines = z.read("Unihan_IRGSources.txt").decode().splitlines()
    strokes, radicals = {}, {}
    for line in lines:
        if line.startswith("U+"):
            ref, key, value = line.split("\t")
            if key == "kTotalStrokes":
                strokes[int(ref[2:], 16)] = int(value.split()[0])
            if key == "kRSUnicode":
                radicals[int(ref[2:], 16)] = int(value.split(".")[0].rstrip("'"))
    pairs = sorted(sources, key=lambda p: (strokes[p[0]], radicals[p[0]], *p))
    rows = [f"{chr(b)}{chr(s)}\t{', '.join(sources[b, s])}" for b, s in pairs]
    (HERE / "ivs.bin").write_bytes(gzip.compress("\n".join(rows).encode(), mtime=0))
    return pairs


def outlines(cache, pairs):
    wanted = set(pairs)
    shapes = {}
    with ZipFile(cache / "Jigmo-20250912.zip") as archive:
        for name in ("Jigmo.ttf", "Jigmo2.ttf", "Jigmo3.ttf"):
            font = TTFont(BytesIO(archive.read(name)), lazy=True)
            cmap, glyphs = font.getBestCmap(), font["glyf"].glyphs
            for table in font["cmap"].tables:
                if table.format != 14:
                    continue
                for vs, mappings in table.uvsDict.items():
                    for base, glyph in mappings:
                        if (base, vs) in wanted:
                            # A default UVS explicitly selects this font's
                            # ordinary glyph. Missing UVSes never take this path.
                            row = glyphs[cmap[base] if glyph is None else glyph]
                            assert not row.isComposite()
                            shapes[base, vs] = row.data

    # Seven new sequences were registered after Jigmo's last release.
    assert len(shapes) == 29635
    for b, s in wanted - shapes.keys():
        svg = ElementTree.parse(HERE / f"u{b:x}-u{s:x}.svg")
        pen = TTGlyphPen(None)
        transform = TransformPen(pen, (5.375, 0, 0, -5.375, -25.5, 938))
        for path in svg.iter("{http://www.w3.org/2000/svg}path"):
            parse_path(path.get("d"), transform)
        shapes[b, s] = pen.glyph().compile(None)
    return shapes


def groups(pairs, shapes):
    group = {}
    size = 0
    for i, pair in enumerate(pairs):
        if size > 680_000 and pair[0] != pairs[i - 1][0]:
            yield group
            group, size = {}, 0
        data = shapes[pair]
        group[FIRST + i] = data
        size += len(data)
    if group:
        yield group


def encode(rows):
    first, last = min(rows), max(rows)
    cmap, names = {}, {}
    glyphs = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (1024, 0)}
    for cp, data in rows.items():
        if data not in names:
            name = f"u{cp:X}"
            glyph = Glyph(data)
            glyph.expand(None)
            glyph.removeHinting()
            assert glyph.numberOfContours > 0
            glyphs[name] = glyph
            metrics[name] = (1024, glyph.xMin)
            names[data] = name
        cmap[cp] = names[data]
    fb = FontBuilder(1024, isTTF=True)
    fb.font["head"].created = fb.font["head"].modified = 3_850_000_000
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=995, descent=-169)
    fb.setupNameTable({
        "familyName": "HanIVS", "styleName": "Regular",
        "fullName": f"HanIVS {first:X}", "psName": f"HanIVS-{first:X}",
        "copyright": "Jigmo (CC0) and GlyphWiki contributors",
    })
    fb.setupOS2(sTypoAscender=880, sTypoDescender=-144, usWinAscent=995, usWinDescent=169)
    fb.setupPost(keepGlyphNames=False)
    fb.font.flavor = "woff2"
    buffer = BytesIO()
    fb.save(buffer)
    payload = buffer.getvalue()
    name = f"ivs-{first:x}-{sha256(payload).hexdigest()[:8]}.woff2"
    tt = TTFont(BytesIO(payload))
    actual = tt.getBestCmap()
    assert len(payload) < 600_000 and actual.keys() == rows.keys()
    for cp, key in actual.items():
        glyph = tt["glyf"][key]
        assert glyph.numberOfContours > 0 and glyph.xMin < glyph.xMax and glyph.yMin < glyph.yMax
        assert glyph.coordinates == glyphs[cmap[cp]].coordinates
    (HERE / name).write_bytes(payload)
    return f"""@font-face {{
  font-family: 'HanIVS';
  font-weight: 400;
  font-display: swap;
  src: url('{name}') format('woff2');
  unicode-range: U+{first:X}-{last:X};
}}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Directory for downloaded sources")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        cache = args.cache or Path(tmp)
        cache.mkdir(exist_ok=True, parents=True)
        sources(cache)
        pairs = registry(cache)
        shapes = outlines(cache, pairs)
        with ProcessPoolExecutor(max_workers=args.jobs) as executor:
            css = list(executor.map(encode, groups(pairs, shapes)))
    (HERE / "ivs.css").write_text("".join(css), encoding="utf8", newline="\n")
    print(f"Verified {len(shapes):,} IVSes from {len(set(b for b, _ in pairs)):,} bases in {len(css)} files.")


if __name__ == "__main__":
    main()
