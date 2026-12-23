// 声音素材：用细小的颗粒堆出雪的质感，用衰减的泛音堆出琴声。全部在启动时算好，运行中只做播放。
const { random: rnd, exp, sin, PI } = Math
const between = (a, b) => a + (b - a) * rnd()
const logBetween = (a, b) => a * (b / a) ** rnd()

function level(d, peak) {
  let m = 1e-9
  for (const v of d) m = Math.max(m, Math.abs(v))
  for (let i = 0; i < d.length; i++) d[i] *= peak / m
  return d
}

// 按平均响度对齐，再把突出的尖峰压圆
function dense(d, rms) {
  const k = rms / Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length)
  return d.map(v => Math.tanh(v * k))
}

// 雪粒：大量短促、音高各异的阻尼振荡，强弱差别很大。shape 给出各时刻的疏密，loop 时首尾相接
function grains(d, sr, { rate, lo, hi, ring = 1, rough = 3 }, shape, loop) {
  const n = d.length, count = Math.round(rate * n / sr)
  for (let g = 0; g < count; g++) {
    const u = rnd(), dens = shape ? shape(u) : 1
    if (rnd() > dens) continue
    const f = logBetween(lo, hi), tau = ring * sr * Math.min(.006, between(1.2, 3.5) / f), amp = rnd() ** rough * (lo / f) ** .35
    const w = 2 * PI * f / sr, ph = rnd() * 6.28, len = tau * 6 | 0, at = u * n | 0
    for (let i = 0; i < len; i++) {
      const k = at + i
      if (k >= n && !loop) break
      d[k % n] += amp * Math.min(1, i / 6) * exp(-i / tau) * sin(w * i + ph)
    }
  }
  return d
}

// 摩擦底噪：限定频带的噪声，强弱随机起伏
function rub(n, sr, lo, hi, flutter = 14) {
  const d = new Float32Array(n), a = 1 - exp(-2 * PI * hi / sr), b = 1 - exp(-2 * PI * lo / sr), c = 1 - exp(-2 * PI * flutter / sr)
  let x = 0, y = 0, z = 0, e = 0
  for (let i = -sr / 4 | 0; i < n; i++) {
    const w = rnd() * 2 - 1
    x += (w - x) * a; y += (x - y) * a; z += (y - z) * b
    e += (rnd() * 2 - 1 - e) * c
    if (i >= 0) d[i] = (y - z) * Math.max(.25, 1 + e * 9)
  }
  return d
}

// 首尾交叉淡化成无缝循环
function seamless(d, fade) {
  const n = d.length - fade, o = d.slice(0, n)
  for (let i = 0; i < fade; i++) { const k = i / fade; o[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k) }
  return o
}
const mix = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += (b[i] || 0) * k; return a }

// 连续摩擦声：树枝划雪、扫帚拂雪、雪球碾雪
const LOOPS = {
  stick: { lo: 380, hi: 3800, grain: { rate: 620, lo: 700, hi: 4200, rough: 4 }, dust: .55 },
  broom: { lo: 1300, hi: 7000, grain: { rate: 1500, lo: 2200, hi: 8000, rough: 5 }, dust: 1.1 },
  ball: { lo: 110, hi: 900, grain: { rate: 420, lo: 180, hi: 1900, rough: 4, ring: 1.6 }, dust: .5 },
}
export function loop(sr, kind) {
  const { lo, hi, grain, dust } = LOOPS[kind], n = sr * 4 | 0
  const base = level(seamless(rub(n + sr * .3 | 0, sr, lo, hi), sr * .3 | 0), 1)
  return dense(mix(dense(grains(new Float32Array(base.length), sr, grain, null, true), .3), dense(base, .3), dust), .22)
}

// 单次踩压：先是脚跟，再是脚掌；body 为闷响的份量
const STEPS = {
  boot: { dur: .3, rate: 2600, lo: 260, hi: 3000, ring: 1.4, body: .5, toe: .42 },
  dog: { dur: .15, rate: 2400, lo: 500, hi: 3600, body: .22, toe: .3 },
  cat: { dur: .11, rate: 2000, lo: 800, hi: 4600, body: .1, toe: 0 },
  goose: { dur: .13, rate: 2600, lo: 420, hi: 2600, body: .16, toe: .35 },
  soft: { dur: .36, rate: 2200, lo: 160, hi: 1700, ring: 1.6, body: .9, toe: .25 },
  dab: { dur: .1, rate: 1800, lo: 600, hi: 3400, body: .12, toe: 0 },
  crackle: { dur: 1.1, rate: 260, lo: 1800, hi: 7500, rough: 5, body: 0, toe: 0 },
}
export function shot(sr, kind) {
  const s = STEPS[kind], n = s.dur * sr | 0
  const hill = (u, at, w) => (u < at ? exp(-(((u - at) / .04) ** 2)) : exp(-(u - at) / w))
  const shape = u => Math.min(1, hill(u, .07, .16) + (s.toe ? .75 * hill(u, s.toe, .14) : 0))
  const d = level(grains(new Float32Array(n + sr * .03 | 0), sr, { rough: 3, ...s }, shape), 1)
  mix(d, level(rub(n, sr, s.lo * .7, s.hi * .8, 30).map((v, i) => v * shape(i / n)), 1), .35)
  if (s.body) for (let i = 0, ph = 0; i < n; i++) { const t = i / sr; ph += 2 * PI * (58 + 60 * exp(-t * 32)) / sr; d[i] += s.body * Math.min(1, i / (sr * .004)) * exp(-t * 17) * sin(ph) }
  const tail = sr * .02 | 0
  for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail
  return level(d, .85)
}

