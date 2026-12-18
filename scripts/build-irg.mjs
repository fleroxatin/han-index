// Extract recorded decisions only, never the opinions in a review comment.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
const directory=process.argv[2]
const states=new Map(),assigned=new Map()
for(let meeting=57;meeting<=62;meeting++){
  const html=await readFile(join(directory,'irg-'+meeting+'.html'),'utf8')
  const rows=html.split(/<tr id="char-(\d+)">/g)
  for(let i=1;i<rows.length;i+=2){
    const id=rows[i],body=rows[i+1]
    const raw=body.match(/IDS (<span>.*?<\/span>)<\/div>/)?.[1].replace(/<[^>]*>/g,'')
    for(const [,key,change] of body.matchAll(/<li class=change-description>For (\d+), ([^<]+)/g)){
      if(key!==id)continue
      const status=change.match(/^change Status to (.*)$/i)?.[1]
      if(status)states.set(key,status.trim())
      const target=change.match(/^add Discussion Record "Unified to (\S+) U\+([0-9A-F]{4,5})\b/u)
      if(target && raw && target[1]===String.fromCodePoint(parseInt(target[2],16))){
        assigned.set(key,{char:target[1],meeting,raw})
      }
    }
  }
}
const result={}
for(const row of gunzipSync(await readFile('data/zi.bin')).toString().split('\n')){
  const [key,raw,,refs]=row.split('\t')
  const ws=refs?.match(/\bWS2021-(\d+)/)?.[1]
  const target=assigned.get(ws)
  if(target && states.get(ws)==='Unified' && raw===target.raw){
    result['Z-'+key.toUpperCase()]={char:target.char,meeting:target.meeting,ws}
  }
}
console.log(Object.keys(result).length,result['Z-DBE5A1B'])
if(result['Z-DBE5A1B']?.char!=='丽')throw Error('Expected the WS2021-00007 decision')
await writeFile('data/irg.js','// See docs/zi.md for sources. Keys refer to the original structure records.\nexport const decisions='+JSON.stringify(result,null,2)+'\n')
