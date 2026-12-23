// 雪信编码：事件 → 紧凑字节 → deflate → base64url，全部放进链接的 # 之后。
export const STROKES = ['stick', 'broom', 'ball', 'cat', 'dog', 'goose', 'boot', 'twig']
export const FIGURES = ['duck', 'rabbit', 'pine', 'lantern', 'firework', 'coin', 'bell', 'acorn', 'mitten', 'key', 'mole', 'box', 'globe']
const VERSION = 1, MAX_BYTES = 200_000, MAX_EVENTS = 3000, MAX_POINTS = 60_000
const LIMX = 1300, LIMZ = 900

// Douglas–Peucker，单位为 1/100 世界单位
export function simplify(p, tol = 1.3) {
  const n = p.length / 2
  if (n < 3) return p.slice()
  const keep = new Uint8Array(n), stack = [[0, n - 1]]
  keep[0] = keep[n - 1] = 1
  while (stack.length) {
    const [a, b] = stack.pop()
    const ax = p[a * 2], az = p[a * 2 + 1], dx = p[b * 2] - ax, dz = p[b * 2 + 1] - az, l2 = dx * dx + dz * dz || 1e-9
    let best = tol, at = -1
    for (let i = a + 1; i < b; i++) {
      const x = p[i * 2] - ax, z = p[i * 2 + 1] - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2))
      const d = Math.hypot(x - t * dx, z - t * dz)
      if (d > best) { best = d; at = i }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1])
  return out
}

export function pack({ events, sky, weather }, tol) {
  const b = [VERSION, sky, weather]
  const u = v => { while (v > 127) { b.push((v & 127) | 128); v >>>= 7 } b.push(v) }
  const s = v => u(v < 0 ? -v * 2 - 1 : v * 2)
  u(events.length)
  for (const e of events) {
    if (e.fig) { b.push(32 + FIGURES.indexOf(e.fig)); s(e.x); s(e.z); b.push(e.r & 255); continue }
    const p = simplify(e.p, tol)
    b.push(STROKES.indexOf(e.tool)); u(p.length / 2)
    for (let i = 0, x = 0, z = 0; i < p.length; i += 2) { s(p[i] - x); s(p[i + 1] - z); x = p[i]; z = p[i + 1] }
  }
  return new Uint8Array(b)
}

export function unpack(b) {
  let i = 0, points = 0
  const bad = () => { throw new Error('bad letter') }
  const byte = () => (i < b.length ? b[i++] : bad())
  const u = () => { let v = 0, sh = 0, c; do { c = byte(); v += (c & 127) * 2 ** sh; sh += 7 } while (c & 128 && sh < 28); return v }
  const s = () => { const v = u(); return v & 1 ? -(v + 1) / 2 : v / 2 }
  const inside = (x, z) => { if (Math.abs(x) > LIMX || Math.abs(z) > LIMZ) bad() }
  if (byte() !== VERSION) bad()
  const sky = byte(), weather = byte()
  if (sky > 3 || weather > 2) bad()
  const count = u(), events = []
  if (count > MAX_EVENTS) bad()
  for (let k = 0; k < count; k++) {
    const id = byte()
    if (id >= 32) {
      const fig = FIGURES[id - 32] || bad(), x = s(), z = s()
      inside(x, z); events.push({ fig, x, z, r: byte() }); continue
    }
    const tool = STROKES[id] || bad(), len = u(), p = []
    if (!len || (points += len) > MAX_POINTS) bad()
    for (let q = 0, x = 0, z = 0; q < len; q++) { x += s(); z += s(); inside(x, z); p.push(x, z) }
    events.push({ tool, p })
  }
  return { events, sky, weather }
}

async function pipe(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []
  let size = 0
  for (;;) {
    const { done, value } = await r.read()
    if (done) break
    if ((size += value.length) > MAX_BYTES) { r.cancel(); throw new Error('letter too large') }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

export async function encode(letter, tol) {
  const z = await pipe(pack(letter, tol), new CompressionStream('deflate-raw'))
  let s = ''
  for (const c of z) s += String.fromCharCode(c)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// 控制在 max 个字符内：先把线条化简得粗一些，仍放不下就从最早的笔画开始略去，摆件与雪球最后才动
export async function encodeWithin(letter, max) {
  const { events } = letter, light = e => !e.fig && e.tool !== 'ball'
  const order = [...events.filter(light), ...events.filter(e => !light(e))]
  const attempt = async (lost, tol) => {
    const cut = new Set(order.slice(0, lost)), left = events.filter(e => !cut.has(e))
    if (left.length > MAX_EVENTS || left.reduce((n, e) => n + (e.p?.length || 0) / 2, 0) > MAX_POINTS) return null
    const text = await encode({ ...letter, events: left }, tol)
    return text.length <= max ? { text, lost } : null
  }
  const whole = await attempt(0) || await attempt(0, 2.6)
  if (whole) return whole
  let lo = 0, hi = events.length, best = await attempt(hi, 2.6)
  while (hi - lo > 1) { const mid = (lo + hi) >> 1, r = await attempt(mid, 2.6); if (r) { hi = mid; best = r } else lo = mid }
  return best
}

export async function decode(str) {
  const raw = Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  return unpack(await pipe(raw, new DecompressionStream('deflate-raw')))
}
