// Prepare independent regional data tables. See docs/submissions.md.
import fs from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {parseIDS,serializeIDS,leaves} from '../ids.js'
import {loadData} from '../data/load.js'

const [folder,unihan]=process.argv.slice(2)
if(!folder||!unihan)throw Error('Pass the folder of source tables and the Unihan 18.0 ZIP.')
const versions={
  'krm-krm_headword_chars.tsv':'06703c8e8c736c2d322dcbfd017f55ea0f1c07e8',
  'HDIC-KTB_entries.txt':'d42c1e2258e671daeb08a6e7b8827095b4608242',
  'HDIC-SYP.tsv':'3227bcecedbf9e73301aab4ed28bdcf741c2a0e2',
  'HDIC-TSJ_entries.tsv':'a4f32885e31646c4193de1a33b0f4c3c9ed8c3d7',
  'HDIC-YYP.tsv':'1bfa9c2d0dc44b2821cf5fbce00adf3b670459dd',
  'sawndip.txt':'e1ad6e6ba144c81eeb34d7a062a0f10910b10099',
  'twedu-dict.txt':'fe4354f7f428608f08f2630d5292ae2a97017298',
  'nom_qn.txt':'3651e1e2bdb1ecd628d2c594765ba04c241b14ba',
  'data-glyph-ids.tsv':'14b58fc84a3f06f108ac7110d505d1edb7a18707'
}
function records(name){
  const bytes=fs.readFileSync(join(folder,name))
  const oid=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
  assert.equal(oid,versions[name],name+' does not match the recorded source')
  return bytes.toString('utf8').split(/\r?\n/).map(s=>s.split('\t'))
}

globalThis.fetch=async url=>new Response(fs.readFileSync(url))
const base=await loadData()
const have=new Map(base.map(r=>[r.char,r]))
const assigned=new Set(base.flatMap(r=>[r.ids,...r.alternatives]))
const zi=new Set(gunzipSync(fs.readFileSync(new URL('../data/zi.bin',import.meta.url))).toString().split('\n').map(s=>s.split('\t')[1]))
const unihanText=execFileSync(process.platform==='win32'?'tar.exe':'unzip',
  process.platform==='win32'?['-xOf',unihan,'Unihan_IRGSources.txt']:['-p',unihan,'Unihan_IRGSources.txt'],
  {encoding:'utf8',maxBuffer:32e6})
assert.match(unihanText,/Unicode Version 18\.0\.0/)
const vSource=new Set(),gSource=new Map()
for(const l of unihanText.split(/\r?\n/)){
  const [scalar,k,ref]=l.split('\t')
  if(k==='kIRG_VSource')vSource.add(ref)
  if(k==='kIRG_GSource'&&/^GZ-\d{7}$/.test(ref))
    gSource.set(ref.slice(3),String.fromCodePoint(parseInt(scalar.slice(2),16)))
}

const files={regional:[],nom:[],hdic:[],withdrawn:[]}
function add(file,code,ref,ids){
  if(!ref||!ids||!/^[⿰-⿿]/u.test(ids)||assigned.has(ids))return
  let tree
  try{tree=parseIDS(ids)}catch{return}
  if(serializeIDS(tree)!==ids||!leaves(tree).every(c=>have.has(c)||/^[\p{Radical}\u31c0-\u31e5〇]$/u.test(c)))return
  assert.match(ref,/^[0-9A-Za-z+:_.-]+$/)
  files[file].push([ids,code,ref])
}

// Use single-character headword columns only. A definition or marginal note
// mentioning an IDS does not establish that the dictionary indexes it.
for(const [prefix,file,index] of [
  ['KRM','krm-krm_headword_chars.tsv',2],
  ['TSJ','HDIC-TSJ_entries.tsv',5],
  ['SYP','HDIC-SYP.tsv',3],
  ['YYP','HDIC-YYP.tsv',2],
  ['KTB','HDIC-KTB_entries.txt',3]
])for(const row of records(file)){
  if(row[0].startsWith('#'))continue
  add('hdic','HDIC',prefix+'-'+row[0],row[index])
}

// The CJKVI asterisk begins a Sawndip dictionary entry. The Unihan GZ
// locators also have a column number, which the transcription omits. Try
// possible column breaks and use the best anchored matches for exclusion.
// Uncertain fits only exclude candidates, never generate a new mapping.
const pages=new Map()
for(const [ref,,s] of records('sawndip.txt')){
  if(!/^sawd-\d{5}$/.test(ref)||!s)continue
  const page=ref.slice(5,8)
  if(!pages.has(page))pages.set(page,[])
  const groups=pages.get(page)
  if(!groups.length||s.endsWith('*'))groups.push([])
  groups.at(-1).push([ref,s.replace(/\*$/,'')])
}
for(const [page,groups] of pages){
  const fits=[]
  for(let split=1;split<=Math.min(groups.length,8);split++){
    const exclude=new Set()
    let score=0
    groups.forEach((group,i)=>group.forEach(([ref,ids],j)=>{
      const col=i<split?'1':'2'
      const line=i<split?i+1:i-split+1
      const ch=gSource.get(page+col+line+String(j+1).padStart(2,'0'))
      if(!ch)return
      exclude.add(ref)
      const r=have.get(ch)
      if(ch===ids||r?.ids===ids||r?.alternatives.includes(ids))score++
    }))
    fits.push({score,exclude})
  }
  const best=Math.max(...fits.map(f=>f.score))
  for(const [ref,ids] of groups.flat()){
    if(!fits.some(f=>f.score===best&&f.exclude.has(ref)))add('regional','SAWD',ref,ids)
  }
}
for(const [ref,ids] of records('twedu-dict.txt'))add('regional','TWEDU',ref,ids)

// V04 and V+6 are historical reference prefixes. Use corresponding V4
// and VN-F numbers as a conservative exclusion, never to infer equivalence.
for(const [i,[ids,,note]] of records('nom_qn.txt').entries()){
  const refs=note?.match(/V(?:\+6|04-)[0-9A-F]{4}/g)||[]
  if(!refs.length||refs.some(k=>vSource.has(k.replace('V+6','VN-F').replace('V04-','V4-'))))continue
  add('nom','NOM','NOM-L'+(i+1),ids)
}

// Include only the human-authored CC0 readings of historical withdrawal
// glyphs. Never treat a working serial as a Unicode code point.
for(const [key,ids,verdict] of records('data-glyph-ids.tsv')){
  if(key.startsWith('ext_')&&verdict==='written')add('withdrawn','WITHDRAWN',key,ids)
}

for(const [file,rows] of Object.entries(files)){
  assert.ok(rows.length)
  const lines=Array.from(new Set(rows.map(r=>r.join('\t'))))
  fs.writeFileSync(join(folder,file+'.tsv'),lines.join('\n')+'\n')
  for(const [key,sub] of Object.entries(Object.groupBy(rows,r=>r[1]==='HDIC'?r[2].split('-')[0]:r[1]))){
    const all=new Set(sub.map(r=>r[0]))
    console.log(file,key,sub.length,'rows',all.size,'unique',[...all].filter(s=>!zi.has(s)).length,'outside zi')
  }
}
