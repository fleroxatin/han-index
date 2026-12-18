// CC-CEDICT contributors via MDBG, CC BY-SA 4.0. See LICENSE-CC-CEDICT.txt.
import {getResource} from './fetch.js'
let pending

export async function loadDictionary() {
  if (!pending) {
    pending = readDictionary().catch(error => {
      pending = undefined
      throw error
    })
  }
  return pending
}

async function readDictionary() {
  const response = await getResource(new URL('./dictionary-en.bin', import.meta.url))
  if (!response.ok) throw new Error(`Could not load the English dictionary (HTTP ${response.status}).`)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const text = await new Response(stream).text()
  const index = new Map()
  for (const line of text.split('\n')) {
    const [traditional, simplified, pinyin, ...meanings] = line.split('\t')
    const entry = { traditional, simplified, pinyin, meanings }
    for (const char of new Set([traditional, simplified])) {
      if (!index.has(char)) index.set(char, [])
      index.get(char).push(entry)
    }
  }
  // Keep distinct readings, moving proper names behind ordinary uses.
  const rank = entry => !entry.pinyin ? 2 : /^\p{Lu}/u.test(entry.pinyin) ? 1 : 0
  for (const entries of index.values()) entries.sort((a, b) => rank(a) - rank(b))
  return index
}
