import {getResource} from '../data/fetch.js'
export const collectionNames={
  GW:'GlyphWiki structures',EBAG:'Ebag historical forms',SATG:'SAT Buddhist texts',SAWN:'Sawndip · GlyphWiki',
  ZIHAI:'Zihai',GCDP:'CDP · GlyphWiki',RCC:'Rare Character Compendium',CBETA:'CBETA gaiji',
  CHZ:'CHISE HZK',CDP:'CHISE CDP',DKW:'Dai Kan-Wa Jiten',CCB:'CBETA via CHISE',HD:'Hanyō',WASEI:'Wasei kanji',
  HDIC:'Historical dictionaries of Japan',SAWD:'Sawndip · CJKVI',NOM:'Chữ Nôm',TWEDU:'Taiwan variant dictionary',WITHDRAWN:'Withdrawn extension proposals'
}
export function referenceUrl({source,ref}){
  const id=encodeURIComponent(ref)
  if(['GW','EBAG','SATG','SAWN','ZIHAI','GCDP'].includes(source))return 'https://glyphwiki.org/wiki/'+id
  if(source==='RCC')return 'https://rare.glyphatlas.org/en/'+id
  if(source==='CBETA'||source==='CCB')return 'https://github.com/cbeta-org/cbeta_gaiji/blob/7b5c279ab4f7cc40e7e9268fb6dadd0d3ed01802/cbeta_gaiji.csv'
  if(source==='HDIC')return 'https://github.com/shikeda/'+(ref.startsWith('KRM-')?'krm':'HDIC')
  if(source==='WITHDRAWN')return 'https://github.com/mkpoli/ids-input/blob/a56b25ef7c240149e17595ca82bf6cd77ed2f3a9/data/glyph-ids.tsv'
  if(['CHZ','CDP','DKW'].includes(source))return 'https://github.com/chise/ids'
  if(['SAWD','TWEDU'].includes(source))return 'https://github.com/cjkvi/cjkvi-dict'
  if(['HD','WASEI'].includes(source))return 'https://github.com/cjkvi/cjkvi-ids'
  return 'https://github.com/cjkvi/cjkvi-data/blob/e634e7da860d703e2e1f54dd2ac2d5aa113b7ac1/nom_qn.txt'+(/^NOM-L\d+$/.test(ref)?'#'+ref.slice(4):'')
}
async function readBin(name){
  const r=await getResource(new URL('./'+name+'.bin',import.meta.url))
  if(!r.ok)throw Error('Could not load '+name)
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
export async function loadArchive(){
  const response=await getResource(new URL('./counts.json',import.meta.url))
  const counts=await response.json()
  const tables=await Promise.all(counts.tables.map(readBin))
  return {counts,tables}
}

// Keep source-specific records separate on disk. Merge citations only at
// display time. An IDS match is evidence of a shared structure, not identity.
export function attachArchive(rows,{counts,tables}){
  const known=new Map(rows.map(row=>[row.char||row.zi,row]))
  const empty=[]
  let added=0
  for(const table of tables)for(const [key,ids,source,ref,strokes,kind,related,reading,radical,art] of table){
    let row=known.get(key)
    if(!row){
      if(!key.startsWith('F-'))throw Error('Unknown citation target '+key)
      row={form:key,char:'',ids,raw:ids,alternatives:empty,strokes,radical:radical||0,related:'',reading:'',definition:''}
      known.set(key,row)
      rows.push(row)
      added++
    }
    if(!row.refs)row.refs=[]
    row.refs.push({source,ref,kind,ids:ids&&ids!==row.ids?ids:''})
    if(art!=null&&row.art==null)row.art=art
    if(row.form){
      if(!row.ids&&ids)row.raw=row.ids=ids
      if(!row.reading&&reading)row.reading=reading
      if(!row.radical&&radical)row.radical=radical
      if(!row.strokes&&strokes)row.strokes=strokes
      if(related&&!row.related.includes(related))row.related+=related
    }
  }
  if(added!==counts.additional)throw Error('Incomplete supplementary catalog')
  return rows
}

const pages=new Map()
export async function artwork(n){
  const page=n>>8
  if(!pages.has(page)){
    if(pages.size>=28)pages.delete(pages.keys().next().value)
    pages.set(page,readBin('art/'+page).catch(error=>{pages.delete(page);throw error}))
  }
  return (await pages.get(page))[n%256]
}
