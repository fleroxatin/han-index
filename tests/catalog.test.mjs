import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadData, loadReadings, loadVariants } from '../data/load.js'
import { Catalog, blocks, customRow, hex, label, radicals, toRecord } from '../catalog.js'
import { parseIDS, serializeIDS, setDecomposer } from '../ids.js'

// Use the actual compressed data and browser decoder, without network access.
const fetch = globalThis.fetch
const requests = []
let rows, readings, variants
try {
  globalThis.fetch = async url => {
    assert.equal(url.protocol, 'file:')
    requests.push(url.pathname.split('/').pop())
    return new Response(await readFile(url))
  }
  rows = await loadData()
  assert.ok(!requests.includes('readings.bin'))
  readings = await loadReadings()
  assert.equal(await loadReadings(), readings)
  assert.ok(!requests.includes('variants.bin'))
  variants = await loadVariants()
  assert.equal(await loadVariants(), variants)
} finally {
  globalThis.fetch = fetch
}

const catalog = new Catalog(rows)
const filter = (options = {}) => catalog.filter({
  query: '', tab: 'all', block: '', strokes: '', radical: '', sort: 'strokes', ...options
})
const chars = query => catalog.search(query).map(row => row.char)

test('assigned Han blocks, private-use coverage and gaps match the source tables', () => {
  assert.equal(catalog.map.size, 107735)
  assert.equal(catalog.all.length, catalog.map.size)
  const counts = blocks.map(() => 0)
  for (const row of rows) {
    counts[row.block]++
    assert.equal(catalog.map.get(row.char), row)
    assert.equal(Array.from(row.char).length, 1)
    if (row.block !== 13) {
      assert.ok(row.strokes >= 1 && row.strokes <= 84)
      assert.ok(radicals[row.radical - 1])
    }
  }
  assert.deepEqual(counts, [20992,6592,42720,4160,223,5774,7473,4939,4192,622,4298,472,542,4736,0,0,0,0,0])
  assert.equal(rows.filter(r => !r.strokes).length, 285)
  assert.equal(rows.filter(r => r.ids).length, 107137)
  assert.deepEqual(rows.filter(r => r.drawFromIDS && r.ids).map(r => hex(r.char)).sort(),
    ['U+E87B', 'U+E87C', 'U+E87D', 'U+E87F', 'U+F55A', 'U+F55B'])
  for (const gap of ['U+FA6E', 'U+2B81F', 'U+2EE5E', 'U+3347A', 'U+E080', 'U+FFFFFF']) {
    assert.deepEqual(chars(gap), [])
  }
})

test('dictionary and deferred readings align across scalar gaps', () => {
  assert.equal(rows.filter(r => r.reading).length, 44355)
  assert.equal(rows.filter(r => r.definition).length, 23310)
  assert.equal(readings.size, 59091)
  assert.equal(requests.filter(name => name === 'readings.bin').length, 1)
  assert.deepEqual(readings.get('一'), {japanese:'イチ イツ ひと ひとつ', cantonese:'jat1', korean:'일'})
  assert.equal(catalog.map.get('明').reading, 'míng')
  assert.equal(catalog.map.get('𳑹').strokes, 15)
  assert.equal(catalog.map.get('𳑹').radical, 212)
})

test('Unihan variants load on demand with distinct, navigable, reciprocal links', () => {
  assert.equal(requests.filter(name => name === 'variants.bin').length, 1)
  assert.equal(variants.size, 18215)
  const destinations = (char, label) => variants.get(char)?.find(group => group.label === label)?.chars || []
  assert.deepEqual(destinations('台', 'Traditional'), ['檯', '臺', '颱'])
  assert.deepEqual(destinations('龍', 'Simplified'), ['龙'])
  assert.ok(destinations('龍', 'Modern Japanese').includes('竜'))
  assert.ok(destinations('龍', 'Same meaning').includes('𠊋'))
  assert.ok(destinations('龍', 'Related meaning').includes('竜'))
  assert.ok(destinations('呉', 'Z-variant').includes('吳'))
  assert.ok(destinations('二', 'Look-alike').includes('𠄞'))
  assert.ok(destinations('林', 'Compatibility').includes('\uF9F4'))
  const reverse = {
    Simplified:'Traditional', Traditional:'Simplified',
    'Modern Japanese':'Old Japanese', 'Old Japanese':'Modern Japanese',
    'Unified form':'Compatibility', Compatibility:'Unified form'
  }
  let count = 0
  for (const [char, groups] of variants) {
    assert.ok(catalog.map.has(char))
    for (const {label, chars} of groups) {
      assert.ok(label && chars.length)
      assert.equal(chars.length, new Set(chars).size)
      for (const target of chars) {
        count++
        assert.notEqual(target, char)
        assert.ok(destinations(target, reverse[label] || label).includes(char))
      }
    }
  }
  assert.equal(count, 22096)
})

test('search recognizes code points, literal characters, glosses and pinyin', () => {
  for (const query of [' 明 ', 'U+660E', '0x660e', '660E']) assert.deepEqual(chars(query), ['明'])
  for (const query of ['U+33479', '𳑹']) assert.deepEqual(chars(query), ['𳑹'])
  for (const query of ['bright', 'BRIGHT', 'míng', 'ming']) assert.ok(chars(query).includes('明'))
  for (const reading of ['jí', 'xī']) assert.ok(chars(reading).includes('㴔'))
})

test('all stored compositions round-trip and every alternate is indexed exactly once', () => {
  let total = 0
  for (const row of rows) {
    for (const ids of [row.ids, ...row.alternatives]) {
      if (!ids) continue
      total++
      assert.equal(serializeIDS(parseIDS(ids)), ids)
      assert.equal(catalog.structures.get(ids).filter(item => item === row).length, 1)
    }
  }
  assert.equal(total, 145173)
})

