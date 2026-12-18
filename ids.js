import {prepareStrokes} from './stroke-layout.js'

// Each operator consumes one, two or three subsequent expressions in prefix order.
export const operators = [
  ['LR', '⿰', 'Left and right', 2],
  ['LL', '⿲', 'Three columns', 3],
  ['RD', '⿸', 'Surround from upper left', 2],
  ['RU', '⿺', 'Surround from lower left', 2],
  ['OD', '⿵', 'Surround from above', 2],
  ['OR', '⿷', 'Surround from left', 2],
  ['OC', '⿴', 'Full surround', 2],
  ['XX', '⿻', 'Overlay', 2],
  ['SU', '㇯', 'Subtract a component', 2],
  ['UD', '⿱', 'Top and bottom', 2],
  ['UU', '⿳', 'Three rows', 3],
  ['LD', '⿹', 'Surround from upper right', 2],
  ['LU', '⿽', 'Surround from lower right', 2],
  ['OU', '⿶', 'Surround from below', 2],
  ['OL', '⿼', 'Surround from right', 2],
  ['MI', '⿾', 'Mirror horizontally', 1],
  ['RO', '⿿', 'Rotate 180°', 1],
  ['RP', '🔄', 'Replace a component', 3],
].map(([code, symbol, name, arity]) => ({code, symbol, name, arity}))

const byCode = new Map(operators.map(op => [op.code, op]))
const bySymbol = new Map(operators.map(op => [op.symbol, op]))
const leaf = value => ({value, children: []})
let segmenter

function glyphs(input) {
  if (/[\p{M}\p{Emoji_Modifier}\u200d]/u.test(input) && Intl.Segmenter) {
    segmenter ??= new Intl.Segmenter('en', {granularity: 'grapheme'})
    return Array.from(segmenter.segment(input), part => part.segment)
  }
  return Array.from(input)
}

export function parseIDS(input) {
  if (typeof input !== 'string' || !input.trim()) throw new SyntaxError('Enter a character or a composition.')
  if (input.length > 2048) throw new SyntaxError('Use a shorter composition.')
  const chars = glyphs(input.trim())
  let pos = 0, count = 0
  function skipSpaces() {
    while (pos < chars.length && /^\s+$/u.test(chars[pos])) pos++
  }
  function parse(depth, parent, index) {
    skipSpaces()
    if (pos === chars.length) {
      throw new SyntaxError(`Add component ${index + 1} of ${parent.arity} for ${parent.code}.`)
    }
    if (depth > 32 || ++count > 255) throw new SyntaxError('Use a simpler composition.')
    let value = chars[pos++]
    if (value === '\\') {
      if (pos === chars.length) throw new SyntaxError('Add a literal character after the backslash.')
      value = chars[pos++]
    } else {
      const pair = value + (chars[pos] || '')
      const alias = /^[a-zA-Z]{2}$/.test(pair) && byCode.get(pair.toUpperCase())
      const op = alias || bySymbol.get(value.replace(/^🔄[\ufe0e\ufe0f]$/u, '🔄'))
      if (op) {
        if (alias) pos++
        const children = Array.from({length: op.arity}, (_, i) => parse(depth + 1, op, i))
        return {value: op.symbol, children}
      }
    }
    if (/^[\s\p{Cc}\p{Cf}\p{Cs}\p{M}]/u.test(value)) {
      throw new SyntaxError('Use a visible character for each component.')
    }
    return leaf(value)
  }
  const result = parse(0)
  skipSpaces()
  if (pos < chars.length) throw new SyntaxError('Extra characters. Put a layout before the components, like LR日月.')
  return result
}

export function serializeIDS(tree) {
  // Escape only ambiguous literal leaves, including across nested boundaries.
  const parts = []
  function write({value, children}) {
    if (children.length) {
      parts.push(value)
      children.forEach(write)
    } else {
      const last = parts.at(-1)
      if (/^[a-zA-Z]$/.test(last || '') && /^[a-zA-Z]$/.test(value) && byCode.has((last + value).toUpperCase())) {
        parts[parts.length - 1] = '\\' + last
      }
      const escape = value === '\\' || bySymbol.has(value) || /^🔄[\ufe0e\ufe0f]$/u.test(value)
      parts.push((escape ? '\\' : '') + value)
    }
  }
  write(tree)
  return parts.join('')
}

