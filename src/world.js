// 雪地上发生过的一切都是事件；撤销、回放、存档、寄信都从事件列表重建。
import * as THREE from 'three'
import { TOOLS, ballRadius, ballLength } from './field.js'
import { FIGURES } from './codec.js'
import * as M from './models.js'
import { TREASURES, stepLoot, dropLoot, still } from './loot.js'
import { drawCard, loadImage } from './polaroid.js'

const SIZE = { duck: .42, rabbit: .42, pine: .3, lantern: .34, ball: .3 }
const FADE = [0, 1 / 720, 1 / 80] // 每秒覆雪速度：停、小雪、大雪
export const PRESS = 1.05 // 雪夹一次动作的时长
export const HOVER = .55 // 摆件拿在手里时的高度
export const yaw = (fig, r) => (r / 255 - .5) * (fig === 'pine' || fig === 'lantern' ? 6 : 1.1)
const GOLD = new THREE.Color('#ffc93c'), WHITE = new THREE.Color('#ffffff')
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }

export class World {
  events = []
  objs = []
  F = 0
  group = 1
  melting = 0
  fadeAcc = 0
  loot = true // 扫雪时是否会扫出东西

  constructor(stage, field, sound) {
    Object.assign(this, { stage, field, sound })
    this.bury()
  }

  /* ---- 笔画 ---- */

  begin(tool, x, z, extra = {}) {
    this.settle()
    const ev = { tool, p: [x, z], f: this.F, ...extra }
    this.events.push(ev)
    const s = { ev, pen: this.field.pen(tool, x / 100, z / 100) }
    if (tool === 'broom') this.brush(s.pen, 0, 0, ev.g)
    if (tool === 'ball') { s.mesh = this.takeBall(s.pen) || M.snowball(); this.stage.scene.add(s.mesh); this.roll(s, 0, 0) }
    return s
  }

  // keep=false 时只推进画面、不记录点，供回放插值使用
  move(s, x, z, keep = true) {
    const { pen, ev } = s, dx = x / 100 - pen.x, dz = z / 100 - pen.z
    if (keep) ev.p.push(x, z)
    this.field.move(pen, x / 100, z / 100)
    if (ev.tool === 'broom') this.brush(pen, dx, dz, ev.g)
    if (s.mesh) this.roll(s, dx, dz)
  }

  end(s) {
    this.field.lift(s.pen)
    if (s.mesh) {
      const from = s.mesh.position.clone()
      if (s.over) { this.move(s, Math.round(s.over.x * 100), Math.round(s.over.z * 100)); s.mesh.position.copy(from) }
      this.stage.scene.remove(s.mesh); this.dropBall(s.pen.x, s.pen.z, ballRadius(s.pen.len), s.mesh)
    }
  }

