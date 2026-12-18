/** Extract offline, position-specific GlyphWiki skeletons. Node 22 or newer. */
import {closeSync, copyFileSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync, gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [dumpDir, engineFile] = process.argv.slice(2)
if (!dumpDir || !engineFile) throw Error('Pass an extracted GlyphWiki dump directory and kage.min.mjs from @kurgm/kage-engine 0.7.0.')
const engineHash = createHash('sha256').update(readFileSync(engineFile)).digest('hex')
assert.equal(engineHash, 'b0b8ecc9322c9c1a5582d3a10d3d8a3c5957b6d9a6650f6a074c457b0a70e435')
const {Kage, Polygons} = await import(pathToFileURL(engineFile))
const out = new URL('../strokes/', import.meta.url)
const engine = new Kage()
mkdirSync(out, {recursive:true})
const license = new URL('LICENSE-GlyphWiki.txt', out)
if (process.argv.includes('--verify')) {
  const normalize = file => readFileSync(file,'utf8').replaceAll('\r\n','\n')
  assert.equal(normalize(join(dumpDir,'LICENSE.txt')), normalize(license))
} else copyFileSync(join(dumpDir, 'LICENSE.txt'), license)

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
        data.set(line.slice(0,i).trim(), line.slice(j+1).trim())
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
const references = new Set()
const get = name => name.includes('@') ? history.get(name.replace('@','\\@')) : latest.get(name)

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
      references.add(fields[7])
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
function flatten(name) {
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
    const box = engine.getBox(check)
    const polygons = new Polygons()
    engine.makeGlyph2(polygons,data)
    if (!polygons.array.length || polygons.array.some(p => p.array.some(pt => !Number.isFinite(pt.x + pt.y)))) throw Error('Broken drawing')
    return {data,center:(box.minX + box.maxX)/2}
  } catch (error) {
    rejected.set(name,error.message)
    return null
  }
}
function forms(cp) {
  const name = 'u'+cp.toString(16)
  let base = flatten(name+'-g')
  if (!base || base.center < 72 || base.center > 128) {
    const neutral = flatten(name)
    if (neutral && (!base || Math.abs(neutral.center-100)<Math.abs(base.center-100))) base=neutral
  }
  if (!base) return null
  const result = {0:base.data}
  for (const pos of [1,2,3,4,7]) {
    const variant = flatten(name+'-g0'+pos) || flatten(name+'-0'+pos)
    if (variant && variant.data !== base.data) result[pos] = variant.data
  }
  return result
}

const keys = new Set()
const table = gunzipSync(readFileSync(new URL('../data/dictionary.bin', import.meta.url))).toString().split('\n')
let cp=0
for (const row of table) {
  if (row.startsWith('@')) cp=parseInt(row.slice(1),16)
  else keys.add(cp++)
}
assert.equal(keys.size,102999)
const han = new Set(keys)
for (const [a,b] of [[0x2e80,0x2ef3],[0x2f00,0x2fd5],[0x3005,0x3007],[0x3021,0x3029],[0x3038,0x303b],[0x31c0,0x31e5]]) {
  for (let k=a; k<=b; k++) if(k!==0x2e9a) keys.add(k)
}
const batches = Map.groupBy([...keys].sort((a,b)=>a-b), cp => (cp>>9).toString(16))
let total=0, variants=0, bytes=0
const missing = []
for (const [key, codes] of batches) {
  const rows = {}
  for (const code of codes) {
    const value = forms(code)
    if (!value) {missing.push(code);continue}
    rows[String.fromCodePoint(code)] = value
    total++
    variants += Object.keys(value).length-1
  }
  if (rows['广']) assert.match(rows['广'][1], /^2:7:8:57:13:/)
  if (rows['纟']) {
    assert.match(rows['纟'][1], /2:0:7:19:172:54:159:95:143$/)
    assert.match(rows['纟'][2], /1:0:0:108:169:184:169$/)
  }
  const compressed = gzipSync(JSON.stringify(rows), {level:9})
  bytes += compressed.length
  const destination = new URL(key+'.bin',out)
  if (process.argv.includes('--verify')) {
    assert.deepEqual(JSON.parse(gunzipSync(readFileSync(destination))),rows)
  } else writeFileSync(destination,compressed)
}
latest.close()
history.close()
console.log({total,variants,bytes,han:han.size-missing.filter(c=>han.has(c)).length,pages:batches.size,references:references.size})
console.log('Missing:',missing.map(n=>n.toString(16)).slice(0,32))
console.log('Rejected:',rejected.size,[...rejected].slice(0,16))
