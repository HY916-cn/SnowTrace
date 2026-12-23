// 把两段 CC0 踩雪录音切成单步与连续摩擦声，合成一个音频文件。需要 ffmpeg。
// 用法：npm run sounds -- <freesound 613849> <freesound 378056>
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const SR = 44100, GAP = .08 * SR | 0, LAP = .25, LOOP = 5
const read = file => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', SR, '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const [boots, walk] = process.argv.slice(2, 4).map(read)

let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const rms = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length) || 1e-9
const at = (d, x) => { const i = x | 0, k = x - i; return (d[i] || 0) * (1 - k) + (d[i + 1] || 0) * k }

function biquad(d, type, f) {
  const w = 2 * Math.PI * f / SR, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, s = type === 'high' ? 1 : -1
  const b0 = (1 + s * c) / 2 / a0, b1 = -s * (1 + s * c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return d.map(x => { const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y })
}
const band = (d, lo, hi) => biquad(biquad(d, 'high', lo), 'low', hi)
// 对齐平均响度，尖峰压圆
const even = (d, target) => { const k = target / rms(d); return d.map(v => Math.tanh(v * k)) }

// 有声段落 [起, 止)，按 10 毫秒一帧
function spans(d) {
  const H = SR / 100, out = []
  let on = -1
  for (let i = 0; i <= d.length / H; i++) {
    const loud = rms(d.subarray(i * H, i * H + H * 3)) > .0035
    if (loud && on < 0) on = i
    if (!loud && on >= 0) { if (i - on > 12) out.push([on * H, i * H]); on = -1 }
  }
  return out
}
function cut(d, from, secs, rate, fade = .05) {
  const n = secs * SR | 0, o = new Float32Array(n)
  for (let i = 0; i < n; i++) o[i] = at(d, from + i * rate) * Math.min(1, i / 90) * Math.min(1, (n - i) / (fade * SR))
  return o
}
function loudest(d, [a, b], len) {
  let best = 0, where = a
  for (let i = a; i < Math.max(a + 1, b - len); i += 220) { const r = rms(d.subarray(i, i + len)); if (r > best) { best = r; where = i } }
  return where
}

// 从录音里随机取短片段交叠拼接，得到平稳而不重复的摩擦声；首尾相接
function weave(src, { grain, rate, lo, hi, secs = LOOP }) {
  const n = secs * SR | 0, L = grain * SR | 0, o = new Float32Array(n), spots = []
  for (const d of src) for (const [a, b] of spans(d)) for (let i = a; i < b - L * rate; i += L / 3 | 0) { const r = rms(d.subarray(i, i + L)); spots.push([d, i, r]) }
  const keep = spots.sort((x, y) => y[2] - x[2]).slice(0, spots.length * .6 | 0)
  for (let t = 0; t < n; t += L / 5 | 0) {
    const [d, i, r] = keep[rnd() * keep.length | 0], g = r ** -.75, s = i + rnd() * L * .3
    for (let k = 0; k < L; k++) o[(t + k) % n] += at(d, s + k * rate) * g * Math.sin(Math.PI * k / L) ** 2
  }
  // 滤波前多铺一圈，接缝处不留痕迹
  const twice = new Float32Array(n * 2); twice.set(o); twice.set(o, n)
  return even(band(twice, lo, hi).slice(n), .22)
}

const parts = [], clips = {}
let cursor = 0
const push = d => { const from = cursor; parts.push(d, new Float32Array(GAP)); cursor += d.length + GAP; return +(from / SR).toFixed(4) }
const shot = (name, d) => (clips[name] ||= []).push([push(d), +(d.length / SR + .03).toFixed(3)])

const steps = spans(boots), taps = spans(walk).filter(([a, b]) => b - a > SR * .2), single = Array.from({ length: 12 }, (_, i) => taps[i * taps.length / 12 | 0])
for (const [a, b] of steps) shot('boot', even(band(cut(boots, a, Math.min(.55, (b - a) / SR + .1), 1, .1), 60, 12000), .2))
for (const s of single) shot('paw', even(band(cut(walk, loudest(walk, s, SR * .2) - 400, .2, 1.25, .12), 220, 13000), .2))
for (const s of steps.slice(0, 6)) shot('dab', even(band(cut(boots, loudest(boots, s, SR * .12) - 300, .13, 1.3, .08), 260, 11000), .2))
for (const s of steps.slice(6, 10)) shot('soft', even(band(cut(boots, s[0], .6, .7, .2), 45, 3800), .22))
for (let i = 0; i < 2; i++) shot('powder', even(weave([walk], { grain: .12, rate: 1.4, lo: 700, hi: 9000, secs: .9 }).map((v, k) => v * Math.min(1, k / 900) * Math.exp(-k / SR * 5.5) * (1 - k / SR / .9)), .16))
for (const [name, src, o] of [
  ['stick', [boots, walk], { grain: .09, rate: 1.25, lo: 350, hi: 8500 }],
  ['broom', [walk], { grain: .24, rate: 1.5, lo: 1100, hi: 12000 }],
  ['ball', [boots], { grain: .17, rate: .8, lo: 60, hi: 4500 }],
]) { // 前后各多留一段，解码时差几十毫秒也不影响循环
  const d = weave(src, o), lap = LAP * SR | 0, long = new Float32Array(d.length + lap * 2)
  for (let i = 0; i < long.length; i++) long[i] = d[(i - lap + d.length) % d.length]
  clips[name] = [+(push(long) + LAP / 2).toFixed(4), LOOP]
}

const all = new Float32Array(cursor)
let o = 0
for (const p of parts) { all.set(p, o); o += p.length }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', SR, '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', 'src/snow.mp3'], { input: Buffer.from(all.buffer) })
writeFileSync('src/clips.json', JSON.stringify(clips) + '\n')
console.log(`${(cursor / SR).toFixed(1)} 秒`, Object.entries(clips).map(([k, v]) => `${k} ${Array.isArray(v[0]) ? v.length : '循环'}`).join('，'))
