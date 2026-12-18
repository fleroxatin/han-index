// Generate separate source tables. Only the index uses links across sources.
// Run with the folder containing gw/, chise/, irg/ and raw/ reference files.
import fs from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {parseIDS,serializeIDS,leaves} from '../ids.js'
import {loadData} from '../data/load.js'
import {Catalog} from '../catalog.js'
import {loadForms,expandForms} from '../data/forms.js'

const root=process.argv[2]
if(!root)throw Error('Provide a folder containing extracted source files.')
const partial=process.argv.includes('--partial')
const out='archive'
fs.mkdirSync(out+'/art',{recursive:true})
globalThis.fetch=async url=>new Response(fs.readFileSync(url))
const base=await loadData()
const catalog=new Catalog(base.concat(expandForms(base,await loadForms())))
const equivalent=new Map()
for(const line of fs.readFileSync(join(root,'chise/EquivalentUnifiedIdeograph.txt'),'utf8').split('\n')){
  const m=line.match(/^([A-F0-9]+)(?:\.\.([A-F0-9]+))?\s*;\s*([A-F0-9]+)/)
  if(!m)continue
  for(let cp=parseInt(m[1],16);cp<=parseInt(m[2]||m[1],16)&&cp<=0x2fdf;cp++)
    equivalent.set(String.fromCodePoint(cp),String.fromCodePoint(parseInt(m[3],16)))
}
const byIds=new Map(), byCode=new Map(), rows=new Map(), sourceSets={}, tables={}, keys=new Map()
const glyphs=[], counts=new Map(), linked=new Map()
for(const [n,lists] of Object.entries(JSON.parse(fs.readFileSync(join(root,'raw/difficult.json'))).res))
  for(const c of lists.join(''))counts.set(c,+n)
