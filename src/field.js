// 雪面高度场：0 为平雪，负值是划痕，正值是被挤起的雪沿。
export const N = 1024, M = 600, CELL = 24 / N, X0 = -12, Z0 = -6.5

const NOISE = new Float32Array(4096)
for (let i = 0, s = 1234567; i < 4096; i++) {
  s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
  NOISE[i] = s / 0x7fffffff
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// 每个印记由若干胶囊 [ax, az, bx, bz, r] 组成，-z 朝前。
const PRINTS = {
  cat: [[-.05, .06, .05, .06, .09], [-.15, -.04, -.15, -.05, .045], [-.055, -.13, -.055, -.14, .047], [.055, -.13, .055, -.14, .047], [.15, -.04, .15, -.05, .045]],
  dog: [[-.06, .09, .06, .09, .105], [0, .02, 0, .04, .08], [-.19, -.03, -.2, -.07, .055], [-.075, -.15, -.08, -.21, .055], [.075, -.15, .08, -.21, .055], [.19, -.03, .2, -.07, .055], [-.085, -.31, -.085, -.32, .018], [.085, -.31, .085, -.32, .018], [-.22, -.16, -.22, -.17, .018], [.22, -.16, .22, -.17, .018]],
  goose: [[0, .06, 0, -.26, .03], [0, .06, -.18, -.18, .03], [0, .06, .18, -.18, .03], [0, .06, 0, .15, .028]],
  boot: [[0, -.19, 0, -.04, .12], [0, .2, 0, .23, .1]],
}

export const TOOLS = {
  stick: { r: .095, d: .17 },
  twig: { r: .058, d: .13, rim: .032 },
  broom: { sweep: .5 },
  ball: { ball: true },
  cat: { print: 'cat', step: .46, off: .13, scale: 1 },
  dog: { print: 'dog', step: .62, off: .17, scale: 1 },
  goose: { print: 'goose', step: .5, off: .13, scale: 1.1 },
  boot: { print: 'boot', step: .85, off: .2, scale: 1.25 },
  fox: { print: 'dog', step: .36, off: .06, scale: .5 },
}

// 雪球越滚越大，直径随滚过的距离增长。
export const ballRadius = len => .16 + .44 * (1 - Math.exp(-len / 7))
export const ballLength = r => -7 * Math.log(1 - (Math.min(r, .599) - .16) / .44)

export class Field {
  h = new Float32Array(N * M)
  lo = 0
  hi = M - 1
  blank = true

  touch(j0, j1) { this.lo = Math.min(this.lo, j0); this.hi = Math.max(this.hi, j1) }

  at(x, z) {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL)
    return i < 0 || j < 0 || i >= N || j >= M ? 0 : this.h[j * N + i]
  }

  each(ax, az, bx, bz, R, fn) {
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - X0) / CELL)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R - X0) / CELL))
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - Z0) / CELL)), j1 = Math.min(M - 1, Math.ceil((Math.max(az, bz) + R - Z0) / CELL))
    if (i0 > i1 || j0 > j1) return
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + (j + .5) * CELL - az
      for (let i = i0; i <= i1; i++) {
        const x = X0 + (i + .5) * CELL - ax
        const t = clamp((x * dx + z * dz) / l2, 0, 1)
        const d = Math.hypot(x - t * dx, z - t * dz)
        if (d < R) fn(j * N + i, d, NOISE[(i * 7 + j * 131) & 4095], NOISE[((i >> 2) * 13 + (j >> 2) * 71) & 4095])
      }
    }
    this.touch(j0, j1)
    this.blank = false
  }

  carve(ax, az, bx, bz, r, depth, rim = .05) {
    const h = this.h, R = r + Math.max(.05, Math.min(r, .16) * 1.1)
    this.each(ax, az, bx, bz, R, (k, d, n, clump) => {
      if (d < r) {
        const v = -depth * (1 - smooth(r * .45, r, d)) * (.9 + .2 * n)
        if (v < h[k]) h[k] = v
      } else if (h[k] > -.015) {
        const v = rim * Math.sin(Math.PI * Math.sqrt((d - r) / (R - r))) * (.35 + .4 * n + .7 * clump)
        if (v > h[k]) h[k] = v
      }
    })
  }

  sweep(ax, az, bx, bz, r) {
    const h = this.h
    this.each(ax, az, bx, bz, r, (k, d, n) => {
      const w = 1 - smooth(r * .55, r, d)
      h[k] += ((n - .5) * .014 - h[k]) * w * .8
    })
  }

  stamp(name, x, z, fx, fz, s) {
    for (const [ax, az, bx, bz, r] of PRINTS[name]) {
      const w = (lx, lz) => [x + (-fz * lx - fx * lz) * s, z + (fx * lx - fz * lz) * s]
      this.carve(...w(ax, az), ...w(bx, bz), r * s, Math.min(.13, .05 + r * s * .9), .022)
    }
  }

  fade(k) {
    if (this.blank) return
    const h = this.h
    for (let i = 0; i < h.length; i++) h[i] *= k
    this.touch(0, M - 1)
  }

  clear() { this.h.fill(0); this.blank = true; this.touch(0, M - 1) }

  // 一次落笔的状态。足印按走过的距离左右交替落下，因此细分路径不会改变结果。
  pen(tool, x, z) {
    const t = TOOLS[tool], pen = { t, x, z, acc: t.step, side: 1, printed: false, len: 0, fx: 0, fz: -1 }
    if (!t.print && !t.ball) this.line(t, x, z, x, z)
    return pen
  }

  line(t, ax, az, bx, bz) {
    if (t.sweep) this.sweep(ax, az, bx, bz, t.sweep)
    else this.carve(ax, az, bx, bz, t.r, t.d, t.rim)
  }

  move(pen, x, z) {
    const { t } = pen
    const len = Math.hypot(x - pen.x, z - pen.z)
    pen.len += len
    if (len > 1e-6) { pen.fx = (x - pen.x) / len; pen.fz = (z - pen.z) / len }
    if (t.ball) {
      const r = ballRadius(pen.len)
      this.carve(pen.x, pen.z, x, z, r * .7, .04 + r * .16, .03)
    } else if (!t.print) this.line(t, pen.x, pen.z, x, z)
    else {
      if (len < 1e-6) return
      const fx = (x - pen.x) / len, fz = (z - pen.z) / len
      let along = t.step - pen.acc
      for (; along <= len; along += t.step) this.step(pen, pen.x + fx * along, pen.z + fz * along, fx, fz)
      pen.acc = t.step - (along - len)
    }
    pen.x = x; pen.z = z
  }

  step(pen, x, z, fx, fz) {
    const o = pen.t.off * pen.side
    this.stamp(pen.t.print, x - fz * o, z + fx * o, fx, fz, pen.t.scale)
    pen.side *= -1
    pen.printed = true; pen.steps = (pen.steps || 0) + 1
  }

  lift(pen) {
    if (pen.t.print && !pen.printed) this.stamp(pen.t.print, pen.x, pen.z, 0, -1, pen.t.scale)
  }
}
