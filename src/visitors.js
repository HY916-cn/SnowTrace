// 没人动笔时，狐狸会路过，大雁会落下来走几步；有人靠近就离开。
import { fox, goose } from './models.js'

const FLY = 3.6 // 大雁巡航高度

export class Visitors {
  wait = 14
  on = true
  now = null
  constructor(world) { this.world = world }

  // 选一条离摆件最远的横线
  lane() {
    let best = -1, z = 0
    for (let i = 0; i < 9; i++) {
      const c = -4.4 + i * .62, gap = Math.min(3, ...this.world.objs.map(o => Math.abs(o.z - c)))
      if (gap + Math.random() * .4 > best) { best = gap; z = c }
    }
    return z
  }

  arrive(half) {
    const kind = Math.random() < .5 ? 'fox' : 'goose', dir = Math.random() < .5 ? 1 : -1, z = this.lane()
    const node = kind === 'fox' ? fox() : goose()
    node.scale.setScalar(kind === 'fox' ? 1 : .9)
    node.rotation.y = -dir * Math.PI / 2
    this.world.stage.scene.add(node)
    // 从身体和影子都看不见的地方出发
    const y = kind === 'fox' ? .5 : FLY
    let x = half
    while (x < 40 && !this.world.stage.outside(-dir * x, y, z)) x += .25
    x *= -dir
    node.position.set(x, y, z)
    this.now = { kind, node, dir, z, x, x0: x, t: 0, half, phase: kind === 'fox' ? 'walk' : 'land', ph: Math.random() * 6 }
    if (kind === 'goose') Object.assign(this.now, { goal: -dir * half * (.15 + Math.random() * .35) })
  }

  toggle() {
    this.on = !this.on
    if (this.on) this.wait = 3
    else if (this.now) this.flee(this.now)
    return this.on
  }

  flee(n, from) {
    if (n.kind === 'fox') {
      if (n.run) return
      n.run = true
      if (from ? (from.x - n.x) * n.dir > 0 : n.x * n.dir < 0) n.dir *= -1 // 背向来人，或朝近的一侧离开
    } else if (n.phase !== 'fly') {
      if (n.phase === 'walk') this.world.stage.puff(n.x, n.z, 16)
      Object.assign(n, { phase: 'fly', t: 0, y0: n.node.position.y })
      n.node.rotation.set(0, n.node.rotation.y, 0); n.node.walk(null)
      if (n.pen) { this.world.end(n.pen); n.pen = null }
    }
  }

  gone(n) { const p = n.node.position; return n.x * n.dir > 0 && this.world.stage.outside(p.x, p.y, p.z) }

  leave() { const n = this.now; if (n.pen) this.world.end(n.pen); this.world.stage.scene.remove(n.node); n.node.traverse(m => m.geometry?.dispose()); this.now = null; this.wait = 35 + Math.random() * 40 }

  step(n, dx) {
    const oz = n.z
    n.x += dx; n.z += Math.sin(n.x * .55 + n.ph) * Math.abs(dx) * .28
    const want = Math.atan2(-dx, -(n.z - oz)), turn = Math.atan2(Math.sin(want - n.node.rotation.y), Math.cos(want - n.node.rotation.y))
    n.node.rotation.y += turn * Math.min(1, Math.abs(dx) * 7)
    const X = Math.round(n.x * 100), Z = Math.round(n.z * 100)
    if (!n.pen) n.pen = this.world.begin(n.kind, X, Z, { v: 1 })
    else { const p = n.pen.ev.p, far = Math.hypot(p.at(-2) - X, p.at(-1) - Z) > 25; if (far) this.world.move(n.pen, X, Z) }
  }

  tick(dt, half, pointer, idle) {
    const n = this.now
    if (!n) {
      if (this.on && !this.world.playing && !this.world.melting && idle > 5 && (this.wait -= dt) < 0) this.arrive(half)
      return
    }
    n.t += dt
    const shy = pointer && Math.hypot(pointer.x - n.x, pointer.z - n.z) < 1.5
    if (this.world.melting || this.world.playing) n.pen = null
    if (n.kind === 'fox') {
      if (shy) this.flee(n, pointer)
      const look = !n.run && n.t % 6 > 4.9, v = look ? 0 : n.run ? 4.6 : 1.25
      if (v) this.step(n, n.dir * v * dt)
      const s = Math.sin(n.x * (n.run ? 5 : 9))
      n.node.legs.forEach((l, i) => { l.rotation.x = v ? (i === 0 || i === 3 ? s : -s) * .65 : 0 })
      n.node.tail.rotation.set(-.25 + Math.sin(n.t * 2) * .12, Math.sin(n.t * 3) * .35, 0)
      n.node.position.set(n.x, v ? Math.abs(s) * .05 : 0, n.z)
      if (this.gone(n)) this.leave()
      return
    }
    const flap = () => n.node.flap(Math.sin(n.t * 13) * .75)
    if (n.phase === 'land') {
      const k = Math.min(1, n.t / Math.max(2.3, Math.abs(n.goal - n.x0) / 3.6)), e = 1 - (1 - k) ** 2
      n.x = n.x0 + (n.goal - n.x0) * e
      n.node.position.set(n.x, FLY * (1 - e), n.z); n.node.rotation.y = -n.dir * Math.PI / 2
      flap()
      if (k === 1) { n.phase = 'walk'; n.node.flap(null); this.world.stage.puff(n.x, n.z, 12) }
    } else if (n.phase === 'walk') {
      const v = n.t % 3.2 > 2.3 ? 0 : .8
      if (v) this.step(n, n.dir * v * dt)
      n.node.walk(v ? n.x * 12 : null)
      n.node.rotation.z = v ? Math.sin(n.x * 12) * .07 : 0
      n.node.rotation.x = v ? 0 : -.45 * Math.max(0, Math.sin(n.t * 6))
      n.node.position.set(n.x, 0, n.z)
      if (shy || n.t > 12 || Math.abs(n.x) > n.half) this.flee(n)
    } else {
      n.x += n.dir * dt * (2 + n.t * 2.5)
      n.node.position.set(n.x, n.y0 + (FLY - n.y0) * (1 - Math.exp(-n.t * 1.1)), n.z)
      flap()
      if (this.gone(n)) this.leave()
    }
  }
}