  roll(s, dx, dz) {
    const r = ballRadius(s.pen.len), d = Math.hypot(dx, dz)
    s.mesh.scale.setScalar(r)
    s.mesh.position.set(s.pen.x, r * .86, s.pen.z)
    if (d > 1e-5) s.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / d, 0, -dx / d), d / r))
  }

  // 正好从一颗雪球的位置起笔，就是抓起它（或一摞中最上面那颗）继续滚
  takeBall(pen) {
    const o = this.objs.find(o => o.fig === 'ball' && Math.hypot(o.x - pen.x, o.z - pen.z) < .006)
    if (!o) return null
    if (o.hop) this.stepHop(o, 9)
    if (o.act) still(o)
    const mesh = o.meshes.pop(), r = o.balls.pop(), last = o.meshes.at(-1)
    pen.len = ballLength(r)
    o.node.remove(mesh, ...(o.dress || [])); o.dress = null
    if (last) o.top = last.position.y + o.balls.at(-1) * .84
    else this.drop(o)
    return mesh
  }

  // 可以叠上去的那一摞
  stackAt(x, z, r) {
    const gap = o => Math.hypot(o.x - x, o.z - z)
    return this.objs.filter(o => o.fig === 'ball' && o.balls.length < 3 && gap(o) < o.balls[0] + r * .6 + .12).sort((a, b) => gap(a) - gap(b))[0]
  }

  // 拖到别的雪球上时先悬在上方，o 为空则回到地面
  hold(s, o) {
    s.over = o
    if (o) s.mesh.position.set(o.x, o.top + ballRadius(s.pen.len) + .1, o.z)
    else this.roll(s, 0, 0)
  }

  // 雪球松手处若已有雪球就叠上去，叠到第三颗变成雪人
  // rolled 是刚滚完的那颗球；重建时没有它，直接摆到位
  dropBall(x, z, r, rolled) {
    const base = this.stackAt(x, z, r)
    const o = base || this.add('ball', x, z, new THREE.Group(), false, { balls: [], meshes: [], top: 0 }), full = r
    o.node.userData.obj = o
    if (base) r = Math.max(.14, Math.min(r, o.balls.at(-1) * .82))
    const b = M.snowball()
    b.scale.setScalar(r)
    b.position.y = o.top + r * (base ? .72 : .86)
    if (rolled) b.quaternion.copy(rolled.quaternion); else b.rotation.set(o.x * 9, o.z * 7, 0)
    o.top = b.position.y + r * .84
    o.balls.push(r); o.meshes.push(b); o.node.add(b)
    if (o.balls.length === 3) {
      const f = M.face(), a = M.arms(), mid = o.meshes[1]
      f.scale.setScalar(r); f.position.copy(b.position)
      a.scale.setScalar(o.balls[1]); a.position.copy(mid.position)
      o.node.add(f, a); o.dress = [f, a]
    }
    if (!rolled) return
    if (!base) { this.sound.thump(); this.onStack?.(1); return }
    // 叠放：从松手处抛上去，落稳后才戴帽子、长手臂
    o.hop = { b, t: 0, from: rolled.position.clone().sub(o.node.position), to: b.position.clone(), r0: full, r }
    for (const n of o.dress || []) n.visible = false
    this.stepHop(o, 0)
  }

  stepHop(o, dt) {
    const h = o.hop, k = Math.min(1, (h.t += dt) / .38), e = smooth(k)
    h.b.position.lerpVectors(h.from, h.to, e)
    h.b.position.y += Math.sin(Math.PI * k) * .35
    h.b.scale.setScalar(h.r0 + (h.r - h.r0) * e)
    if (k < 1) return
    o.hop = null
    for (const n of o.dress || []) n.visible = true
    this.sound.thump(); this.stage.puff(o.x, o.z, 10)
    if (o.dress) { this.sound.chime(); this.stage.puff(o.x, o.z, 30, 1.6) }
    this.onStack?.(o.balls.length)
  }

  /* ---- 摆件 ---- */

  add(fig, x, z, node, live, extra) {
    const o = { fig, x, z, node, age: live ? 0 : 9, ...extra }
    node.position.set(x, 0, z)
    this.stage.scene.add(node); this.objs.push(o)
    return o
  }

  place(ev, live = true) {
    if (live) { this.settle(); ev.f = this.F; this.events.push(ev) }
    const x = ev.x / 100, z = ev.z / 100, { fig } = ev
    if (fig === 'firework') { if (live) this.launch(x, z); return }
    if (fig === 'card') return this.placeCard(ev, live)
    const node = M.figure(fig), o = this.add(fig, x, z, node, live, { g: ev.g, ev, yaw: yaw(fig, ev.r) })
    node.rotation.y = o.yaw
    node.userData.obj = o
    if (SIZE[fig]) this.field.carve(x, z, x, z, SIZE[fig], .05, .05)
    if (live && (fig === 'duck' || fig === 'rabbit')) {
      o.mold = M.mold(fig)
      o.mold.position.set(x, 0, z); o.mold.rotation.y = node.rotation.y
      this.stage.scene.add(o.mold)
    }
    if (live) this.animate(o, 0)
    this.lampsDirty = true
    return o
  }

  placeCard(ev, live) {
    const canvas = document.createElement('canvas'), node = M.card(canvas)
    const o = this.add('card', ev.x / 100, ev.z / 100, node, live, { ev, canvas, veil: 0 })
    node.userData.obj = o
    o.paint = async () => { await drawCard(canvas, await loadImage(ev.img), ev.text, 1); node.map.dispose(); node.map.needsUpdate = true }
    o.paint(); this.poseCard(o)
    if (live && ev.fresh) { o.veil = 1; node.veil.visible = true }
    delete ev.fresh
    return o
  }

  // 缩放 k 与角度 a 记在事件里，随存档保留
  poseCard(o, a = o.ev.a ?? (o.ev.r / 255 - .5) * .7, k = o.ev.k ?? 1) {
    o.ev.a = Number.isFinite(a) ? a : 0; o.ev.k = Math.max(.5, Math.min(3, k || 1))
    o.node.pose(o.ev.a, o.ev.k)
  }

  moveCard(o, x, z) {
    o.x = x; o.z = z; o.ev.x = Math.round(x * 100); o.ev.z = Math.round(z * 100)
    o.node.position.x = x; o.node.position.z = z
  }

  drop(o, poof) {
    this.objs.splice(this.objs.indexOf(o), 1)
    this.stage.scene.remove(o.node)
    if (o.mold) this.stage.scene.remove(o.mold)
    dropLoot(this, o)
    o.node.free?.()
    if (poof) { this.stage.puff(o.x, o.z, 26, 1.5); this.sound.poof() }
    this.lampsDirty = true
  }

  removeCard(o) {
    this.events.splice(this.events.indexOf(o.ev), 1)
    this.drop(o, true)
  }

  /* ---- 扫帚：扫走摆件；每片新雪下埋着三件小东西，扫到会露出来，再扫一下就清掉 ---- */

  bury() {
    this.hidden = [...TREASURES].sort(() => Math.random() - .5).slice(0, 3).map(fig => ({ fig, x: (Math.random() - .5) * 9, z: Math.random() * 6 - 3.2 }))
  }

  // 扫过的线段从 (x-dx, z-dz) 到 (x, z)
  brush({ x, z }, dx, dz, g) {
    const live = !this.rebuilding, l2 = dx * dx + dz * dz || 1e-9
    const gap = o => { const t = Math.max(0, Math.min(1, ((x - o.x) * dx + (z - o.z) * dz) / l2)); return Math.hypot(x - t * dx - o.x, z - t * dz - o.z) }
    for (const o of [...this.objs]) if (o.fig !== 'card' && !(g && o.g === g) && gap(o) < .5) this.drop(o, live)
    if (!live || this.playing || !this.loot) return
    for (const h of this.hidden) if (gap(h) < .4) {
      this.hidden.splice(this.hidden.indexOf(h), 1)
      const o = this.place({ fig: h.fig, x: Math.round(h.x * 100), z: Math.round(h.z * 100), r: Math.random() * 255 | 0, g })
      this.unearth(o); this.onFind?.(h.fig)
      break
    }
  }

  // 出土：雪沫炸开、金色火花、雪面一闪，物件由 animate 弹出
  unearth(o) {
    o.found = true
    this.stage.puff(o.x, o.z, 34, 2)
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2, v = i % 2 ? 1.9 : 1.1
      this.stage.spark(o.x, .1, o.z, Math.cos(a) * v, 2.2 + Math.random() * 1.6, Math.sin(a) * v, .6 + Math.random() * .5, -5, i % 3 ? GOLD : WHITE)
    }
    const lamp = this.stage.lamps[4]
    lamp.position.set(o.x, 1.1, o.z); lamp.color.copy(GOLD); lamp.distance = 5; lamp.intensity = 7
    this.sound.chime()
  }

  /* ---- 烟花 ---- */

  shows = []
  launch(x, z) {
    const node = M.figure('firework')
    node.position.set(x, HOVER, z); this.stage.scene.add(node)
    this.shows.push({ x, z, node, t: 0, y: 0, hue: Math.random() })
    this.sound.whistle()
  }

  stepShows(dt) {
    const lamp = this.stage.lamps[4]
    lamp.intensity *= Math.exp(-dt * 2.6)
    for (const s of [...this.shows]) {
      s.t += dt
      if (s.t < .35) { s.node.position.y = Math.max(0, HOVER * (1 - (s.t / .16) ** 2)); continue }
      s.y += dt * (1.5 + (s.t - .35) * 11)
      s.node.position.y = s.y
      const c = new THREE.Color().setHSL(s.hue, .9, .62)
      this.stage.spark(s.x + (Math.random() - .5) * .05, s.y, s.z, 0, -1, 0, .35, 0, new THREE.Color('#ffd27a'))
      if (s.y < 3.4) continue
      const c2 = new THREE.Color().setHSL((s.hue + .45) % 1, .9, .7)
      for (let i = 0; i < 190; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - u * u), v = i % 3 ? 3 + Math.random() * .5 : 1.7
        this.stage.spark(s.x, s.y, s.z, Math.cos(a) * q * v, u * v + .7, Math.sin(a) * q * v, .8 + Math.random() * .8, -2.4, i % 3 ? c : c2)
      }
      lamp.position.set(s.x, 3, s.z); lamp.color.copy(c); lamp.distance = 15
      lamp.intensity = 9 + 9 * this.stage.night
      this.sound.boom()
      this.stage.scene.remove(s.node); this.shows.splice(this.shows.indexOf(s), 1)
    }
  }

  /* ---- 时间 ---- */

  fresh() {
    if (!this.live().length && this.field.blank) return
    this.settle()
    const last = this.events.findLastIndex(e => e.clear)
    this.events.splice(0, last + 1) // 只保留最近一次铺雪之前的内容供撤销
    this.events.push({ clear: true, f: this.F })
    this.melting = 1.1
    this.bury()
    this.sound.poof()
  }

  settle() {
    if (!this.melting) return
    this.melting = 0
    this.field.clear()
    for (const o of [...this.objs]) this.drop(o)
  }

  live() { return this.events.slice(this.events.findLastIndex(e => e.clear) + 1) }

  undo() {
    this.settle()
    const i = this.events.findLastIndex(e => !e.v)
    if (i < 0) return false
    const { g } = this.events[i]
    this.events = this.events.filter((e, k) => k !== i && !(g && e.g === g))
    this.rebuild()
    return true
  }

  rebuild() {
    this.rebuilding = true
    this.melting = 0
    for (const o of [...this.objs]) this.drop(o)
    this.field.clear()
    let f = null
    for (const e of this.live()) {
      f ??= e.f
      if (e.f - f > .02) { this.field.fade(Math.exp(f - e.f)); f = e.f }
      if (e.fig) { this.place(e, false); continue }
      const pen = this.field.pen(e.tool, e.p[0] / 100, e.p[1] / 100)
      if (e.tool === 'ball') this.takeBall(pen)
      for (let i = 0; i < e.p.length; i += 2) {
        const dx = e.p[i] / 100 - pen.x, dz = e.p[i + 1] / 100 - pen.z
        if (i) this.field.move(pen, e.p[i] / 100, e.p[i + 1] / 100)
        if (e.tool === 'broom') this.brush(pen, dx, dz)
      }
      this.field.lift(pen)
      if (e.tool === 'ball') this.dropBall(pen.x, pen.z, ballRadius(pen.len))
    }
    if (f !== null && this.F > f) this.field.fade(Math.exp(f - this.F))
    this.rebuilding = false
    this.lampsDirty = true
  }

  tick(dt, weather) {
    if (this.melting) {
      this.melting -= dt
      this.field.fade(Math.exp(-dt * 5))
      for (const o of this.objs) o.node.scale.multiplyScalar(Math.exp(-dt * 4))
      if (this.melting <= 0) { this.melting = 1; this.settle() }
    } else if (!this.playing && FADE[weather]) {
      this.fadeAcc += dt
      if (this.fadeAcc > .4) {
        const k = this.fadeAcc * FADE[weather]
        this.F += k; this.fadeAcc = 0
        this.field.fade(Math.exp(-k))
      }
    }
    for (const o of [...this.objs]) this.animate(o, dt)
    this.stepShows(dt)
    if (this.lampsDirty) {
      this.lampsDirty = false
      const list = this.objs.filter(o => o.fig === 'lantern').slice(-4)
      for (let i = 0; i < 4; i++) this.stage.lamps[i].position.set(list[i]?.x ?? 0, list[i] ? 1.15 : -50, list[i]?.z ?? 0)
    }
    const t = performance.now() / 1000
    for (let i = 0; i < 4; i++) this.stage.lamps[i].intensity = this.stage.lamps[i].position.y < 0 ? 0 : (.6 + 5.5 * this.stage.night) * (1 + .08 * Math.sin(t * 9 + i * 2) + .05 * Math.sin(t * 23 + i))
  }

  animate(o, dt) {
    if (o.veil > 0) { // 相片显影
      o.veil = Math.max(0, o.veil - dt / 5)
      o.node.veil.material.opacity = Math.min(1, o.veil * 1.15)
      o.node.veil.visible = o.veil > 0
    }
    if (this.melting) return
    if (o.hop) this.stepHop(o, dt)
    if (stepLoot(this, o, dt) || o.age > 2) return
    o.age += dt
    const t = o.age
    if (o.mold) return this.press(o, t)
    if (o.fig === 'card') {
      const h = Math.max(0, 1 - t / .7) // 从画面上方落下
      o.node.position.y = h * h * 6; o.node.rotation.z = Math.sin(t * 9) * h * .5
      if (!h) this.touchDown(o)
      return
    }
    const FALL = o.found ? .85 : .16
    if (o.found && t < FALL) { // 旋转着弹出雪面，边飞边掉火花
      const k = t / FALL
      o.node.position.y = 5.6 * k * (1 - k) - .3 * (1 - k)
      o.node.rotation.y = o.yaw + (1 - k) * (1 - k) * 13
      o.node.scale.setScalar(Math.min(1, .3 + k * 4) * (1 + .7 * Math.sin(Math.PI * k)))
      if (Math.random() < dt * 40) this.stage.spark(o.x + (Math.random() - .5) * .4, o.node.position.y + .2, o.z + (Math.random() - .5) * .4, 0, -.3, 0, .45, 0, Math.random() < .6 ? GOLD : WHITE)
      return
    }
    // 从手里落下，着地时压扁一下再弹回
    const u = Math.min(1, Math.max(0, (t - FALL) / .32)), q = Math.sin(u * Math.PI * 2) * (1 - u) * .28
    o.node.position.y = HOVER * Math.max(0, 1 - (t / FALL) ** 2)
    o.node.scale.set(1 + q * .6, 1 - q, 1 + q * .6)
    if (t >= FALL) this.touchDown(o)
  }

  touchDown(o) {
    if (o.landed || o.age > 2) return
    o.landed = true
    this.sound.thump(); this.stage.puff(o.x, o.z, 14)
  }

  // 雪夹：张着落下 → 合拢 → 张开露出雪模 → 提起收走
  press(o, t) {
    const m = o.mold
    o.node.visible = t > .36
    m.open(t < .5 ? 1 - smooth((t - .12) / .22) : smooth((t - .56) / .22))
    m.position.y = t < .5 ? HOVER * (1 - smooth(t / .14)) : HOVER * smooth((t - .78) / .24)
    m.scale.setScalar(1 - smooth((t - .9) / .15) * .99)
    if (t > .34) this.touchDown(o)
    if (t > PRESS) { this.stage.scene.remove(m); o.mold = null; o.age = 9 }
  }

  /* ---- 存档 ---- */

  save(key) {
    const events = this.live().filter(e => e.fig || e.tool === 'ball' || e.tool === 'broom' || this.F - e.f < 4)
    const put = ev => localStorage.setItem(key, JSON.stringify({ F: this.F, t: Date.now(), ev }))
    try { put(events) } catch { try { put(events.filter(e => e.fig !== 'card')) } catch { /* 存储不可用时仅本次有效 */ } }
  }

  // 离开越久，雪盖得越厚，但总会留下痕迹
  load(key) {
    try {
      const d = JSON.parse(localStorage.getItem(key))
      if (!d?.ev?.length) return false
      this.events = d.ev.filter(e => e.fig ? e.fig === 'card' || FIGURES.includes(e.fig) : TOOLS[e.tool])
      this.F = d.F + 1.1 * (1 - Math.exp(-(Date.now() - d.t) / 864e5))
      this.rebuild()
      return true
    } catch { this.events = []; this.field.clear(); return false }
  }
}

