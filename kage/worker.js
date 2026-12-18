// SPDX-License-Identifier: GPL-3.0-only
// Standalone KAGE to polygon converter for Han Index.
// Receives a list of stroke descriptions in a common 200-unit square.
// Each component remains a separate group for coloring and export.
import {Kage} from './engine.js'

const engine=new Kage()
self.onmessage=({data:{id,parts}})=>{
  try{
    const polygons=engine.makeGlyphSeparated(parts)
    const groups=polygons.map(group=>group.array.map(polygon=>
      polygon.array.map(({x,y})=>[x,y])))
    self.postMessage({id,groups})
  }catch{
    self.postMessage({id,groups:null})
  }
}
