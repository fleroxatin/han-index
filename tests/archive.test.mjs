import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadData} from '../data/load.js'
import {loadForms,expandForms} from '../data/forms.js'
import {Catalog} from '../catalog.js'
import {loadArchive,attachArchive,artwork,collectionNames,referenceUrl} from '../archive/load.js'

const previous=globalThis.fetch
const requests=[]
globalThis.fetch=async url=>{
  assert.equal(url.protocol,'file:')
  requests.push(url.pathname)
  return new Response(await readFile(url))
}
test.after(()=>{globalThis.fetch=previous})
const [base,forms,archive,aliases]=await Promise.all([
  loadData(),loadForms(),loadArchive(),readFile(new URL('../data/near-variants.json',import.meta.url),'utf8')
])
const rows=attachArchive(base.concat(expandForms(base,forms)),archive)
const catalog=new Catalog(rows,JSON.parse(aliases))
const filter=(block,source='')=>catalog.filter({
  block,source,tab:'all',query:'',strokes:'',radical:'',sort:'strokes'
})
const additional=filter('17')

test('supplemental sources are complete and linked without duplicate catalog entries',()=>{
  const {counts,tables}=archive
  assert.equal(catalog.all.length,307734)
  assert.equal(catalog.map.size,catalog.all.length)
  assert.equal(additional.length,59983)
  assert.equal(additional.length,counts.additional)
  assert.equal(additional.filter(r=>r.art!=null).length,counts.drawings)
  assert.equal(additional.filter(r=>!r.ids).length,counts.named)
  const structures=additional.filter(r=>r.ids).map(r=>r.ids)
  assert.equal(new Set(structures).size,structures.length)
  assert.ok(additional.every(r=>r.form && r.refs.length && (r.ids||Number.isInteger(r.art))))
  assert.equal(filter('18').length,194940)
  assert.equal(filter('17','EBAG').length,18578)
  assert.equal(filter('18','TWEDU').length,3)
  let total=0
  const art=new Set()
  for(const table of tables)for(const [key,,source,ref,,,,,,slot] of table){
    const row=catalog.lookup(key)
    assert.ok(collectionNames[source] && row?.refs.some(r=>r.ref===ref&&r.source===source))
    assert.ok(catalog.search(ref).includes(row),ref)
    if(slot!=null)art.add(slot)
    total++
  }
  assert.equal(total,counts.references)
  assert.equal(art.size,counts.art)
  assert.equal(Math.max(...art),counts.art-1)
})
test('source identifiers, variants and previously indexed structures remain searchable',()=>{
  assert.equal(catalog.search('r+1854')[0].char,'\uE87C')
  assert.equal(catalog.search('4E00-17')[0].char,'一')
  assert.equal(catalog.search('Z-C523F43')[0].definition,'Butterfly')
  for(const query of ['R+0002','CB00021','KRM-S00100','sawd-00125','ebag_s001-002','sat_g900002']){
    const [row]=catalog.search(query)
    assert.ok(row.form)
    assert.equal(catalog.search(row.form.toLowerCase())[0],row)
    assert.ok(referenceUrl(row.refs[0]).startsWith('https://'))
  }
})
test('original drawings load on demand and all archive pages contain standalone KAGE data',async()=>{
  assert.ok(!requests.some(url=>url.includes('/archive/art/')))
  const [row]=catalog.search('ebag_s001-002')
  assert.ok(!row.ids)
  const strokes=await artwork(row.art)
  assert.ok(strokes.length>20)
  assert.equal(await artwork(row.art),strokes)
  assert.equal(requests.filter(url=>url.includes('/archive/art/')).length,1)
  for(let i=0;i<archive.counts.art;i++){
    const drawing=await artwork(i)
    assert.match(drawing,/^[0-9$:-]+$/)
    assert.doesNotMatch(drawing,/(?:^|\$)99:/)
  }
})
