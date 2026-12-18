import {collectionNames,referenceUrl} from './archive/load.js'
import {label,blocks,radicals,hex} from './catalog.js?v=7'
import {operators,parseIDS,serializeIDS,renderIDS} from './ids.js'
import {loadReadings,loadVariants} from './data/load.js?v=2'
import {loadDictionary} from './data/dictionary.js'
import {toneMarks} from './pinyin.js'

const sections=['Structure','Meaning','Readings','Related forms','Notes','References']
export function recordView(context){
  const {row,dlg,extraSources,catalog,el,button,glyph,anchor,starred,mark,details,copy,png,insert,
    useExpression,navigate,publish,deleteEntry,editInfo,writable,openGroup}=context
  const left=el('div','profile'),middle=el('div','article'),links=el('div','outline')
  const panels={}
  for(const title of sections){
    const box=el('section','topic'),heading=el('h3','',title),body=el('div','topic-body')
    const jump=button(title,()=>{
      const dialog=dlg.closest('dialog')
      const y=box.getBoundingClientRect().top-middle.getBoundingClientRect().top
      if(matchMedia('(max-width:760px)').matches)dialog.scrollTop+=box.getBoundingClientRect().top-dialog.getBoundingClientRect().top-112
      else middle.scrollTop=y
    },'','flat')
    box.append(heading,body)
    middle.append(box)
    links.append(jump)
    panels[title]={box,body,jump,heading}
  }
  const toggle=(name,show)=>{
    panels[name].box.hidden=panels[name].jump.hidden=!show
  }
  function onScroll(){
    let active=0
    for(const [i,k] of sections.entries()){
      const panel=panels[k].box
      if(!panel.hidden&&panel.getBoundingClientRect().top<=middle.getBoundingClientRect().top+42)active=i
    }
    if(middle.scrollTop>0&&middle.scrollTop+middle.clientHeight>=middle.scrollHeight-3)active=sections.length-1
    sections.forEach((k,i)=>panels[k].jump.classList.toggle('current',i===active))
  }
  middle.onscroll=onScroll
  dlg.append(left,middle,links)
  const mainGlyph=glyph(row)
  mainGlyph.classList.add('detailGlyph')
  const base=(row.glyph?catalog.map.get(row.related):row.unified?catalog.map.get(row.unified.char):null)||row
  const roman=el('div','roman',row.personal?.pinyin||base.reading||row.zhuang)
  const text=row.char||row.raw||row.ids||label(row)
  const actions=el('div','profile-actions')
  for(const [name,fn,symbol] of [
    [row.char?'Copy':row.ids?'Copy IDS':'Copy ID',()=>copy(text),'Copy'],
    ['PNG',()=>png(row),'Download'],
    [starred?'Saved':'Save',()=>mark(row),'Bookmark']
  ]){
    const b=button(name,fn,symbol,starred&&symbol==='Bookmark'?'marked':'')
    b.title=symbol==='Bookmark'?starred?'Remove bookmark':'Bookmark':name
    actions.append(b)
  }
  left.append(mainGlyph,roman,actions)
  function field(container,key,value){
    if(!value)return
    const group=el('div','pair')
    const val=el('div','value')
    val.append(value)
    group.append(el('span','property',key),val)
    container.append(group)
  }
  const facts=el('div','facts')
  field(facts,'Strokes',row.strokes?String(row.strokes)+(row.zi||row.form||row.block===13?' (est.)':''):'Unknown')
  if(row.radical)field(facts,'Radical',radicals[row.radical-1]+' · '+row.radical)
  if(row.group)field(facts,'Group',button(row.group,()=>openGroup(row.group),'','link custom-block'))
  else field(facts,'Collection',row.form?collectionNames[row.refs[0].source]||row.refs[0].source:blocks[row.block][2])
  left.append(facts)
  const edit=button(row.id&&!row.published?'Edit ideograph':row.personal?'Edit information':'Add information',()=>editInfo(row),'PenLine')
  edit.disabled=!writable
  left.append(edit)
  if(row.id&&!row.published){
    left.append(button('Publish to GitHub',()=>publish(row),'Upload'),button('Delete',()=>deleteEntry(row),'Trash2','flat danger'))
  }
  function partButton(target){
    const b=button('',()=>details(target))
    b.title=[label(target),target.reading,target.definition].filter(Boolean).join(' · ')
    b.setAttribute('aria-label',b.title)
    b.append(glyph(target))
    return b
  }
  const structure=panels.Structure.body
  const sequence=row.raw||row.ids||base.ids
  function makeParts(tree){
    const op=operators.find(op=>op.symbol===tree.value)
    if(!tree.children.length)return
    const chart=el('div','breakdown')
    chart.append(el('span','operation',op?.name||'Parts'))
    const branch=el('div','branches')
    for(const child of tree.children){
      const value=serializeIDS(child)
      const target=child.children.length?catalog.matches(child)[0]:catalog.lookup(child.value)
      const piece=el('div','branch')
      const control=target?partButton(target):button(value,()=>useExpression(value))
      if(!target){
        control.title='Open component in composer'
        if(row.id){
          const sample=el('span','glyph')
          sample.append(renderIDS(child))
          control.replaceChildren(sample)
        }
        control.setAttribute('aria-label',value)
      }
      piece.append(control)
      if(target?.reading)piece.append(el('span','part-reading',target.reading))
      if(target?.definition)piece.append(el('span','short-meaning',target.definition.split(/[;,]/)[0]))
      if(child.children.length){
        const sub=el('div','subparts')
        for(const item of child.children){
          const id=serializeIDS(item)
          const subtarget=catalog.lookup(id)||catalog.structures.get(id)?.[0]
          if(subtarget)sub.append(partButton(subtarget))
          else {
            const small=button('',()=>useExpression(id))
            if(row.id){
              const s=el('span','glyph')
              s.append(renderIDS(item))
              small.append(s)
            }else small.textContent=id
            small.title=id
            sub.append(small)
          }
        }
        piece.append(sub)
      }
      branch.append(piece)
    }
    chart.append(branch)
    structure.append(chart)
  }
  if(row.form){
    const ref=row.refs[0]
    const caption=el('p','source-caption')
    caption.append(anchor(ref.ref+' ↗',referenceUrl(ref)),button('Copy reference',()=>copy(ref.ref),'Copy','link'))
    structure.append(caption)
    structure.append(el('p','note',row.art==null?'Preview based on a published structure. The original drawing may differ.':'Original GlyphWiki drawing.'))
    structure.append(el('p','note',row.refs.some(r=>r.kind==='variant')?'A source lists this as a variant.':'A separate Unicode assignment has not been verified.'))
  }
  if(sequence){
    const list=el('div','ribbon sequences')
    for(const current of [sequence,...(row.alternatives||[])]){
      const b=button(current,()=>useExpression(current,true,row))
      b.title='Open in composer'
      list.append(b)
    }
    structure.append(list)
    if(row.zi&&row.raw!==row.ids){
      structure.append(el('p','note','The source uses special stroke notation. The original description is shown above.'))
    }else try{makeParts(parseIDS(row.ids||base.ids))}catch{}
  }else structure.append(el('p','note','No component breakdown is recorded.'))
  const tools=el('div','inline-tools')
  if(sequence||row.char){
    tools.append(button('Compose',()=>useExpression(sequence||row.char,true,row),'Columns2','link'),
      button('Insert',()=>insert(row.char||row.raw||row.ids),'Plus','link'))
    if(row.char&&sequence)tools.append(button('Copy IDS',()=>copy(sequence),'Copy','link'))
    if(row.char)tools.append(button('Contains '+base.char,()=>navigate('+'+base.char),'Search','link'))
    structure.append(tools)
  }
  const meaning=panels.Meaning.body,readings=panels.Readings.body,related=panels['Related forms'].body
  const notes=panels.Notes.body,refs=panels.References.body
  if(row.unified&&base!==row){
    const match=el('div','equivalent')
    match.append('Readings and meanings follow ',button(base.char,()=>details(base)),' ('+label(base)+').')
    panels.Meaning.box.insertBefore(match,meaning)
    field(refs,'IRG decision',anchor('WS2021-'+row.unified.ws+' · meeting '+row.unified.meeting+' ↗','https://hc.jsecs.org/irg/ws2021/app/?id='+row.unified.ws))
  }
  function senses(values,container=meaning){
    const list=el('ol','senses')
    for(const text of values.filter(s=>s.trim()))list.append(el('li','',text.trim()))
    if(list.childElementCount)container.append(list)
  }
  function personalLabel(container,caption){
    container.append(el('div','source-title',caption))
  }
  if(row.personal?.meaning){
    personalLabel(meaning,'My meaning')
    senses(row.personal.meaning.split('\n'))
  }
  if(base.definition){
    if(row.personal?.meaning)personalLabel(meaning,'Index meaning')
    senses(base.definition.split(base.id?/\n/:/;\s*/))
  }
  if(row.personal?.pinyin)field(readings,'My Pinyin',row.personal.pinyin)
  if(base.reading)field(readings,'Pinyin',toneMarks(base.reading))
  if(row.zhuang)field(readings,'Zhuang',row.zhuang)
  function prompt(panel,text){
    const b=button(text,()=>editInfo(row),'Plus','link')
    b.disabled=!writable
    panel.append(b)
    return b
  }
  let missingMeaning,missingReading
  if(!meaning.childElementCount)missingMeaning=prompt(meaning,'Add a meaning')
  if(!readings.childElementCount)missingReading=prompt(readings,'Add Pinyin')
  if(row.notes)notes.append(el('p','user-notes',row.notes))
  if(row.personal?.notes)notes.append(el('p','user-notes',row.personal.notes))
  if(!notes.childElementCount)prompt(notes,'Add notes')
  if(base.char&&base.block!==13){
    loadReadings().then(map=>{
      const extra=map.get(base.char)
      if(!extra)return
      field(readings,'Cantonese',extra.cantonese)
      field(readings,'Japanese',extra.japanese)
      field(readings,'Korean',extra.korean)
    }).catch(()=>{})
    loadDictionary().then(map=>{
      const records=map.get(base.char)
      if(!records?.length)return
      missingMeaning?.remove()
      const dict=el('div','entries')
      const shown=new Set()
      for(const record of records){
        const pinyin=toneMarks(record.pinyin)
        const defs=record.meanings.filter(x=>{
          const key=pinyin.toLowerCase()+' '+x.toLowerCase()
          if(shown.has(key))return false
          shown.add(key)
          return true
        })
        if(!defs.length)continue
        const variants=[record.traditional,record.simplified].filter(c=>c&&c!==base.char)
        const info=el('div','sense-reading',pinyin||'Dictionary')
        for(const alt of new Set(variants))if(catalog.map.has(alt))info.append(partButton(catalog.map.get(alt)))
        dict.append(info)
        senses(defs,dict)
      }
      if(base.definition){meaning.replaceChildren();if(row.personal?.meaning){personalLabel(meaning,'My meaning');senses(row.personal.meaning.split('\n'))}}
      meaning.append(dict)
      const citation=el('div','citation')
      citation.append(anchor('CC-CEDICT via MDBG','https://www.mdbg.net/chinese/dictionary?page=cc-cedict'),' · ',
        anchor('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'))
      meaning.append(citation)
      const all=[...new Set(records.map(r=>toneMarks(r.pinyin)).filter(Boolean))]
      if(!roman.textContent)roman.textContent=all.join(' · ')
      if(all.length){
        missingReading?.remove()
        const other=all.filter(v=>!base.reading.split(/\s+/).includes(v))
        if(other.length)field(readings,base.reading?'Also read':'Pinyin',other.join(' · '))
      }
      if(base.definition)field(refs,'Unihan gloss',base.definition)
    }).catch(()=>{})
  }
  function family(title,targets){
    if(!targets.length)return
    const line=el('div','ribbon variants')
    for(const target of targets)if(target&&target!==row)line.append(partButton(target))
    if(line.childElementCount){
      field(related,title,line)
      toggle('Related forms',true)
    }
  }
  toggle('Related forms',false)
  if(row.related)family(row.glyph?'Base form':row.unified?'Unified form':'Linked characters',Array.from(row.related,c=>catalog.map.get(c)))
  if(row.char){
    const variants=catalog.related.get(row.char)||[]
    family('Registered variants',variants.filter(r=>r.glyph))
    family('Other forms',variants.filter(r=>!r.glyph))
  }
  if(base.char){
    loadVariants().then(map=>{
      for(const group of map.get(base.char)||[])family(group.label,group.chars.map(c=>catalog.map.get(c)))
    }).catch(()=>{})
  }
  if(row.ids)family('Same structure',(catalog.structures.get(row.ids)||[]).filter(r=>r!==row))
  const source=el('span')
  function updateSource(){
    source.textContent=mainGlyph.dataset.source
    const svg=mainGlyph.querySelector('svg path')?.ownerSVGElement
    if(svg){
      const link=el('a','vector-download','Download SVG')
      link.download=label(row)+'.svg'
      link.href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
      source.append(' · ',link)
    }
  }
  field(refs,'Rendering',source)
  mainGlyph.addEventListener('glyphsource',updateSource)
  updateSource()
  if(row.refs){
    const line=el('div','record-refs')
    for(const item of row.refs){
      const source=collectionNames[item.source]||item.source
      const refLink=anchor(source+' · '+item.ref+' ↗',referenceUrl(item))
      if(item.ids)refLink.append(' · '+item.ids)
      line.append(refLink)
    }
    field(refs,row.form?'Source records':'Matching structures',line)
    if(!row.form)field(refs,'Note','Matching structures can describe different written forms.')
    if(!row.form&&row.art!=null){
      const drawing=glyph({form:'GlyphWiki',art:row.art,raw:row.ids})
      drawing.classList.add('reference-art')
      field(refs,'GlyphWiki drawing',drawing)
    }
    field(refs,'Attribution',anchor('Sources and licenses ↗','https://github.com/fleroxatin/han-index/blob/main/docs/archive.md'))
  }
  if(row.aliases){
    const aliases=el('details','aliases')
    aliases.append(el('summary','',row.aliases.length===1?'1 matching variant':row.aliases.length+' matching variants'))
    for(const alias of row.aliases)aliases.append(el('p','note',alias.label+' · '+alias.sources))
    field(refs,'Also indexed as',aliases)
  }
  if(row.zi){
    if(row.sources){
      const links=el('div','ribbon')
      for(const ref of row.sources.split('|')){
        const set=ref.slice(0,ref.indexOf('-')).toLowerCase()
        const link=anchor(ref+' ↗','https://zi.tools/?secondary=character_set&set='+encodeURIComponent(set))
        link.title=extraSources.sourceNames[set]||set
        links.append(link)
      }
      field(refs,'Set records',links)
    }else field(refs,'Source','zi.tools component lookup')
  }
  if(row.glyph){
    field(refs,'Sequence',Array.from(row.char).map(hex).join(' '))
    field(refs,'Registry',row.sources)
  }else if(row.char)field(refs,'Code point',hex(row.char))
  if(row.block===13)field(refs,'Source',anchor('BabelStone Han PUA 1.473','https://www.babelstone.co.uk/Fonts/PUA.html#U_'+row.cp.toString(16).toUpperCase()))
  if(row.id)field(refs,'Storage',row.published?'Shared index':'This browser')
  if(row.form){
    refs.append(button('Copy link',()=>copy(location.origin+location.pathname+'?q='+encodeURIComponent(label(row))),'Copy','link'))
  }
  if(row.char||row.zi){
    const relatedLinks=el('div','inline-tools')
    relatedLinks.append(anchor('zi.tools ↗','https://zi.tools/zi/'+encodeURIComponent(row.char||row.raw)),
      button('Copy link',()=>copy(location.origin+location.pathname+'?q='+encodeURIComponent(label(row))),'Copy','link'))
    if(row.char&&row.block!==13)relatedLinks.append(anchor('Unihan ↗','https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint='+row.cp.toString(16)))
    refs.append(relatedLinks)
  }
  if(row.id&&!row.published&&row.notes)field(refs,'Sharing','Publishing includes the notes on this entry.')
  onScroll()
}
