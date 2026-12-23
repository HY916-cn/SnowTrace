// 把文字变成手写的笔画。汉字用规范笔顺数据，字母数字用单线手写字形；其余字符栅格化 → 细化为骨架 → 追踪成折线。
import { simplify } from './codec.js'
import { strokeOrder } from './strokes.js'
import { handGlyph, handStroke, wobble } from './hand.js'
import { HAND, loadHand } from './fonts.js'

// Zhang–Suen 细化
export function thin(g, S) {
  g = g.slice()
  for (let changed = true; changed;) {
    changed = false
    for (let pass = 0; pass < 2; pass++) {
      const del = []
      for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
        const i = y * S + x
        if (!g[i]) continue
        const p = [g[i - S], g[i - S + 1], g[i + 1], g[i + S + 1], g[i + S], g[i + S - 1], g[i - 1], g[i - S - 1]]
        let n = 0, t = 0
        for (let k = 0; k < 8; k++) { n += p[k]; if (!p[k] && p[(k + 1) & 7]) t++ }
        if (n < 2 || n > 6 || t !== 1) continue
        if (pass ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue
        del.push(i)
      }
      for (const i of del) g[i] = 0
      if (del.length) changed = true
    }
  }
  return g
}

// 骨架 → 笔画：先按路口切段，再把路口处方向接近的两段接回一笔。
export function trace(g, S) {
  const near = [-S, 1, S, -1, -S + 1, S + 1, S - 1, -S - 1]
  const next = i => {
    const four = near.slice(0, 4).filter(d => g[i + d])
    // 已有直角邻居可达的对角点不重复计数
    return [...four, ...near.slice(4).filter(d => g[i + d] && !four.some(f => g[i + f] && near.slice(0, 4).includes(d - f)))].map(d => i + d)
  }
  const pts = []
  for (let i = 0; i < g.length; i++) if (g[i]) pts.push(i)
  const nb = new Map(pts.map(i => [i, next(i)]))
  const node = i => nb.get(i).length !== 2
  const seen = new Set(), key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a)
  let segs = []
  const walk = (a, b) => {
    const path = [a]
    while (!seen.has(key(a, b))) {
      seen.add(key(a, b)); path.push(b)
      if (node(b)) break
      const c = nb.get(b).find(n => n !== a)
      a = b; b = c
    }
    if (path.length > 1) segs.push(path)
  }
  for (const i of pts) if (node(i)) for (const n of nb.get(i)) walk(i, n)
  for (const i of pts) if (!node(i)) for (const n of nb.get(i)) if (!seen.has(key(i, n))) walk(i, n)
  segs = segs.map(s => s.map(i => [i % S, Math.floor(i / S)]))

  const lengthOf = s => { let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l }
  const REACH = S * .07
  const heading = (s, end) => { // 端点处朝外的方向
    const a = end ? s[s.length - 1] : s[0], k = Math.min(s.length - 1, 9), b = end ? s[s.length - 1 - k] : s[k]
    const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1
    return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]
  }
  // 粗笔画交叉处会留下很短的桥，去掉后由接笔逻辑跨过去
  const free = (s, p) => !segs.some(o => o !== s && [o[0], o[o.length - 1]].some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.5))
  segs = segs.filter(s => lengthOf(s) > REACH || (free(s, s[0]) && free(s, s[s.length - 1])))
  for (;;) {
    let best = -.8, pick = null
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) for (const a of [0, 1]) for (const b of [0, 1]) {
      const p = a ? segs[i][segs[i].length - 1] : segs[i][0], q = b ? segs[j][segs[j].length - 1] : segs[j][0]
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > REACH) continue
      const u = heading(segs[i], a), v = heading(segs[j], b), dot = u[0] * v[0] + u[1] * v[1]
      if (dot < best) { best = dot; pick = [i, j, a, b] }
    }
    if (!pick) break
    const [i, j, a, b] = pick
    const s = a ? segs[i] : segs[i].slice().reverse(), t = b ? segs[j].slice().reverse() : segs[j]
    segs.splice(j, 1); segs[i] = [...s, ...t]
  }
  // 近似笔顺：先上后下、先左后右；每笔从左上端起
  for (const s of segs) { const a = s[0], b = s[s.length - 1]; if (a[0] + a[1] * 1.2 > b[0] + b[1] * 1.2) s.reverse() }
  const rank = s => Math.min(...s.map(p => p[1] + p[0] * .55))
  return segs.sort((a, b) => rank(a) - rank(b))
}

