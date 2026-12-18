import {parseIDS, serializeIDS} from './ids.js'

// Drawing adapter for the Bai extended notation. Keep the original sequence as
// the record's identity: several distinct variants can have the same outline.
// Grammar and stroke names: https://nightfurysl2001.github.io/bai-ids/
const strokes = new Map(Object.entries({
  H: '一', S: '丨', P: '丿', N: '乀', D: '丶', T: '㇀', J: '㇝', Z: '一',
  Hg: '乛', Sg: '亅', Pg: '㇢', Ng: '㇂', Wg: '㇁',
  HN: '乁', HNg: '⺄', PH: '𠃋', PD: '𡿨', HP: '㇇', ST: '𠄌',
  SH: '𠃊', HS: '𠃍', SHw: '㇄', SHwg: '乚', HSg: '𠃌', SZ: '㇘',
  SHS: '𠃑', SHP: '㇥', SHSg: '㇉', HST: '㇊', HSH: '㇅', HSHw: '㇍',
  HSHwg: '㇈', HSHS: '㇎', HSHSg: '𠄎', HSHP: '㇋', HPWg: '㇌', HPHwg: '乙',
  Qa: '◝', Qb: '◞', Qc: '◟', Qd: '◜',
}))

// Prefer an intact outline when the endpoints make a familiar shape. Keeping
// the component square matters most when a second part is drawn inside it.
const outlines = new Map(Object.entries({
  '-丨𠃍-一z': '口', '-𠃊𠃍z': '口', '◟◜◝◞z': '〇',
  '-一𠃊': '匚', '-一丿': '厂', '-丨𠃌': '冂', '-丨𠃍': '冂',
  '丨-𠃊': '凵', '丨b一-丨': '凵', '一-𠃍': 'コ', '𠃍-一乚': '己',
  '𠃍-一㇉': '弓', '一-𠃍乚': '巳', '一-𠃍丿': '尸',
  '-乛丿': '厂', '-一丨b𠃌': '丂', '一-𠃍丨b𠃌': '⿱口𠃌',
  '一-𠃍丨b一': '口', '丿𠃊': '⿱丿𠃊', '丿丨b一-𠃍': '𦥑',
  '-丨㇅-丨𠃌': '凹', '丿㇉': '⿱丿㇉', '丨-一丨': '⿾𠃑',
  '𠃑-一丨': '⿿㇎', '丨-一𠃑': '⿾⿿㇎', '𠃑-一乚': '己',
  '丶-𠃋x0': '⿻丶𠃋', '-乀x1㇇': '又',
}))

function chain(body) {
  const outline = strokes.get(body) || outlines.get(body)
  if (outline) return outline
  // "-" reverses the pen direction, b forces a break, xN marks an
  // intersection and z closes the path. The standard renderer can approximate
  // unrecognized chains by overlaying their strokes in sequence.
  const part = /-?([HSPN]g?|[DTJZ]|Wg|Q[abcd]|[\p{Ideographic}\p{Radical}\u31c0-\u31e5◜◝◞◟])(?:b|x\d+)?/uy
  const source = body.replace(/z$/, '')
  const pieces = []
  while (part.lastIndex < source.length) {
    const m = part.exec(source)
    if (!m || pieces.length >= 32) throw new SyntaxError('Unknown stroke sequence.')
    pieces.push(strokes.get(m[1]) || m[1])
  }
  if (!pieces.length) throw new SyntaxError('Empty stroke sequence.')
  return pieces.reduceRight((right, left) => '⿻' + left + right)
}

function simplify(source) {
  return source
    // Known enclosing components have no standalone code point. Cut them
    // from a full glyph before simplifying individual strokes.
    .replaceAll('⿸广⿻[:-1]〢コ', '㇯鹿比')
    .replaceAll('⿷#(-一丨b𠃌)𰀁', '㇯馬灬')
    .replaceAll('⿱丿⿷⿴#(一-𠃍丨b𠃌)一一', '㇯鳥灬')
    .replace(/([⿰-⿽㇯])\[[-.a-z0-9_,:|]+\]/gu, '$1')
    .replace(/#\(([^()]*)\)/gu, (_, body) => chain(body))
}

export function normalizeZi(input) {
  const missing = {ids: '', base: '', approximate: false}
  if (typeof input !== 'string' || !input.trim() || input.length > 2048) return missing
  const raw = input.trim()
  const tag = raw.match(/^\{(?:\?\d*)?([\p{Ideographic}\p{Radical}\u31c0-\u31e5\u{20000}-\u{33479}])[BGHJKMPSTUVQ]?\}/u)
  const base = tag?.[1] || ''
  const rest = tag ? raw.slice(tag[0].length) || base : raw
  const source = rest.replace(/(?<!#)\([a-zA-Z0-9.,]+\)$/u, '')
  try {
    // Bai level 0 can attach variant IDs such as "." or "H" to a component.
    // Preserve the controls inside stroke chains. If removing a suffix would
    // leave an incomplete layout, try the original letters as literal parts.
    const stripped = /^[⿰-⿿㇯]/u.test(source)
      ? source.replace(/#\([^)]*\)|([\p{Ideographic}\p{Radical}\u31c0-\u31e5\u{20000}-\u{33479}コスリユ])(?:[.a-z0-9]+|[BGHJKMPSTUVQ])/gu, (s, char) => char || s)
      : source
    let drawing = simplify(stripped)
    let tree
    try { tree = parseIDS(drawing) } catch (error) {
      if (stripped === source) throw error
      drawing = simplify(source)
      tree = parseIDS(drawing)
    }
    const ids = serializeIDS(tree)
    const approximate = drawing !== raw
    return {ids, base: base || (!tree.children.length && drawing === source ? tree.value : ''), approximate}
  } catch {
    return {...missing, base}
  }
}
