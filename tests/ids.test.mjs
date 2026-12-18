import test from 'node:test'
import assert from 'node:assert/strict'
import {
  operators, parseIDS, serializeIDS, leaves, setDecomposer, resolveIDS, renderIDS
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

// A DOM stub verifies the SVG structure in the Node test suite without
// requiring a browser, fonts, or network access.
test('nested fallback glyphs preserve color, label and identity', t => {
  const prior = globalThis.document
  globalThis.document = {
    createElementNS(ns, tag) {
      assert.equal(ns, 'http://www.w3.org/2000/svg')
      return {
        tag, attrs: {}, children: [],
        setAttribute(k, v) { this.attrs[k] = String(v) },
        append(...items) { this.children.push(...items) },
      }
    }
  }
  t.after(() => {
    globalThis.document = prior
    setDecomposer()
  })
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
