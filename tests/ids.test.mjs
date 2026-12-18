import test from 'node:test'
import assert from 'node:assert/strict'
import {
  operators, parseIDS, serializeIDS, leaves, setDecomposer, resolveIDS, renderIDS, renderIDSCanvas
} from '../ids.js'

const canonical = s => serializeIDS(parseIDS(s))
const resolved = s => serializeIDS(resolveIDS(parseIDS(s)))

test('all 17 Unicode operators plus replacement accept their mnemonic and reject missing operands', () => {
  const symbols = '⿰⿲⿸⿺⿵⿷⿴⿻㇯⿱⿳⿹⿽⿶⿼⿾⿿🔄'
  assert.equal(operators.map(o => o.symbol).join(''), symbols)
  for (const {code, symbol, arity} of operators) {
    const components = '日月星'.slice(0, arity)
    assert.equal(canonical(code + components), symbol + components)
    assert.equal(canonical(symbol + components), symbol + components)
    assert.throws(() => parseIDS(code + components.slice(1)), SyntaxError)
  }
})

test('nested mixed notation, supplementary code points and combining marks', () => {
  const tree = parseIDS('  ud　日 ⿰ 𠀀 𳑹 ')
  assert.equal(serializeIDS(tree), '⿱日⿰𠀀𳑹')
  assert.deepEqual(leaves(tree), ['日', '𠀀', '𳑹'])
  assert.equal(canonical('RD广LRKO'), '⿸广⿰KO')
  assert.equal(canonical('LLπЖ☆'), '⿲πЖ☆')
  assert.equal(canonical('LR𠮟\u{E0101}a\u0308'), '⿰𠮟\u{E0101}a\u0308')
  assert.equal(canonical('🔄︎明月木'), '🔄明月木')
  assert.equal(canonical('LR〇〢'), '⿰〇〢')
})

test('literal operator symbols, letters and backslashes round-trip across branches', () => {
  for (const text of ['LR\\LR', 'LRL R', 'LR\\⿰木', 'LR\\\\水', 'LLL R D', 'UD⿰πL R', 'LR\\🔄️木']) {
    const tree = parseIDS(text)
    assert.deepEqual(parseIDS(serializeIDS(tree)), tree)
  }
  assert.deepEqual(leaves(parseIDS('LR\\LR')), ['L', 'R'])
})

test('rejects incomplete, excessive and invisible input', () => {
  for (const text of ['', ' ', '⿱', 'UD日日日', 'LR木', 'LR木\\', '月水', '\u0000', '\u202E', '\ud800',
    'MI'.repeat(33) + '木', '日'.repeat(2049)]) {
    assert.throws(() => parseIDS(text), SyntaxError)
  }
})

test('replacement and subtraction edit a single matching part and terminate on cycles', t => {
  const defs = {林:'⿰木木', 森:'⿱木林', 明:['⿰日月', '⿰目月'], 東:'⿻木日', 甲:'乙', 乙:'甲'}
  setDecomposer(c => defs[c])
  t.after(() => setDecomposer())
  assert.equal(resolved('RP明月木'), '⿰日木')
  assert.equal(resolved('RP明目火'), '⿰火月')
  assert.equal(resolved('RP森林水'), '⿱木水')
  assert.equal(resolved('RP林木日'), '⿰日木')
  assert.equal(resolved('SULL一二三二'), '⿰一三')
  assert.equal(resolved('SU東日'), '木')
  assert.equal(resolved('SU鳥灬'), '㇯鳥灬')
  assert.throws(() => resolved('RP甲水金'), RangeError)
  assert.throws(() => resolved('SU明明'), RangeError)
})

// Use controlled font metrics to simulate fonts with different side bearings
// without requiring installed fonts or network access.
function stubDOM(t, bounds = () => [4, 4, 96, 96]) {
  const prior = globalThis.document
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas')
      const canvas = {ownerDocument: document}
      const context = {
        canvas, save() {}, restore() {}, scale() {}, translate() {}, fillText() {},
        measureText(text) {
          const [x1, y1, x2, y2] = bounds(text)
          const scale = parseFloat(this.font) / 100
          return {actualBoundingBoxLeft: -x1 * scale, actualBoundingBoxRight: x2 * scale,
            actualBoundingBoxAscent: (88 - y1) * scale, actualBoundingBoxDescent: (y2 - 88) * scale}
        }
      }
      canvas.getContext = () => context
      return canvas
    },
    createElementNS(ns, tag) {
      assert.equal(ns, 'http://www.w3.org/2000/svg')
      return {
        tag, attrs: {}, children: [],
        setAttribute(k, v) { this.attrs[k] = String(v) },
        append(...items) { this.children.push(...items) },
        replaceChildren(...items) { this.children = items },
      }
    }
  }
  t.after(() => {
    globalThis.document = prior
    setDecomposer()
  })
}

