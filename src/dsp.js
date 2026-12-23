// 合成的声音素材：风、琴声与机械细响。全部在启动时算好，运行中只做播放。雪声见 snow.mp3。
const { random: rnd, exp, sin, PI } = Math
const between = (a, b) => a + (b - a) * rnd()
const logBetween = (a, b) => a * (b / a) ** rnd()

function level(d, peak) {
  let m = 1e-9
  for (const v of d) m = Math.max(m, Math.abs(v))
  for (let i = 0; i < d.length; i++) d[i] *= peak / m
  return d
}

// 细碎的颗粒：大量短促、音高各异的阻尼振荡，强弱差别很大。shape 给出各时刻的疏密
function grains(d, sr, { rate, lo, hi, ring = 1, rough = 3 }, shape) {
  const n = d.length, count = Math.round(rate * n / sr)
  for (let g = 0; g < count; g++) {
    const u = rnd()
    if (rnd() > shape(u)) continue
    const f = logBetween(lo, hi), tau = ring * sr * Math.min(.006, between(1.2, 3.5) / f), amp = rnd() ** rough * (lo / f) ** .35
    const w = 2 * PI * f / sr, ph = rnd() * 6.28, len = tau * 6 | 0, at = u * n | 0
    for (let i = 0; i < len; i++) {
      const k = at + i
      if (k >= n) break
      d[k] += amp * Math.min(1, i / 6) * exp(-i / tau) * sin(w * i + ph)
    }
  }
  return d
}

// 首尾交叉淡化成无缝循环
function seamless(d, fade) {
  const n = d.length - fade, o = d.slice(0, n)
  for (let i = 0; i < fade; i++) { const k = i / fade; o[i] = d[i] * Math.sqrt(k) + d[n + i] * Math.sqrt(1 - k) }
  return o
}

// 机械的咔哒声与烟花的噼啪声
const SHOTS = {
  tick: { dur: .1, rate: 1800, lo: 600, hi: 3400 },
  crackle: { dur: 1.1, rate: 260, lo: 1800, hi: 7500, rough: 5 },
}
export function shot(sr, kind) {
  const s = SHOTS[kind], n = s.dur * sr | 0, tail = sr * .02 | 0
  const d = grains(new Float32Array(n + sr * .03 | 0), sr, s, u => (u < .07 ? u / .07 : exp(-(u - .07) / .16)))
  for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail
  return level(d, .85)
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
