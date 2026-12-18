import {getResource} from './fetch.js'
// Rows are in Unicode scalar order, with an @HEX marker before each new range.
async function fetchTable(name) {
  const response = await getResource(new URL(`./${name}.bin`, import.meta.url))
  if (!response.ok) throw new Error(`Could not load ${name} (HTTP ${response.status}).`)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  return (await new Response(stream).text()).split('\n')
}

function scan(lines, visit) {
  let code = 0
  for (const line of lines) {
    if (line.startsWith('@')) {
      code = parseInt(line.slice(1), 16)
    } else {
      visit(String.fromCodePoint(code++), line)
    }
  }
}

export async function loadData() {
  const [basic, supplementary, dictionary] = await Promise.all(
    ['basic', 'supplementary', 'dictionary'].map(fetchTable)
  )
  const rows = []
  function add(char, line) {
    const [strokes, radical, ids = '', ...alternatives] = line.split('\t')
    rows.push({ char, strokes: +strokes, radical: +radical, ids, alternatives, reading: '', definition: '' })
  }
  scan(basic, add)
  scan(supplementary, add)
  let i = 0
  scan(dictionary, (char, line) => {
    const row = rows[i++]
    if (row?.char !== char) throw new Error('Character data does not match the dictionary.')
    if (!line) return
    const separator = line.indexOf('\t')
    row.reading = separator < 0 ? line : line.slice(0, separator)
    if (separator >= 0) row.definition = line.slice(separator + 1)
  })
  if (i !== 102999 || rows.length !== 107735) throw new Error('Incomplete character data.')
  // The v1.472 web font lacks six characters listed in the v1.473 IDS table.
  for (const row of rows.slice(i)) {
    if ('\uE87B\uE87C\uE87D\uE87F\uF55A\uF55B'.includes(row.char)) row.drawFromIDS = true
  }
  return rows
}

let readings
export async function loadReadings() {
  if (readings) return readings
  readings = fetchTable('readings').then(lines => {
    const result = new Map()
    scan(lines, (char, line) => {
      if (!line) return
      const [japanese, cantonese = '', korean = ''] = line.split('\t')
      result.set(char, { japanese, cantonese, korean })
    })
    return result
  }).catch(error => {
    readings = undefined
    throw error
  })
  return readings
}

const variantLabels = [
  'Simplified', 'Traditional', 'Modern Japanese', 'Old Japanese', 'Same meaning',
  'Related meaning', 'Z-variant', 'Look-alike', 'Unified form', 'Compatibility'
]

let variants
export async function loadVariants() {
  if (variants) return variants
  variants = fetchTable('variants').then(lines => {
    const result = new Map()
    scan(lines, (char, line) => {
      if (!line) return
      const groups = []
      line.split('\t').forEach((value, i) => {
        if (value) groups.push({ label: variantLabels[i], chars: Array.from(value) })
      })
      result.set(char, groups)
    })
    return result
  }).catch(error => {
    variants = undefined
    throw error
  })
  return variants
}
