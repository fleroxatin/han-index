# SPDX-License-Identifier: GPL-2.0-only
"""Build separate CHISE / CJKVI source references. See docs/chise.md."""
from collections import Counter, defaultdict
from pathlib import Path
import re
import gzip
import unicodedata
import sys
import zipfile
from xml.etree import ElementTree as ET

root = Path(sys.argv[1])
aliases_file = root / "glyphwiki-aliases.tsv"

def map_glyphwiki(dump):
    # Only full glyph aliases that point directly to a Unicode character or
    # one of its regional drawings. A merely related character is not an alias.
    out = {}
    with dump.open("rt", encoding="utf8") as src:
        for line in src:
            if not line.startswith((' cdp-', ' gt-', ' dkw-', ' cbeta-', ' aj1-')):
                continue
            name, _, data = (part.strip() for part in line.split('|', 2))
            if not re.fullmatch(r'(?:cdp-[0-9a-f]{4}|gt-k?\d{5}|dkw-\d{5}|cbeta-\d{5}|aj1-\d{5})', name):
                continue
            m = re.fullmatch(r'99:0:0:0:0:200:200:u([0-9a-f]{4,5})(?:-[gtjkhvm])?(?::0:0:0)?', data)
            if not m or m[1] in ('3013', 'fffd'):
                continue
            alias = name.upper().replace('CBETA-', 'CB').replace('DKW-', 'M-')
            out[alias] = chr(int(m[1], 16))
    aliases_file.write_text(''.join(f'{k}\t{v}\n' for k, v in sorted(out.items())), encoding="utf8", newline='\n')

if len(sys.argv) == 3:
    map_glyphwiki(Path(sys.argv[2]))
    print('Wrote', aliases_file)
    sys.exit()
# References use the full displayed code, without an extra prefix.
def table(filename):
    return (root / filename).read_text(encoding='utf-8-sig').splitlines()

def read_zip(z, name):
    key = next(path for path in z.namelist() if path.endswith('/'+name))
    return z.read(key).decode('utf-8-sig').splitlines()

# The MJ workbook serves only to filter out assignments. Nothing from it
# appears in the exported data. Iterate XML to avoid an XLSX library dependency.
def mj_assigned():
    z = zipfile.ZipFile(root / 'mj.xlsx')
    strings = [''.join(item.itertext()) for item in ET.fromstring(z.read('xl/sharedStrings.xml'))]
    assigned = set()
    for _, row in ET.iterparse(z.open('xl/worksheets/sheet1.xml')):
        if not row.tag.endswith('}row'):
            continue
        values = {}
        for p in row:
            k = p.attrib['r'].rstrip('0123456789')
            if k in ('D','H','I','S'):
                v = p.findtext('{*}v','')
                if p.attrib.get('t') == 's':
                    v = strings[int(v)]
                values[k] = v
        if values.get('D','').startswith('U+'):
            for col, prefix in (('H','KS'),('I','JT'),('S','TK')):
                for value in re.findall(r'[0-9A-F]{4,8}', values.get(col,'')):
                    assigned.add(prefix + value)
        row.clear()
    return assigned

mapping = dict(line.split('\t') for line in table('glyphwiki-aliases.tsv'))
blocked = set(mapping)
blocked.update(mj_assigned())
for name in ('hducs2ivs.txt', 'hducs2juki.txt', 'hducs2koseki.txt'):
    for s in table(name):
        if s.startswith('#'):
            continue
        ref, ucs, *_ = s.split('\t')
        if ucs.strip():
            blocked.add(ref.strip('*'))
for name in ('hanyo_chimei.xml','hanyo_nondic.xml'):
    for record in ET.parse(root/name).getroot():
        if record.get('ucs') and record.get('id'):
            blocked.add(record.attrib['id'])
for line in table('hd2cid.txt'):
    if 'CID+' in line:
        blocked.add(line.split('\t')[0].strip('*'))

for s in table('dkw2ucs.txt'):
    row = s.split()
    if not row or not (m:=re.fullmatch(r'D(H?\d+)\.(\d+)',row[0])):
        continue
    ref = 'M' + ('H-' + m[1][1:] if m[1].startswith('H') else '-' + m[1])
    if any(v.startswith('U+') or re.match(r'^DH?\d+\.',v) for v in row[4:]) or 'missing' in s:
        blocked.add(ref)
    if m[2]=='0' and len(row)==5 and row[4].startswith('U+'):
        mapping.setdefault(ref,chr(int(row[4][2:],16)))

for s in table('cbeta_gaiji.csv')[1:]:
    ref, encoded, char, *_ = s.split('\t')
    if encoded:
        blocked.add(ref)
        if len(char)==1:
            mapping[ref] = char

# Do not attach competing descriptions to a CBETA ID already resolved from
# their current notation by extract-records.mjs.
blocked.update(line.split('\t')[2] for line in table('../raw/cbeta.tsv') if line)