test('nested fallback glyphs preserve color, label and identity', t => {
  stubDOM(t)
  const pua = '\uE87B'
  setDecomposer(c => c === pua ? '⿰革豦' : '', c => c === pua)
  const tree = parseIDS('⿸广' + pua)
  const svg = renderIDS(tree, {colors:['#123456', '#045']})
  assert.equal(svg.attrs.viewBox, '0 0 100 100')
  assert.equal(svg.attrs['aria-label'], '⿸广' + pua)
  assert.deepEqual(svg.children.map(el => el.textContent), ['广', '革', '豦'])
  assert.deepEqual(svg.children.map(el => el.attrs.fill), ['#123456', '#045', '#045'])
  assert.ok(svg.children.every(el => !el.attrs.transform.includes('NaN')))
  assert.equal(renderIDS(parseIDS('日'), {colors:['url(#bad)']}).children[0].attrs.fill, 'currentColor')
  setDecomposer(c => c === '甲' ? '乙' : '甲', () => true)
  assert.equal(renderIDS(parseIDS('甲')).children[0].textContent, '甲')
})

function inkEdges(node, bounds) {
  const [sx, , , sy, x, y] = node.attrs.transform.slice(7, -1).split(' ').map(Number)
  const [l, t, r, b] = bounds(node.textContent)
  return [Math.min(x + l * sx, x + r * sx), Math.min(y + t * sy, y + b * sy),
    Math.max(x + l * sx, x + r * sx), Math.max(y + t * sy, y + b * sy)]
}

test('actual radical and letter ink fits every nested and reflected slot', t => {
  const shapes = {冫: [4, 8, 44, 94], 氵: [3, 6, 49, 96], 灬: [4, 66, 96, 97], 亻: [3, 4, 47, 96],
    艹: [3, 4, 97, 42], 口: [-9, -2, 104, 102], Ж: [-10, -33, 122, 111]}
  const bounds = ch => shapes[ch]
  stubDOM(t, bounds)
  for (const expr of ['LR冫Ж', 'LR氵口', 'UD艹口', 'UD口灬', 'LRMI亻Ж', 'ROUDLR氵口灬', 'LLЖЖЖ']) {
    const svg = renderIDS(parseIDS(expr))
    for (const child of svg.children) {
      const [l, top, r, bottom] = inkEdges(child, bounds)
      assert.ok(l > 0 && top > 0 && r < 100 && bottom < 100, expr + child.textContent)
    }
  }
  const [ice, letter] = renderIDS(parseIDS('LR冫Ж')).children
  const gap=inkEdges(letter,bounds)[0]-inkEdges(ice,bounds)[2]
  assert.ok(gap>0&&gap<7,'Two-dot ice needs a narrow left slot.')
  const [left, right] = renderIDS(parseIDS('LR氵口')).children
  const edge = 100 * .38 / (.38 + .68)
  assert.ok(inkEdges(left, bounds)[2] < edge)
  assert.ok(inkEdges(right, bounds)[0] > edge)
})

test('SVG refits and PNG waits when a web font changes the ink position', async t => {
  let ready = false
  const bounds = () => ready ? [3, 6, 49, 96] : [30, 6, 70, 95]
  stubDOM(t, bounds)
  const pending = Promise.withResolvers()
  document.fonts = {check: () => ready, load: () => pending.promise}
  const tree = parseIDS('LR氵氵')
  const svg = renderIDS(tree)
  const initial = svg.children[0].attrs.transform
  let exported = false
  const png = renderIDSCanvas(tree).then(canvas => { exported = true; return canvas })
  await Promise.resolve()
  assert.equal(exported, false)
  ready = true
  pending.resolve()
  assert.equal((await png).width, 1024)
  assert.notEqual(svg.children[0].attrs.transform, initial)
  assert.ok(inkEdges(svg.children[0], bounds)[0] > 0)
  assert.ok(inkEdges(svg.children[1], bounds)[2] < 100)
})
