import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {outlineKey,decodeOutline,getOutline} from '../outlines.js'

test('custom rows, IVS glyphs and normal private-use characters stay local',async()=>{
  for(const row of [
    {id:'local',ids:'⿰AΩ',raw:'private',zi:'fake'},
    {char:'一\u{E0100}',glyph:'\u{f0000}',cp:0x4e00},
    {id:'shared',published:true,ids:'⿰AΩ'},
    {image:'data:image/png;base64,test'},
    {char:'Ж',cp:0x416},
    {char:'\uf8cb',cp:0xf8cb}
  ]){
    assert.equal(outlineKey(row),'')
    assert.equal(await getOutline(row),null)
  }
  assert.equal(outlineKey({zi:'Z-C523F43',raw:'⿰#(◟◜◝◞)#(◝◞◜◟)',ids:'wrong'}),'⿰#(◟◜◝◞)#(◝◞◜◟)')
  assert.equal(outlineKey({char:'𠀀',cp:0x20000}),'𠀀')
})
test('bundled outlines contain only stroke data and include the original butterfly form',async()=>{
  const seed=JSON.parse(await readFile(new URL('../data/zi-outlines.json',import.meta.url)))
  for(const path of Object.values(seed))if(path!==null)assert.ok(decodeOutline(path))
  assert.equal(seed['㓈'],null)
  assert.ok(decodeOutline(seed['鿿']))
  const butterfly=decodeOutline(seed['⿰#(◟◜◝◞)#(◝◞◜◟)'])
  assert.equal(butterfly.extent,100)
  assert.equal(butterfly.paths.length,18)
  assert.ok(decodeOutline(seed['𠀀']))
  assert.ok(decodeOutline(seed['⿱一昍']))
  assert.equal(decodeOutline('M-5,0L1,2 3,4').extent,107)
  for(const bad of [null,42,'','M 1,1L2,2|<script>','M0 1L8 9" onload="','M0 1L80000 1'])assert.equal(decodeOutline(bad),null)
})
test('simultaneous visible records share a single service batch',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  const requests=[]
  globalThis.fetch=async(url,options)=>{
    const keys=JSON.parse(options.body).dummy.map(row=>row[1])
    requests.push({keys,url,referrer:options.referrerPolicy,credentials:options.credentials})
    return Response.json({font:{'𠀀':'M 1,1 L 1,5 4,7','⿰日月':null}})
  }
  const row={char:'𠀀',cp:0x20000}
  const [a,b,c]=await Promise.all([getOutline(row),getOutline(row),getOutline({zi:'Z-TEST',raw:'⿰日月'})])
  assert.ok(a)
  assert.equal(a,b)
  assert.equal(c,null)
  assert.equal(await getOutline(row),a)
  assert.deepEqual(requests,[{keys:['𠀀','⿰日月'],url:'https://zi.tools/api/font/',referrer:'no-referrer',credentials:'omit'}])
})