test('IDS and part queries preserve duplicates, alternative decompositions and mixed scripts', t => {
  setDecomposer(c => catalog.map.get(c)?.ids)
  t.after(() => setDecomposer())
  for (const query of ['LR日月', '⿰日月', 'lr 日 月']) assert.deepEqual(chars(query), ['明'])
  assert.deepEqual(chars('LR日欠'), ['𫠞'])
  assert.deepEqual(chars('LR曰欠'), ['欥'])
  assert.deepEqual(chars('LR木木').sort(), ['林', '\uF9F4'])
  assert.ok(chars('UD木LR木木').includes('森'))
  assert.ok(chars('⿱日⿰日日').includes('晶'))
  assert.ok(chars('UD口LR口口').includes('品'))
  assert.ok(chars('⿻十人').includes('木'))
  assert.ok(chars('LR口UDK大').includes('\uF8D2'))
  assert.ok(chars('LR革豦').includes('\uE87B'))
  assert.ok(chars('SU明月').includes('日'))
  assert.ok(chars('+木').includes('本'))
  assert.ok(!chars('+木木').includes('本'))
  assert.ok(chars('parts:木 木').includes('林'))
})

test('stroke order uses radical and base block as tie breaks and puts unknown counts last', () => {
  const ordered = filter()
  assert.equal(ordered[0].char, '一')
  assert.equal(ordered.at(-1).strokes, 0)
  let previous = [0, 0, 0]
  for (const row of ordered) {
    const key = [row.strokes || Infinity, row.radical || Infinity, row.block === 0 ? 0 : 1]
    const i = key.findIndex((v, j) => v !== previous[j])
    if (i !== -1) assert.ok(key[i] > previous[i], hex(row.char))
    previous = key
  }
  assert.equal(filter({sort:'unicode'})[0].char, '㐀')
  assert.equal(filter({sort:'block'})[0].char, '一')
  assert.equal(filter({sort:'radical'}).at(-1).radical, 0)
  const selected = filter({block:'0', strokes:'8', radical:'72'})
  assert.ok(selected.some(row => row.char === '明'))
  assert.ok(selected.every(r => r.block === 0 && r.strokes === 8 && r.radical === 72))
  assert.deepEqual(filter({tab:'saved', marks:new Set(['明'])}).map(r => r.char), ['明'])
})

const record = {id:'2b'.repeat(16), strokes:8, radical:75, ids:'LRπ木', definition:'new glyph'}

test('custom entries can be edited and removed without stale or duplicate results', () => {
  const db = new Catalog([catalog.map.get('明')])
  const original = customRow(record)
  db.add(original)
  assert.equal(label(original), 'H-2B2B2B')
  assert.equal(toRecord(original).ids, '⿰π木')
  for (const query of [original.id, 'H-2B2B2B', 'LRπ木', 'new glyph']) {
    assert.deepEqual(db.search(query), [original])
  }
  const edited = customRow({...record, ids:'LR日月', definition:'revised'}, true)
  db.add(edited)
  assert.equal(db.map.size, 2)
  assert.equal(db.all.length, 2)
  assert.deepEqual(db.search('LRπ木'), [])
  assert.deepEqual(db.search('new glyph'), [])
  assert.deepEqual(db.search('revised'), [edited])
  assert.equal(db.search('LR日月').length, 2)
  db.remove(edited)
  assert.equal(db.map.size, 1)
  assert.deepEqual(db.search('revised'), [])
  assert.deepEqual(db.search('LR日月').map(r => r.char), ['明'])
})

test('new personal entries keep their stroke order and stay in My ideographs after publication', () => {
  const db = new Catalog([catalog.map.get('一'), catalog.map.get('明')])
  const view = {query:'', tab:'all', block:'', radical:'', strokes:'', sort:'strokes'}
  const mine = () => db.filter({...view, tab:'mine'})
  const local = customRow({...record, strokes:4})
  db.add(local)
  assert.deepEqual(db.filter(view).map(r => r.strokes), [1,4,8])
  assert.deepEqual(mine(), [local])
  const shared = customRow({...record, id:'3c'.repeat(16)}, true)
  db.add(shared)
  const published = customRow({...record, strokes:2}, true)
  published.owned = true
  db.add(published)
  assert.deepEqual(mine(), [published])
  assert.deepEqual(db.filter(view).map(r => r.strokes), [1,2,8,8])
  assert.ok(db.filter(view).includes(shared))
})

test('invalid custom metadata and malformed compositions are rejected', () => {
  for (const change of [{id:'bad'}, {strokes:0}, {strokes:1.5}, {radical:215}, {ids:'LR木'}]) {
    assert.throws(() => customRow({...record, ...change}))
  }
  assert.ok(!customRow({...record, image:'data:image/svg+xml,<svg/>'}).image)
})
test('groups create custom blocks and survive edits and shared JSON',()=>{
  const db=new Catalog([catalog.map.get('一')])
  const first=customRow({...record,group:'  East    River '})
  const second=customRow({...record,id:'dc'.repeat(16),group:'East River'},true)
  db.add(first);db.add(second)
  assert.deepEqual([...db.groups().values()],['East River'])
  assert.equal(customRow(toRecord(first)).group,'East River')
  const args={query:'',tab:'all',block:'group:east river',strokes:'',radical:'',sort:'strokes'}
  assert.equal(db.filter(args).length,2)
  db.add(customRow({...record,group:'西'}))
  assert.deepEqual(db.filter(args),[second])
  db.remove(second)
  assert.deepEqual([...db.groups().values()],['西'])
  db.add(customRow({...record,group:' '}))
  assert.equal(db.groups().size,0)
  assert.ok(!('group' in toRecord(customRow(record))))
})