const S = 112
let ctx
const cache = new Map()
async function strokesOf(ch) {
  if (cache.has(ch)) return cache.get(ch)
  const known = handGlyph(ch) || await strokeOrder(ch).then(s => s && { w: 1, s: s.map(handStroke) })
  if (known) { cache.set(ch, known); return known }
  await loadHand(ch)
  if (!ctx) { const c = document.createElement('canvas'); c.width = c.height = S; ctx = c.getContext('2d', { willReadFrequently: true }) }
  ctx.clearRect(0, 0, S, S)
  ctx.font = `${S * .8}px ${HAND}`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(ch, S / 2, S / 2 + 2)
  const px = ctx.getImageData(0, 0, S, S).data, g = new Uint8Array(S * S)
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) g[y * S + x] = px[(y * S + x) * 4 + 3] > 110 ? 1 : 0
  const out = { w: Math.min(1, ctx.measureText(ch).width / (S * .8)), s: trace(thin(g, S), S).map(s => s.map(([x, y]) => [x / S - .5, y / S - .5])) }
  cache.set(ch, out)
  return out
}

const width = line => line.reduce((a, g) => a + g.w, 0)

// 换行的最小单位：汉字逐字，英文整词；大写字母开头算新词，太长的词逐字母断开
export function words(chars, glyphs) {
  const units = []
  let run = null
  chars.forEach((c, i) => {
    const latin = /[\p{Script=Latin}\d'’.,!?-]/u.test(c)
    if (latin && run && !(/\p{Lu}/u.test(c) && /\p{Ll}/u.test(chars[i - 1]))) run.push(glyphs[i])
    else units.push(run = [glyphs[i]])
    if (!latin) run = null
  })
  return units.flatMap(u => (u.length > 9 ? u.map(g => [g]) : [u]))
}

// 分成不超过 rows 行，并让最宽的一行尽量窄
export function wrap(units, rows) {
  const fill = max => {
    const lines = [[]]
    for (const u of units) {
      if (lines.at(-1).length && width(lines.at(-1)) + width(u) > max + 1e-6) lines.push([])
      if (lines.at(-1).length || u[0].s.length) lines.at(-1).push(...u) // 行首不留空格
    }
    return lines.filter(l => l.length)
  }
  const sums = units.flatMap((_, i) => { let a = 0; return units.slice(i).map(u => (a += width(u))) }).sort((a, b) => a - b)
  const least = Math.max(...units.map(width))
  return fill(sums.find(m => m >= least - 1e-6 && fill(m).length <= rows))
}

const TALL = 1.5 // 抵消俯视透视造成的纵向压缩

// 按 box 的宽 w、深 d 排版。返回以中心为原点的笔画、字号 size 与整块文字的宽深。
export async function layout(text, box) {
  const chars = [...text.trim()].slice(0, 24)
  if (!chars.length) return null
  const glyphs = await Promise.all(chars.map(c => (c.trim() ? strokesOf(c) : { w: .5, s: [] })))
  let best = { size: 0 }
  const units = words(chars, glyphs)
  for (let rows = 1; rows <= 4; rows++) {
    const lines = wrap(units, rows), size = Math.min(box.w / Math.max(1, ...lines.map(width)), box.d / (lines.length * TALL), 3.2)
    if (size > best.size + .02) best = { size, lines }
  }
  const { size, lines } = best, strokes = []
  lines.forEach((line, r) => {
    let x = -width(line) * size / 2
    const z = (r - (lines.length - 1) / 2) * size * TALL
    for (const g of line) {
      const cx = x + g.w * size / 2
      for (const s of wobble(g.s)) strokes.push(s.map(([a, b]) => [cx + a * size, z + b * size * TALL]))
      x += g.w * size
    }
  })
  return { size, strokes, w: Math.max(...lines.map(width)) * size, d: lines.length * size * TALL }
}

// 把排好的字以 (x, z) 为中心、k 倍大小落成树枝笔画事件
export const ink = ({ size, strokes }, x, z, k = 1) => strokes.map(s => ({
  tool: size * k < 2.1 ? 'twig' : 'stick',
  p: simplify(s.flatMap(([a, b]) => [Math.round((x + a * k) * 100), Math.round((z + b * k) * 100)]), 1.6),
}))
