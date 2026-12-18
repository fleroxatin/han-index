import {loadArchive,attachArchive} from './archive/load.js'
import {getResource} from './data/fetch.js'
import {loadForms,expandForms} from './data/forms.js?v=2'
import {loadData} from './data/load.js?v=2'
import {customRow,toRecord} from './catalog.js?v=7'

const version='unihan-18.0-pua-1.473-zi-1'
const storeName='ideographs'
let db
function openDatabase(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('han-index',1)
    req.onupgradeneeded=()=>req.result.createObjectStore(storeName)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
function write(change){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(storeName,'readwrite')
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error)
    change(tx.objectStore(storeName))
  })
}
function read(){
  return new Promise((resolve,reject)=>{
    const req=db.transaction(storeName).objectStore(storeName).getAll()
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
async function shared(){
  const response=await getResource('./entries.json',{cache:'no-cache'})
  if(!response.ok)throw Error('Shared entries unavailable')
  const content=await response.text()
  if(content.startsWith('---'))return []
  const published=[]
  for(const record of Object.values(JSON.parse(content))){
    if(!record?.id)continue
    try{published.push(customRow(record,true))}catch{console.warn('Skipped an invalid public entry.')}
  }
  return published
}
export async function loadIndex(){
  let offline=false
  const archive=loadArchive().catch(()=>null)
  const variants=getResource(new URL('./data/near-variants.json',import.meta.url)).then(r=>r.json())
  const common=shared().catch(()=>{offline=true;return []})
  let entries=[]
  try{db=await openDatabase();entries=await read()}catch{db=null}
  let {rows:base,forms}=entries.find(e=>e.version===version)||{}
  if(!base||!forms){
    ;[base,forms]=await Promise.all([loadData(),loadForms()])
    // Cache a single snapshot so initial import and updates are atomic.
    if(db)write(store=>store.put({version,rows:base,forms},'unicode')).catch(()=>{})
  }
  const published=await common
  const byId=new Map(published.map(x=>[x.id,x]))
  const local=entries.filter(x=>x.id).map(x=>{
    const row=byId.get(x.id)||customRow(x)
    row.owned=true
    return row
  })
  const tables=await archive
  const rows=base.concat(expandForms(base,forms))
  if(tables)attachArchive(rows,tables)
  return {aliases:await variants,annotations:entries.filter(x=>x.refKey),source:forms.source,archive:tables?.counts,
    rows:rows.concat(published,local),writable:!!db,offline}
}
export function saveInformation(refKey,personal,previous=[]){
  return write(store=>{
    for(const key of previous)store.delete('note:'+key)
    if(personal)store.put({refKey,personal},'note:'+refKey)
    else store.delete('note:'+refKey)
  })
}
export function save(row){
  return write(store=>store.put(toRecord(row),row.id))
}
export function remove(row){
  return write(store=>store.delete(row.id))
}