/* ---- 回放：雪信、重播、代写共用 ---- */

export class Player {
  constructor(world, onDone) { Object.assign(this, { world, onDone, list: null }) }
  get on() { return !!this.list }

  start(events, seconds, extra = {}) {
    let len = 0
    for (const e of events) { if (e.p) for (let i = 2; i < e.p.length; i += 2) len += Math.hypot(e.p[i] - e.p[i - 2], e.p[i + 1] - e.p[i - 1]); else len += 150 }
    this.speed = Math.max(500, len / seconds)
    this.list = events.map(e => ({ ...e, ...extra })); this.i = 0; this.s = null; this.wait = .25
    this.world.playing = true
  }

  // 返回光标所在 {tool, x, z, down}
  tick(dt) {
    this.wait -= dt
    if (this.wait > 0) return this.at
    let left = this.speed * dt
    const w = this.world
    while (left > 0 && this.i < this.list.length) {
      const e = this.list[this.i]
      if (e.fig) {
        const { f, ...ev } = e
        w.place(ev); this.i++; this.wait = .16
        return (this.at = null)
      }
      if (!this.s && this.at) { // 抬笔移到下一笔起点
        const dx = e.p[0] / 100 - this.at.x, dz = e.p[1] / 100 - this.at.z, d = Math.hypot(dx, dz), go = d ? Math.min(1, left * .025 / d) : 1
        Object.assign(this.at, { tool: e.tool, x: this.at.x + dx * go, z: this.at.z + dz * go, down: false, len: 0 })
        if (go < 1) return this.at
      }
      if (!this.s) { this.s = w.begin(e.tool, e.p[0], e.p[1], { p: e.p, g: e.g }); this.k = 2; this.x = e.p[0]; this.z = e.p[1] }
      if (this.k >= e.p.length) { w.end(this.s); this.s = null; this.i++; this.wait = .02; return this.at && Object.assign(this.at, { down: false }) }
      const dx = e.p[this.k] - this.x, dz = e.p[this.k + 1] - this.z, d = Math.hypot(dx, dz), go = Math.min(1, left / (d || 1))
      this.x += dx * go; this.z += dz * go; left -= Math.max(d * go, .01)
      if (go === 1) { this.x = e.p[this.k]; this.z = e.p[this.k + 1]; this.k += 2 }
      w.move(this.s, this.x, this.z, false)
      this.at = { tool: e.tool, x: this.x / 100, z: this.z / 100, down: true, len: d * go / 100 }
    }
    if (this.i >= this.list.length) this.finish()
    return this.at
  }

  // 立即补完剩余内容
  skip() {
    if (!this.on) return
    if (this.s) { this.world.end(this.s); this.i++ }
    for (const e of this.list.slice(this.i)) if (e.fig !== 'firework') this.world.events.push({ ...e, f: this.world.F })
    this.world.rebuild()
    this.finish()
  }

  finish() { this.list = null; this.s = null; this.at = null; this.world.playing = false; this.onDone?.() }
}
