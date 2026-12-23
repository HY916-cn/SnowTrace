// 雪下埋着的小物件：扫出来之后，点一下各有各的反应。
import * as THREE from 'three'
import * as M from './models.js'

export const TREASURES = ['coin', 'bell', 'acorn', 'mitten', 'key', 'mole', 'box', 'globe']
const GOLD = new THREE.Color('#ffc93c'), WHITE = new THREE.Color('#ffffff')
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

// 《铃儿响叮当》副歌：[半音, 拍数]
const TUNE = [[4, 1], [4, 1], [4, 2], [4, 1], [4, 1], [4, 2], [4, 1], [7, 1], [0, 1.5], [2, .5], [4, 4],
  [5, 1], [5, 1], [5, 1.5], [5, .5], [5, 1], [4, 1], [4, 1], [4, .5], [4, .5], [7, 1], [7, 1], [5, 1], [2, 1], [0, 4]]
const BEAT = .24, TUNE_LEN = TUNE.reduce((a, n) => a + n[1], 0) * BEAT

export function still(o) {
  o.act = null
  o.node.visible = true
  o.node.position.set(o.x, 0, o.z); o.node.rotation.set(0, o.yaw || 0, 0); o.node.scale.setScalar(1)
}

const idle = o => !o.act && !o.mold && !o.hop && o.age > 1.2

export function poke(w, o) {
  if (!idle(o) || w.melting || w.playing) return false
  still(o); o.age = 9
  o.act = { kind: o.fig, t: 0 }
  START[o.fig]?.(w, o, o.act)
  return true
}

function sparkle(w, o, y, n, color) {
  for (let i = 0; i < n; i++) w.stage.spark(o.x, y, o.z, (Math.random() - .5) * 2, .6 + Math.random() * 1.4, (Math.random() - .5) * 2, .4 + Math.random() * .4, -3, color)
}

// 在画面里找一处空地
function spot(w, o, min, max) {
  const a = w.stage.area()
  for (let i = 0; i < 60; i++) {
    const r = min + Math.random() * (max - min), t = Math.random() * 6.283, x = o.x + Math.cos(t) * r, z = o.z + Math.sin(t) * r
    if (Math.abs(x - a.cx) < a.w / 2 - .5 && Math.abs(z - a.cz) < a.d / 2 - .6 && !w.objs.some(p => Math.hypot(p.x - x, p.z - z) < .8)) return { x, z }
  }
  return { x: a.cx + (Math.random() - .5) * a.w * .6, z: a.cz + (Math.random() - .5) * a.d * .5 }
}

const START = {
  coin(w) { w.sound.bell(26, .1) },
  // 铃声传到哪里，哪里的摆件就蹦起来
  bell(w, o) {
    for (const p of w.objs) if (p !== o && p.fig !== 'card' && p.fig !== 'mole' && idle(p)) { p.age = 9; p.act = { kind: 'hop', t: -Math.hypot(p.x - o.x, p.z - o.z) * .13 } }
  },
  // 给最近的雪鸭、雪兔或雪人上发条
  key(w, o, a) {
    const far = p => Math.hypot(p.x - o.x, p.z - o.z)
    a.to = w.objs.filter(p => (p.fig === 'duck' || p.fig === 'rabbit' || p.balls?.length === 3) && idle(p)).sort((p, q) => far(p) - far(q))[0]
    if (!a.to) w.onPoke?.('key')
  },
  mole(w, o, a) {
    o.caught = (o.caught || 0) + 1
    w.onPoke?.('mole', o.caught)
    a.from = { x: o.x, z: o.z }; a.to = spot(w, o, 1.8, 3.6)
    a.len = Math.hypot(a.to.x - o.x, a.to.z - o.z) / 3.4
    // 位置先记到终点，中途撤销或存档都不会丢
    o.ev.x = Math.round(a.to.x * 100); o.ev.z = Math.round(a.to.z * 100)
    o.x = a.to.x = o.ev.x / 100; o.z = a.to.z = o.ev.z / 100
    w.sound.squeak()
  },
  box(w, o, a) { a.i = 0; a.next = .45 },
  globe(w) { w.sound.poof() },
}