# Narrow character ranges avoid private-use stand-ins, unresolved entities,
# circled number placeholders, variation selectors and damaged OCR strings.
def legal(ch):
    n = ord(ch)
    return (
        0x3400 <= n <= 0x4dbf or 0x4e00 <= n <= 0x9fff or 0xf900 <= n <= 0xfaff or
        0x20000 <= n <= 0x2a6df or 0x2a700 <= n <= 0x2ee5f or 0x2f800 <= n <= 0x2fa1f or
        0x30000 <= n <= 0x33479 or 0x2e80 <= n <= 0x2ef3 or 0x2f00 <= n <= 0x2fd5 or
        0x31c0 <= n <= 0x31e3 or 0x3041 <= n <= 0x30fa or ch in '〇〆〢〣々'
    )

def replace_entity(match):
    ref = match[1].removeprefix('I-')
    if ref in mapping:
        return mapping[ref]
    if re.fullmatch(r'B-[0-9A-F]{4}',ref):
        try:
            return bytes.fromhex(ref[2:]).decode('big5')
        except UnicodeError:
            return '?'
    if re.fullmatch(r'U\+[A-F0-9]{4,5}',ref):
        return chr(int(ref[2:],16))
    return '?'

def clean(s):
    s = re.sub(r'&([^;]+);',replace_entity,s.strip())
    if not s or not '\u2ff0' <= s[0] <= '\u2fff':
        return ''
    todo = 1
    for char in s:
        if todo<=0:
            return ''
        todo -= 1
        if '\u2ff0' <= char <= '\u2fff':
            todo += 3 if char in '⿲⿳' else 1 if char in '⿾⿿' else 2
        elif not legal(char):
            return ''
    return s if todo==0 and len(s)<60 else ''

out = {}
counts=Counter()
def add(ref, code, s):
    if ref in blocked or ref in out:
        return
    raw = clean(s)
    if raw:
        out[ref]=(raw,code,ref)
        counts[code]+=1

chise = zipfile.ZipFile(root / 'chise-ids-705448fa48702f98de8a23bd69349028270c9814.zip')
for group,code in [('HZK','CHZ'),('CDP','CDP'),('Daikanwa','DKW'),('CBETA','CCB')]:
    for path in chise.namelist():
        if not path.split('/')[-1].startswith('IDS-'+group):
            continue
        for s in read_zip(chise,path.split('/')[-1]):
            fields=s.split('\t')
            if len(fields)<3 or s.startswith(';'):
                continue
            ref, entity, raw=map(str.strip,fields[:3])
            if entity not in ('&'+ref+';', '&I-'+ref+';') or not re.fullmatch(r'[A-Z0-9-]+',ref):
                continue
            add(ref,code,raw)
cjkvi = zipfile.ZipFile(root/'cjkvi-cjkvi-ids-86b4d16159f0079437870408f0ca186e529015db.zip')
for filename,code in [('hanyo-ids.txt','HD'),('waseikanji-ids.txt','WASEI')]:
    for s in read_zip(cjkvi,filename):
        fields = s.split('\t')
        if len(fields)<2 or (len(fields)>2 and fields[2].strip()):
            continue
        ref, raw=map(str.strip,fields[:2])
        if code=='WASEI':
            ref = 'WASEI-'+ref
        elif ref.rstrip('S') in blocked:
            continue
        add(ref,code,raw)
# Use the repository's equivalent spelling only when that exact IDS already
# has a record. For example, ⺅ is a CJK radical spelling of 亻. Never use
# one of these equivalences to invent a previously unattested structure.
data = Path(__file__).resolve().parent.parent / 'data'
def lines(name):
    return gzip.decompress((data/(name+'.bin')).read_bytes()).decode().splitlines()
catalog = {row.split('\t')[1] for row in lines('zi')}
for filename in ('basic', 'supplementary'):
    for row in lines(filename):
        catalog.update(row.split('\t')[2:])
radicals={}
for line in table('EquivalentUnifiedIdeograph.txt'):
    fields=line.split('#')[0].strip()
    if not fields:
        continue
    src, dst = fields.split(';')
    start,*ends = (int(value,16) for value in src.split('..'))
    for code in range(start,1+(ends[0] if ends else start)):
        if 0x2e80<=code<=0x2fd5:
            radicals[code]=int(dst,16)
def deduplicate(s):
    if s in catalog:
        return s
    for variant in (s.translate(radicals), unicodedata.normalize('NFC',s), unicodedata.normalize('NFC',s.translate(radicals))):
        if variant in catalog:
            return variant
    return s

rows = sorted((deduplicate(raw),code,ref) for raw,code,ref in out.values())
print(dict(counts),'total',len(rows),'distinct IDS',len(set(r[0] for r in rows)))
print('Coalesced',sum(out[ref][0]!=raw for raw,code,ref in rows))
print('Extra forms before other source imports',Counter(k for raw,k,ref in rows if raw not in catalog))
(root/'chise.tsv').write_text(''.join('\t'.join(row)+'\n' for row in rows),encoding='utf8',newline='\n')
