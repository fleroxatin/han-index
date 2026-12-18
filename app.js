import {normalizeZi} from './zi-notation.js'
import {loadReadings, loadVariants} from './data/load.js'
import {loadIndex,save,remove} from './database.js'
import {Catalog,blocks,radicals,strokeText,label,customRow,toRecord,sorts,hex} from './catalog.js'
import {setGlyphStyle,operators,parseIDS,serializeIDS,resolveIDS,renderIDS,renderIDSCanvas,leaves,setDecomposer} from './ids.js'
import {layoutIcon} from './layout-icons.js'

const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const el=(tag,cls='',text='')=>{
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text!=='')node.textContent=text
  return node
}
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const use=document.createElementNS(svg.namespaceURI,'use')
  svg.setAttribute('class','ico')
  svg.setAttribute('aria-hidden','true')
  use.setAttribute('href','icons.svg#'+name)
  svg.append(use)
  return svg
}
for(const item of $$('[data-i]'))item.replaceWith(icon(item.dataset.i))
function button(name,fn,symbol='',cls=''){
  const node=el('button',cls,name)
  node.type='button'
  if(symbol)node.prepend(icon(symbol))
  node.onclick=fn
  return node
}
function anchor(text,url){
  const link=el('a','',text)
  link.href=url
  link.target='_blank'
  link.rel='noopener noreferrer'
  return link
}
const fmt=n=>n.toLocaleString('en-US')
const modal=$('#modal'), content=$('#content'), search=$('#search'), expr=$('#expr')
let timer
function toast(text){
  const t=$('#toast')
  clearTimeout(timer)
  ;(modal.open?modal:document.body).append(t)
  t.textContent=text
  t.hidden=false
  timer=setTimeout(()=>t.hidden=true,2700)
}
function show(title,cls=''){
  $('#dialogTitle').textContent=title
  content.className=cls
  content.replaceChildren()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
  return content
}
$('#close').onclick=()=>modal.close()
modal.addEventListener('click',e=>{
  if(e.target!==modal)return
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
})
modal.addEventListener('close',()=>{
  $('#toast').hidden=true
  document.body.append($('#toast'))
})
async function copy(text){
  try{
    await navigator.clipboard.writeText(text)
    toast('Copied to clipboard')
  }catch{
    const field=el('textarea')
    field.readOnly=true;field.value=text
    show('Copy text').append(field)
    field.select()
  }
}
function download(href,name){
  const a=el('a')
  a.href=href;a.download=name;a.click()
}
const repo='https://github.com/fleroxatin/han-index'
const key='han-index:'
function preference(name,fallback){
  try{return JSON.parse(localStorage.getItem(key+name))??fallback}catch{return fallback}
}
function remember(name,value){
  try{localStorage.setItem(key+name,JSON.stringify(value))}catch{toast('Browser storage unavailable. Changes will last for this session.')}
}
const state={
  query:'',tab:'all',marks:new Set(preference('marks',[])),block:'',strokes:'',radical:'',sort:'strokes',
  view:preference('view','grid'),page:1
}
let extraSources,tiles
let catalog,results=[],writable=false,tree,match=[],selection,queryTimer
const hanStyles={Song:'HanSong, HanIVS, HanFallback, serif',Mincho:'HanIVS, HanFallback, serif'}
const letterStyles={STIX:'StixLetters, "Times New Roman", serif',Noto:'NotoLetters, "Times New Roman", serif',Times:'"Times New Roman", Times, serif'}
let hanName=preference('han','Song'),letters=preference('letters','STIX')
if(!Object.hasOwn(hanStyles,hanName))hanName='Song'
if(!Object.hasOwn(letterStyles,letters))letters='STIX'
function applyStyle(){
  document.documentElement.style.setProperty('--han',hanStyles[hanName])
  setGlyphStyle(hanStyles[hanName],letterStyles[letters],text=>catalog?.map.get(text)?.glyph||text)
  const used=expr.value.replace(/[\p{Ideographic}\p{Radical}\p{Co}\u2ff0-\u2fff]/gu,'')
  if(used && !document.fonts.check('100px '+letterStyles[letters],used)){
    document.fonts.load('100px '+letterStyles[letters],used).then(compose,()=>{})
  }
}
$('#typeface').onclick=()=>{
  const dlg=show('Glyph typefaces')
  for(const [name,options,current,set] of [
    ['Han characters',{Song:'Noto Serif SC',Mincho:'Jigmo Mincho'},hanName,v=>hanName=v],
    ['Letters and symbols',{STIX:'STIX Two Text',Noto:'Noto Serif',Times:'Times'},letters,v=>letters=v]
  ]){
    const group=el('div','font-options')
    for(const [key,name] of Object.entries(options)){
      const b=button(name,()=>{
        set(key)
        remember('han',hanName);remember('letters',letters)
        applyStyle();compose()
        for(const item of group.children)item.ariaPressed=String(item===b)
      })
      const sample=el('span','',hanStyles[key]?'明 永 漢':'KO Ω Ж')
      sample.style.fontFamily=hanStyles[key]||letterStyles[key]
      b.prepend(sample)
      b.ariaPressed=String(current===key)
      group.append(b)
    }
    dlg.append(el('h3','',name),group)
  }
  dlg.append(el('p','note','These choices affect glyphs only. Rare forms use the closest available outline.'))
}
applyStyle()
const smallScreen=matchMedia('(max-width:640px)')
function setPlaceholder(){search.placeholder=smallScreen.matches?'Character, code, meaning or IDS':'Search by character, Unicode, meaning or composition'}
setPlaceholder()
smallScreen.onchange=setPlaceholder
const mobile=()=>matchMedia('(max-width:840px)').matches
const perPage=()=>state.view==='list'?24:64
const totalPages=()=>Math.max(1,Math.ceil(results.length/perPage()))
const example='LR日月'
const colors=()=>$('#colors').ariaPressed==='true'?['#bd402b','#232321','#94622e','#285958']:[]
const renderTree=row=>row.char?{value:row.char,children:[]}:parseIDS(row.ids)
function tileOf(row){return row.zi&&tiles?.get(row.raw)}
function glyph(row){
  const node=el('span','glyph')
  const tile=tileOf(row)
  if(tile){
    const [url,x,y]=tile
    const sprite=el('span','sprite')
    sprite.style.backgroundImage='url("'+url+'")'
    sprite.style.backgroundPosition=(x/960*100)+'% '+(y/960*100)+'%'
    sprite.title=row.raw
    node.append(sprite)
  }else if(row.image){
    const img=el('img')
    img.src=row.image;img.alt=row.ids
    node.append(img)
  }else if(row.char&&!row.drawFromIDS)node.textContent=row.glyph||row.char
  else try{node.append(renderIDS(renderTree(row)))}catch{node.textContent='?'}
  return node
}
async function png(row=null){
  try{
    const tile=row&&tileOf(row)
    if(tile){
      const img=el('img')
      img.src=tile[0]
      await img.decode()
      const c=el('canvas')
      c.width=c.height=64
      c.getContext('2d').drawImage(img,tile[1],tile[2],64,64,0,0,64,64)
      download(c.toDataURL(),label(row)+'.png')
      return
    }
    const image=row?.image||(await renderIDSCanvas(row?renderTree(row):tree,{colors:row?[]:colors()})).toDataURL()
    download(image,(row?label(row):'composition')+'.png')
  }catch{toast('Could not render the PNG. Check the composition and font connection.')}
}
function mark(row){
  if(!row)return
  if(state.marks.has(row.key))state.marks.delete(row.key)
  else state.marks.add(row.key)
  remember('marks',[...state.marks])
  refresh(false)
  compose()
  if(modal.open)details(row)
  toast(state.marks.has(row.key)?'Bookmarked':'Bookmark removed')
}
function setTab(tab,reset=true){
  const composing=tab==='compose'
  document.body.classList.toggle('mobile-compose',composing)
  document.body.classList.remove('expanded')
  $('#expand').replaceChildren(icon('Maximize2'))
  $$('[data-tab]').forEach(b=>{
    if(b.dataset.tab===tab)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  if(!composing){
    state.tab=tab
    if(reset)clearFilters()
    $('#heading').textContent={all:'All ideographs',saved:'Bookmarks',mine:'My ideographs'}[tab]
  }
  scrollTo(0,0)
}
$$('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab))
matchMedia('(max-width:840px)').onchange=()=>{
  if(!mobile()&&document.body.classList.contains('mobile-compose'))setTab(state.tab,false)
  if(mobile()&&document.body.classList.contains('expanded'))setTab('compose')
}
function clearFilters(){
  Object.assign(state,{query:'',block:'',radical:'',strokes:''})
  search.value=''
  refresh()
}
function navigate(q){
  modal.close()
  setTab('all',false)
  Object.assign(state,{query:q,block:'',radical:'',strokes:''})
  search.value=q
  refresh()
}
function refresh(first=true){
  if(first)state.page=1
  for(const k of ['block','strokes','sort']){
    const input=$('#'+k)
    input.value=state[k]
    const wrap=input.closest('label')
    wrap.querySelector('span').textContent=input.selectedOptions[0]?.textContent||'All'
    wrap.classList.toggle('on',!!input.value&&k!=='sort')
    wrap.title=wrap.querySelector('span').textContent
  }
  $('#radical span').textContent=state.radical?'Radical '+radicals[+state.radical-1]:'Radicals'
  $('#radical').classList.toggle('on',!!state.radical)
  $('#clear').hidden=!state.query
  $('kbd').hidden=!!state.query
  $$('.toggle button').forEach(b=>b.ariaPressed=String(b.dataset.view===state.view))
  if(!catalog)return
  results=catalog.filter(state)
  $('#count').textContent=fmt(results.length)
  $('#response').hidden=!(state.query||state.radical||state.block||state.strokes)
  $('#response span').textContent=fmt(results.length)+(results.length===1?' match':' matches')
  page(state.page,false)
}
function page(number,scroll=true){
  state.page=Math.min(totalPages(),Math.max(1,Math.floor(Number(number)||1)))
  const start=(state.page-1)*perPage()
  const end=Math.min(start+perPage(),results.length)
  const grid=$('#results')
  grid.classList.toggle('list',state.view==='list')
  grid.replaceChildren()
  const frag=document.createDocumentFragment()
  for(const row of results.slice(start,end)){
    const cell=button('',e=>e.shiftKey&&(row.char||row.ids)?insert(row.char||row.ids):details(row),'','cell')
    cell.title=[label(row),strokeText(row.strokes),row.definition].filter(Boolean).join(' · ')
    cell.setAttribute('aria-label',[row.char||row.ids,cell.title].join(' '))
    cell.append(glyph(row),el('span','code',label(row)))
    if(state.view==='list'){
      cell.append(el('span','desc',[row.reading,row.definition||row.raw||row.sources||row.ids].filter(Boolean).join(' · ')||'—'),
        el('span','small strokecol',strokeText(row.strokes)),el('span','small desc blockname',blocks[row.block][2]))
    }
    if(state.marks.has(row.key))cell.append(icon('Bookmark'))
    frag.append(cell)
  }
  grid.append(frag)
  if(!results.length){
    const empty=el('div','empty')
    if(!$('#response').hidden)empty.append(icon('Search'),el('p','','No matching ideographs'),button('Clear filters',clearFilters))
    else if(state.tab==='mine')empty.append(icon('BookOpen'),el('p','','Your own ideographs will appear here.'),button('Add ideograph',()=>addEntry(),'Plus'))
    else empty.append(icon('Bookmark'),el('p','','Open an ideograph to bookmark it here.'),button('Browse ideographs',()=>setTab('all')))
    grid.append(empty)
  }
  $('#pager').hidden=!results.length
  $('#range').textContent=fmt(start+1)+'–'+fmt(end)+' of '+fmt(results.length)
  $('#page').value=state.page
  $('#pages').textContent='of '+fmt(totalPages())
  $('#prev').disabled=$('#first').disabled=state.page<=1
  $('#next').disabled=$('#last').disabled=state.page===totalPages()
  if(scroll)scrollTo(0,0)
}
$('#first').onclick=()=>page(1)
$('#prev').onclick=()=>page(state.page-1)
$('#next').onclick=()=>page(state.page+1)
$('#last').onclick=()=>page(totalPages())
$('#page').onchange=e=>page(e.target.value)
$('#page').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('#page').onfocus=e=>e.target.select()
$$('[data-view]').forEach(b=>b.onclick=()=>{
  const offset=(state.page-1)*perPage()
  state.view=b.dataset.view
  state.page=Math.floor(offset/perPage())+1
  remember('view',state.view)
  refresh(false)
})
for(const [i,b] of blocks.entries())$('#block').add(new Option(b[2],i))
for(const id of ['block','strokes','sort']){
  $('#'+id).onchange=e=>{state[id]=e.target.value;refresh()}
}
function updateStrokes(){
  const select=$('#strokes')
  select.length=1
  const values=new Set(catalog.all.map(r=>r.strokes))
  for(const n of [...values].sort((a,b)=>(a||1000)-(b||1000)))select.add(new Option(strokeText(n),n))
}
$('#reset').onclick=clearFilters
$('#clear').onclick=()=>{search.value=state.query='';refresh();search.focus()}
search.oninput=e=>{
  state.query=search.value
  clearTimeout(queryTimer)
  if(!e.isComposing)queryTimer=setTimeout(refresh,75)
}
search.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter'){
    clearTimeout(queryTimer)
    refresh()
    if(results.length===1)details(results[0])
    else if(!results.length){try{if(parseIDS(search.value).children.length)useExpression(search.value)}catch{}}
  }
}
$('#radical').onclick=()=>{
  const dlg=show('Filter by radical')
  dlg.append(button('All radicals',()=>{state.radical='';modal.close();refresh()}))
  const group=el('div','pieces')
  radicals.forEach((r,i)=>{
    const b=button(r,()=>{state.radical=String(i+1);modal.close();refresh()})
    b.title='Radical '+(i+1)+' · '+r
    b.classList.toggle('on',+state.radical===i+1)
    group.append(b)
  })
  dlg.append(group)
}
function revealComposer(){
  if(mobile())setTab('compose')
  else if($('.composer').getBoundingClientRect().top>innerHeight)scrollTo(0,0)
}
function useExpression(text,focus=true){
  modal.close()
  revealComposer()
  expr.value=text
  if(focus){expr.focus();expr.setSelectionRange(text.length,text.length)}
  compose()
}
function insert(value){
  modal.close()
  revealComposer()
  const start=expr.selectionStart
  const end=expr.selectionEnd
  if(expr.value===example&&start===end&&document.activeElement!==expr)expr.value=''
  expr.setRangeText(value,expr.selectionStart,expr.selectionEnd,'end')
  expr.focus()
  compose()
}
function applyOperator(op){
  const text=expr.value
  const start=expr.selectionStart, end=expr.selectionEnd
  if(start!==end){
    expr.setRangeText(op.code+text.slice(start,end),start,end,'end')
  }else if(tree?.children.length && (document.activeElement!==expr || start===text.length)){
    const args=tree.children
    expr.value=op.code+args.slice(0,op.arity).map(serializeIDS).join('')
    expr.setSelectionRange(expr.value.length,expr.value.length)
  }else{
    expr.setRangeText(op.code,start,end,'end')
  }
  expr.focus()
  compose()
}
for(const op of operators){
  const b=button('',()=>applyOperator(op),'','op')
  b.dataset.symbol=op.symbol
  b.append(layoutIcon(op.code),el('span','',op.code))
  b.title=op.code+' · '+op.name+' ('+op.arity+')'
  b.setAttribute('aria-label',b.title)
  b.onmousedown=e=>e.preventDefault()
  $('#operators').append(b)
}
function compose(){
  applyStyle()
  let error='',active=''
  const panel=$('#drawing')
  panel.replaceChildren()
  match=[];tree=null
  if(expr.value.trim()){
    try{
      const source=expr.value.trim()
      const normalized=source.match(/#\(|[\[\{]/)&&normalizeZi(source)
      const input=parseIDS(normalized?.ids||source)
      active=input.children.length?input.value:''
      const diagram=renderIDS(input,{colors:colors()})
      panel.append(diagram)
      tree=input
      if(catalog)match=catalog.rawForms.has(source)?[catalog.rawForms.get(source)]:catalog.matches(tree)
    }catch(e){error=e.message}
  }
  $$('.op').forEach(b=>b.classList.toggle('on',b.dataset.symbol===active))
  $('#notice').hidden=!error
  $('#notice').textContent=error
  $('#clearIds').hidden=!expr.value
  const node=$('#match')
  const first=match[0]
  node.replaceChildren()
  if(first){
    const detail=button('',()=>details(first),'','flat')
    detail.append(glyph(first),el('span','',label(first)),icon('ArrowUpRight'))
    detail.title=first.definition||'View details'
    node.append(detail)
  }else if(tree&&tree.children.length){
    node.append(button('Add to index',()=>addEntry(expr.value),'Plus','link danger'))
  }else node.textContent=error?'Incomplete composition':tree?'Single component':'Enter a composition'
  $('#saveMark').disabled=!first
  $('#saveMark').classList.toggle('marked',!!first&&state.marks.has(first.key))
  $('#saveMark').ariaPressed=String(!!first&&state.marks.has(first.key))
  $('#copychar').disabled=$('#png').disabled=!tree
  $('#copychar').ariaLabel=$('#copychar').title=first?.char?'Copy '+label(first):'Copy IDS'
  $('#find').disabled=!tree||!catalog
  if(tree&&catalog)remember('draft',expr.value)
}
expr.oninput=e=>{if(!e.isComposing)compose()}
expr.oncompositionend=compose
expr.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#find').click()}
$('#resetIds').onclick=()=>useExpression(example)
$('#clearIds').onclick=()=>useExpression('')
$('#guides').onclick=e=>{
  e.currentTarget.ariaPressed=String($('.stage').classList.toggle('plain')===false)
}
$('#colors').onclick=e=>{e.currentTarget.ariaPressed=String(e.currentTarget.ariaPressed!=='true');compose()}
$('#expand').onclick=e=>{
  const big=document.body.classList.toggle('expanded')
  e.currentTarget.replaceChildren(icon(big?'Minimize2':'Maximize2'))
  e.currentTarget.ariaLabel=e.currentTarget.title=big?'Collapse composer':'Expand composer'
  scrollTo(0,0)
}
$('#copychar').onclick=()=>copy(match[0]?.char||serializeIDS(tree))
$('#png').onclick=()=>png()
$('#saveMark').onclick=()=>mark(match[0])
$('#find').onclick=()=>{
  if(!tree)return
  const ids=catalog.rawForms.has(expr.value.trim())?expr.value.trim():serializeIDS(tree)
  navigate(ids)
  if(!match.length&&tree.children.length)toast('No exact match. You can add this composition to the index.')
}
$('#examples').onclick=()=>{
  const dlg=show('Composition examples','dialog-menu')
  for(const [name,sequence] of [['Left and right','LR日月'],['Top and bottom','UD日月'],['Stacked components','UD木LR木木'],['Full surround','OC囗玉'],['Mixed scripts','RD广LRKO'],['Greek and Cyrillic','LRΩЖ'],['Symbol inside a box','OC囗★'],['Replace a component','RP明月生']]){
    const b=button(name,()=>useExpression(sequence))
    const preview=el('span','glyph piece')
    preview.append(renderIDS(parseIDS(sequence)))
    b.append(el('span','',sequence),preview)
    dlg.append(b)
  }
}
$('#parts').onclick=()=>{
  const dlg=show('Insert a component')
  dlg.append(el('p','note','Choose a component to insert at the cursor. You can also type letters or symbols directly in the IDS field.'))
  for(const [name,chars] of [
    ['Common forms','日月木水火土金人女口心手目田石言門竹糸力山雨艸魚鳥馬犬牛食玉車刀王足耳虫大子小十'],
    ['Side and enclosing forms','亻氵扌忄艹讠纟饣犭礻衤辶阝冫灬爫钅刂冖宀疒广厂尸囗冂凵匚勹廴夂攵罒丷⺌⺮⻊⺧⺈'],
    ['Strokes',Array.from({length:36},(_,i)=>String.fromCodePoint(0x31c0+i)).join('')],
    ['Letters and symbols','KOABXYZαβΩπЖЯДФ○●△◇☆★+×÷∞%&@'],
    ['Additional zi.tools components',extraSources?.components||'']
  ]){
    const section=el('section'),group=el('div','pieces')
    for(const c of chars)group.append(button(c,()=>insert(c)))
    section.append(el('h3','',name),group)
    dlg.append(section)
  }
}
function details(row){
  const dlg=show(label(row))
  selection=row
  const image=glyph(row)
  image.classList.add('detailGlyph')
  const actions=el('div','actions')
  const starred=state.marks.has(row.key)
  actions.append(button(row.char?'Copy':row.ids?'Copy IDS':'Copy ID',()=>copy(row.char||row.raw||row.ids||label(row)),'Copy'),
    button('PNG',()=>png(row),'Download'),
    button(starred?'Bookmarked':'Bookmark',()=>mark(row),'Bookmark',starred?'marked':''))
  const list=el('dl')
  const entry=(key,value)=>{
    if(!value)return
    const dd=el('dd')
    dd.append(value)
    list.append(el('dt','',key),dd)
  }
  entry('Block',blocks[row.block][2])
  entry('Strokes',row.strokes?String(row.strokes)+(row.block===13||row.zi?' (estimated)':''):'Unknown')
  if(row.radical)entry('Radical',radicals[row.radical-1]+' · '+row.radical)
  entry('Meaning',row.definition)
  entry(row.id?'Reading':'Mandarin',row.reading)
  if(row.char&&row.block!==13)loadReadings().then(readings=>{
    const extra=readings.get(row.char)
    if(!extra)return
    entry('Cantonese',extra.cantonese)
    entry('Japanese',extra.japanese)
    entry('Korean',extra.korean)
  }).catch(()=>entry('Readings','Additional readings unavailable offline.'))
  if(row.char){
    loadVariants().then(map=>{
      for(const group of map.get(row.char)||[]){
        const related=el('div','ribbon')
        for(const ch of group.chars){
          const target=catalog.map.get(ch)
          if(target)related.append(button(ch,()=>details(target)))
        }
        if(related.childElementCount)entry(group.label,related)
      }
    }).catch(()=>{})
  }
  if(row.ids){
    const line=el('div','ribbon')
    for(const ids of [row.ids,...row.alternatives]){
      const b=button(ids,()=>useExpression(ids))
      b.title='Open in composer'
      line.append(b)
    }
    entry('Structure',line)
  }
  if(row.zi){
    entry('Rendering',tileOf(row)?'Source image · 64 px':row.raw===row.ids?'Composed from IDS':'Approximate composition')
    if(row.raw!==row.ids)entry('Source IDS',row.raw)
    if(row.sources){
      const links=el('div','ribbon')
      for(const ref of row.sources.split('|')){
        const set=ref.slice(0,ref.indexOf('-')).toLowerCase()
        const link=anchor(ref+' ↗','https://zi.tools/?secondary=character_set&set='+encodeURIComponent(set))
        link.title=extraSources.sourceNames[set]||set
        links.append(link)
      }
      entry('Set records',links)
    }else entry('Source','zi.tools component lookup')
  }
  if(row.glyph){
    entry('Sequence',Array.from(row.char).map(hex).join(' '))
    entry('Registry',row.sources)
  }
  const related=new Set(row.related||'')
  if(row.char)for(const r of catalog.related.get(row.char)||[])related.add(r.key)
  if(row.zi||row.block===13)for(const r of catalog.structures.get(row.ids)||[])if(r.key!==row.key&&!r.id)related.add(r.key)
  if(related.size){
    const line=el('div','ribbon variants')
    for(const key of related){
      const r=catalog.map.get(key)
      if(!r)continue
      const b=button('',()=>details(r))
      b.title=label(r)
      b.append(glyph(r))
      line.append(b)
    }
    if(line.childElementCount)entry('Other forms',line)
  }
  if(row.block===13)entry('Source',anchor('BabelStone Han PUA 1.473','https://www.babelstone.co.uk/Fonts/PUA.html#U_'+row.cp.toString(16).toUpperCase()))
  if(row.drawFromIDS)entry('Rendering','Reconstructed from components')
  if(row.id)entry('Storage',row.published?'Shared index':'This browser')
  const more=el('div','actions')
  if(row.ids||row.char)more.append(button('Compose',()=>useExpression(row.ids||row.char),'Columns2'),
    button('Insert',()=>insert(row.char||row.ids),'Plus'))
  if(row.char)more.append(button('Contains '+row.char,()=>navigate('+'+row.char),'Search'))
  if(row.char&&row.ids)more.append(button('Copy IDS',()=>copy(row.ids)))
  dlg.append(image,actions,list,more)
  if(row.char||row.zi){
    const links=el('div','row small fine')
    links.append(anchor('zi.tools ↗','https://zi.tools/zi/'+encodeURIComponent(row.char||row.raw)),
      button('Copy link',()=>copy(location.origin+location.pathname+'?q='+encodeURIComponent(label(row))),'Copy','link'))
    if(row.char&&row.block!==13)links.append(anchor('Unihan ↗','https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint='+row.cp.toString(16)))
    dlg.append(links)
  }else if(row.id&&!row.published){
    const controls=el('div','actions fine')
    controls.append(button('Edit',()=>addEntry(row.ids,row),'Pencil'),button('Publish to GitHub',()=>publish(row),'Upload'),
      button('Delete',()=>deleteEntry(row),'Trash2','danger'))
    dlg.append(controls)
  }
}
function addEntry(initial='',existing=null){
  if(!catalog){toast('Wait for the index to load.');return}
  const dlg=show(existing?'Edit ideograph':'Add ideograph')
  if(!writable){dlg.append(el('p','','Allow browser storage to save ideographs in this index.'));return}
  const form=el('form')
  form.innerHTML='<div class="formPreview"><div class="glyph" id="creation"></div><label>Composition (IDS)<input name="ids" maxlength="2048" placeholder="RD广LRKO" spellcheck="false"></label></div>'+
    '<div class="fields"><label>Stroke count<input name="strokes" required min="1" max="999" type="number" placeholder="Enter count"></label><label>Radical<select name="radical"><option value="0">Unspecified</option></select></label></div>'+
    '<label>Reading (optional)<input name="reading" maxlength="80" autocomplete="off"></label>'+
    '<label>Meaning or name (optional)<textarea name="definition" maxlength="400" rows="2"></textarea></label>'+
    '<details><summary>Use a glyph image</summary><p class="note">Choose a PNG, JPEG or WebP to use in the index. You can leave the composition blank for an image-only entry.</p><input type="file" accept="image/png,image/jpeg,image/webp" id="picture"><button type="button" class="link" id="removeImage">Remove image</button></details>'+
    '<div class="error" role="alert" hidden></div><div class="note">Saved in the full index on this browser. Open your entry to publish it to the shared index on GitHub.</div>'+
    '<div class="actions"><button class="cancel" type="button">Cancel</button><button class="primary" type="submit">'+(existing?'Save changes':'Add to index')+'</button></div>'
  dlg.append(form)
  const {ids,strokes,radical,reading,definition}=form.elements
  radicals.forEach((r,i)=>radical.add(new Option((i+1)+' · '+r,i+1)))
  const preview=$('#creation'),err=form.querySelector('.error')
  let image=existing?.image||'',userCount=!!existing
  ids.value=initial
  strokes.value=existing?.strokes||''
  radical.value=existing?.radical||'0'
  reading.value=existing?.reading||''
  definition.value=existing?.definition||''
  function message(msg){
    err.hidden=!msg
    err.textContent=msg
  }
  function update(){
    message('')
    preview.replaceChildren()
    $('#removeImage').hidden=!image
    if(image){const img=el('img');img.src=image;preview.append(img)}
    if(!userCount)strokes.value=''
    if(!ids.value.trim())return
    try{
      const parsed=parseIDS(ids.value)
      const resolved=resolveIDS(parsed)
      if(!image)preview.append(renderIDS(parsed))
      const matches=catalog.matches(parsed).filter(r=>r.id!==existing?.id || !!r.char)
      const nums=leaves(resolved).map(c=>catalog.map.get(c)?.strokes)
      if(!userCount&&nums.every(Boolean))strokes.value=nums.reduce((n,k)=>n+k,0)
      if(matches.length)message('Already indexed as '+matches.slice(0,4).map(label).join(', ')+'. You can still add a distinct variant.')
    }catch(e){message(e.message)}
  }
  form.querySelector('.cancel').onclick=()=>modal.close()
  strokes.oninput=()=>userCount=!!strokes.value
  ids.oninput=update
  $('#picture').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    const submit=form.querySelector('[type=submit]')
    submit.disabled=true
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8000000)throw Error()
      const bitmap=await createImageBitmap(file)
      const c=el('canvas'),n=384
      c.width=c.height=n
      const factor=n/Math.max(bitmap.width,bitmap.height)
      const w=bitmap.width*factor,h=bitmap.height*factor
      c.getContext('2d').drawImage(bitmap,(n-w)/2,(n-h)/2,w,h)
      bitmap.close()
      const data=c.toDataURL()
      if(data.length>500000)throw Error()
      image=data
      update()
    }catch{message('Choose a simpler PNG, JPEG or WebP under 8 MB.')}
    finally{submit.disabled=false}
  }
  $('#removeImage').onclick=()=>{image='';$('#picture').value='';update()}
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=form.querySelector('[type=submit]')
    submit.disabled=true
    try{
      if(!ids.value.trim()&&!image)throw Error('Enter a composition or choose a glyph image.')
      const parsed=ids.value.trim()?parseIDS(ids.value):null
      if(parsed)resolveIDS(parsed)
      const row=customRow({id:existing?.id||crypto.randomUUID().replaceAll('-',''),ids:ids.value,
        radical:+radical.value,strokes:+strokes.value,definition:definition.value,reading:reading.value,image})
      if(!image&&!parsed.children.length)throw Error('Use a layout and components, or attach a glyph image.')
      const dupe=parsed&&catalog.matches(parsed).find(r=>r.id && r.id!==row.id && r.image===row.image)
      if(dupe)throw Error('You already have this composition in '+label(dupe)+'.')
      row.owned=true
      await save(row)
      catalog.add(row)
      updateStrokes()
      setTab('mine')
      compose()
      details(row)
      toast(existing?'Changes saved':'Added to the index')
    }catch(e){message(e.name==='QuotaExceededError'?'Browser storage is full. Free up space and try again.':e.message)}
    finally{submit.disabled=false}
  }
  update()
  ids.focus()
}
$('#add').onclick=()=>addEntry(tree?.children.length&&!match.length?expr.value:'')
function deleteEntry(row){
  const dlg=show('Delete '+label(row)+'?')
  dlg.append(el('p','','This removes the entry and its bookmark from this browser.'))
  const actions=el('div','actions')
  actions.append(button('Cancel',()=>details(row)),button('Delete',async()=>{
    try{
      await remove(row)
      catalog.remove(row)
      state.marks.delete(row.key)
      remember('marks',[...state.marks])
      if(state.strokes&&!catalog.all.some(r=>r.strokes===+state.strokes))state.strokes=''
      updateStrokes()
      refresh(false)
      compose()
      modal.close()
    }catch{toast('Could not delete this entry.')}
  },'Trash2','primary'))
  dlg.append(actions)
}
function publish(row){
  const dlg=show('Publish to the shared index')
  const json=JSON.stringify(toRecord(row),null,2)
  const filename='_data/entries/'+row.id+'.json'
  const params=new URLSearchParams({filename})
  if(json.length<1400)params.set('value',json)
  const url=repo+'/new/main?'+params
  dlg.append(el('p','','This makes your glyph, reading and description public. GitHub will ask you to review the new entry. Commit it to main to include it in the next site build. Only repository maintainers can publish directly.'))
  dlg.append(el('p','note','Check the filename and contents before committing. If the editor is blank, paste the record below.'))
  const field=el('textarea')
  field.readOnly=true;field.rows=5;field.value=json
  const actions=el('div','actions')
  actions.append(button('Copy record',()=>copy(json),'Copy'),anchor('Open GitHub ↗',url))
  dlg.append(el('p','note',filename),field,actions)
}
function section(title,text){
  const s=el('section')
  s.append(el('h3','',title),el('p','',text))
  return s
}
$('#help').onclick=()=>{
  const dlg=show('Using Han Index')
  dlg.append(section('Search','Enter 明, U+660E, ming, bright, or LR日月. Search for 日月 to find shapes with both components. A plus sign before a single component, as in +木, finds characters containing it. Press / to start searching.'),
    section('Browse','The default order uses total strokes, then Kangxi radical, with the original Unified Ideographs block first within each tie. Filter by block, stroke count or radical. Use the page number to jump or the arrow keys to turn pages.'),
    section('Compose','Put each layout before its parts. LR日月 places 日 left of 月. UD木LR木木 nests two layouts. Try RD广LRKO for letters inside 广. Select text and choose a layout to wrap it. Use a backslash before a letter to keep a two-letter code literal.'),
    section('Reuse a glyph','Open any entry to copy its character, save a PNG, bookmark it or insert it into the composer. Shift-click a tile to insert it immediately. The palette button switches between component colors and black.'),
    section('Add your own','New entries live in the same browser database as the full index. Clearing site data deletes personal entries and bookmarks. Publish a record from its detail view to share it across devices. A custom glyph copies as its IDS and does not receive an official Unicode assignment.'),
    section('Glyphs','Encoded characters use bundled outlines. The composer fits individual components into a square. A composed preview can differ from a finished glyph. Private-use shapes are specific to BabelStone Han PUA 1.473. Their stroke counts are estimates.'))
  dlg.append(anchor('All layout codes and examples ↗',repo+'/blob/main/docs/ids.md'))
}
$('#sources').onclick=()=>{
  const dlg=show('Data sources')
  dlg.append(section('Unicode 18.0','102,999 unified and compatibility ideographs, including Extensions A–J. Readings, English definitions, radicals and stroke counts come from Unihan. Some fields are unavailable for rare characters.'),
    section('Private-use forms','4,736 additional entries from BabelStone Han PUA 1.473, excluding forms marked as encoded in Extension J. Six glyphs absent from the published font use the composer.'),
    section('Outlines and structures','Jigmo and GlyphWiki supply the encoded glyphs. Structural search uses data from Yi Bai and BabelStone. The index combines 130,221 distinct zi.tools structure records and 29,642 registered ideographic variation sequences with the Unicode and BabelStone data. It covers the imported snapshots. The live zi.tools database can contain additional forms.'))
  for(const [name,file] of [['Catalog sources and licenses','data'],['Font sources and licenses','fonts'],['Composition rules','ids'],['zi.tools records','zi'],['Registered variation sequences','ivs'],['Glyph images','tiles']])dlg.append(anchor(name+' ↗',repo+'/blob/main/docs/'+file+'.md'))
  dlg.append(anchor('Lucide icons ↗',repo+'/blob/main/docs/LICENSE-Lucide.txt'))
}
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return
  if(modal.open){
    if(['ArrowLeft','ArrowRight'].includes(e.key)&&selection&&$('#dialogTitle').textContent===label(selection)){
      const index=results.indexOf(selection)
      const row=results[index+(e.key==='ArrowRight'?1:-1)]
      if(index>=0&&row){e.preventDefault();details(row)}
    }
    return
  }
  if(e.target.matches('input,textarea,select')){if(e.key==='Escape')e.target.blur();return}
  if(e.key==='/'){
    e.preventDefault()
    setTab(state.tab,false);search.focus();search.select()
  }else if(e.key==='Escape'&&document.body.classList.contains('expanded'))$('#expand').click()
  else if(e.key==='ArrowRight'&&!$('#next').disabled)page(state.page+1)
  else if(e.key==='ArrowLeft'&&!$('#prev').disabled)page(state.page-1)
})
async function start(){
  const params=new URLSearchParams(location.search)
  expr.value=params.get('ids')||preference('draft',example)
  compose()
  try{
    const data=await loadIndex()
    writable=data.writable
    extraSources=data.source
    catalog=new Catalog(data.rows)
    setDecomposer(c=>{
      const row=catalog.map.get(c)
      return row?.ids?[row.ids,...row.alternatives]:[]
    },c=>!!catalog.map.get(c)?.drawFromIDS)
    if(params.has('block')&&blocks[Number(params.get('block'))])state.block=params.get('block')
    if(params.has('q'))state.query=search.value=params.get('q')
    updateStrokes()
    refresh()
    compose()
    if(params.has('q')&&results.length===1)details(results[0])
    if(params.has('ids'))revealComposer()
    import('./tiles/load.js').then(m=>m.loadTiles()).then(map=>{
      tiles=map
      if(results.slice((state.page-1)*perPage(),state.page*perPage()).some(r=>r.zi))page(state.page,false)
      compose()
      if(modal.open&&selection?.zi&&$('#dialogTitle').textContent===label(selection))details(selection)
    }).catch(()=>{})
    if(data.offline)toast('Shared entries could not be refreshed.')
  }catch(error){
    console.error(error)
    const msg=el('div','empty')
    msg.append(el('p','','Could not load the index. Check the connection and retry.'),button('Retry',()=>location.reload(),'RotateCcw'))
    $('#results').replaceChildren(msg)
  }
}
start()
