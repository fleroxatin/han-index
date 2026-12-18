/** Extract GlyphWiki IDS and selected historical and reference drawings.
 * Uses the sparse lookup and the same flattening rules as build-strokes.mjs.
 * Run on Node 22+ with paths to the extracted dump, KAGE 0.7.0 and output dir.
 */
import {closeSync, createReadStream, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, writeSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {parseIDS,serializeIDS} from '../ids.js'

const [dumpDir, engineFile, out] = process.argv.slice(2)
if (!dumpDir || !engineFile || !out) throw Error('Pass a dump folder, kage.min.mjs v0.7.0 and output directory.')
const engineHash = createHash('sha256').update(readFileSync(engineFile)).digest('hex')
assert.equal(engineHash, 'b0b8ecc9322c9c1a5582d3a10d3d8a3c5957b6d9a6650f6a074c457b0a70e435')
const {Kage, Polygons} = await import(pathToFileURL(engineFile))
const engine = new Kage()
mkdirSync(out, {recursive:true})

// These dumps are sorted by glyph name. Use a sparse byte index so 1.2 GB
// of current and historical data need not be held in memory at once.
function openDump(file) {
  const fd = openSync(join(dumpDir, file), 'r')
  const end = fstatSync(fd).size
  const pages = [], cache = new Map()
  const probe = Buffer.alloc(4096)
  for (let pos = 0; pos < end; pos += 32768) {
    const n = readSync(fd, probe, 0, probe.length, pos)
    const start = probe.indexOf(10) + 1
    if (start < 1 || start >= n || probe[start] !== 32) continue
    const name = probe.toString('ascii', start + 1, probe.indexOf(32, start + 1))
    if (!name || name === 'name') continue
    assert(!pages.length || pages.at(-1).name < name, 'Unexpected GlyphWiki ordering')
    pages.push({name, offset:pos + start})
  }
  // The first two lines are the table header and separator.
  readSync(fd, probe, 0, probe.length, 0)
  const afterHeader = probe.indexOf(10, probe.indexOf(10) + 1) + 1
  if (!pages.length || pages[0].offset > afterHeader) pages.unshift({name:'',offset:afterHeader})

  function get(name) {
    let lo = 0, hi = pages.length
    while (hi - lo > 1) {
      const mid = (hi + lo) >>> 1
      if (pages[mid].name <= name) lo = mid
      else hi = mid
    }
    let data = cache.get(lo)
    if (!data) {
      const offset = pages[lo].offset, size = (pages[lo+1]?.offset ?? end) - offset
      const block = Buffer.allocUnsafe(size)
      assert.equal(readSync(fd, block, 0, size, offset), size)
      data = new Map()
      for (const line of block.toString('utf8').split('\n')) {
        const i = line.indexOf('|'), j = line.indexOf('|',i+1)
        if (i < 0 || j < 0) continue
        data.set(line.slice(0,i).trim(), {related:line.slice(i+1,j).trim(), data:line.slice(j+1).trim()})
      }
      if (cache.size >= 96) cache.delete(cache.keys().next().value)
      cache.set(lo, data)
    }
    return data.get(name)
  }
  return {get, close:() => closeSync(fd)}
}
const latest = openDump('dump_newest_only.txt')
const history = openDump('dump_all_versions.txt')
console.log('Indexed GlyphWiki and versioned components.')
const definitions = new Map(), rejected = new Map()
const record = name => name.includes('@') ? history.get(name.replace('@','\\@')) : latest.get(name)

const get = name => record(name)?.data
// KAGE silently skips absent child components. Reject incomplete trees instead.
function resolve(name, trail = new Set()) {
  if (definitions.has(name)) return definitions.get(name)
  if (trail.size >= 30 || trail.has(name) || /^(u3013|ufffd|u25a1|u0000)(?:[-@]|$)/.test(name)) return null
  const data = get(name)
  if (!data) return null
  trail.add(name)
  let count = 0
  for (const item of data.split('$')) {
    const fields = item.split(':')
    if (+fields[0] === 99) {
      if (!fields[7]) return null
      const child = resolve(fields[7], trail)
      if (!child) return null
      count += child.count
    } else count++
    if (count > 256) return null
  }
  trail.delete(name)
  const result = {count,data}
  definitions.set(name,result)
  return result
}
engine.kBuhin.onMissing = name => {
  const ref = definitions.get(name)
  if (!ref) throw Error('Incomplete reference ' + name)
  return ref.data
}

// v0.7.0 exposes Stroke fields without toArray(). Preserve the adjustment
// flags and omit unused coordinates (the engine stores NaN in those slots).
const coordinateCounts = new Map([[0,4],[1,4],[2,6],[3,6],[4,6],[6,8],[7,8],[12,8]])
function serialize(stroke) {
  const n = coordinateCounts.get(stroke.a1_100)
  if (!n) throw Error('Unknown stroke type')
  const values = [stroke.a1_opt*100+stroke.a1_100,stroke.a2_opt*100+stroke.a2_100,stroke.a3_opt*100+stroke.a3_100]
  const coords = [stroke.x1,stroke.y1,stroke.x2,stroke.y2,stroke.x3,stroke.y3,stroke.x4,stroke.y4]
  for (let i=0; i<n; i++) values.push(Math.round(coords[i]))
  if (values.some(x => !Number.isFinite(x)) || values.slice(3).some(v => v < -100 || v > 300)) throw Error('Invalid coordinates')
  return values.join(':')
}
function flatten(name, validate=true) {
  if (!get(name)) return null
  try {
    const root = resolve(name)
    if (!root) throw Error('Missing reference')
    const raw = engine.getEachStrokes(root.data)
    assert.equal(raw.length,root.count)
    // 0:0:0:0 separators do not draw. Keep actual reflection/rotation commands.
    const strokes = raw.filter(s => s.a1_100 !== 0 || [97,98,99].includes(s.a2_100))
    if (!strokes.some(s => s.a1_100 !== 0)) throw Error('Empty glyph')
    const data = strokes.map(serialize).join('$')
    const check = engine.getEachStrokes(data)
    if (check.length !== strokes.length || check.map(serialize).join('$') !== data) throw Error('Round-trip mismatch')
    if (!validate) return data
    const polygons = new Polygons()
    engine.makeGlyph2(polygons,data)
    if (!polygons.array.length || polygons.array.some(p => p.array.some(pt => !Number.isFinite(pt.x + pt.y)))) throw Error('Broken drawing')
    let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity, area=0
    for (const poly of polygons.array) {
      let a = 0, last = poly.array.at(-1)
      for (const pt of poly.array) {
        minX=Math.min(minX,pt.x); maxX=Math.max(maxX,pt.x)
        minY=Math.min(minY,pt.y); maxY=Math.max(maxY,pt.y)
        a+=last.x*pt.y-pt.x*last.y
        last=pt
      }
      area+=Math.abs(a)/2
    }
    if (minX < -15 || minY < -15 || maxX > 215 || maxY > 215 ||
        maxX-minX < 42 || maxY-minY < 42 || area < 150 || area > 49000) throw Error('Unusable bounds')
    return data
  } catch (error) {
    rejected.set(name,error.message)
    return null
  }
}

// Compare only against assigned Unicode, its variations and other candidates.
// Existing non-Unicode records are reconciled separately when merging.
const digest = value => createHash('sha256').update(value).digest('hex').slice(0,32)
const read = path => gunzipSync(readFileSync(new URL(path,import.meta.url))).toString('utf8').split('\n')
const han = new Set(), allowed = new Set(), blocked = new Set(), seen = new Set()
for (const file of ['basic','supplementary']) {
  let cp=0
  for (const row of read('../data/'+file+'.bin')) {
    if (row.startsWith('@')) {cp=parseInt(row.slice(1),16);continue}
    const n=cp++
    if (n>=0xe000 && n<=0xf8ff) continue
    han.add(n)
    for(const ids of row.split('\t').slice(2)) if (ids) blocked.add(ids)
  }
}
assert.equal(han.size,102999)
const dir = new URL('../strokes/',import.meta.url)
for (const file of readdirSync(dir).filter(x=>x.endsWith('.bin'))) {
  const sheet = JSON.parse(gunzipSync(readFileSync(new URL(file,dir))))
  for (const [char,forms] of Object.entries(sheet)) {
    allowed.add(char.codePointAt(0))
    seen.add(digest(forms[0]))
  }
}

const op = /u(?:2ff[0-9a-f]|31ef)-/
const rawAlias = /^99:0:0:0:0:200:200:([^:$]+)(?::0:0:0)?$/
function alias(name) {
  const value = get(name)
  return value && rawAlias.exec(value)?.[1]
}
function unicode(name) {
  const m = /^u([a-f0-9]{4,5})(?:-[a-z0-9-]+)?(?:@\d+)?$/.exec(name)
  return m ? parseInt(m[1],16) : null
}
const registered = new Set(), denied = new Set()
for (const line of read('../fonts/ivs/ivs.bin')) {
  const [a,b] = [...line.split('\t')[0]].map(c=>c.codePointAt(0).toString(16))
  registered.add('u'+a+'-u'+b)
}
function denyChain(name) {
  for (let n=0; name && n < 30 && !denied.has(name); n++) {
    denied.add(name)
    if (name.includes('@')) denied.add(name.split('@')[0])
    name=alias(name)
  }
}
function isEncodedAlias(name) {
  for (let n=0; name && n<30; n++) {
    if (denied.has(name) || han.has(unicode(name))) return true
    const entry = record(name)
    if (!entry || (entry.related!=='u3013' && han.has(unicode(entry.related)))) return true
    name=rawAlias.exec(entry.data)?.[1]
  }
  return Boolean(name)
}

// A CDP component can be replaced only if a full-size, identity transform
// points to an unambiguous Unicode glyph. A related-character tag alone
// does not establish equivalence.
function cdp(name) {
  for (let n=0; name && n<8; n++) {
    if (/^u[a-f0-9]{4,5}(?:-[gjhktv]+)?$/.test(name)) return unicode(name)
    name=alias(name)
  }
}
function decode(code) {
  const tokens = code.split('-')
  let ids='', need=1, parts=0
  for (let i=0;i<tokens.length;i++) {
    if (!need) return ''
    const tok=tokens[i]
    const cp=tok==='cdp' && /^[a-f0-9]{4}$/.test(tokens[i+1]) ? cdp(tok+'-'+tokens[++i]) :
             /^u[0-9a-f]{4,5}$/.test(tok) ? unicode(tok) : null
    if (!cp) return ''
    if (cp===0x2ff2 || cp===0x2ff3) need+=2
    else if ((cp>=0x2ff0 && cp<=0x2ffd) || cp===0x31ef) need++
    else if (cp!==0x2ffe && cp!==0x2fff) {
      if (!allowed.has(cp)) return ''
      need--
      parts++
    }
    ids+=String.fromCodePoint(cp)
  }
  return !need && parts ? ids : ''
}

const stats = {named:0, unspecified:0, parsed:0, aliases:0, encodedIDS:0, rejected:0, duplicate:0, emitted:0, namespaced:0}
const candidates=[]
const series = /^(?:ebag_(?:ss?\d{3}-\d{3,4}|kxr-\d+|[th]\d+)|zihai-\d+|sat_g\d+|sawn-f[0-9a-f]+|cdp-[0-9a-f]{4})$/
const named=[]
const other={total:0,unspecified:0,notStandalone:0,aliases:0,rejected:0,duplicate:0,emitted:0,groups:{}}
const lines = createInterface({input:createReadStream(join(dumpDir,'dump_newest_only.txt')),crlfDelay:Infinity})
for await (const line of lines) {
  if (!line.startsWith(' ')) continue
  const name = line.slice(1,line.indexOf(' ',1))
  const index = name.search(op)
  const i=line.indexOf('|'), j=line.indexOf('|',i+1)
  if (i<0 || j<0) continue
  const related=line.slice(i+1,j).trim(), data=line.slice(j+1).trim()
  if (!data) continue
  // Check single references in both directions. A drawing used as just one
  // component among several in an encoded character remains eligible.
  const oneRef = data.startsWith('99:') && !data.includes('$')
  if (oneRef && (han.has(unicode(name)) || han.has(unicode(related)))) {
    const target = data.split(':')[7]
    if (target) denyChain(target)
  }
  if (series.test(name)) {
    other.total++
    if (related!=='u3013') continue
    other.unspecified++
    if (oneRef || !data.includes('$')) {other.notStandalone++;continue}
    named.push(name)
    continue
  }
  if (index<0) continue
  stats.named++
  if (related!=='u3013') continue
  stats.unspecified++
  if (!/^[a-z0-9_-]+$/.test(name) || /sandbox|test|dummy|parts_|sample|draft|placeholder|template|-(?:var|itaiji)-/.test(name)) continue
  const raw=decode(name.slice(index))
  if (!raw) continue
  stats.parsed++
  if (blocked.has(raw)) {stats.encodedIDS++;continue}
  candidates.push({name,raw,index})
}
console.log('Parsed candidate names',stats,other)
for (const name of registered) {
  denyChain(name)
  const data=flatten(name,false)
  if (data) seen.add(digest(data))
}
const processed = new Set()
const fd = openSync(join(out,'glyphs.tsv'),'w')
const namedFd = openSync(join(out,'named.tsv'),'w')
try {
  // Prefer an unqualified IDS name over a contributor's namespace.
  candidates.sort((a,b)=>a.index-b.index)
  for (const {name,raw,index} of candidates) {
    if (processed.has(raw)) {stats.duplicate++;continue}
    if (isEncodedAlias(name)) {stats.aliases++;continue}
    const data = flatten(name)
    if (!data) {stats.rejected++;continue}
    const key = digest(data)
    if (seen.has(key)) {stats.duplicate++;continue}
    seen.add(key)
    processed.add(raw)
    assert.equal(serializeIDS(parseIDS(raw)),raw)
    writeSync(fd, [raw,name,data].join('\t')+'\n')
    stats.emitted++
    if (index) stats.namespaced++
  }
  // Give IDS forms priority over named historical or reference drawings.
  for (const name of named) {
    if (isEncodedAlias(name)) {other.aliases++;continue}
    const data=flatten(name)
    if (!data || data.split('$').filter(s=>!s.startsWith('0:')).length<2) {other.rejected++;continue}
    const key=digest(data)
    if (seen.has(key)) {other.duplicate++;continue}
    seen.add(key)
    writeSync(namedFd,name+'\t'+data+'\n')
    other.emitted++
    const group=name.match(/^(?:ebag_[a-z]+|sat_g|sawn-f|cdp|zihai)/)[0]
    other.groups[group]=(other.groups[group]||0)+1
  }
} finally {
  closeSync(fd); closeSync(namedFd); latest.close(); history.close()
}
console.log('Validated candidates',stats,other)
console.log('Drawing failures', [...rejected].slice(0,5))
const zi=new Set(read('../data/zi.bin').map(row=>row.split('\t')[1]))
console.log('Direct zi.tools IDS matches', [...processed].filter(ids=>zi.has(ids)).length)
for(const file of ['glyphs.tsv','named.tsv']){
  const buffer=readFileSync(join(out,file))
  console.log(file,createHash('sha256').update(buffer).digest('hex'))
}