const STEP = {
  hop(w, o, a) {
    if (a.t < 0) return
    const k = a.t / .34
    if (k >= 4) return still(o)
    const s = Math.sin(Math.PI * (k % 1))
    o.node.position.y = s * .42
    o.node.scale.set(1 + (.5 - s) * .12, 1 - (.5 - s) * .16, 1 + (.5 - s) * .12)
    if (Math.floor(k) !== a.n) { a.n = Math.floor(k); w.stage.puff(o.x, o.z, 5) }
  },
  // 上了发条：绕一小圈，走回原处
  march(w, o, a) {
    const T = 5, k = a.t / T
    if (k >= 1) { still(o); w.stage.puff(o.x, o.z, 10); w.sound.thump(); return }
    const side = o.x > w.stage.area().cx ? 1 : -1, t = smooth(k) * Math.PI * 2, R = 1
    const dx = -Math.sin(t) * side, dz = Math.cos(t), s = Math.abs(Math.sin(a.t * 9))
    o.node.position.set(o.x + side * R * (Math.cos(t) - 1), s * .16, o.z + R * Math.sin(t))
    o.node.rotation.y = o.balls ? 0 : turn(o.yaw, Math.atan2(dz, -dx), smooth(Math.min(k, 1 - k) * 8))
    o.node.rotation.z = Math.sin(a.t * 9) * .09
    if (Math.floor(a.t * 9 / Math.PI) !== a.n) { a.n = Math.floor(a.t * 9 / Math.PI); w.stage.puff(o.node.position.x, o.node.position.z, 4); w.sound.click() }
  },
  coin(w, o, a) {
    const k = a.t / 1.05
    if (k >= 1) {
      still(o)
      const heads = Math.random() < .5
      w.sound.bell(heads ? 24 : 17, .12); w.stage.puff(o.x, o.z, 8); sparkle(w, o, .3, 16, heads ? GOLD : WHITE)
      w.onPoke?.('coin', heads); return
    }
    o.node.position.y = 9 * k * (1 - k)
    o.node.rotation.x = k * Math.PI * 12
    o.node.scale.setScalar(1 + .6 * Math.sin(Math.PI * k))
  },
  bell(w, o, a) {
    if (a.t > 1.8) return still(o)
    o.node.position.y = .3 * smooth(a.t * 6) * smooth((1.8 - a.t) * 5)
    o.node.rotation.z = Math.sin(a.t * 17) * .6 * (1 - a.t / 1.8)
    if (Math.floor(a.t / .37) !== a.n && a.t < 1.5) { a.n = Math.floor(a.t / .37); w.sound.bell(a.n % 2 ? 19 : 24, .12); sparkle(w, o, .5, 5, GOLD) }
  },
  // 松果钻进雪里，长成一棵小松树
  acorn(w, o, a) {
    o.node.position.y = -.5 * smooth(a.t / .5)
    o.node.rotation.y = o.yaw + a.t * 9
    if (Math.random() < .4) w.stage.puff(o.x, o.z, 2)
    if (a.t < .75) return
    w.drop(o)
    o.ev.fig = 'pine'
    const p = w.place(o.ev, false)
    p.act = { kind: 'grow', t: 0 }; p.node.scale.setScalar(.01)
    w.sound.chime()
  },
  grow(w, o, a) {
    const k = Math.min(1, a.t / 1.5)
    if (k === 1) { still(o); sparkle(w, o, 1.3, 14, WHITE); return }
    const e = 1 - Math.exp(-5 * k) * Math.cos(9 * k)
    o.node.scale.set(e, Math.max(.01, e * (1 + .15 * Math.sin(k * 14) * (1 - k))), e)
    if (Math.random() < .3) w.stage.puff(o.x, o.z, 2)
  },
  // 手套团起一颗雪球扔出去
  mitten(w, o, a) {
    if (!a.ball && a.t > .4) {
      a.ball = M.snowball(); a.ball.scale.setScalar(.15); a.to = spot(w, o, 2, 4)
      w.stage.scene.add(a.ball); w.sound.poof()
    }
    const up = smooth(a.t / .25) * smooth((1.5 - a.t) / .3)
    o.node.position.y = .45 * up
    o.node.rotation.set(-1.2 * up + (a.t < .4 ? -.7 * smooth(a.t / .4) : .9 * Math.max(0, 1 - (a.t - .4) / .3)), a.t > .75 ? o.yaw + Math.sin(a.t * 18) * .3 * up : o.yaw, 0)
    if (a.ball) {
      const k = Math.min(1, (a.t - .4) / .75)
      a.ball.position.set(o.x + (a.to.x - o.x) * k, .7 * (1 - k) + 6 * k * (1 - k), o.z + (a.to.z - o.z) * k)
      if (k === 1 && !a.hit) {
        a.hit = true; w.stage.scene.remove(a.ball)
        w.stage.puff(a.to.x, a.to.z, 34, 1.8); w.sound.thump()
        w.end(w.begin('stick', Math.round(a.to.x * 100), Math.round(a.to.z * 100), { v: 1 }))
      }
    }
    if (a.t > 1.5) still(o)
  },
  key(w, o, a) {
    o.node.position.y = .35 * smooth(a.t * 5) * smooth((1.3 - a.t) * 5)
    o.node.rotation.x = a.t * 9
    if (Math.floor(a.t / .16) !== a.n) { a.n = Math.floor(a.t / .16); w.sound.click() }
    if (a.t < 1.3) return
    still(o)
    if (a.to && w.objs.includes(a.to) && idle(a.to)) { a.to.age = 9; a.to.act = { kind: 'march', t: 0 }; sparkle(w, a.to, .8, 14, GOLD) }
  },
  // 雪鼠：钻下去，拱出一道雪沟，从别处冒头；逮到第五次放烟花
  mole(w, o, a) {
    const DIVE = .16, t = a.t - DIVE
    if (t < 0) { o.node.position.set(a.from.x, -.6 * a.t / DIVE, a.from.z); return }
    const k = Math.min(1, t / a.len), x = a.from.x + (a.to.x - a.from.x) * k + Math.sin(k * Math.PI * 3) * .12, z = a.from.z + (a.to.z - a.from.z) * k
    if (k < 1) {
      o.node.visible = false
      const X = Math.round(x * 100), Z = Math.round(z * 100)
      if (!a.s) { a.s = w.begin('twig', X, Z, { v: 1 }); w.stage.puff(x, z, 14) } else w.move(a.s, X, Z)
      if (Math.random() < .5) w.stage.puff(x, z, 3)
      return
    }
    if (a.s) { w.end(a.s); a.s = null; w.stage.puff(o.x, o.z, 22, 1.4); w.sound.thump(); if (o.caught % 5 === 0) w.launch(o.x + .5, o.z) }
    const u = (t - a.len) / .3
    o.node.visible = true
    o.node.position.set(o.x, u < 1 ? -.6 * (1 - u) + Math.sin(Math.PI * u) * .3 : 0, o.z)
    if (u >= 1) still(o)
  },
  // 八音盒：开盖，小人升起来转圈
  box(w, o, a) {
    const end = TUNE_LEN + .7, up = smooth(a.t / .45) * smooth((end - a.t) / .4)
    o.node.lid.rotation.x = -1.9 * up
    o.node.doll.visible = up > .05; o.node.doll.position.y = .02 + .28 * up; o.node.doll.rotation.y = a.t * 3
    w.sound.hush()
    if (a.i < TUNE.length && a.t > a.next) {
      const [n, beats] = TUNE[a.i++]
      a.next += beats * BEAT
      w.sound.bell(n + 17, .1)
      w.stage.spark(o.x, .6, o.z, (Math.random() - .5) * .9, 1.1, (Math.random() - .5) * .3, 1.1, -.4, new THREE.Color().setHSL(n / 8, .8, .62))
    }
    if (a.t > end) still(o)
  },
  // 雪花球：晃一晃，换一个时辰
  globe(w, o, a) {
    const k = a.t / 1
    if (k >= 1) { still(o); sparkle(w, o, .4, 26, WHITE); w.sound.chime(); w.onPoke?.('globe'); return }
    o.node.position.set(o.x + Math.sin(a.t * 40) * .07, .5 * smooth(k * 5) * smooth((1 - k) * 5), o.z)
    o.node.rotation.z = Math.sin(a.t * 40 + 1) * .3
    if (Math.random() < .5) w.stage.spark(o.x + (Math.random() - .5) * .3, .9, o.z, (Math.random() - .5), .8, 0, .5, -2, WHITE)
  },
}

// 返回 true 表示这一帧已经由反应动画接管
export function stepLoot(w, o, dt) {
  if (o.act) { o.act.t += dt; STEP[o.act.kind](w, o, o.act); return true }
  if (o.fig === 'mole' && o.age > 1.2) { // 平时东张西望
    o.t = (o.t || 0) + dt
    o.node.rotation.y = o.yaw + Math.sin(o.t * 1.3) * Math.sin(o.t * .7) * .9
    o.node.position.y = -.07 + Math.sin(o.t * 2.1) * .05
  }
  return false
}

// 摆件被拿走时，清掉还在半空的东西
export function dropLoot(w, o) {
  if (o.act?.ball) w.stage.scene.remove(o.act.ball)
  if (o.act?.s) w.field.lift(o.act.s.pen)
}
