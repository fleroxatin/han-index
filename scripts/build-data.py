"""Rebuild the static Han catalog. Requires Python 3.10+ and no packages."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile
import gzip
import re
import argparse

OUT = Path(__file__).resolve().parents[1] / 'data'
UCD = 'https://www.unicode.org/Public/18.0.0/ucd/'
BABEL = 'https://raw.githubusercontent.com/babelstone/IDS/136d715d3cf010e846e21f2bf44a67debf187332/'
YI = 'https://raw.githubusercontent.com/yi-bai/ids/2f5edf58fe49e4a0dcaba73097756c5f0172da07/'
PUA = 'https://www.babelstone.co.uk/'
SOURCES = {
    'ucd': (UCD + 'UnicodeData.txt', '0736451de439ae7baf1425136617da495e09ee5afbe6e394374db7009ea08950'),
    'unihan': (UCD + 'Unihan.zip', '4c93ea9c1f636451729a840978f1667a53886af37ba854fdcce109721c63d43e'),
    'babel': (BABEL + 'IDS.TXT', '4f97d62f2c512b42e83ee4daacd42a38982df866a8bc7bb660e3c855f1d8c98a'),
    'yi': (YI + 'ids_lv2.txt', '67e940ff9f0463a5b8d45bb6391f95ee94280d09f96bd882c3d7ff39644cd3c1'),
    'LICENSE-Yi-Bai.txt': (YI + 'LICENSE', 'f1d89fe379529df4166f75142ff82c7cc302795ec992e2a64c189aa8733da419'),
    'pua_table': (PUA + 'Fonts/PUA.html', 'a31b6fa8b39f2258dcb64008971936a524bdc462f3b753b3e73d24fbbcec2417'),
    'pua_ids': (PUA + 'CJK/IDS_PUA.TXT', '9b083f81125cdfa8384a8b8df4ff2a706c018fc6c91185792060d3e873a9df72'),
    'BabelStoneHanPUA.woff': (PUA + 'Fonts/WOFF/BabelStoneHanPUA.woff', '275aa35448ab1e214e9c9e9a5cd0622dc20db8c1c2e3a1d8302a9696b52b6f34'),
}
ARITY = {**dict.fromkeys('⿰⿱⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽㇯', 2), '⿲': 3, '⿳': 3, '⿾': 1, '⿿': 1}
# Column order must match variantLabels in data/load.js. The last column
# holds reverse links from unified characters to compatibility characters.
VARIANTS = ('kSimplifiedVariant', 'kTraditionalVariant', 'kJapaneseNewVariant',
            'kJapaneseOldVariant', 'kSemanticVariant', 'kSpecializedSemanticVariant',
            'kZVariant', 'kSpoofingVariant', 'kCompatibilityVariant', 'compatibilityBacklinks')


def download(name):
    url, digest = SOURCES[name]
    if (OUT / name).is_file() and sha256((OUT / name).read_bytes()).hexdigest() == digest:
        return name, (OUT / name).read_bytes()
    with urlopen(url, timeout=60) as response:
        buf = response.read()
    if sha256(buf).hexdigest() != digest:
        raise ValueError(f'Unexpected checksum for {url}')
    return name, buf


def han_characters(ucd):
    """Expand only assigned unified and compatibility ideographs, preserving gaps."""
    for entry in ucd.decode('utf-8').splitlines():
        code, name, _ = entry.split(';', 2)
        if name.startswith('<CJK Ideograph'):
            if name.endswith('First>'):
                first = int(code, 16)
            elif name.endswith('Last>'):
                yield from map(chr, range(first, int(code, 16) + 1))
        elif name.startswith('CJK COMPATIBILITY IDEOGRAPH-'):
            yield chr(int(code, 16))


def read_unihan(buf):
    fields = defaultdict(dict)
    keep = {'kTotalStrokes', 'kRSUnicode', 'kMandarin', 'kDefinition',
            'kJapanese', 'kCantonese', 'kHangul', 'kKorean', *VARIANTS}
    with ZipFile(BytesIO(buf)) as archive:
        for filename in ('Unihan_IRGSources.txt', 'Unihan_Readings.txt', 'Unihan_Variants.txt'):
            for row in archive.read(filename).decode('utf-8').splitlines():
                if row.startswith('U+'):
                    code, field, value = row.split('\t')
                    if field in keep:
                        fields[field][chr(int(code[2:], 16))] = value
    return fields


def variant_rows(chars, fields):
    links = defaultdict(lambda: defaultdict(set))
    for column, field in enumerate(VARIANTS[:-1]):
        for ch, value in fields[field].items():
            for entry in value.split():
                # Semantic properties can suffix a reference such as <kMatthews.
                target = chr(int(entry.split('<')[0][2:], 16))
                assert ch in chars and target in chars
                if ch == target:
                    continue
                links[ch][column].add(target)
                if field == 'kCompatibilityVariant':
                    links[target][len(VARIANTS) - 1].add(ch)
    count = sum(len(group) for groups in links.values() for group in groups.values())
    print(f'{len(links):,} characters with variants, {count:,} directed links')
    rows = []
    for ch in chars:
        groups = links.get(ch, {})
        columns = [''.join(sorted(groups.get(i, ()))) for i in range(len(VARIANTS))] if groups else []
        rows.append((ch, columns))
    return rows


def babelstone(buf):
    fragments = {}
    for line in buf.decode('utf-8-sig').splitlines():
        if line.startswith('#\t{') and line.count('\t') == 3:
            _, key, _, expansion = line.split('\t', 3)
            fragments[key] = expansion
        if line.startswith('U+'):
            _, char, *forms = line.split('\t')
            for form in forms:
                seq = form.split('$')[0].lstrip('^〾')
                yield char, re.sub(r'\{\d+\}', lambda m: fragments.get(m[0], '？'), seq)


def yi_bai(buf):
    for line in buf.decode('utf-8-sig').splitlines():
        char, *columns = line.split('\t')
        for column in columns:
            for form in column.split(';'):
                # Strip variant labels and extended overlay placement hints.
                yield char, re.sub(r'\([^()]*\)|\[[^\]]*\]|^\{[^}]*\}', '', form)


def is_composition(seq, leaves):
    """Require exactly one complete prefix tree, with no custom placeholders."""
    if not seq or seq[0] not in ARITY:
        return False
    needed = 1
    for token in seq:
        if not needed or (token not in leaves and token not in ARITY):
            return False
        needed += ARITY.get(token, 0) - 1
    return needed == 0


def decompositions(sources, chars, compatibility):
    leaves = set(chars)
    for first, last in ((0x2E80, 0x2EF3), (0x2F00, 0x2FD5), (0x31C0, 0x31E5),
                        (0x3007, 0x3007), (0x3021, 0x3029)):
        leaves.update(map(chr, range(first, last + 1)))
    forms = defaultdict(list)
    for records in (babelstone(sources['babel']), yi_bai(sources['yi'])):
        for char, seq in records:
            if char in chars and char not in seq and is_composition(seq, leaves) and seq not in forms[char]:
                forms[char].append(seq)
    # IRG M65.06 split ⿰日欠 from U+6B25 into U+2B81E in Unicode 18.
    # Older descriptions of U+6B25 still list both forms.
    forms['欥'] = ['⿰曰欠']
    forms['𫠞'] = ['⿰日欠']
    for char, target in compatibility.items():
        if not forms[char]:
            forms[char] = forms[chr(int(target[2:], 16))]
    return forms


def private_use(sources, totals):
    """Retain unstarred v1.473 entries, skipping those now encoded in Extension J."""
    table = sources['pua_table'].decode('utf-8-sig')
    unstarred = {chr(int(cp, 16)) for cp in re.findall(r'id="U_(....)">U\+....<', table)}
    assert len(unstarred) == 4736
    strokes = {ch: int(count) for ch, count in totals.items()}
    strokes.update({chr(cp): 1 for cp in range(0x31C0, 0x31E6)})
    strokes.update({'⺀': 2, '⺄': 1, '⺆': 2, '⺈': 2, '⺊': 2, '⺗': 4, '⺝': 4, '〇': 1})

    def estimate(seq):
        # Unknown counts stay 0, including non-Han leaves without stroke data.
        tokens = iter(seq)
        def visit():
            ch = next(tokens)
            if ch not in ARITY:
                return strokes.get(ch, 0)
            parts = [visit() for _ in range(ARITY[ch])]
            if 0 in parts:
                return 0
            if ch == '㇯':
                return max(0, parts[0] - parts[1])
            return sum(parts)
        return visit()

    rows = []
    for line in sources['pua_ids'].decode('utf-8-sig').splitlines():
        if not line.startswith('U+'):
            continue
        code, ch, raw = line.split('\t')
        if ch not in unstarred:
            continue
        assert int(code[2:], 16) == ord(ch)
        seqs = []
        for seq in raw.strip('^$').split(' or '):
            seq = seq.replace('〾', '').replace(' ', '')
            if '？' not in seq and is_composition(seq, set(seq)):
                seqs.append(seq)
        count = estimate(seqs[0]) if seqs else 0
        rows.append((ch, (str(count), '0', *seqs)))
    assert len(rows) == len(unstarred) and {ch for ch, _ in rows} == unstarred
    print(f'{len(rows):,} PUA records, {sum(len(r) > 2 for _, r in rows):,} with IDS, '
          f'{sum(r[0] != "0" for _, r in rows):,} estimated stroke counts')
    return rows


def pack(name, rows):
    # Implicit scalar increments eliminate hundreds of kilobytes of UTF-8 keys.
    # A marker appears at the start and each time the code points skip a gap.
    lines = []
    previous = 0
    for char, fields in rows:
        if ord(char) != previous + 1:
            lines.append(f'@{ord(char):X}')
        lines.append('\t'.join(fields).rstrip('\t'))
        previous = ord(char)
    data = gzip.compress('\n'.join(lines).encode('utf-8'), compresslevel=9, mtime=0)
    print(f'{name}: {len(data):,} bytes')
    if len(data) >= 700000:
        raise ValueError('Shard too large')
    (OUT / (name + '.bin')).write_bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--variants-only', action='store_true', help='only rebuild the variant table')
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=5) as pool:
        sources = dict(pool.map(download, ('ucd', 'unihan') if args.variants_only else SOURCES))
    chars = dict.fromkeys(han_characters(sources['ucd']))
    fields = read_unihan(sources['unihan'])
    assert len(chars) == 102999
    assert chars.keys() == fields['kTotalStrokes'].keys() == fields['kRSUnicode'].keys()
    pack('variants', variant_rows(chars, fields))
    if args.variants_only:
        return

    forms = decompositions(sources, chars, fields['kCompatibilityVariant'])
    assert forms['明'][0] == '⿰日月' and forms['森'][0] == '⿱木林'
    assert forms['𳑹']
    index, dictionary, readings = [], [], []
    for ch in chars:
        strokes = fields['kTotalStrokes'][ch]
        radical = fields['kRSUnicode'][ch].split('.')[0].rstrip("'")
        assert 1 <= int(strokes) <= 84 and 1 <= int(radical) <= 214
        index.append((ch, (strokes, radical, *forms[ch])))
        dictionary.append((ch, (fields['kMandarin'].get(ch, ''), fields['kDefinition'].get(ch, ''))))
        hangul = ' '.join(t.split(':')[0] for t in fields['kHangul'].get(ch, '').split())
        readings.append((ch, (fields['kJapanese'].get(ch, ''), fields['kCantonese'].get(ch, ''),
                              hangul or fields['kKorean'].get(ch, ''))))

    print(f'{len(chars):,} entries, {sum(bool(forms[c]) for c in chars):,} with IDS, '
          f'{sum(len(forms[c]) for c in chars):,} sequences')
    print({k: len(v) for k, v in fields.items()})
    print(f'{sum(any(row) for _, row in readings):,} entries with additional readings')
    boundary = next(i for i, (ch, _) in enumerate(index) if ord(ch) == 0x20000)
    index.extend(private_use(sources, fields['kTotalStrokes']))
    pack('basic', index[:boundary])
    pack('supplementary', index[boundary:])
    pack('dictionary', dictionary)
    pack('readings', readings)
    for filename in ('LICENSE-Yi-Bai.txt', 'BabelStoneHanPUA.woff'):
        (OUT / filename).write_bytes(sources[filename])


if __name__ == '__main__':
    main()
