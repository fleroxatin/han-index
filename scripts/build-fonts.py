"""Make local, stroke-ordered WOFF2 ranges for all Unicode 18 Han entries."""

import argparse
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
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

OUT = Path(__file__).resolve().parents[1] / "fonts"
JIGMO = "https://kamichikoichi.github.io/jigmo/Jigmo-20250912.zip"
UCD = "https://www.unicode.org/Public/18.0.0/ucd/"
INPUTS = {
    JIGMO: "5744c7386d129475d87607ca66d043c8793c65448adeaedc921b6931890e5d0b",
    UCD + "Unihan.zip": "4c93ea9c1f636451729a840978f1667a53886af37ba854fdcce109721c63d43e",
    UCD + "UnicodeData.txt": "0736451de439ae7baf1425136617da495e09ee5afbe6e394374db7009ea08950",
    UCD + "CJKRadicals.txt": "689e2e5852699e7115823dc0b6d3e615eb767c7f477b615678f4f989d1f06105",
}
# This set keeps the first index page and common IDS examples in a single request.
COMMON = ("々〆〇〻广木林森日月明言吾語字氵青清女子好火山水金土⿰⿱⿸囗口人𠮷𠀀"
          "心手目田門艹鳥魚虫馬竹雨車糸貝阝本末未年左右上下东南西北春夏秋冬国國"
          "亻刂冫扌阝纟饣讠灬忄礻衤辶彳犭疒宀氵艸飠釒糹訁钅丷爫爪王玨玉石貝"
          "晶品炎焱燚淼众眾休信中漢汉龍龙語拼音學学和天地大小美安問间間")


def sources(cache):
    for url, digest in INPUTS.items():
        dest = cache / url.split("/")[-1]
        if not dest.exists():
            print("Downloading", url, flush=True)
            with urlopen(url, timeout=120) as response:
                value = response.read()
        else:
            value = dest.read_bytes()
        if sha256(value).hexdigest() != digest:
            raise ValueError(f"Digest mismatch for {url}")
        if not dest.exists():
            dest.write_bytes(value)


def repertoire(cache):
    with ZipFile(cache / "Unihan.zip") as u:
        lines = u.read("Unihan_IRGSources.txt").decode().splitlines()
    strokes, radicals = {}, {}
    for line in lines:
        if not line.startswith("U+"):
            continue
        cp, key, value = line.split("\t")
        n = int(cp[2:], 16)
        if key == "kTotalStrokes":
            strokes[n] = int(value.split()[0])
        if key == "kRSUnicode":
            radicals[n] = int(re.match(r"\d+", value)[0])
    assert len(strokes) == 102999
    first = set(map(ord, COMMON))
    # Hangzhou numerals are used as components, for example U+3022 and U+3023.
    first.update(range(0x3021, 0x302A))
    first.update(range(0x3038, 0x303B))
    for line in (cache / "UnicodeData.txt").read_text(encoding="utf8").splitlines():
        code, name, *_ = line.split(";")
        if name.startswith(("CJK STROKE", "CJK RADICAL", "KANGXI RADICAL",
                            "IDEOGRAPHIC DESCRIPTION CHARACTER")):
            first.add(int(code, 16))
    for line in (cache / "CJKRadicals.txt").read_text(encoding="utf8").splitlines():
        if line and line[0].isdigit():
            first.add(int(line.split(";")[-1], 16))
    first.update(cp for cp, s in strokes.items() if s <= 3)
    other = sorted(strokes.keys() - first,
                   key=lambda cp: (strokes[cp], radicals.get(cp, 0), cp))
    return sorted(first), other


def outlines(cache, required, verify):
    # Jigmo's three TrueType files use the same 1024-unit, full-width metrics.
    # Their base cmap glyphs are simple contours, so no layout tables are needed.
    rows = {}
    with ZipFile(cache / "Jigmo-20250912.zip") as archive:
        for name in ("Jigmo.ttf", "Jigmo2.ttf", "Jigmo3.ttf"):
            source = TTFont(BytesIO(archive.read(name)), lazy=True)
            cmap, glyf = source.getBestCmap(), source["glyf"].glyphs
            for cp in (required - rows.keys()) & cmap.keys():
                glyph = glyf[cmap[cp]]
                assert not glyph.isComposite()
                rows[cp] = glyph.data
        license_file = OUT / "CC0.txt"
        if verify:
            assert license_file.read_text(encoding="utf8").splitlines() == archive.read("LICENSE.txt").decode().splitlines()
        else:
            license_file.write_bytes(archive.read("LICENSE.txt"))

    # Unicode 18.0 disunified U+6B25 (曰欠) and U+2B81E (日欠) after the
    # Jigmo release. Map both 200-unit GlyphWiki paths to Jigmo's design grid.
    assert required - rows.keys() == {0x2B81E}
    for cp in (0x6B25, 0x2B81E):
        pen = TTGlyphPen(None)
        transform = TransformPen(pen, (5.375, 0, 0, -5.375, -25.5, 938))
        svg = ElementTree.parse(OUT / f"u{cp:x}.svg")
        for path in svg.iter("{http://www.w3.org/2000/svg}path"):
            parse_path(path.get("d"), transform)
        rows[cp] = pen.glyph().compile(None)
    return rows


