/** Repack named-source cells for descriptions absent from the IDS lookup sheets.
 * Run with Node 22+ and paths to the local export root and zi.tools sets/ directory.
 */
import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {crc32,deflateSync,gzipSync,gunzipSync,inflate} from 'node:zlib'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [root, sourceDir] = process.argv.slice(2)
if(!root || !sourceDir) throw Error('Pass the export root and sets directory.')
const dir=join(root,'cjk-atlases')
const out=new URL('../tiles/extra/',import.meta.url)
const files=new Set(await readdir(dir))
const rows=gunzipSync(await readFile(new URL('../data/zi.bin',import.meta.url))).toString().split('\n')
const have=new Set(gunzipSync(await readFile(new URL('../tiles/index.bin',import.meta.url))).toString().split(/[\n\t]/))
const remaining=new Map()
const relevant=new Set()
for (const line of rows) {
  const [key,raw,count,refs='']=line.split('\t')
  if(have.has(raw))continue
  remaining.set(raw,{key,raw,count:+count||Infinity,refs:refs.split('|').filter(Boolean),candidates:[]})
  for(const ref of remaining.get(raw).refs) relevant.add(ref.split('-')[0].toLowerCase())
}
const filename=(name,page)=>name+'_p'+page+'_b1_64px.png'
const pages=[], sourceSets=new Map()
for (const name of relevant) {
  if (!/^[a-z0-9_]+$/.test(name)||!files.has(filename(name,1))) continue
  const {rows}=JSON.parse(await readFile(join(sourceDir,name+'.json'),'utf8'))
  sourceSets.set(name,rows)
  // Keep the source order including blank positions. References can occur in
  // multiple sets, so match the set name, source ID and raw IDS all together.
  for(let i=0;i<rows.length;i+=256){
    const page=i/256+1
    if(!files.has(filename(name,page)))continue
    const records=rows.slice(i,i+256).map(([id,raw])=>{
      const ref=name.toUpperCase()+'-'+id
      const row=remaining.get(raw)
      return {raw,ref,row:row?.refs.includes(ref)?row:null}
    })
    if(records.some(r=>r.row))pages.push({name,page,records})
  }
}

async function parallel(items,run) {
  let next=0
  async function worker(){ while(next<items.length)await run(items[next++]) }
  await Promise.all(Array.from({length:8},worker))
}
const unzip=promisify(inflate)
async function atlas(name,page) {
  const data=await readFile(join(dir,filename(name,page)))
  assert.equal(data.readUInt32BE(16),1024)
  assert.equal(data.readUInt16BE(24),0x0806)
  assert.equal(data.toString('ascii',37,41),'IDAT')
  const pixels=await unzip(data.subarray(41,41+data.readUInt32BE(33)))
  assert.equal(pixels.length,data.readUInt32BE(20)*4097)
  return pixels
}

function extract(pixels,i) {
  const start=(i>>4)*64*4097
  if(start+64*4097>pixels.length)return null
  const bits=Buffer.alloc(512)
  let ink=0,left=64,top=64,right=0,bottom=0
  for(let y=0;y<64;y++){
    const line=start+y*4097
    if(pixels[line]!==0)throw Error('Unexpected source filter')
    let pos=line+1+(i%16)*256
    for(let x=0;x<64;x++,pos+=4){
      if(!pixels[pos+3])continue
      if(pixels.readUInt32BE(pos)!==0x1c1f22ff)throw Error('Unexpected color')
      bits[y*8+(x>>3)] |= 128>>(x&7)
      ink++
      left=Math.min(left,x)
      right=Math.max(right,x)
      top=Math.min(top,y)
      bottom=Math.max(bottom,y)
    }
  }
  if(!ink)return null
  let border=0
  for(let x=left;x<=right;x++)for(const y of [top,bottom])border+=!!(bits[y*8+(x>>3)] & (128>>(x&7)))
  for(let y=top+1;y<bottom;y++)for(const x of [left,right])border+=!!(bits[y*8+(x>>3)] & (128>>(x&7)))
  const frame=border>=2*(right-left+bottom-top)-4
  return {bits,hash:createHash('sha256').update(bits).digest('hex'),ink,frame}
}

// Cross-check row order against independent glyphs from the lookup export.
const known=(await readFile(join(root,'CJKVIdeographIdsLookupData.lua'),'utf8')).split(/\r?\n/)
  .map(s=>s.match(/^\s*"([^"]+)",\s*$/)?.[1]).filter(Boolean)
