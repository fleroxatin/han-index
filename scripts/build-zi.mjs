/**
 * Merge the public zi.tools set identifiers with a user-supplied IDS export.
 * Accept only character expressions and source reference numbers, no images.
 * Pass a directory containing ma.json, difficult.json and sets/*.json.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parseIDS,leaves,serializeIDS} from '../ids.js'
import {normalizeZi} from '../zi-notation.js'
import {loadData} from '../data/load.js'

const [dir, lookup] = process.argv.slice(2)
const read=async name=>JSON.parse(await fs.readFile(path.resolve(dir,name),'utf8'))
const meta=(await read('ma.json')).meta
const count=new Map()
for(const [n,lists] of Object.entries((await read('difficult.json')).res))
  for(const c of lists.join(''))count.set(c,+n)
for(let c=0x31c0;c<0x31ef;c++)count.set(String.fromCodePoint(c),1)
globalThis.fetch=async url=>new Response(await fs.readFile(url))
const base=await loadData()
for(const row of base)if(row.strokes)count.set(row.char,row.strokes)
const have=new Set(base.map(x=>x.char))
const expr=new Map()
const singles=new Set(), sourceNames={}, refs=new Map(), related=new Map()
function add(s,ref='',variants=[]){
  if(!s||s==='-'||have.has(s))return
  if(/[\u0000-\u001F]/.test(s))throw Error('Unexpected control character')
  if([...s].length===1){singles.add(s);return}
  if(!expr.has(s))expr.set(s,new Set())
  if(ref)expr.get(s).add(ref)
  for(const v of variants)if(v&&have.has(v)){
    if(!related.has(s))related.set(s,new Set())
    related.get(s).add(v)
  }
}
let rows=0,sets=0,lookups=0
for(const item of meta){
  const group=await read('sets/'+item.id+'.json')
  if(!group.rows?.length)continue
  sets++
  for(const [id,s,info] of group.rows){
    rows++
    if(!s)continue
    const ref=item.id.toUpperCase()+'-'+id
    if(info.IVS){
      const char=s+String.fromCodePoint(parseInt(info.IVS,16))
      refs.set(char,ref)
    }
    if([...s].length<2){add(s);continue}
    sourceNames[item.id]=item.name_en || item.id
    add(s,ref,[info.Compatibility,info['简体'],info['繁体'],info['繁體'],...(item.id==='compatibility'?[String.fromCodePoint(parseInt(id,16))]:[])])
  }
}
const sourced=expr.size
if(lookup){
  const file=await fs.readFile(lookup,'utf8')
  for(const line of file.split(/\r?\n/)){
    const raw=line.match(/^\s*"([^"]+)",\s*$/)?.[1]
    if(!raw)continue
    lookups++
    add(raw)
  }
}
const output=[],seen=new Set()
let missing=0,reduced=0,unknown=0
for(const [s,ids] of expr){
  const norm=normalizeZi(s)
  const tree=norm.ids?parseIDS(norm.ids):null
  const normal=tree?serializeIDS(tree):''
  if(!tree){console.log('No rendering',s);missing++}
  if(normal!==s)reduced++
  let total=0
  if(tree){
    const parts=leaves(tree).map(c=>count.get(c))
    if(parts.every(Boolean))total=parts.reduce((a,b)=>a+b,0)
  }
  if(!total)unknown++
  if(norm.base&&have.has(norm.base)){
    if(!related.has(s))related.set(s,new Set())
    related.get(s).add(norm.base)
  }
  const code=createHash('sha256').update(s).digest('hex')
  let size=7
  while(seen.has(code.slice(0,size)))size++
  const key=code.slice(0,size)
  seen.add(key)
  output.push([key,s,total,[...ids].join('|'),normal===s?'':normal,[...(related.get(s)||[])].join('')].join('\t').replace(/\t+$/,''))
}
const stats={sets,rows,lookups,sourced,total:expr.size,reduced,missing,unknown,components:singles.size,ivs:refs.size}
console.log(stats)
if(missing)throw Error('Unparsed descriptions')
await fs.writeFile('data/zi.bin',gzipSync(output.join('\n'),{level:9}))
await fs.writeFile('data/zi-sources.json',JSON.stringify({stats,sourceNames,components:[...singles].join(''),ivs:Object.fromEntries(refs)}))
