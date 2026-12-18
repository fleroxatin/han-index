// Only convert complete Mandarin syllables. This keeps numbers and text such
// as "file2", "U+4E00" or "ma12" intact in a free-form reading field.
const syllables = new Set((
  'a ai an ang ao e ê ei en eng er o ou m n ng hm hng ' +
  'ba bai ban bang bao bei ben beng bi bian biang biao bie bin bing bo bong bu ' +
  'pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu ' +
  'ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu ' +
  'fa fan fang fei fen feng fiao fo fou fu ' +
  'da dai dan dang dao de dei den deng di dia dian diao die din ding diu dong dou du duan dui dun duo ' +
  'ta tai tan tang tao te tei teng ti tian tiao tie ting tong tou tu tuan tui tun tuo ' +
  'na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nun nuo nü nüe ' +
  'la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lü lüe ' +
  'ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ' +
  'ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo ' +
  'ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ' +
  'ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ' +
  'qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ' +
  'xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ' +
  'zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo ' +
  'cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ' +
  'sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo ' +
  'ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo ' +
  'za zai zan zang zao ze zei zen zeng zi zong zou zu zuan zui zun zuo ' +
  'ca cai can cang cao ce cei cen ceng ci cong cou cu cuan cui cun cuo ' +
  'sa sai san sang sao se sen seng si song sou su suan sui sun suo ' +
  'ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun ' +
  'wa wai wan wang wei wen weng wo wong wu'
).split(' '))

const accents = ['', '\u0304', '\u0301', '\u030c', '\u0300', '']

function mark(raw, tone) {
  const text = raw.normalize('NFC')
    .replace(/u:|v/gi, s => s === s.toLowerCase() ? 'ü' : 'Ü')
    .replace(/^([jqxy])ü/i, (s, first) => first + (s.endsWith('Ü') ? 'U' : 'u'))
    .replace(/^([ln])u(?=er?$)/i, (s, first) => first + (s.endsWith('U') ? 'Ü' : 'ü'))
  const lower = text.toLowerCase()
  if (!syllables.has(lower) && !(lower.endsWith('r') && syllables.has(lower.slice(0, -1)))) return
  if (!accents[tone]) return text

  // A, E and the O in OU take priority. Otherwise use the last vowel,
  // including the U of IU and the I of UI. Syllabic nasals carry tone too.
  let i = lower.search(/[aeê]/)
  if (i < 0) i = lower.indexOf('ou')
  if (i < 0) i = Math.max(...['i', 'o', 'u', 'ü'].map(v => lower.lastIndexOf(v)))
  if (i < 0) i = lower.search(/[mn]/)
  return (text.slice(0, i + 1) + accents[tone] + text.slice(i + 1)).normalize('NFC')
}

export function toneMarks(input) {
  const text = String(input ?? '')
  if (!/[0-5]/.test(text)) return text
  return text.replace(/(?:[uU]:|[\p{Script=Latin}\p{M}0-9])+/gu, run => {
    if (!/[0-5]r?$/i.test(run)) return run
    // Erhua is commonly entered as either huar1 or hua1r.
    const parts = run.replace(/([0-5])(r)$/i, '$2$1').split(/([0-5])/)
    let output = ''
    for (let i = 0; i < parts.length - 1; i += 2) {
      const syllable = mark(parts[i], parts[i + 1])
      if (!syllable) return run
      output += syllable
    }
    return output
  })
}

export function readingKey(input) {
  return toneMarks(input).toLowerCase().normalize('NFD')
    .replace(/[\u0300\u0301\u0304\u030c]/g, '')
    .replace(/u[\u0308:]/g, 'v')
    .replace(/\bv[0-5]\b/g, 'v')
    .replace(/([jqxy])v/g, '$1u')
    .replace(/\b([ln])ue\b/g, '$1ve')
    .replace(/[\s,;，；、/|]+/g, ' ').trim().normalize('NFC')
}