export function leaves(tree) {
  return tree.children.length ? tree.children.flatMap(leaves) : [tree.value]
}

let decompose = () => ''
let needsDrawing = () => false
export function setDecomposer(lookup, drawFromIDS) {
  decompose = lookup || (() => '')
  needsDrawing = drawFromIDS || (() => false)
}

// Keep a character intact unless it has the requested part. Guard against
// self-referential and mutually recursive decompositions in the dictionary.
function editPart(base, part, replacement) {
  const key = serializeIDS(part)
  const visited = new Set()
  let budget = 512
  function edit(node, depth) {
    if (depth > 24 || --budget < 0) return
    if (serializeIDS(node) === key) return replacement
    const {value, children} = node
    if (!children.length) {
      if (visited.has(value)) return
      visited.add(value)
      const ids = decompose(value)
      for (const expr of Array.isArray(ids) ? ids : [ids]) {
        if (!expr || expr === value) continue
        let expansion
        try { expansion = parseIDS(expr) } catch { continue }
        if (['㇯', '🔄'].includes(expansion.value)) continue
        const result = edit(expansion, depth + 1)
        if (result !== undefined) return result
      }
      return
    }
    if (value === '㇯' || value === '🔄') return
    // Favor an explicitly supplied component over a deeper embedded match.
    const exact = children.findIndex(child => serializeIDS(child) === key)
    for (let i = 0; i < children.length; i++) {
      if (exact >= 0 && i !== exact) continue
      const result = edit(children[i], depth + 1)
      if (result === undefined) continue
      if (result !== null) return {value, children: children.map((child, j) => i === j ? result : child)}
      const rest = children.filter((_, j) => j !== i)
      if (rest.length < 2) return rest[0] || null
      return {value: value === '⿲' ? '⿰' : '⿱', children: rest}
    }
  }
  return edit(base, 0)
}

export function resolveIDS(tree) {
  if (!tree.children.length) return tree
  const {value} = tree
  const children = tree.children.map(resolveIDS)
  if (value === '🔄' || value === '㇯') {
    const [base, part, replacement] = children
    const edited = editPart(base, part, replacement || null)
    if (edited === null) throw new RangeError('Subtracting this part would leave an empty glyph.')
    if (edited) return edited
    if (value === '🔄') throw new RangeError('No matching component found. Try spelling out the base with a layout.')
    // Stroke subtraction can still use a visual cutout if no structural
    // decomposition is available, e.g. ㇯馬灬.
  }
  return {value, children}
}

// Every component gets a 100 × 100 local coordinate system. Negative dimensions
// represent reflections, so a transformation also applies to nested layouts.
const square = [0, 0, 100, 100]
function fit([x, y, w, h], [a, b, c, d]) {
  return [x + a * w / 100, y + b * h / 100, c * w / 100, d * h / 100]
}

// Bounding boxes for the inner component, in the coordinate system of its
// enclosure. More specific openings use the contours of the included Jigmo face.
const surrounds = {
  '⿴': [18, 15, 64, 69], '⿵': [18, 14, 64, 74], '⿶': [19, 6, 63, 75],
  '⿷': [18, 17, 74, 66], '⿼': [9, 17, 74, 66],
  '⿸': [25, 22, 71, 75], '⿹': [6, 25, 70, 65],
  '⿺': [30, 2, 65, 77], '⿽': [5, 3, 65, 73],
}
const openings = {
  '⿴口': [24, 23, 52, 51], '⿴囗': [17, 13, 66, 72],
  '⿵門': [19, 51, 62, 37], '⿵门': [19, 22, 62, 65],
  '⿵冂': [18, 13, 64, 73], '⿵几': [33, 14, 32, 76],
  '⿸广': [23, 25, 72, 67], '⿸厂': [24, 18, 71, 78],
  '⿸尸': [28, 43, 68, 55], '⿸疒': [27, 19, 70, 78],
  '⿺辶': [29, 0, 66, 81], '⿺廴': [37, 2, 59, 74],
  '⿹勹': [22, 25, 55, 57], '⿹戈': [3, 39, 41, 39],
}

