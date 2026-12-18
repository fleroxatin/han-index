/**
 * Repack only multicharacter IDS cells from an existing 64px lookup export.
 * Run on Node 22+ after build-zi.mjs, with the path to the export folder.
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {crc32,deflateSync,gunzipSync,gzipSync,inflate} from 'node:zlib'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const source=process.argv[2]
if (!source) throw Error('Pass the parent directory of the atlas and lookup files.')
const unzip=promisify(inflate)
const dest=new URL('../tiles/',import.meta.url)
const sourceRows=(await readFile(join(source,'CJKVIdeographIdsLookupData.lua'),'utf8')).split(/\r?\n/)
  .map(s=>s.match(/^\s*"([^"]+)",\s*$/)?.[1]).filter(Boolean)
assert.equal(sourceRows.length,181269)
assert.equal(new Set(sourceRows).size,sourceRows.length)
const records=gunzipSync(await readFile(new URL('../data/zi.bin',import.meta.url))).toString().split('\n')
const expressions=new Map()
for (const line of records) {
  const [key, raw, total] = line.split('\t')
  expressions.set(raw,{key,raw,total:Number(total)||Infinity})
}

// These specific source PNGs are 8-bit RGBA, filter 0, one IDAT, two colors.
// Reject any other format so a changed export cannot silently corrupt tiles.
async function collectPage(page) {
  const name=`zitools_ids_lookup_p${page}_b1_64px.png`
  const png=await readFile(join(source,'cjk-atlases',name))
  const offset=(page-1)*256, length=Math.min(256,sourceRows.length-offset)
  assert.equal(png.readUInt32BE(16),1024)
  assert.equal(png.readUInt32BE(20),Math.ceil(length/16)*64)
  assert.equal(png.readUInt16BE(24),0x0806)
  assert.equal(png.toString('ascii',37,41),'IDAT')
  const pixels=await unzip(png.subarray(41,41+png.readUInt32BE(33)))
  assert.equal(pixels.length,4097*Math.ceil(length/16)*64)
  for(let i=0;i<length;i++){
    const raw=sourceRows[offset+i]
    if([...raw].length<2)continue
    const row=expressions.get(raw)
    if(!row)throw Error('Unknown raw IDS: '+raw)
    const bits=Buffer.alloc(512)
    let ink=0, left=64, right=0, top=64,bottom=0
    const start=(i>>4)*64*4097
    for(let y=0;y<64;y++){
      const line=start+y*4097
      if(pixels[line])throw Error('Unsupported row filter in '+name)
      let pos=line+1+(i%16)*256
      for(let x=0;x<64;x++,pos+=4){
        if(!pixels[pos+3])continue
        if(pixels.readUInt32BE(pos)!==0x1c1f22ff)throw Error('Unsupported palette in '+name)
        bits[y*8+(x>>3)] |= 128>>(x&7)
        ink++
        left=Math.min(left,x)
        right=Math.max(right,x)
        top=Math.min(top,y)
        bottom=Math.max(bottom,y)
      }
    }
    const w=right-left+1,h=bottom-top+1
    let border=0
    for(let x=left;x<=right;x++)for(const y of [top,bottom])border+=!!(bits[y*8+(x>>3)] & (128>>(x&7)))
    for(let y=top+1;y<bottom;y++)for(const x of [left,right])border+=!!(bits[y*8+(x>>3)] & (128>>(x&7)))
    Object.assign(row,{ink,w,h,border,bits,hash:createHash('sha256').update(bits).digest('hex'),index:offset+i})
  }
}
let next=1
const pages=Math.ceil(sourceRows.length/256)
async function worker(){while(next<=pages)await collectPage(next++)}
await Promise.all(Array.from({length:8},worker))
const active=[...expressions.values()].filter(row=>row.bits)
const groups=Map.groupBy(active,r=>r.hash)
const repeated=[...groups.values()].filter(group=>group.length>1).sort((a,b)=>b.length-a.length)
const framed=active.filter(r=>r.ink&&r.border>=2*(r.w+r.h)-8)
console.log('matched',active.length,'empty',active.filter(r=>!r.ink).length,'unique hashes',groups.size,
  'repeated groups',repeated.length,'frames',framed.length)
console.log('repeats',repeated.slice(0,15).map(group=>[group.length,group[0].ink,group.slice(0,3).map(r=>r.raw)]))
console.log('frames',framed.slice(0,20).map(r=>[r.raw,r.ink,r.w,r.h]))
console.log('smallest',active.filter(r=>r.ink).sort((a,b)=>a.ink-b.ink).slice(0,12).map(r=>[r.raw,r.ink,r.w,r.h]))

function chunk(tag,data) {
  const result=Buffer.alloc(12+data.length)
  result.writeUInt32BE(data.length)
  result.write(tag,4)
  data.copy(result,8)
  result.writeUInt32BE(crc32(result.subarray(4,8+data.length)),8+data.length)
  return result
}

// A one-bit indexed PNG reproduces all source pixels losslessly.
function sheet(rows) {
  const pixels=Buffer.alloc(1024*129)
  for(let i=0;i<rows.length;i++){
    const start=(i>>4)*64*129+1+(i%16)*8
    for(let y=0;y<64;y++)rows[i].bits.copy(pixels,start+y*129,8*y,8*y+8)
  }
  const header=Buffer.alloc(13)
  header.writeUInt32BE(1024)
  header.writeUInt32BE(1024,4)
  header[8]=1
  header[9]=3
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('PLTE',Buffer.from([0,0,0,28,31,34])),chunk('tRNS',Buffer.from([0,255])),
    chunk('IDAT',deflateSync(pixels,{level:6})),chunk('IEND',Buffer.alloc(0))
  ])
}
assert.equal(active.length,97613)
assert.equal(framed.length,0)
const unique=[]
for(const group of groups.values()){
  if(!group[0].ink)continue
  // Large runs of identical pixels may mean missing-glyph boxes.
  assert(group.length<=2,'Check repeated glyphs before proceeding')
  unique.push(group[0])
}
unique.sort((a,b)=>a.total-b.total||a.key.localeCompare(b.key))
await mkdir(dest,{recursive:true})
const manifest=unique.map(row=>groups.get(row.hash).map(r=>r.raw).join('\t'))
let bytes=0
for(let i=0;i<unique.length;i+=256){
  const image=sheet(unique.slice(i,i+256))
  bytes+=image.length
  await writeFile(new URL((i/256)+'.png',dest),image)
}
const lookup=gzipSync(manifest.join('\n'),{level:9})
await writeFile(new URL('index.bin',dest),lookup)
console.log('unique',unique.length,'sheets',Math.ceil(unique.length/256),'PNG',bytes,'manifest',lookup.length)
for(const i of [0,1,2,128*256,378*256,unique.length-1]) {
  const row=unique[i]
  console.log(row.raw,'source',Math.floor(row.index/256)+1, row.index%256, 'dest',Math.floor(i/256),i%256)
}
