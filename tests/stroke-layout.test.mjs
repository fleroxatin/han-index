import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Kage} from '../kage/engine.js'
import {skeleton,positionStrokes,pathsFor} from '../stroke-layout.js'
import {getOutline,outlineSource} from '../outlines.js'

const dir=new URL('../strokes/',import.meta.url)
const sheet=id=>JSON.parse(gunzipSync(readFileSync(new URL(id,dir))))
const forms=c=>sheet((c.codePointAt(0)>>9).toString(16)+'.bin')[c]
function pair(a,b,x=45){
  const left={value:a,horizontal:true,side:1,slot:[0,0,x,100]}
  const right={value:b,horizontal:true,side:2,slot:[x,0,100-x,100]}
  left.neighbor=right
  right.neighbor=left
  return positionStrokes([left,right],[forms(a),forms(b)])
}

test('all position sheets are self-contained and keyed to their Unicode range',()=>{
  let entries=0,variants=0
  const files=readdirSync(dir).filter(s=>s.endsWith('.bin'))
  assert.equal(files.length,207)
  for(const filename of files)for(const [value,positions] of Object.entries(sheet(filename))){
    assert.equal((value.codePointAt(0)>>9).toString(16)+'.bin',filename)
    assert.ok(positions[0])
    entries++
    variants+=Object.keys(positions).length-1
    for(const data of Object.values(positions))assert.doesNotMatch(data,/(?:^|\$)99:|NaN/)
  }
  assert.equal(entries,103382)
  assert.equal(variants,4395)
})
test('silk changes the actual final stroke when its position changes',()=>{
  const silk=forms('纟')
  const a=skeleton({side:1,value:'纟'},silk).lines.at(-1)
  const b=skeleton({side:2,value:'纟'},silk).lines.at(-1)
  assert.equal(a[0],2)
  assert.ok(a[4]>a.at(-1))
  assert.equal(b[0],1)
  assert.equal(b[4],b[6])
  const [l,r]=pair('广','纟')
  const roof=l.data.split('$')[1].split(':').map(Number)
  const baseline=r.data.split('$').at(-1).split(':').map(Number)
  assert.equal(roof[4],43)
  assert.ok(roof[5]>baseline[3]+20)
  assert.equal(baseline[4],169)
  assert.equal(baseline[6],169)
  const blocked=pair('广','日')
  const tip=Number(blocked[0].data.split('$')[1].split(':')[5])
  const stem=Number(blocked[1].data.split(':')[3])
  assert.ok(tip<stem-12)
})
test('generate independent KAGE paths with a fixed pen, keeping strokes within the square',()=>{
  for(const cut of [38,45,53]){
    const entries=pair('广','纟',cut)
    const engine=new Kage()
    const polygons=engine.makeGlyphSeparated(entries.map(e=>e.data))
    const groups=polygons.map(g=>g.array.map(p=>p.array.map(pt=>[pt.x,pt.y])))
    const paths=pathsFor(groups,entries)
    assert.equal(paths.length,2)
    assert.ok(paths.every(p=>p.length>2))
    for(const d of paths.flat()){
      assert.match(d,/^M[\d .L]+Z$/)
      for(const n of d.match(/[\d.]+/g).map(Number))assert.ok(n>=1.5&&n<=98.5)
    }
    // The main stem of 广 remains twelve design units wide at every split.
    const stem=groups[0].find(p=>p.length===4&&p.some(pt=>pt[1]>90))
    const xs=stem.map(pt=>pt[0])
    assert.equal(Math.max(...xs)-Math.min(...xs),12)
  }
})
test('the last missing BabelStone PUA entry uses the original GlyphWiki source',async()=>{
  const row={char:'\ue87c',drawFromIDS:true,ids:'⿰革聶'}
  assert.equal(outlineSource(row),'GlyphWiki vector')
  assert.ok((await getOutline(row)).paths.length)
})