// Relative space in a row/column. A radical's position inside its em square
// depends on the font, so the visible ink is fitted separately below.
const columns = {
  冫: .36, 氵: .38, 亻: .42, 忄: .39, 扌: .46, 刂: .37, 彳: .52, 阝: .45, 讠: .4,
  纟: .45, 礻: .5, 衤: .54, 犭: .46, 钅: .55, 饣: .46, 丨: .13,
  '⺡': .38, '⺅': .42, '⺖': .39, '⺘': .46, '⻏': .45, '⻖': .45,
  口: .68, 日: .85, 月: 1,
}
const rows = {
  艹: .33, 亠: .29, 灬: .34, 宀: .42, 冖: .26, 爫: .45,
  丷: .35, 一: .18, '⺮': .4, '⺧': .5,
}

function split(children, horizontal) {
  const optical = horizontal ? columns : rows
  const weights = children.map((node,i) => {
    while (node.children.length === 1) node = node.children[0]
    // A left radical's narrow form isn't its usual proportion on the right.
    if(horizontal&&i===children.length-1&&'纟氵亻忄扌彳讠礻衤犭钅饣冫'.includes(node.value))return 1
    if(horizontal&&i===0&&(node.value==='广'||node.value==='厂'))return .82
    return optical[node.value] || 1
  })
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let cursor = 0
  return weights.map(weight => {
    const size = weight * 100 / total
    const box = horizontal ? [cursor, 0, size, 100] : [0, cursor, 100, size]
    cursor += size
    return box
  })
}

let han = 'HanFallback, system-ui, serif'
let serif = '"Times New Roman", Times, serif'
let glyphAlias = text => text
export function setGlyphStyle(hanFamily,latinFamily,alias) {
  han=hanFamily
  serif=latinFamily
  glyphAlias=alias
}
const isEastAsian = /^[\p{Ideographic}\p{Radical}\p{Co}\u2e80-\u31ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef\u{20000}-\u{33479}]/u
let measure

// Measure at 4× to reduce rounding on thin strokes, then convert to the same
// 100-unit em and alphabetic baseline used by SVG and canvas. Fit *before*
// mapping into the parent so even reflected, deeply nested leaves stay inside
// their allotted space. An unmodified Han outline retains its natural bearings.
function inkBox({value, font, axis, ideographic}) {
  if (!measure || measure.canvas.ownerDocument !== document) {
    measure = document.createElement('canvas').getContext('2d')
    measure.direction = 'ltr'
  }
  measure.font = '400px ' + font
  const m = measure.measureText(value)
  const left = -m.actualBoundingBoxLeft / 4
  const top = 88 - m.actualBoundingBoxAscent / 4
  const width = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 4
  const height = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 4
  if (!(width > 0 && height > 0)) return [4, 4, 92, 92]

  function center(start, extent, maxSize, maxScale) {
    const scale = Math.min(maxScale, maxSize / extent)
    return [50 - (start + extent / 2) * scale, 100 * scale]
  }
  function contain(start, extent) {
    const scale = Math.min(1, 94 / extent)
    return [Math.max(3 - start * scale, Math.min(0, 97 - (start + extent) * scale)), 100 * scale]
  }
  let x = contain(left, width), y = contain(top, height)
  if (!ideographic) {
    x = center(left, width, 92, 5)
    y = center(top, height, 90, 4)
  } else if (axis === columns && columns[value]) {
    x = center(left, width, 87, 4)
    if (value === '口' || value === '日') y = center(top, height, value === '口' ? 60 : 73, 1)
  } else if (axis === rows && rows[value]) {
    y = center(top, height, value === '一' ? 58 : 83, 5)
  }
  return [x[0], y[0], x[1], y[1]]
}

// Exact visual cuts for common stroke groups that are inseparable in many
// decompositions. Other unresolved subtractions overlay an erasing glyph.
const cuts = {
  '馬灬': [[0, 61, 74, 27], [0, 86, 58, 14]],
  '鳥灬': [[0, 63, 74, 25], [0, 86, 58, 14]],
  '鹿比': [[22, 50, 78, 50], [15, 84, 9, 16]],
}

