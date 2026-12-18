import {decisions} from './data/irg.js'
import {readingKey} from './pinyin.js'
import {parseIDS, serializeIDS, resolveIDS, operators} from './ids.js'

export const radicals = Array.from('一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又口囗土士夂夊夕大女子宀寸小尢尸屮山巛工己巾干幺广廴廾弋弓彐彡彳心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里金長門阜隶隹雨靑非面革韋韭音頁風飛食首香馬骨高髟鬥鬯鬲鬼魚鳥鹵鹿麥麻黃黍黑黹黽鼎鼓鼠鼻齊齒龍龜龠')
export const blocks = [
  [0x4e00,0x9fff,'Unified ideographs'], [0x3400,0x4dbf,'Extension A'], [0x20000,0x2a6df,'Extension B'],
  [0x2a700,0x2b73f,'Extension C'], [0x2b740,0x2b81f,'Extension D'], [0x2b820,0x2ceaf,'Extension E'],
  [0x2ceb0,0x2ebef,'Extension F'], [0x30000,0x3134f,'Extension G'], [0x31350,0x323af,'Extension H'],
  [0x2ebf0,0x2ee5f,'Extension I'], [0x323b0,0x3347f,'Extension J'],
  [0xf900,0xfaff,'Compatibility'], [0x2f800,0x2fa1f,'Compatibility supplement'],
  [0xe080,0xf8df,'BabelStone private use'], [0,0,'Custom'], [0,0,'zi.tools forms'], [0,0,'IVD variants'],
  [0,0,'Additional forms'], [0,0,'Unencoded & source forms']
]
export function blockOf(cp) {return blocks.findIndex(([a,b])=>cp>=a && cp<=b)}
export function hex(char){return 'U+'+char.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')}
export function label(row){
  if(row.form)return row.form
  if(row.zi)return row.zi
  if(row.glyph)return hex(row.char).slice(2)+'·'+(Array.from(row.char)[1].codePointAt(0)-0xe0100+17)
  return row.char ? hex(row.char) : 'H-'+row.id.slice(0,6).toUpperCase()}
export const strokeText = n => n ? n+(n===1?' stroke':' strokes') : 'Unknown strokes'
const aliases = new Set(operators.map(op => op.code))
const order = r => (r.block===0 ? 0 : r.block===13? 2 : r.char?1:3)
const byCode = (a,b) => a.cp-b.cp||Number(!!a.glyph)-Number(!!b.glyph)||(a.key<b.key?-1:a.key>b.key?1:0)
const byBlock = (a,b) => order(a)-order(b)||byCode(a,b)
const byCount = (a,b) => (a.strokes||1e4)-(b.strokes||1e4)
const byRadical = (a,b) => (a.radical||999)-(b.radical||999)
export const sorts = {
  strokes:(a,b) => byCount(a,b)||byRadical(a,b)||byBlock(a,b),
  radical:(a,b) => byRadical(a,b)||byCount(a,b)||byBlock(a,b),
  unicode:byCode,
  block:(a,b) => a.block-b.block||(a.group||'').localeCompare(b.group||'')||byCode(a,b)
}
export function groupName(value){
  return typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/gu,' ').slice(0,80):''
}
export const groupKey=value=>'group:'+groupName(value).toLowerCase()
export function customRow(data, published=false){
  if(!data || !/^[a-f0-9]{32}$/.test(data.id) || typeof data.ids!=='string') throw Error('Invalid entry.')
  const {id,strokes,radical}=data
  if(!Number.isInteger(strokes)||strokes<1||strokes>999)throw Error('Enter 1 to 999 strokes.')
  if(!Number.isInteger(radical)||radical<0||radical>214)throw Error('Select a valid radical.')
  const image=typeof data.image==='string' && data.image.length<=2200000 && /^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(data.image) ? data.image:''
  const ids=image&&!data.ids.trim()?'':serializeIDS(parseIDS(data.ids))
  const text = (s,n) => typeof s==='string'?s.trim().slice(0,n):''
  return {char:'', id, strokes, radical, ids, group:groupName(data.group), alternatives:[], reading:text(data.pinyin||data.reading,120), definition:text(data.definition,900), notes:text(data.notes,2500), image, published}
}
export function toRecord(row){
  const {id,strokes,radical,ids,reading,definition,notes,image} = row
  return {id,ids,strokes,radical,pinyin:reading,definition,notes,...(row.group?{group:row.group}:{}),...(image?{image}:{})}
}

// A nested expression may name a component by its shape. For example,
// ⿱木⿰木木 can be looked up as ⿱木林. Try the original tree first and
// limit each child to four alternate characters even for ambiguous shapes.
function nestedMatches(tree, structures) {
  let groups = [[]]
  for (const child of tree.children) {
    const options = [child]
    if (child.children.length) {
      const seen = new Set()
      for (const row of nestedMatches(child, structures)) {
        if (!row.char || seen.has(row.char)) continue
        seen.add(row.char)
        options.push({value:row.char, children:[]})
        if (seen.size === 4) break
      }
    }
    groups = groups.flatMap(group => options.map(option => [...group, option]))
  }
  return groups.flatMap(children => structures.get(serializeIDS({value:tree.value, children})) || [])
}