def packs(first, other, rows):
    groups = [first]
    size = 0
    for cp in other:
        if not size or size + len(rows[cp]) > 850_000:
            groups.append([])
            size = 0
        groups[-1].append(cp)
        size += len(rows[cp])
    return [(i, {cp: rows[cp] for cp in sorted(group)}) for i, group in enumerate(groups)]


def encode(pack):
    index, rows = pack
    cmap = {cp: f"u{cp:X}" for cp in rows}
    glyphs = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (1024, 0)}
    for cp, data in rows.items():
        glyph = Glyph(data)
        glyph.expand(None)
        assert glyph.numberOfContours > 0
        glyph.removeHinting()
        glyphs[cmap[cp]] = glyph
        metrics[cmap[cp]] = (1024, glyph.xMin)

    fb = FontBuilder(1024, isTTF=True)
    fb.font["head"].created = fb.font["head"].modified = 3_850_000_000
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=995, descent=-169)
    fb.setupNameTable({
        "familyName": "HanFallback", "styleName": "Regular",
        "fullName": f"HanFallback {index:02d}", "psName": f"HanFallback-{index:02d}",
        "copyright": "Jigmo (CC0) and GlyphWiki contributors",
    })
    fb.setupOS2(sTypoAscender=880, sTypoDescender=-144, usWinAscent=995, usWinDescent=169)
    fb.setupPost(keepGlyphNames=False)
    fb.font.flavor = "woff2"
    buffer = BytesIO()
    fb.save(buffer)
    payload = buffer.getvalue()
    return f"han-{index:02d}-{sha256(payload).hexdigest()[:8]}.woff2", payload


def ranges(cps):
    # Adjacent code points usually share a stroke count. Merge them in CSS.
    previous = start = cps[0]
    for cp in cps[1:] + [None]:
        if previous + 1 != cp:
            yield f"U+{start:X}" if start == previous else f"U+{start:X}-{previous:X}"
            start = cp
        previous = cp


def check(file, expected):
    if len(file) >= 600_000:
        raise ValueError("Subset too large")
    tt = TTFont(BytesIO(file))
    cmap = tt.getBestCmap()
    assert cmap.keys() == set(expected)
    glyf = tt["glyf"]
    for cp, key in cmap.items():
        g = glyf[key]
        if g.numberOfContours <= 0 or g.xMin >= g.xMax or g.yMin >= g.yMax:
            raise ValueError(f"Blank outline at U+{cp:X}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Directory for downloaded source files")
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument("--verify", action="store_true", help="Check existing WOFF2 files")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        cache = args.cache or Path(tmp)
        cache.mkdir(exist_ok=True, parents=True)
        sources(cache)
        first, other = repertoire(cache)
        rows = outlines(cache, set(first + other), args.verify)
        groups = packs(first, other, rows)
    sheet = OUT / "fonts.css"
    with ProcessPoolExecutor(max_workers=args.jobs) as executor:
        if args.verify:
            filenames = re.findall(r"url\('([^']+)'\)", sheet.read_text(encoding="utf8"))
            results = [(name, (OUT / name).read_bytes()) for name in filenames]
        else:
            results = list(executor.map(encode, groups))
        list(executor.map(check, (p for _, p in results), (list(g) for _, g in groups)))
    css = []
    for (_, group), (name, payload) in zip(groups, results, strict=True):
        assert sha256(payload).hexdigest()[:8] in name
        if not args.verify:
            (OUT / name).write_bytes(payload)
        css.append(
            "@font-face {\n  font-family: 'HanFallback';\n  font-display: swap;\n"
            f"  src: url('{name}') format('woff2');\n"
            f"  unicode-range: {','.join(ranges(list(group)))};\n}}\n"
        )
    content = "".join(css)
    if args.verify:
        assert sheet.read_text(encoding="utf8") == content
    else:
        sheet.write_text(content, encoding="utf8", newline="\n")
    sizes = [len(blob) for _, blob in results]
    print(f"Verified {len(rows):,} outlines in {len(groups)} subsets "
          f"({sum(sizes):,} bytes, initial {sizes[0]:,}, largest {max(sizes):,}).")


if __name__ == "__main__":
    main()
