import {loadForms,expandForms} from './data/forms.js'
import {loadData} from './data/load.js'
import {customRow,toRecord} from './catalog.js'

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
  const response=await fetch('./entries.json',{cache:'no-cache'})
  if(!response.ok)throw Error('Shared entries unavailable')
  const content=await response.text()
  if(content.startsWith('---'))return []
  return Object.values(JSON.parse(content)).filter(x=>x?.id).map(x=>customRow(x,true))
}
export async function loadIndex(){
  let offline=false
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
  const ids=new Set(published.map(x=>x.id))
  const local=entries.filter(x=>x.id).map(x=>{
    const row=customRow(x)
    if(ids.has(row.id))row.published=true
    row.owned=true
    return row
  })
  return {source:forms.source,rows:base.concat(expandForms(base,forms),published,local), writable:!!db, offline}
}
export function save(row){
  return write(store=>store.put(toRecord(row),row.id))
}
export function remove(row){
  return write(store=>store.delete(row.id))
}

