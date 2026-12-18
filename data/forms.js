import {getResource} from './fetch.js'
import {loadIVS} from '../fonts/ivs/load.js'
export async function loadForms(){
  const [request,source,ivs]=await Promise.all([
    getResource(new URL('zi.bin',import.meta.url)),getResource(new URL('zi-sources.json',import.meta.url)).then(r=>r.json()),loadIVS()
  ])
  if(!request.ok)throw Error('Could not load the structure index.')
  const table=await new Response(request.body.pipeThrough(new DecompressionStream('gzip'))).text()
  return {table,source,ivs}
}
export function expandForms(base,{table,source,ivs}){
  const map=new Map(base.map(row=>[row.char,row]))
  const none=[]
  const forms=[]
  for(const {char,glyph,sources} of ivs){
    const related=String.fromCodePoint(char.codePointAt(0)), row=map.get(related)
    forms.push({char,glyph,sources:sources+(source.ivs[char]?' · '+source.ivs[char]:''),related,strokes:row.strokes,radical:row.radical,ids:'',alternatives:none,reading:'',definition:''})
  }
  for(const line of table.split('\n')){
    const [id,raw,n,sources='',drawing='',related='']=line.split('\t')
    forms.push({zi:'Z-'+id.toUpperCase(),raw,related,sources,ids:drawing||raw,strokes:+n,radical:0,char:'',alternatives:none,definition:'',reading:''})
  }
  if(forms.length!==source.stats.total+ivs.length)throw Error('Incomplete structure index.')
  return forms
}