// 扬起的雪粉：一口气散开，越来越暗
export function powder(sr, dur = .7) {
  const n = dur * sr | 0, d = new Float32Array(n)
  let x = 0, y = 0, z = 0
  for (let i = 0; i < n; i++) {
    const u = i / n, a = 1 - exp(-2 * PI * (700 + 3600 * exp(-u * 4)) / sr)
    x += (rnd() * 2 - 1 - x) * a; y += (x - y) * a; z += (y - z) * .02
    d[i] = (y - z) * Math.min(1, u * 14) * exp(-u * 5) * (1 - u)
  }
  return level(grains(level(d, 1), sr, { rate: 240, lo: 1500, hi: 6000, rough: 4 }, u => exp(-u * 4)), .7)
}

// 风：偏低频的长噪声，左右声道互不相同
export function windLoop(sr, secs = 11) {
  const fade = sr, n = secs * sr + fade | 0, d = new Float32Array(n)
  let b = 0, p = 0
  for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; b = b * .994 + w * .06; p = p * .93 + w * .07; d[i] = b + p * .7 }
  return level(seamless(d, fade), .8)
}

// 房间混响：越往后越暗的衰减噪声
export function room(sr, secs = 3.2) {
  const n = secs * sr | 0, d = new Float32Array(n)
  let y = 0
  for (let i = 0; i < n; i++) {
    const u = i / n
    y += (rnd() * 2 - 1 - y) * (.5 * exp(-u * 3.2) + .03)
    d[i] = y * Math.min(1, i / (sr * .012)) * exp(-u * 5.5)
  }
  return d
}

// 琴声：每个泛音各自衰减。左右声道是两根略微失谐的弦
const VOICES = {
  piano: { secs: 5, attack: .006, tau: 1.9, parts: Array.from({ length: 11 }, (_, i) => [(i + 1) * Math.sqrt(1 + .0004 * (i + 1) ** 2), (i + 1) ** -1.55, 1 / (1 + .5 * i)]) },
  glass: { secs: 3, attack: .002, tau: .95, parts: [[1, 1, 1], [2.01, .16, .6], [4.02, .2, .28], [6.8, .05, .12]] },
}
export function string(sr, kind, midi) {
  const v = VOICES[kind], f0 = 440 * 2 ** ((midi - 69) / 12), n = v.secs * sr | 0, out = []
  const tau = v.tau * (kind === 'piano' ? (262 / f0) ** .45 : (1047 / f0) ** .3)
  for (const cents of [-1.3, 1.3]) {
    const d = new Float32Array(n)
    for (const [ratio, amp, hold] of v.parts) {
      const f = f0 * ratio * 2 ** (cents / 1200)
      if (f > sr * .42) break
      const w = 2 * PI * f / sr, c = 2 * Math.cos(w), a = amp * exp(-f / 2600), k1 = exp(-3.2 / (tau * hold * sr)), k2 = exp(-1 / (tau * hold * sr))
      let s0 = 0, s1 = sin(w), e1 = .65 * a, e2 = .35 * a
      for (let i = 0; i < n; i++) { d[i] += s0 * (e1 + e2); const s = c * s1 - s0; s0 = s1; s1 = s; e1 *= k1; e2 *= k2 }
    }
    if (kind === 'piano') { let y = 0; for (let i = 0; i < sr * .05; i++) { y += (rnd() * 2 - 1 - y) * .09; d[i] += y * .3 * exp(-i / (sr * .012)) } } // 琴槌触弦
    const at = v.attack * sr, rel = sr * .3
    for (let i = 0; i < at; i++) d[i] *= i / at
    for (let i = 0; i < rel; i++) d[n - 1 - i] *= i / rel
    out.push(d)
  }
  const peak = Math.max(...out.map(d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)))
  return out.map(d => d.map(x => x * .8 / peak))
}
