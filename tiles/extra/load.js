// Match the original source expression. Each URL refers to a 16 × 16
// sheet of 64px cells. Images load only when the caller displays them.
let pending
export async function loadExtraTiles() {
  if (pending) return pending
  pending = readTiles().catch(error => {
    pending = undefined
    throw error
  })
  return pending
}

async function readTiles() {
  const response = await fetch(new URL('./index.bin', import.meta.url))
  if (!response.ok) throw new Error(`Could not load source glyphs (HTTP ${response.status}).`)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const manifest = (await new Response(stream).text()).split('\n')
  const map = new Map()
  let url
  for (let i = 0; i < manifest.length; i++) {
    if (!(i % 256)) url = new URL(`./${Math.floor(i / 256)}.png`, import.meta.url).href
    map.set(manifest[i], [url, (i % 16) * 64, Math.floor((i % 256) / 16) * 64])
  }
  return map
}
