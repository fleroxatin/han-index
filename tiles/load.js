// The manifest is ordered by sheet and row. Images are fetched only when used.
import {getResource} from '../data/fetch.js'
let pending
export async function loadTiles() {
  if (pending) return pending
  pending = readTiles().catch(error => {
    pending = undefined
    throw error
  })
  return pending
}

async function readTiles() {
  const response = await getResource(new URL('./index.bin', import.meta.url))
  if (!response.ok) throw new Error(`Could not load glyph tiles (HTTP ${response.status}).`)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const manifest = (await new Response(stream).text()).split('\n')
  const map = new Map()
  let url
  for (let i = 0; i < manifest.length; i++) {
    if (!(i % 256)) url = new URL(`./${Math.floor(i / 256)}.png`, import.meta.url).href
    const x = (i % 16) * 64
    const y = Math.floor((i % 256) / 16) * 64
    for (const raw of manifest[i].split('\t')) map.set(raw, [url, x, y])
  }
  return map
}