function layout(tree, colors, fallback) {
  let index = 0, remaining = 2048
  const active = new Set()
  let inherited
  function draw({value, children}, box, axis) {
    if (--remaining < 0) throw new RangeError('Too many components to draw.')
    if (!children.length) {
      value=glyphAlias(value)
      const color = inherited ?? (colors.length ? colors[index++ % colors.length] : fallback)
      const fill = /^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(color) ? color : fallback
      // Some private-use entries have a description but no font outline.
      // Only expand them here, keeping their identity intact for search.
      if (needsDrawing(value) && active.size < 12 && !active.has(value)) {
        const ids = decompose(value)
        const sequence = Array.isArray(ids) ? ids.find(Boolean) : ids
        if (sequence && sequence !== value) {
          active.add(value)
          const prior = inherited
          inherited = fill
          const parts = draw(resolveIDS(parseIDS(sequence)), box)
          inherited = prior
          active.delete(value)
          return parts
        }
      }
      const ideographic = isEastAsian.test(value)
      return [{value, font: ideographic ? han : serif, fill, slot: box, axis, ideographic}]
    }
    const [a, b] = children
    if (value === '⿾') return draw(a, fit(box, [100, 0, -100, 100]), axis)
    if (value === '⿿') return draw(a, fit(box, [100, 100, -100, -100]), axis)
    if (value === '㇯') {
      const content = draw(a, box)
      const rects = cuts[a.value + b.value]
      const erase = rects ? rects.map(rect => ({rect: fit(box, rect)})) : draw(b, box)
      return [{content, erase}]
    }
    let slots, childAxis
    if (value === '⿰' || value === '⿲') childAxis = columns
    if (value === '⿱' || value === '⿳') childAxis = rows
    if (childAxis) slots = split(children, childAxis === columns)
    else if (value === '⿻') slots = [square, square]
    else slots = [square, openings[value + a.value] || surrounds[value]]
    const groups=children.map((child,i)=>draw(child,fit(box,slots[i]),childAxis))
    if(childAxis)groups.forEach((group,i)=>{
      if(group.length!==1||group[0].content||group[0].horizontal||group[0].vertical)return
      const item=group[0],horizontal=childAxis===columns
      item.horizontal=horizontal
      item.vertical=!horizontal
      item.side=i===0?(horizontal?1:3):i===groups.length-1?(horizontal?2:4):0
      if(horizontal&&groups.length===2&&groups[1-i].length===1)item.neighbor=groups[1-i][0]
    })
    return groups.flat()
  }
  return draw(resolveIDS(tree), square)
}

function glyphsIn(items) {
  return items.flatMap(item => item.content
    ? [...glyphsIn(item.content), ...glyphsIn(item.erase)]
    : item.rect ? [] : [item])
}

function pendingFonts(glyphs) {
  if (!document.fonts?.load) return []
  const families = new Map()
  for (const {font, value} of glyphs) families.set(font, (families.get(font) || '') + value)
  const waits = []
  for (const [family, chars] of families) {
    const spec = '100px ' + family
    if (!document.fonts.check?.(spec, chars)) waits.push(document.fonts.load(spec, chars))
  }
  return waits
}

function position(glyphs) {
  for (const item of glyphs) item.box = fit(item.slot, inkBox(item))
}

function element(name, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
  return el
}

let maskCount = 0
function drawSVG(parent, items, erasing = false) {
  for (const item of items) {
    if (item.content) {
      const id = 'ids-mask-' + ++maskCount
      const mask = element('mask', {id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 100, height: 100})
      mask.append(element('rect', {width: 100, height: 100, fill: 'white'}))
      drawSVG(mask, item.erase, true)
      const group = element('g', {mask: 'url(#' + id + ')'})
      drawSVG(group, item.content, erasing)
      parent.append(mask, group)
    } else if (item.rect) {
      const [x, y, w, h] = item.rect
      parent.append(element('rect', {
        x: Math.min(x, x + w), y: Math.min(y, y + h), width: Math.abs(w), height: Math.abs(h), fill: 'black',
      }))
    } else if(item.paths) {
      const group=element('g',{fill:erasing?'black':item.fill,'data-component':item.value})
      for(const d of item.paths)group.append(element('path',{d}))
      parent.append(group)
    } else {
      const [x, y, w, h] = item.box
      const text = element('text', {
        x: 0, y: 88, 'font-family': item.font, 'font-size': 100, 'font-weight': 400,
        fill: erasing ? 'black' : item.fill,
        transform: 'matrix(' + [w / 100, 0, 0, h / 100, x, y].join(' ') + ')',
      })
      text.textContent = item.value
      parent.append(text)
    }
  }
}