assert.equal(known.length,181269)
const anchors=new Map()
const check=new Set([...sourceSets.values()].flatMap(rows=>rows.map(r=>r[1])))
await parallel(Array.from({length:Math.ceil(known.length/256)},(_,i)=>i), async p=>{
  const names=known.slice(p*256,p*256+256)
  if(!names.some(raw=>check.has(raw)))return
  const pixels=await atlas('zitools_ids_lookup',p+1)
  for(const [i,raw] of names.entries()){
    if(!check.has(raw))continue
    const tile=extract(pixels,i)
    if(tile)anchors.set(raw,tile.hash)
  }
})
console.log('compare',anchors.size,'anchors on',pages.length,'pages')
const indexByHash=new Map()
for(const [name,rows] of sourceSets) {
  const positions=new Map()
  for(const [i,[,raw]] of rows.entries()) {
    const hash=anchors.get(raw)
    if(hash)positions.set(hash,positions.has(hash)?-1:i)
  }
  indexByHash.set(name,positions)
}
const byName=Map.groupBy(pages,p=>p.name)
await parallel(pages,async entry=>{
  const {name,page}=entry
  const pixels=await atlas(name,page)
  const positions=indexByHash.get(name)
  const landmarks=[], tiles=[]
  for(let i=0;i<pixels.length/4097/64*16;i++){
    const tile=extract(pixels,i)
    if(!tile)continue
    const current=positions.get(tile.hash)
    if(current>=0){
      const delta=(page-1)*256+i-current
      // Ignore globally repeated glyphs across unrelated sections.
      if(Math.abs(delta)<=8)landmarks.push({current,delta})
    }
    tiles[i]=tile
  }
  Object.assign(entry,{landmarks,tiles})
})

// A source set can gain rows between export and indexing. Estimate the
// local row offset only from neighboring image matches, never from the
// character description, the glyph's appearance or the source ID number.
function alignment(position,landmarks){
  let lo=0,hi=landmarks.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(landmarks[mid].current<position)lo=mid+1
    else hi=mid
  }
  const nearby=landmarks.slice(Math.max(0,lo-3),lo+3).filter(p=>Math.abs(p.current-position)<=32)
  if(nearby.length<2)return null
  const before=nearby.findLast(p=>p.current<position)
  const after=nearby.find(p=>p.current>position)
  if(before && after){
    if(before.delta!==after.delta)return null
    return before.delta
  }
  // At a page boundary require at least three agreeing anchors, one within
  // six positions. Do not extrapolate across a large unverified gap.
  if(nearby.length<3 || nearby.some(p=>p.delta!==nearby[0].delta))return null
  if(!nearby.some(p=>Math.abs(p.current-position)<=6))return null
  return nearby[0].delta
}

let skips=0,blank=0,suspicious=0,realigned=0
for(const [name,list] of byName) {
  const landmarks=list.flatMap(p=>p.landmarks).sort((a,b)=>a.current-b.current)
  const sheets=new Map(list.map(p=>[p.page,p.tiles]))
  for(const {page,records} of list){
    for(const [i,{row,ref}] of records.entries()){
      if(!row)continue
      const position=(page-1)*256+i
      const delta=alignment(position,landmarks)
      if(delta===null || position+delta<0){skips++;continue}
      const source=position+delta
      const p=Math.floor(source/256)+1
      const tile=sheets.get(p)?.[source%256]
      if(!tile){blank++;continue}
      if(tile.frame || tile.ink<48 || tile.ink>2200 || indexByHash.get(name).has(tile.hash)){
        suspicious++
        continue
      }
      if(delta)realigned++
      row.candidates.push({...tile,name,page:p,cell:source%256,ref})
    }
  }
}
console.log('unverified',skips,'blank',blank,'suspicious',suspicious,'realigned',realigned)
const accepted=[], disputed=[]
for (const row of remaining.values()){
  if (!row.candidates.length)continue
  const hashes=new Set(row.candidates.map(tile=>tile.hash))
  if(hashes.size!==1){disputed.push(row);continue}
  accepted.push(row)
}
console.log('available',accepted.length,'disputed',disputed.length)
const groups=Map.groupBy(accepted,r=>r.candidates[0].hash)
const repeated=[...groups.values()].filter(g=>g.length>1)
console.log('repeat groups',repeated.length,repeated.slice(0,6).map(g=>[g.length,g.slice(0,3).map(r=>r.raw)]))
const selected=accepted.filter(r=>groups.get(r.candidates[0].hash).length===1)
selected.sort((a,b)=>a.count-b.count||a.key.localeCompare(b.key))
const sample=selected.findIndex(row=>row.key==='c523f43')
assert(sample!==-1)
console.log('sample index',sample,selected[sample].candidates.map(c=>[c.name,c.page,c.cell,c.ref,c.hash]))
const used=new Set(selected.map(row=>row.raw))
const missing=[...remaining.values()].filter(row=>!used.has(row.raw))
console.log('missing',missing.length,Object.fromEntries([...Map.groupBy(missing,r=>r.refs[0]?.split('-')[0]||'-')].map(([k,g])=>[k,g.length])))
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
await mkdir(out,{recursive:true})
let bytes=0
for(let i=0;i<selected.length;i+=256){
  const image=sheet(selected.slice(i,i+256).map(row=>row.candidates[0]))
  bytes+=image.length
  await writeFile(new URL((i/256)+'.png',out),image)
}
const manifest=gzipSync(selected.map(row=>row.raw).join('\n'),{level:9})
await writeFile(new URL('index.bin',out),manifest)
console.log('forms',selected.length,'sheets',Math.ceil(selected.length/256),'bytes',bytes,'index',manifest.length)