for(const r of base){
  byCode.set(r.char,r)
  counts.set(r.char,r.strokes)
  for(const seq of [r.ids,...r.alternatives])if(seq&&!byIds.has(seq))byIds.set(seq,r.char)
}
for(const [c,mapped] of equivalent)if(!counts.has(c)&&counts.has(mapped))counts.set(c,counts.get(mapped))
for(let i=0x31c0;i<=0x31e3;i++)counts.set(String.fromCodePoint(i),1)
for(const line of gunzipSync(fs.readFileSync('data/zi.bin')).toString().split('\n')){
  const [id,raw]=line.split('\t')
  byIds.set(raw,'Z-'+id.toUpperCase())
}
function input(file){
  const path=join(root,file+'.tsv')
  if(partial&&!fs.existsSync(path))return []
  return fs.readFileSync(path,'utf8').trimEnd().split(/\r?\n/).filter(Boolean).map(line=>line.split('\t'))
}
function identity(term){
  const hash=createHash('sha256').update(term).digest('hex').toUpperCase()
  let size=8,key='F-'+hash.slice(0,size)
  while(keys.has(key)&&keys.get(key)!==term)key='F-'+hash.slice(0,++size)
  keys.set(key,term)
  return key
}
function canonical(raw){
  if(!raw||!/^([⿰-⿿]|㇯)/u.test(raw)||/[?？〓□�\p{Co}\u2460-\u2473]/u.test(raw))return
  try{
    const tree=parseIDS(raw),ids=serializeIDS(tree),parts=leaves(tree)
    if(!tree.children.length||parts.length>36)return
    const nums=parts.map(c=>counts.get(c))
    const strokes=nums.every(Boolean)&&!ids.includes('㇯')?nums.reduce((n,v)=>n+v,0):0
    return {ids,strokes}
  }catch{}
}
function register(table,fields,art='',named=false){
  const [raw,source,ref,kind='',related='',reading='',radical=0,total=0]=fields
  if(!source||!ref||!/^[A-Z0-9_-]+$/.test(source)||/\p{Cc}/u.test(ref))throw Error('Invalid reference '+ref)
  const structure=named?{ids:'',strokes:0}:canonical(raw)
  if(!structure){
    if(art)throw Error('Invalid source drawing description '+raw)
    return
  }
  const {ids}=structure
  const origin=ids||'glyphwiki:'+ref
  let key=byIds.get(origin)
  if(!key&&ids){
    const mapped=Array.from(ids,c=>equivalent.get(c)||c).join('').normalize('NFC')
    for(const seq of new Set([ids,mapped])){
      key=byIds.get(seq)
      if(!key){
        const matches=catalog.matches(parseIDS(seq))
        if(matches.length===1)key=matches[0].key
      }
      if(key){byIds.set(origin,key);break}
    }
  }
  if(!key&&source==='CDP'&&linked.has(ref.toLowerCase()))key=linked.get(ref.toLowerCase())
  if(!key){
    key=identity(origin)
    byIds.set(origin,key)
    rows.set(key,{key,ids,strokes:+total||structure.strokes||0})
  }
  if(source==='GCDP')linked.set(ref.toLowerCase(),key)
  const row=rows.get(key)
  if(row&&!row.ids&&ids&&!byIds.has(ids)){row.ids=ids;byIds.set(ids,key)}
  const stats=sourceSets[source]??={refs:0,keys:new Set(),added:new Set()}
  stats.refs++;stats.keys.add(key)
  if(row)stats.added.add(key)
  const index=tables[table]??=[]
  const rec=[key,ids,source,ref,+total||structure.strokes,kind,byCode.has(related)?related:'',reading,+radical||0]
  if(art){
    if(!/^[0-9$:-]+$/.test(art)||/(?:^|\$)99:/.test(art))throw Error('Unexpected KAGE command '+ref)
    const count=art.split('$').filter(s=>!s.startsWith('0:')).length
    if(!rec[4])rec[4]=count
    if(row&&!row.strokes)row.strokes=count
    glyphs.push({key,art,rec,count:rec[4]})
  }else while(!rec.at(-1)&&rec.length>5)rec.pop()
  index.push(rec)
}
for(const [ids,name,art] of input('gw/glyphs'))register('glyphwiki',[ids,'GW',name],art)
for(const [name,art] of input('gw/named')){
  const prefix=name.split(/[-_]/)[0]
  const source={ebag:'EBAG',sat:'SATG',zihai:'ZIHAI',sawn:'SAWN',cdp:'GCDP'}[prefix]
  register('glyphwiki',['',source,name],art,true)
}
for(const [name,file] of Object.entries({atlas:'raw/atlas',cbeta:'raw/cbeta',chise:'chise/chise',regional:'irg/regional',hdic:'irg/hdic',nom:'irg/nom',withdrawn:'irg/withdrawn'})){
  for(const fields of input(file))register(name,fields)
}
function write(file,content){
  fs.writeFileSync(out+'/'+file+'.bin',gzipSync(JSON.stringify(content),{level:9}))
}
glyphs.sort((a,b)=>a.count-b.count||a.key.localeCompare(b.key,'en'))
for(let i=0;i<glyphs.length;i+=256){
  write('art/'+(i>>8),glyphs.slice(i,i+256).map((g,j)=>{g.rec[9]=i+j;return g.art}))
}
for(const [name,table] of Object.entries(tables))write(name,table)
const sources={}
for(const [code,s] of Object.entries(sourceSets)){
  sources[code]={references:s.refs,matches:s.keys.size,additional:s.added.size}
}
const meta={version:1,tables:Object.keys(tables),additional:rows.size,art:glyphs.length,
  drawings:[...new Set(glyphs.filter(g=>rows.has(g.key)).map(g=>g.key))].length,
  references:Object.values(tables).reduce((n,t)=>n+t.length,0),
  named:[...rows.values()].filter(r=>!r.ids).length,sources}
fs.writeFileSync(out+'/counts.json',JSON.stringify(meta,null,2)+'\n')
console.log(meta)
