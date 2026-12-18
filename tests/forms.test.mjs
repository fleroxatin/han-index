import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadData} from '../data/load.js'
import {getResource} from '../data/fetch.js'
import {loadForms,expandForms} from '../data/forms.js'
import {loadTiles} from '../tiles/load.js'
import {loadExtraTiles} from '../tiles/extra/load.js'
import {Catalog,label} from '../catalog.js'
import {parseIDS,serializeIDS} from '../ids.js'
import {normalizeZi} from '../zi-notation.js'

test('recover from a temporary upstream error',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  let index=0
  globalThis.fetch=async()=>++index===1?new Response('',{status:503}):new Response('ready')
  assert.equal(await (await getResource('data/basic.bin')).text(),'ready')
  assert.equal(index,2)
})
test('complete index retains distinct forms, images, IDs and variation selectors',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  globalThis.fetch=async url=>new Response(await readFile(url))
  const [base,packed,tiles]=await Promise.all([loadData(),loadForms(),loadTiles()])
  const extra=expandForms(base,packed)
  const aliases=JSON.parse(await readFile(new URL('../data/near-variants.json',import.meta.url)))
  const catalog=new Catalog(base.concat(extra),aliases)
  assert.equal(catalog.all.length,247751)
  assert.equal(catalog.map.size,247751)
  assert.equal(catalog.aliases.size,19847)
  assert.equal(catalog.all.filter(row=>row.glyph).length,9795)
  for(const [from,to] of catalog.aliases){
    assert.ok(!catalog.map.has(from))
    assert.equal(catalog.search(from)[0],catalog.map.get(to))
    assert.equal(from.codePointAt(0),to.codePointAt(0))
    assert.ok(!catalog.aliases.has(to))
  }
  const other=await loadExtraTiles()
  assert.equal(other.size,20500)
  for(const raw of other.keys())assert.ok(!tiles.has(raw))
  assert.equal(extra.filter(r=>other.has(r.raw)).length,20500)
  const butterfly=catalog.map.get('Z-C523F43')
  assert.ok(other.has(butterfly.raw))
  assert.equal(butterfly.zhuang,'mbaj')
  assert.equal(butterfly.related,'𧈢')
  assert.equal(tiles.size,96919)
  assert.equal(extra.filter(r=>tiles.has(r.raw)).length,tiles.size)
  assert.equal(extra.filter(r=>r.glyph).length,29642)
  assert.equal(extra.filter(r=>r.zi&&r.raw!==r.ids).length,3660)
  assert.equal(extra.filter(r=>r.zi&&!r.strokes).length,123)
  const query=(q)=>catalog.search(q).map(label)
  for(const alias of ['4E00·17','4e00-17','U+4E00-VS17','U+4E00 U+E0100','一\u{E0100}'])assert.deepEqual(query(alias),['U+4E00'])
  assert.deepEqual(query('7C13-20'),['7C13·19'])
  assert.deepEqual(query('MJ000008'),['U+3404'])
  assert.deepEqual(query('MJ068101'),['990A·22'])
  assert.deepEqual(query('U+990A U+E0105'),query('990A·22'))
  assert.deepEqual(query('養\u{E0105}'),query('MJ068101'))
  assert.deepEqual(query('LR冫石'),['U+34C8'])
  assert.deepEqual(query('LR氵石'),['U+6CB0'])
  assert.deepEqual(query('RD广LRKO'),['U+F8CB'])
  const linked=catalog.all.filter(r=>r.unified)
  assert.equal(linked.length,133)
  for(const r of linked)assert.ok(catalog.map.has(r.unified.char))
  assert.equal(catalog.map.get('Z-DBE5A1B').unified.char,'丽')
  assert.ok(query('WS2024-00003').some(k=>k.startsWith('Z-')))
  assert.ok(query('⿱〇一').includes('Z-7FD0180'))
  assert.equal(catalog.filter({query:'',block:'15',strokes:'',radical:'',sort:'strokes',source:'lookup'}).length,52732)
  for(const row of extra){
    if(!row.zi)continue
    assert.equal(serializeIDS(parseIDS(row.ids)),row.ids)
    assert.ok(catalog.search(row.raw).includes(row),row.zi)
    if(row.raw!==row.ids)assert.equal(normalizeZi(row.raw).ids,row.ids)
  }
})