function partsMatcher(query) {
  const counts = new Map()
  for (const ch of query) counts.set(ch, (counts.get(ch) || 0) + 1)
  if (counts.size === 1 && counts.get(query) === 1) return ids => ids.includes(query)
  const required = [...counts]
  return ids => {
    if (ids.length < query.length) return false
    for (const [ch, count] of required) {
      let start = 0
      for (let i=0; i<count; i++) {
        const found = ids.indexOf(ch, start)
        if (found === -1) return false
        start = found + ch.length
      }
    }
    return true
  }
}

export class Catalog {
  constructor(rows,collapsed={}){
    this.aliases=new Map(Object.entries(collapsed))
    this.map=new Map()
    this.structures=new Map()
    this.related=new Map()
    this.rawForms=new Map()
    this.references=new Map()
    this.all=[]
    for(const row of rows)if(!row.glyph||!this.aliases.has(row.char))this.add(row,true)
    for(const row of rows){
      if(!row.glyph||!this.aliases.has(row.char))continue
      const target=this.lookup(row.char)
      if(!target)throw Error('Missing base for '+label(row))
      ;(target.aliases??=[]).push({label:label(row),sources:row.sources})
    }
    this.all.sort(sorts.strokes)
  }
  groups(){
    const groups=new Map()
    for(const row of this.all)if(row.id&&row.group)groups.set(groupKey(row.group),row.group)
    return new Map([...groups].sort((a,b)=>a[1].localeCompare(b[1])))
  }
  lookup(key){
    return this.map.get(this.aliases.get(key)||key)
  }
  add(row, initial=false){
    row.key=row.zi||row.form||row.char||row.id
    if(row.refs)for(const {ref,ids} of row.refs){
      if(ids&&!this.rawForms.has(ids))this.rawForms.set(ids,row)
      const code=ref.toUpperCase()
      const existing=this.references.get(code)
      if(!existing)this.references.set(code,row)
      else if(existing!==row){
        if(Array.isArray(existing)){if(!existing.includes(row))existing.push(row)}
        else this.references.set(code,[existing,row])
      }
    }
    if(row.zi){
      if(row.raw!==row.ids)this.rawForms.set(row.raw,row)
      // GZ-mbaj.0.3 is linked to the Zhuang dictionary entry GZ-mbaj.0.0.
      if(row.zi==='Z-C523F43'){
        row.related='𧈢'
        row.definition='Butterfly'
        row.zhuang='mbaj'
      }
      const unified=decisions[row.zi]
      if(unified){
        row.unified=unified
        if(!row.related.includes(unified.char))row.related+=unified.char
      }
    }
    if(row.related)for(const c of row.related){
      if(!this.related.has(c))this.related.set(c,[])
      this.related.get(c).push(row)
    }
    row.cp=row.char?row.char.codePointAt(0):0x110000
    row.block=row.zi?15:row.form?17:row.glyph?16:blockOf(row.char?row.cp:0)
    if(this.map.has(row.key))this.remove(row)
    this.map.set(row.key,row)
    if(initial) this.all.push(row)
    else {
      // Keep the default view sorted after insertions and edits.
      let low=0, high=this.all.length
      while(low < high){
        const mid=(low+high)>>>1
        if(sorts.strokes(this.all[mid],row)<0)low=mid+1
        else high=mid
      }
      this.all.splice(low,0,row)
      this.textIndex=null
    }
    for(const ids of [row.ids,...row.alternatives]){
      if(!ids||row.glyph||row.zi&&row.ids!==row.raw)continue
      let bucket=this.structures.get(ids)
      if(!bucket)this.structures.set(ids,bucket=[])
      bucket.push(row)
    }
  }
  remove(row){
    const prev=this.map.get(row.key || row.char || row.id)
    if(!prev)return
    this.textIndex=null
    this.all.splice(this.all.indexOf(prev),1)
    this.map.delete(prev.key)
    for(const ids of [prev.ids,...prev.alternatives]){
      const bucket=this.structures.get(ids)
      if(bucket?.length===1)this.structures.delete(ids)
      else if(bucket)this.structures.set(ids,bucket.filter(r=>r!==prev))
    }
  }
  matches(tree){
    const resolved=resolveIDS(tree)
    const direct=this.structures.get(serializeIDS(tree)) || []
    let matches
    if(!resolved.children.length) matches=this.lookup(resolved.value)?[this.lookup(resolved.value)]:[]
    else if(resolved.children.some(child=>child.children.length)) matches=nestedMatches(resolved,this.structures)
    else matches=this.structures.get(serializeIDS(resolved)) || []
    return [...new Set([...direct,...matches])]
  }
  search(query){
    const q=query.trim()
    if(!q)return this.all
    if(this.lookup(q))return [this.lookup(q)]
    if(this.map.has(q.toUpperCase()))return [this.map.get(q.toUpperCase())]
    if(this.rawForms.has(q))return [this.rawForms.get(q)]
    const ref=this.references.get(q.toUpperCase())
    if(ref)return Array.isArray(ref)?ref:[ref]
    if(/^f-[0-9a-f]*$/i.test(q))return this.all.filter(r=>r.form?.startsWith(q.toUpperCase()))
    const scalarPair=q.match(/^U\+([0-9a-f]{4,5})\s+U\+(E01[0-9a-f]{2})$/i)
    if(scalarPair){
      const c=String.fromCodePoint(parseInt(scalarPair[1],16),parseInt(scalarPair[2],16))
      return this.lookup(c)?[this.lookup(c)]:[]
    }
    if(/^z-/i.test(q))return this.all.filter(r=>r.zi&&r.zi.startsWith(q.toUpperCase()))
    const variation=q.match(/^(?:U\+)?([0-9a-f]{4,5})(?:[·:-]|[- ]VS)(\d{2,3})$/i)
    if(variation){
      const char=String.fromCodePoint(parseInt(variation[1],16),0xe0100+Number(variation[2])-17)
      return this.lookup(char)?[this.lookup(char)]:[]
    }
    if(/^[\w_]+-|\b(?:MJ|CID\+?)\d/i.test(q)&&!/^H-/i.test(q)){
      const target=q.toUpperCase()
      const matches=this.all.filter(r=>r.sources?.toUpperCase().includes(target)||r.aliases?.some(a=>a.sources.toUpperCase().includes(target)))
      if(matches.length)return matches
    }
    const code=q.match(/^(?:(?:u\+|0x|u-)([\da-f]{1,6})|((?=[\da-f]*\d)[\da-f]{4,6}))$/i)
    if(code){
      const n=parseInt(code[1]||code[2],16)
      if(n<=0x10ffff && this.map.has(String.fromCodePoint(n)))return [this.map.get(String.fromCodePoint(n))]
      if(code[1])return []
    }
    if(/^h-/i.test(q))return this.all.filter(r=>r.id&&label(r).startsWith(q.toUpperCase()))
    if(/^[\u2ff0-\u2fff㇯]|^🔄/u.test(q)||aliases.has(q.slice(0,2).toUpperCase())){
      try{
        const matches=this.matches(parseIDS(q))
        if(matches.length||/[^\x00-\x7F]/.test(q))return matches
      }catch{}
    }
    const parts=q.replace(/^(\+|parts:)/i,'').replace(/\s/g,'')
    if(/^(?:\+|parts:)/i.test(q)||/\p{Script=Han}|[\u2ff0-\u2fff\ue080-\uf8df]/u.test(q)){
      const contains=partsMatcher(parts)
      return this.all.filter(r=>contains(r.ids)||r.alternatives.some(contains))
    }
    // Normalize once on the first text search. Pinyin may have two readings.
    this.textIndex ??= this.all.filter(r=>r.reading || r.definition || r.notes || r.personal).map(row=>({
      row, reading:' '+readingKey([row.reading,row.personal?.pinyin].filter(Boolean).join(' ')).replace(/[,;/，、]+/g,' ')+' ',
      definition:[row.definition,row.notes,row.zhuang,row.personal?.meaning,row.personal?.notes].filter(Boolean).join(' ').toLowerCase()
    }))
    const text=q.toLowerCase(), word=' '+readingKey(q)+' '
    return this.textIndex.filter(r=>r.reading.includes(word) || r.definition.includes(text)).map(r=>r.row)
  }
  filter({query,tab,marks,block,strokes,radical,sort,source}){
    let rows=this.search(query)
    if(tab==='mine')rows=rows.filter(r=>r.personal || (r.id && (!r.published || r.owned)))
    if(tab==='saved')rows=rows.filter(r=>marks.has(r.key))
    if(String(block).startsWith('group:'))rows=rows.filter(r=>r.group&&groupKey(r.group)===block)
    else if(block==='18')rows=rows.filter(r=>r.zi||r.form||r.block===13)
    else if(block!=='')rows=rows.filter(r=>r.block===+block)
    if(source&&(block==='17'||block==='18'))rows=rows.filter(r=>r.refs?.some(ref=>ref.source===source))
    else if(source)rows=source==='lookup'?rows.filter(r=>!r.sources):rows.filter(r=>r.sources?.split('|').some(ref=>ref.startsWith(source+'-')))
    if(strokes!=='')rows=rows.filter(r=>r.strokes===+strokes)
    if(radical!=='')rows=rows.filter(r=>r.radical===+radical)
    return sort==='strokes'&&rows===this.all ? rows : rows.slice().sort(sorts[sort])
  }
}
