// Only public catalog IDs may reach the glyph service. Never pass an editor
// value, personal annotation, uploaded image or custom entry to this module.
import {artwork} from './archive/load.js'
import {sourceOutline} from './stroke-layout.js?v=7'
import {originalOutlines} from './data/glyphwiki.js'
import {loadTiles} from './tiles/load.js'
import {loadExtraTiles} from './tiles/extra/load.js'

export function outlineKey(row){
  if(!row || row.id || row.image || row.glyph)return ''
  if(row.zi)return row.raw
  if(row.drawFromIDS)return row.ids
  // Private-use mappings depend on the publisher. Only Unicode Han
  // characters with public assignments may be sent as single code points.
  return row.char&&row.block!==13&&/^\p{Script=Han}$/u.test(row.char)?row.char:''
}

// zi.tools font data contains pipe-separated filled paths in a 200-unit
// square. Only accept path data. Keep the strokes separate so overlapping
// polygons with opposite winding never punch holes in one another.
export function decodeOutline(value){
  if(typeof value!=='string'||value.length>180000||!value.startsWith('M')||
      /[^MLCQZ0-9.,| \t\n\r-]/.test(value))return null
  const paths=value.split('|')
  if(paths.length>1200||paths.some(p=>!/^M\s*[-.\d]/.test(p)||!/[LCQ]/.test(p)))return null
  let extent=100
  for(const found of value.matchAll(/-?(?:\d+(?:\.\d*)?|\.\d+)/g)){
    const dist=Math.abs(Number(found[0])-100)
    if(dist>400)return null
    extent=Math.max(extent,dist+2)
  }
  return {paths,extent}
}
export function outlineSvg({paths,extent},title){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox',[100-extent,100-extent,2*extent,2*extent].join(' '))
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label',title)
  svg.setAttribute('fill','currentColor')
  for(const d of paths){
    const path=document.createElementNS(ns,'path')
    path.setAttribute('d',d)
    svg.append(path)
  }
  return svg
}
export function outlineCanvas({paths,extent},size=1024){
  const c=document.createElement('canvas')
  c.width=c.height=size
  const ctx=c.getContext('2d')
  ctx.scale(size/(extent*2),size/(extent*2))
  ctx.translate(extent-100,extent-100)
  for(const d of paths)ctx.fill(new Path2D(d))
  return c
}
export async function fontCanvas(text,family,size=1024){
  const c=document.createElement('canvas')
  c.width=c.height=size
  const ctx=c.getContext('2d')
  const font=size+'px '+family
  await document.fonts.load(font,text)
  ctx.font=font
  const m=ctx.measureText(text)
  const {actualBoundingBoxLeft:l,actualBoundingBoxRight:r,actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=m
  const scale=Math.min(1,size*.95/Math.max(l+r,a+d))
  ctx.translate(size/2,size/2)
  ctx.scale(scale,scale)
  ctx.fillText(text,(l-r)/2,(a-d)/2)
  return c
}

const waiting=new Map(),queue=new Set(),recent=new Map()
const seed=typeof document==='undefined'?Promise.resolve({}):
  fetch(new URL('./data/zi-outlines.json',import.meta.url)).then(r=>r.json()).catch(()=>({}))
let cache
function openCache(){
  if(cache)return cache
  cache=new Promise((resolve,reject)=>{
    const req=indexedDB.open('han-glyph-cache',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('paths')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>resolve(null)
  }).catch(()=>null)
  return cache
}
async function cached(key){
  const db=await openCache()
  if(!db)return null
  return new Promise((resolve,reject)=>{
    const req=db.transaction('paths').objectStore('paths').get(key)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
async function persist(entries){
  if(!entries.length)return
  const db=await openCache()
  if(!db)return
  const store=db.transaction('paths','readwrite').objectStore('paths')
  const check=store.count()
  check.onsuccess=()=>{
    // Limit the disposable cache independently from the user's data.
    if(check.result>=6000)store.clear()
    for(const [key,path] of entries)store.put(path,key)
  }
}
function finish(key,result,ttl){
  const done=waiting.get(key)
  waiting.delete(key)
  if(recent.size>=1200)recent.delete(recent.keys().next().value)
  recent.set(key,{result,until:Date.now()+ttl})
  done.resolve(result)
}
let timer,inFlight=0
function schedule(){
  if(queue.size && !timer && inFlight<2)timer=setTimeout(requestBatch,45)
}
async function requestBatch(){
  timer=null
  const batch=[]
  for(const key of queue){
    queue.delete(key)
    batch.push(key)
    if(batch.length===64)break
  }
  inFlight++
  schedule()
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),9000)
  let font
  try{
    const r=await fetch('https://zi.tools/api/font/',{
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({dummy:batch.map((key,i)=>[String(i),key,{}])})
    })
    if(r.ok)font=(await r.json()).font
  }catch{/* The original tile or bundled typeface remains available. */}
  finally{
    clearTimeout(timeout)
    inFlight--
    schedule()
  }
  const keep=[]
  for(const key of batch){
    const path=font?.[key]
    const result=decodeOutline(path)
    if(result)keep.push([key,path])
    finish(key,result,result?Infinity:font?600000:15000)
  }
  persist(keep).catch(()=>{})
}
async function locate(key){
  const local=await seed
  if(Object.hasOwn(local,key))return finish(key,decodeOutline(local[key]),Infinity)
  const stored=decodeOutline(await cached(key).catch(()=>null))
  if(stored)return finish(key,stored,Infinity)
  queue.add(key)
  schedule()
}
export function outlineSource(row){
  return row.form||originalOutlines.has(outlineKey(row))?'GlyphWiki vector':'zi.tools vector'
}
const originalCache=new Map()
function originalArt(id){
  if(!originalCache.has(id)){
    if(originalCache.size>=512)originalCache.delete(originalCache.keys().next().value)
    const data=artwork(id).then(sourceOutline).catch(()=>{originalCache.delete(id);return null})
    originalCache.set(id,data)
  }
  return originalCache.get(id)
}
export function getOutline(row){
  if(row?.form&&row.art!=null)return originalArt(row.art)
  const key=outlineKey(row)
  if(!key)return Promise.resolve(null)
  if(originalOutlines.has(key))return Promise.resolve(decodeOutline(originalOutlines.get(key)))
  const hit=recent.get(key)
  if(hit?.until>Date.now())return Promise.resolve(hit.result)
  if(!waiting.has(key)){
    let resolve
    const promise=new Promise(done=>{resolve=done})
    waiting.set(key,{promise,resolve})
    locate(key)
  }
  return waiting.get(key).promise
}
export async function getTile(row){
  if(!row.zi)return null
  const [extra,main]=await Promise.all([
    loadExtraTiles().catch(()=>null),loadTiles().catch(()=>null)
  ])
  return extra?.get(row.raw)||main?.get(row.raw)
}
