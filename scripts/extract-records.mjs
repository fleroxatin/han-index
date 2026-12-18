// Independent source tables, excluding images, edit histories and prose.
import fs from 'node:fs'
import {join} from 'node:path'
import {parseIDS,resolveIDS,serializeIDS,setDecomposer,leaves} from '../ids.js'
import {toneMarks} from '../pinyin.js'
import {loadData} from '../data/load.js'
import {radicals} from '../catalog.js'

const dir=process.argv[2]
const read=f=>fs.readFileSync(join(dir,'raw',f),'utf8')
globalThis.fetch=async url=>new Response(fs.readFileSync(url))
const byChar=new Map((await loadData()).map(row=>[row.char,row]))
setDecomposer(c=>{
  const row=byChar.get(c)
  return row?[row.ids,...row.alternatives]:[]
})
function save(name,rows){
  fs.writeFileSync(join(dir,'raw',name+'.tsv'),rows.join('\n')+'\n')
  console.log(name,rows.length)
}
const records=[]
for(const e of JSON.parse(read('rare.json')).entries){
  if(!e.ids||e.hidden_at||e.merged_into||e.marks.includes('unicode')||
     ![null,'variant'].includes(e.status)||!/^R\+[0-9A-F]{4,6}$/.test(e.code))continue
  const ids=e.ids_levels?.plain||e.ids
  if(!/^[⿰-⿿]/u.test(ids)||/[？?□〓{}#\[\]\p{Co}\u2460-\u2473]/u.test(ids))continue
  try{
    const tree=parseIDS(ids)
    if(!leaves(tree).some(c=>byChar.has(c)))continue
    const reading=e.claims.find(c=>c.kind==='reading'&&c.data?.doculect==='cmn'&&/^[a-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ ,1-5]{1,50}$/iu.test(c.value))
    records.push([serializeIDS(tree),'RCC',e.code,e.status||'',byChar.has(e.status_of)?e.status_of:'',
      reading?toneMarks(reading.value):'',radicals.indexOf(e.radical)+1,
      Number.isInteger(e.strokes)&&e.strokes>0&&e.strokes<512?e.strokes:0].join('\t'))
  }catch{}
}
save('atlas',records)

// Convert unambiguous CBETA bracket notation. Discard any subtraction
// which cannot be verified against a recorded decomposition.
function composition(expr){
  if(!/^\[[^\[\]?\s]+\]$/u.test(expr))throw Error()
  function convert(s){
    if(!s)throw Error()
    const args=[],ops=[]
    let depth=0,start=0
    for(let i=0;i<s.length;i++){
      if(s[i]==='(')depth++
      if(s[i]===')')depth--
      if(depth<0)throw Error()
      if(depth===0&&'*/@-+'.includes(s[i])){
        args.push(s.slice(start,i));ops.push(s[i]);start=i+1
      }
    }
    if(depth)throw Error()
    if(!ops.length){
      if(s.startsWith('(')&&s.endsWith(')'))return convert(s.slice(1,-1))
      if(!byChar.has(s)&&!/^[\p{Radical}\u31c0-\u31e3]$/u.test(s))throw Error()
      return s
    }
    args.push(s.slice(start))
    const parts=args.map(convert)
    if(ops.every(o=>o===ops[0])&&['*','/'].includes(ops[0])&&ops.length<=2)
      return (ops[0]==='*'?(ops.length===1?'⿰':'⿲'):(ops.length===1?'⿱':'⿳'))+parts.join('')
    if(ops.join('')==='@'){
      const op=Object.entries({'⿴':'囗〇','⿵':'冂門门几','⿶':'凵','⿷':'匚','⿸':'广厂疒尸','⿹':'勹戈','⿺':'辶廴走鬼'}).find(([,chars])=>chars.includes(parts[0]))
      if(op)return op[0]+parts.join('')
    }
    if(ops.join('')==='-+'||ops.join('')==='-'){
      const out=serializeIDS(resolveIDS(parseIDS((ops.length===2?'🔄':'㇯')+parts.join(''))))
      if(!out.includes('㇯')&&!out.includes('🔄'))return out
    }
    throw Error()
  }
  return convert(expr.slice(1,-1))
}
const gaiji=[]
for(const line of read('cbeta.csv').split(/\r?\n/).slice(1)){
  const [ref,encoded,,,normalized,formula]=line.split('\t')
  if(!/^CB\d{5}$/.test(ref)||encoded)continue
  try{
    const ids=composition(formula)
    if(/^[⿰-⿿]/u.test(ids))gaiji.push([serializeIDS(parseIDS(ids)),'CBETA',ref,normalized?'variant':'',byChar.has(normalized)?normalized:''].join('\t'))
  }catch{}
}
save('cbeta',gaiji)
