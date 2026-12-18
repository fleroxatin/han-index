// Stroke coordinates use GlyphWiki's 200-unit square. Place the skeletons
// before generating outlines, so squeezing a component doesn't squeeze its pen.
const sheets=new Map()
const drawings=new Map()
let worker,serial=0
const jobs=new Map()

async function loadSheet(id){
  const r=await fetch(new URL('./strokes/'+id+'.bin',import.meta.url))
  if(!r.ok)throw Error('No stroke sheet')
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
async function readForms(value){
  const id=(value.codePointAt(0)>>9).toString(16)
  if(!sheets.has(id)){
    if(sheets.size>=32)sheets.delete(sheets.keys().next().value)
    sheets.set(id,loadSheet(id).catch(()=>{sheets.delete(id);return {}}))
  }
  return (await sheets.get(id))[value]
}
function resetWorker(){
  worker?.terminate()
  worker=null
  for(const finish of jobs.values())finish(null)
  jobs.clear()
}
function renderParts(parts){
  if(!worker){
    worker=new Worker(new URL('./kage/worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      jobs.get(data.id)?.(data.groups)
      jobs.delete(data.id)
    }
    worker.onerror=resetWorker
  }
  return new Promise(resolve=>{
    const id=++serial
    const timer=setTimeout(resetWorker,10000)
    jobs.set(id,groups=>{clearTimeout(timer);resolve(groups)})
    worker.postMessage({id,parts})
  })
}

// 01/02 select left/right forms, 03/04 select top/bottom forms. Retain the
// full-height roof of 广 and 厂 when they can extend into their neighbor.
const canopy=value=>value==='广'||value==='厂'
export function skeleton(item,forms){
  if(!forms)return null
  const {side,value}=item
  const useRoof=side===1&&canopy(value)&&!!item.neighbor
  const data=(!useRoof&&side&&forms[side])||forms[0]
  if(!data)return null
  const lines=[]
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(const stroke of data.split('$')){
    const a=stroke.split(':').map(Number)
    const type=a[0]%100
    if(type===99||type===0||!a.every(Number.isFinite))return null
    const n=type===1?2:type===6||type===7||type===12?4:3
    if(a.length<3+2*n)return null
    a.length=3+2*n
    for(let i=3;i<a.length;i+=2){
      l=Math.min(l,a[i]);r=Math.max(r,a[i])
      t=Math.min(t,a[i+1]);b=Math.max(b,a[i+1])
    }
    lines.push(a)
  }
  return {lines,l,t,r,b}
}

function mapAxis(start,end,low,high){
  if(end-start<6)return x=>x-(start+end)/2+(low+high)/2
  return x=>low+(x-start)*(high-low)/(end-start)
}
function geometry(item,source){
  const [x,y,w,h]=item.slot.map(n=>n*2)
  const left=Math.min(x,x+w),right=Math.max(x,x+w)
  const top=Math.min(y,y+h),bottom=Math.max(y,y+h)
  const width=right-left,height=bottom-top
  const {l,r,t,b}=source
  let xMap=n=>left+width*n/200, yMap=n=>top+height*n/200
  const padX=Math.min(width*.13,10),padY=Math.min(height*.15,10)
  if(item.horizontal){
    const first=item.side===1,last=item.side===2
    const start=left+(first?Math.min(14,width*.16):padX)
    const end=right-(last?Math.min(14,width*.16):padX)
    xMap=mapAxis(l,r,start,end)
    if(last&&item.neighbor&&canopy(item.neighbor.value))xMap=mapAxis(l,r,left,right-Math.min(width*.15,13))
  }else if(item.vertical){
    yMap=mapAxis(t,b,top+padY,bottom-padY)
  }
  return {left,top,width,height,xMap,yMap}
}

// Estimate the silhouette where a horizontal roof could meet the adjacent
// component. Curves are sampled along the stroke, not the control polygon.
function clearance(other,roofY){
  const {xMap,yMap}=other.box
  let edge=Infinity
  for(const a of other.source.lines){
    const type=a[0]%100
    const points=[]
    for(let i=3;i<a.length;i+=2)points.push([xMap(a[i]),yMap(a[i+1])])
    const segments=type===7?[points.slice(0,2),points.slice(1)]:
      type===3||type===4?[points.slice(0,2),points.slice(1)]:[points]
    for(const coords of segments){
      for(let i=0;i<=24;i++){
        const p=coords.map(point=>point.slice()),t=i/24
        for(let k=p.length-1;k>0;k--)for(let j=0;j<k;j++){
          p[j][0]+=(p[j+1][0]-p[j][0])*t
          p[j][1]+=(p[j+1][1]-p[j][1])*t
        }
        if(p[0][1]<=roofY+4)edge=Math.min(edge,p[0][0])
      }
    }
  }
  return edge
}
export function positionStrokes(items,forms){
  const parts=new Map()
  for(let i=0;i<items.length;i++){
    const item=items[i],source=skeleton(item,forms[i])
    if(source)parts.set(item,{source,box:geometry(item,source)})
  }
  const output=[]
  for(const [item,{source,box}] of parts){
    const neighbor=parts.get(item.neighbor)
    if(item.side===1&&canopy(item.value)&&neighbor&&item.slot[2]>0&&item.slot[3]>0){
      const roof=source.lines.find(a=>a[0]===1&&a[4]===a[6])
      if(roof){
        let available=clearance(neighbor,box.yMap(roof[4]))-9
        const boundary=box.left+box.width
        if(available<boundary+5){
          // A full vertical at the left of the right component needs a
          // regular gap, with room for both its serif and the roof tip.
          const {l,r}=neighbor.source,n=neighbor.box
          n.xMap=mapAxis(l,r,n.left+Math.min(9,n.width*.14),n.xMap(r))
          available=boundary-9
        }
        const limit=boundary+Math.min(28,box.width*.32)
        const end=Math.max(box.xMap(source.r),Math.min(available,limit))
        box.xMap=mapAxis(source.l,source.r,box.xMap(source.l),end)
      }
    }
    const roundX=item.side===1?Math.ceil:item.side===2?Math.floor:Math.round
    const data=source.lines.map(a=>{
      const mapped=a.slice(0,3)
      for(let i=3;i<a.length;i+=2){
        mapped.push(roundX(box.xMap(a[i])),Math.round(box.yMap(a[i+1])))
      }
      return mapped.join(':')
    }).join('$')
    output.push({item,data})
  }
  return output
}

// Apply reflection to the finished curves. Normalize the complete drawing
// uniformly only when a serif would otherwise touch the edge of the square.
export function pathsFor(groups,entries){
  if(!groups||groups.length!==entries.length)return null
  let extent=97
  for(const [i,group] of groups.entries()){
    const [x,y,w,h]=entries[i].item.slot
    for(const polygon of group)for(const point of polygon){
      if(w<0)point[0]=(2*x+w)*2-point[0]
      if(h<0)point[1]=(2*y+h)*2-point[1]
      extent=Math.max(extent,Math.abs(point[0]-100),Math.abs(point[1]-100))
    }
  }
  if(!Number.isFinite(extent)||extent>150)return null
  const coord=n=>Math.round((50+(n-100)*48.5/extent)*1000)/1000
  return groups.map(group=>group.filter(p=>p.length>=3).map(p=>
    'M'+p.map(([x,y])=>coord(x)+' '+coord(y)).join('L')+'Z'))
}

function supported(item){
  return item.ideographic&&/^[\p{Script=Han}\u31c0-\u31e3]$/u.test(item.value)&&
    Math.abs(item.slot[2])>8&&Math.abs(item.slot[3])>8
}
async function draw(glyphs){
  const forms=await Promise.all(glyphs.map(g=>readForms(g.value)))
  const entries=positionStrokes(glyphs,forms)
  if(!entries.length||entries.reduce((n,e)=>n+e.data.length,0)>30000)return
  const key=entries.map(({data,item})=>[data,...item.slot].join(':')).join('|')
  if(!drawings.has(key)){
    if(drawings.size>=96)drawings.delete(drawings.keys().next().value)
    drawings.set(key,renderParts(entries.map(e=>e.data)).then(groups=>pathsFor(groups,entries)))
  }
  const paths=await drawings.get(key)
  if(!paths){drawings.delete(key);return}
  paths.forEach((path,i)=>{if(path.length)entries[i].item.paths=path})
}
export function prepareStrokes(glyphs){
  if(typeof Worker==='undefined'||typeof DecompressionStream==='undefined')return
  const supportedGlyphs=glyphs.filter(supported)
  if(!supportedGlyphs.length||supportedGlyphs.length>36)return
  return draw(supportedGlyphs).catch(()=>{})
}
// A source drawing is already laid out in KAGE coordinates. Render its
// original strokes together without applying the composition heuristics.
export async function sourceOutline(data){
  if(!data)return null
  const [polygons]=await renderParts([data])||[]
  if(!polygons?.length)return null
  let extent=100
  const paths=[]
  for(const polygon of polygons){
    if(polygon.length<3)continue
    for(const [x,y] of polygon)extent=Math.max(extent,Math.abs(x-100)+2,Math.abs(y-100)+2)
    paths.push('M'+polygon.map(([x,y])=>x+' '+y).join('L')+'Z')
  }
  if(!paths.length||!Number.isFinite(extent))return null
  return {paths,extent}
}
