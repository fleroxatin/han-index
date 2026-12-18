"""Prepare the optional CC-CEDICT single-character English dictionary."""
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
import argparse
import gzip
import re
import unicodedata

DATA = Path(__file__).resolve().parents[1] / 'data'
SOURCE = 'https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz'
LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/'
DOWNLOAD = 'https://www.mdbg.net/chinese/dictionary?page=cc-cedict'


def catalog():
    """Read scalar keys from the same two shards the reader uses."""
    chars = set()
    for name in ('basic.bin', 'supplementary.bin'):
        for line in gzip.decompress((DATA / name).read_bytes()).decode().split('\n'):
            if line.startswith('@'):
                code = int(line[1:], 16)
            else:
                if not 0xE000 <= code <= 0xF8FF:
                    chars.add(chr(code))
                code += 1
    return chars


def mark_syllable(match):
    word = match[1].replace('u:', 'ü').replace('U:', 'Ü')
    tone = int(match[2])
    if tone == 5:
        return word
    lower = word.lower()
    # Prefer a then e, the o in ou, otherwise the final vowel (e.g. liú, guǐ).
    for preferred in ('a', 'e', 'ou'):
        index = lower.find(preferred)
        if index >= 0:
            break
    else:
        positions = [i for i, c in enumerate(lower) if c in 'iouü']
        if positions:
            index = positions[-1]
        elif lower in ('m', 'n', 'ng', 'hm', 'hng'):
            index = max(lower.find('m'), lower.find('n'))
        else:
            return match[0]
    mark = ['','\u0304','\u0301','\u030c','\u0300'][tone]
    return unicodedata.normalize('NFC', word[:index+1] + mark + word[index+1:])


def pinyin(text):
    if text == 'xx5':
        return ''
    return re.sub(r'([a-zA-ZüÜ:]+)([1-5])', mark_syllable, text)


def reference(match):
    value = match[1]
    if not re.fullmatch(r'[a-zA-ZüÜ:1-5 \-\']+', value) or not re.search(r'[a-zA-ZüÜ:][1-5]', value):
        return match[0]
    return '[' + pinyin(value) + ']' if value != 'xx5' else match[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', nargs='?', type=Path, help='optional archived MDBG .txt.gz release')
    args = parser.parse_args()
    if args.snapshot:
        payload = args.snapshot.read_bytes()
    else:
        with urlopen(SOURCE, timeout=60) as response:
            payload = response.read()
    text = gzip.decompress(payload).decode('utf-8-sig')
    metadata = dict(row[3:].split('=', 1) for row in text.splitlines() if row.startswith('#! '))
    if metadata['license'] != LICENSE or metadata['version'] != '1' or metadata['publisher'] != 'MDBG':
        raise ValueError('Check source, format and license before using a new release.')
    release = datetime.strptime(metadata['date'], '%Y-%m-%dT%H:%M:%SZ')
    chars = catalog()
    result = []
    keys = set()
    senses = 0
    for line in text.splitlines():
        if not line or line.startswith('#'):
            continue
        record = re.fullmatch(r'(\S+) (\S+) \[([^\]]+)\] /(.+)/', line)
        if not record:
            raise ValueError('Unexpected CC-CEDICT line')
        traditional, simplified, pronunciation, body = record.groups()
        if traditional not in chars or simplified not in chars:
            continue
        reading = pinyin(pronunciation)
        meanings = [re.sub(r'\[([^\]]+)\]', reference, item.strip()) for item in body.split('/') if item.strip()]
        assert meanings and not any('\t' in value for value in meanings)
        assert not re.search(r'[0-9:]', reading)
        result.append('\t'.join((traditional, simplified, reading, *meanings)))
        keys.update((traditional, simplified))
        senses += len(meanings)
    assert len(keys) > 13000
    assert pinyin('lu:4') == 'lǜ' and pinyin('liu2') == 'liú' and pinyin('gui3') == 'guǐ'
    assert pinyin('Ming2') == 'Míng' and pinyin('m2') == 'ḿ' and pinyin('qian1ke4') == 'qiānkè'
    content = gzip.compress('\n'.join(result).encode(), compresslevel=9, mtime=0)
    notice = f"""CC-CEDICT single-character English dictionary

The file dictionary-en.bin is adapted from CC-CEDICT by the CC-CEDICT
contributors and editors, published by MDBG.
{DOWNLOAD}
https://cc-cedict.org/wiki/start#attribution

Base work CEDICT copyright © 1997, 1998 Paul Andrew Denisowski.
Source release {release:%Y-%m-%d %H:%M:%S} UTC
Source archive SHA-256 {sha256(payload).hexdigest()}

Adaptation for Han Index retains single-character Han headwords, converts
numeric Pinyin to tone marks, and stores separate English senses in a
compressed table. This table is shared under the same Creative Commons
Attribution-ShareAlike 4.0 International License as CC-CEDICT.
{LICENSE}
{LICENSE}legalcode.en

The dictionary is provided without warranty. This notice covers the
derived dictionary table. Other project resources have separate terms.
"""
    (DATA / 'dictionary-en.bin').write_bytes(content)
    (DATA / 'LICENSE-CC-CEDICT.txt').write_bytes(notice.encode('utf-8'))
    print(f'{len(result):,} entries across {len(keys):,} characters, {senses:,} senses, {len(content):,} bytes')
    print(notice)


if __name__ == '__main__':
    main()