export function renderIDS(tree, {colors = []} = {}) {
  const svg = element('svg', {
    viewBox: '0 0 100 100', role: 'img', 'aria-label': serializeIDS(tree),
    'text-anchor': 'start', 'dominant-baseline': 'alphabetic',
    direction: 'ltr', 'text-rendering': 'geometricPrecision',
  })
  const items = layout(tree, colors, 'currentColor')
  const glyphs = glyphsIn(items)
  const waits = pendingFonts(glyphs)
  const strokes=tree.children.length?prepareStrokes(glyphs):null
  function refresh(){
    position(glyphs.filter(item=>!item.paths))
    svg.replaceChildren()
    drawSVG(svg, items)
    if(glyphs.length&&glyphs.every(g=>g.paths)){
      svg.setAttribute('data-source','KAGE')
      svg.dispatchEvent(new Event('strokesready',{bubbles:true}))
    }
  }
  if(strokes){
    // Avoid flashing an incorrect radical before its positional shape arrives.
    const fallback=setTimeout(refresh,220)
    strokes.then(()=>{clearTimeout(fallback);refresh()})
  }else refresh()
  if(waits.length)Promise.allSettled(waits).then(()=>{
    if(!strokes||svg.childElementCount)refresh()
  })
  return svg
}

function canvasOf(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas
}

// Draw the same layout directly onto canvas. Serializing the SVG into an
// image would lose access to this page's locally loaded fallback fonts.
function paint(canvas, items, erasing = false, layers = 1) {
  const ctx = canvas.getContext('2d')
  const unit = canvas.width / 100
  if (!erasing && items.length === 1 && items[0].content) {
    // A single subtraction can reuse the entire fresh layer.
    paint(canvas, items[0].content, false, layers)
    paint(canvas, items[0].erase, true, layers)
    return
  }
  for (const item of items) {
    ctx.save()
    if (erasing) ctx.globalCompositeOperation = 'destination-out'
    if (item.content) {
      if ((layers + 1) * canvas.width ** 2 > 32 * 1024 ** 2) {
        throw new RangeError('Use a smaller canvas for nested subtractions.')
      }
      const layer = canvasOf(canvas.width)
      paint(layer, item.content, false, layers + 1)
      paint(layer, item.erase, true, layers + 1)
      ctx.drawImage(layer, 0, 0)
      layer.width = layer.height = 0
    } else if (item.rect) {
      ctx.scale(unit, unit)
      ctx.fillRect(...item.rect)
    } else if(item.paths) {
      ctx.scale(unit,unit)
      ctx.fillStyle=erasing?'#000':item.fill
      for(const d of item.paths)ctx.fill(new Path2D(d))
    } else {
      const [x, y, w, h] = item.box
      ctx.scale(unit, unit)
      ctx.translate(x, y)
      ctx.scale(w / 100, h / 100)
      ctx.font = '100px ' + item.font
      ctx.direction = 'ltr'
      ctx.textRendering = 'geometricPrecision'
      ctx.fillStyle = erasing ? '#000' : item.fill
      ctx.fillText(item.value, 0, 88)
    }
    ctx.restore()
  }
}

export async function renderIDSCanvas(tree, {size = 1024, colors = []} = {}) {
  if (!Number.isInteger(size) || size < 1 || size > 4096) throw new RangeError('Choose a size from 1 to 4096 pixels.')
  const items = layout(tree, colors, '#111')
  const glyphs = glyphsIn(items)
  if(tree.children.length)await prepareStrokes(glyphs)
  const text=glyphs.filter(item=>!item.paths)
  await Promise.all(pendingFonts(text))
  position(text)
  const canvas = canvasOf(size)
  paint(canvas, items)
  return canvas
}
