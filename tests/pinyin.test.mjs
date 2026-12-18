import test from 'node:test'
import assert from 'node:assert/strict'
import {toneMarks, readingKey} from '../pinyin.js'

test('four tones, both neutral digits, original spacing and separators', () => {
  assert.equal(toneMarks(' ma1, ma2，ma3 / ma4; ma5、ma0 '), ' mā, má，mǎ / mà; ma、ma ')
  assert.equal(toneMarks('ZHONG1GUO2\nXi1’an1, hua1r'), 'ZHŌNGGUÓ\nXī’ān, huār')
  assert.equal(toneMarks('huar1, tun2wa3'), 'huār, túnwǎ')
})

test('tone placement follows the vowel final', () => {
  assert.equal(toneMarks('hao3 xiao3 zhuang1 jie2 jue2 you3'), 'hǎo xiǎo zhuāng jié jué yǒu')
  assert.equal(toneMarks('liu2 shui3 guo2 qiu1 gui4 gou3'), 'liú shuǐ guó qiū guì gǒu')
  assert.equal(toneMarks('m2 n3 ng4 hm2 hng1 ê2'), 'ḿ ň ǹg hḿ hn\u0304g ế')
})

test('umlaut spellings, capitalization and palatal initials', () => {
  assert.equal(toneMarks('lv4 lu:4 lü4 NV3 NU:3 NÜ3'), 'lǜ lǜ lǜ NǙ NǙ NǙ')
  assert.equal(toneMarks('nu:e4 lve4 nüe4 nue4'), 'nüè lüè nüè nüè')
  assert.equal(toneMarks('qv1 jv4 xu:an3 yu:e4'), 'qū jù xuǎn yuè')
  assert.equal(toneMarks('nv3hai2 lü5'), 'nǚhái lü')
})

test('preserves other text, existing marks and malformed numbers', () => {
  const other = '明 ming2, míng, mi\u0301ng, 2026, U+660E, file2, v1.2, ma6, ma12, ni3x, 3hao3, 한글'
  assert.equal(toneMarks(other), other.replace('ming2', 'míng'))
  assert.equal(toneMarks(''), '')
  assert.equal(toneMarks(null), '')
})

test('reading keys ignore tone and distinguish plain u from ü', () => {
  for (const text of ['lǜ', 'lÜ', 'lu:4', 'lv4', 'LU\u0308\u0300']) assert.equal(readingKey(text), 'lv')
  for (const text of ['ü', 'ǘ', 'u:2', 'v2']) assert.equal(readingKey(text), 'v')
  assert.equal(readingKey('lù'), 'lu')
  assert.equal(readingKey(' Nǚ，NV3; nu:3 / nü3、nü '), 'nv nv nv nv nv')
  assert.equal(readingKey('Hàn, han4, HAN'), 'han han han')
  assert.equal(readingKey('Jǘ qv1 xu:an yu:e4'), 'ju qu xuan yue')
  assert.equal(readingKey('nǐhǎo'), readingKey('ni3hao3'))
})
