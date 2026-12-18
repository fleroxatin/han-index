"""Build the regular HanSong face using the existing HanFallback ordering."""
import argparse
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from fontTools.pens.boundsPen import BoundsPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
URL = ("https://raw.githubusercontent.com/notofonts/noto-cjk/"
       "f8d157532fbfaeda587e826d4cd5b21a49186f7c/Serif/"
       "OTF/SimplifiedChinese/NotoSerifCJKsc-Regular.otf")
DIGEST = "2a2eae2628df83556c54018c41e20fa532c1b862c5256ae8b3f23feb918d12ca"


def groups(source):
    cmap = set(TTFont(source).getBestCmap())
    # The source predates the Unicode 18.0 split of 欥 and 𫠞.
    # HanFallback has an updated pair of glyphs.
    cmap.discard(0x6B25)
    style = (HERE.parent / "fonts.css").read_text(encoding="utf8")
    chunks = []
    for spec in re.findall(r"unicode-range: (.*?);", style):
        codes = []
        for part in spec.split(","):
            low, _, high = part[2:].partition("-")
            codes.extend(range(int(low, 16), int(high or low, 16) + 1))
        chunks.append([n for n in codes if n in cmap])
    initial, *others = chunks
    yield sorted(initial)
    rest = [n for chunk in others for n in chunk]
    for i in range(0, len(rest), 1050):
        yield sorted(rest[i:i + 1050])


def subset(task):
    source, i, codes = task
    font = TTFont(source, recalcTimestamp=False)
    opts = Options()
    opts.hinting = False
    opts.layout_features = []
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    sub = Subsetter(options=opts)
    sub.populate(unicodes=codes)
    sub.subset(font)
    psname = f"HanSong-Regular-{i:02d}"
    names = {1: "HanSong", 2: "Regular", 3: psname, 4: "HanSong Regular", 6: psname}
    for n in font["name"].names:
        if n.nameID in names:
            n.string = names[n.nameID]
    cff = font["CFF "].cff
    cff.fontNames[0] = psname
    top = cff.topDictIndex[0]
    top.FamilyName = "HanSong"
    top.FullName = "HanSong Regular"
    for j, fd in enumerate(top.FDArray):
        fd.FontName = f"{psname}-{j}"
    font.flavor = "woff2"
    out = BytesIO()
    font.save(out)
    data = out.getvalue()
    name = f"song-{i:02d}-{sha256(data).hexdigest()[:8]}.woff2"
    tt = TTFont(BytesIO(data))
    assert len(data) < 600_000 and (i or len(data) < 100_000)
    assert tt["OS/2"].usWeightClass == 400
    assert tt.getBestCmap().keys() == set(codes)
    gs = tt.getGlyphSet()
    for key in set(tt.getBestCmap().values()):
        pen = BoundsPen(gs)
        gs[key].draw(pen)
        assert pen.bounds and pen.bounds[0] < pen.bounds[2] and pen.bounds[1] < pen.bounds[3]
    (HERE / name).write_bytes(data)
    return name, len(data)


def ranges(codes):
    start = last = codes[0]
    for n in codes[1:] + [None]:
        if n != last + 1:
            yield f"U+{start:X}" if start == last else f"U+{start:X}-{last:X}"
            start = n
        last = n


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Path to a local copy of the upstream OTF.")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    with TemporaryDirectory() as temporary:
        source = args.source or Path(temporary) / "regular.otf"
        if not args.source:
            with urlopen(URL, timeout=120) as response:
                source.write_bytes(response.read())
        if sha256(source.read_bytes()).hexdigest() != DIGEST:
            raise ValueError("Unexpected source font")
        chunks = list(groups(source))
        assert sum(map(len, chunks)) == len(set().union(*chunks)) == 30648
        with ProcessPoolExecutor(max_workers=args.jobs) as executor:
            files = list(executor.map(subset, [(source, i, c) for i, c in enumerate(chunks)]))
    css = []
    for codes, (name, _) in zip(chunks, files, strict=True):
        css.append(
            "@font-face {\n  font-family: 'HanSong';\n  font-weight: 400;\n  font-display: swap;\n"
            f"  src: url('{name}') format('woff2');\n"
            f"  unicode-range: {','.join(ranges(codes))};\n}}\n"
        )
    (HERE / "song.css").write_text("".join(css), encoding="utf8", newline="\n")
    print(f"Verified {sum(map(len, chunks)):,} code points in {len(chunks)} subsets",
          f"({sum(size for _, size in files):,} bytes). First subset", files[0])


if __name__ == "__main__":
    main()
