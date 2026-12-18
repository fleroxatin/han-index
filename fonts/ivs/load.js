// These supplementary private-use values exist only for drawing. Search,
// clipboard, links and database entries always use the original IVS string.
import {getResource} from '../../data/fetch.js'
const aliases = new Map()
let pending

async function readRegistry() {
  const response = await getResource(new URL('./ivs.bin', import.meta.url))
  if (!response.ok) throw new Error(`Could not load the variation registry (HTTP ${response.status}).`)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const lines = (await new Response(stream).text()).split('\n')
  if (lines.length !== 29642) throw new Error('Incomplete variation sequence registry.')
  const rows = lines.map((line, i) => {
    const [char, sources] = line.split('\t')
    return { char, sources, glyph: String.fromCodePoint(0xf0000 + i) }
  })
  for (const row of rows) aliases.set(row.char, row.glyph)
  return rows
}

export function loadIVS() {
  pending ??= readRegistry().catch(error => {
    pending = undefined
    throw error
  })
  return pending
}

export function glyphForIVS(text) {
  return aliases.get(text) ?? text
}
