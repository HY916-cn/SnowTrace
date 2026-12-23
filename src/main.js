import { Field } from './field.js'
import { createStage } from './stage.js'
import { World, Player, HOVER, PRESS, yaw } from './world.js'
import { Visitors } from './visitors.js'
import { Sound } from './sound.js'
import { icon } from './icons.js'
import { layout, ink } from './glyph.js'
import { encode, encodeWithin, decode } from './codec.js'
import { develop, drawCard, fromFile, loadImage } from './polaroid.js'
import { TREASURES, poke } from './loot.js'
import { HAND, loadHand } from './fonts.js'
import * as M from './models.js'

const $ = s => document.querySelector(s)
const KEY = 'snowtrace', calm = matchMedia('(prefers-reduced-motion: reduce)').matches
document.documentElement.style.setProperty('--hand', HAND); loadHand('雪')
const touch = matchMedia('(hover: none)').matches
const canvas = $('#c'), field = new Field(), sound = new Sound(), stage = createStage(canvas, field)
const world = new World(stage, field, sound), visitors = new Visitors(world)
const player = new Player(world, () => afterPlay?.())

const TOOLS = [
  ['stick', '树枝'], ['broom', '扫帚'], null,
  ['ball', '滚雪球'], ['cat', '猫爪'], ['dog', '狗爪'], ['goose', '雁足'], ['boot', '靴子'], null,
  ['duck', '雪鸭'], ['rabbit', '雪兔'], ['pine', '小松树'], ['lantern', '冰灯'], ['firework', '烟花'], ['photo', '塞张相片'], null,
  ['undo', '撤销'], ['fresh', '新雪'],
]
const FOUND = { coin: '一枚硬币', bell: '一只铃铛', acorn: '一颗松果', mitten: '一只手套', key: '一把发条钥匙', mole: '一只雪鼠', box: '一个八音盒', globe: '一颗雪花球' }
const ITEMS = ['duck', 'rabbit', 'pine', 'lantern', 'firework']
const SKY = ['清晨', '白天', '黄昏', '夜晚'], WX = ['雪停了', '小雪', '大雪']

let tool = 'stick', sky = 1, weather = 1, pen = null, held = null, pointer = null, nextR = 128, idle = 0, letter = false, afterPlay = null, dirty = false

/* ---- 工具条 ---- */

const btn = {}
function button(bar, id, label, art, fn) {
  const b = document.createElement('button')
  b.type = 'button'; b.innerHTML = '<img alt="">'
  b.onclick = () => { sound.start(); fn() }
  btn[id] = b; $(bar).append(b); face(id, label, art)
}
// 指针始终显示，箭头尖就是落点；高分屏用两倍图
canvas.style.setProperty('--arrow', `image-set(url(${icon('arrow', 2)}) 1x, url(${icon('arrow', 4)}) 2x) 0 2, default`)
function face(id, label, art) { btn[id].setAttribute('aria-label', label); btn[id].firstChild.src = icon(art) }

for (const t of TOOLS) {
  if (!t) { $('#tools').append(Object.assign(document.createElement('span'), { className: 'gap' })); continue }
  const [id, label] = t
  button('#tools', id, label, id, { undo, fresh: () => { stopPlay(); stage.resetZoom(); world.fresh(); dirty = true }, photo: () => $('#file').click() }[id] || (() => { select(id); if (touch) toast(label, 1000) }))
}
button('#top', 'write', '代写', 'write', () => { if (form.hidden) openWrite(); else closeWrite() })
button('#top', 'replay', '回放', 'replay', replay)
button('#top', 'snap', '拍立得', 'snap', snap)
button('#top', 'shot', '截图', 'shot', screenshot)
button('#top', 'record', '录像', 'record', record)
button('#top', 'send', '寄出', 'send', send)
button('#top', 'sky', '', 'sky1', () => { setSky((sky + 1) % 4); toast(SKY[sky]) })
button('#top', 'wx', '', 'wx1', () => { setWeather((weather + 1) % 3); toast(WX[weather]) })
button('#top', 'fox', '', 'fox1', () => { const on = visitors.toggle(); localStorage.setItem(`${KEY}-fox`, +on); showFox(); toast(on ? '小动物会来串门' : '小动物不来了') })
button('#top', 'loot', '', 'loot1', () => { world.loot = !world.loot; localStorage.setItem(`${KEY}-loot`, +world.loot); showLoot(); toast(world.loot ? '雪下埋着东西，用扫帚找找' : '扫雪不会再扫出东西') })
button('#top', 'snd', '', 'snd1', () => { const on = sound.toggle(); face('snd', on ? '声音开' : '声音关', on ? 'snd1' : 'snd0') })
face('snd', '声音开', 'snd1')
function showFox() { face('fox', visitors.on ? '访客开' : '访客关', visitors.on ? 'fox1' : 'fox0') }
visitors.on = localStorage.getItem(`${KEY}-fox`) !== '0'; showFox()
function showLoot() { face('loot', world.loot ? '掉落物开' : '掉落物关', world.loot ? 'loot1' : 'loot0') }
world.loot = localStorage.getItem(`${KEY}-loot`) !== '0'; showLoot()
world.onStack = n => { if (n < 3 && !player.on) toast(n === 1 ? '抓住它能接着滚；再滚一颗，拖到它上面' : '再来一颗就是雪人', 2600) }
world.onFind = fig => toast(`扫出${FOUND[fig]}，点点看；再扫一下就清掉`, 3200)
world.onPoke = (fig, v) => {
  if (fig === 'globe') { setSky((sky + 1) % 4); toast(SKY[sky]) }
  else toast({ coin: v ? '正面' : '反面', key: '摆一只雪鸭或雪兔，再来拧它', mole: v % 5 ? `逮到 ${v} 次，又溜了` : `逮到 ${v} 次，它给你放烟花` }[fig], 2200)
}

function setSky(i, now) { sky = i; stage.setSky(i, now); face('sky', SKY[i], `sky${i}`) }
function setWeather(i) { weather = i; stage.setWeather(i); face('wx', WX[i], `wx${i}`) }

const cursors = {}
function select(id) {
  tool = id; closeWrite()
  shown.placed = null
  for (const [k, b] of Object.entries(btn)) if (M.cursors[k] || ITEMS.includes(k)) b.setAttribute('aria-pressed', k === id)
}
function cursorOf(id) {
  if (id === 'twig') id = 'stick'
  if (!cursors[id]) {
    cursors[id] = id === 'ball' ? M.snowball() : id === 'duck' || id === 'rabbit' ? M.mold(id) : ITEMS.includes(id) ? M.figure(id) : M.cursors[id]()
    if (id === 'ball') cursors[id].scale.setScalar(.16)
    cursors[id].rotation.order = 'YXZ'
    cursors[id].visible = false
    stage.scene.add(cursors[id])
  }
  return cursors[id]
}

let toastTimer
function toast(text, ms = 1800) {
  const t = $('#toast')
  t.textContent = text; t.hidden = false
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms)
}

/* ---- 落笔 ---- */

const objAt = (e, fig) => {
  let n = stage.hit(e.clientX, e.clientY, world.objs.filter(o => o.fig === fig).map(o => o.node))
  while (n && !n.userData.obj) n = n.parent
  return n?.userData.obj
}
// 扫出来的小物件个头小，点在旁边一点也算；拿着扫帚时直接扫走
const lootAt = e => {
  if (tool === 'broom') return
  const list = world.objs.filter(o => TREASURES.includes(o.fig) && o.node.visible), p = stage.pick(e.clientX, e.clientY)
  let n = stage.hit(e.clientX, e.clientY, list.map(o => o.node))
  while (n && !n.userData.obj) n = n.parent
  return n?.userData.obj || (p && list.find(o => Math.hypot(o.x - p.x, o.z - p.z) < (e.pointerType === 'touch' ? .45 : .3)))
}
const int = v => Math.round(v * 100)

/* 触屏：drop 为正按着、松手才放下的摆件；第二指紧跟着落下时取消第一指的笔画，双指轻点即撤销；手写笔在用时忽略手掌 */
let drop = null, twin = null, downAt = 0, stylus = -1e9
function cancelTouch() {
  if (pen) { world.end(pen.s); world.undo(); pen = null }
  drop = null; pointer = null
}
function put() {
  world.place({ fig: tool, x: int(pointer.x), z: int(pointer.z), r: nextR })
  nextR = Math.random() * 256 | 0
  shown.placed = pointer // 移开之前收起光标，露出刚放好的东西
  shown.hide = tool === 'duck' || tool === 'rabbit' ? PRESS : .3
  dirty = true
}

canvas.addEventListener('pointerdown', e => {
  const now = performance.now(), finger = e.pointerType === 'touch'
  if (e.pointerType === 'pen') { stylus = now; if (pen?.finger || drop) cancelTouch() }
  if (finger && now - stylus < 1500) return
  if (finger && (pen?.finger || drop) && now - downAt < 300) {
    cancelTouch(); twin = { at: now, moved: false, pts: new Map([[e.pointerId, [e.clientX, e.clientY]]]) }
    return
  }
  if (drop) return
  if (held && e.pointerType === 'touch' && held.pts.size < 2) { canvas.setPointerCapture(e.pointerId); held.pts.set(e.pointerId, [e.clientX, e.clientY]); grip(); return }
  if (e.button || pen || held) return
  sound.start(); $('#toast').hidden = true
  if (note) {
    canvas.setPointerCapture(e.pointerId); document.activeElement.blur()
    held = { o: note, sx: e.clientX, sy: e.clientY, turn: onHandle(e), moved: false, pts: new Map([[e.pointerId, [e.clientX, e.clientY]]]) }
    grip(); return
  }
  closeWrite()
  if (player.on) { player.skip(); return }
  canvas.setPointerCapture(e.pointerId)
  pointer = stage.pick(e.clientX, e.clientY); idle = 0
  const card = objAt(e, 'card')
  if (card) {
    held = { o: card, sx: e.clientX, sy: e.clientY, turn: onCorner(e, card), moved: false, pts: new Map([[e.pointerId, [e.clientX, e.clientY]]]) }
    grip(); return
  }
  const loot = lootAt(e)
  if (loot) { if (poke(world, loot)) dirty = true; return }
  const ball = tool === 'ball' && objAt(e, 'ball')
  if (!pointer && !ball) return
  dirty = true; downAt = now
  if (ITEMS.includes(tool)) {
    if (finger) { drop = { id: e.pointerId }; shown.placed = null; shown.hide = 0; canvas.className = '' } else put()
  }
  else {
    const { x, z } = ball || pointer
    // dx, dz：抓住雪球时，指尖与雪球落地点之间的偏移
    pen = { s: world.begin(tool, int(x), int(z), { g: world.group++ }), x, z, id: e.pointerId, finger, dx: pointer ? pointer.x - x : 0, dz: pointer ? pointer.z - z : 0 }
  }
})

canvas.addEventListener('pointermove', e => {
  idle = 0
  if (e.pointerType === 'pen') stylus = performance.now()
  if (twin) {
    const p = twin.pts.get(e.pointerId)
    if (!p) twin.pts.set(e.pointerId, [e.clientX, e.clientY]); else if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 14) twin.moved = true
    return
  }
  if (drop) { if (e.pointerId === drop.id) pointer = stage.pickEdge(e.clientX, e.clientY); return }
  if (held) {
    if (!held.pts.has(e.pointerId)) return
    held.pts.set(e.pointerId, [e.clientX, e.clientY])
    if (Math.hypot(e.clientX - held.sx, e.clientY - held.sy) > 6 || held.pts.size > 1) held.moved = true
    if (held.moved) handle()
    return
  }
  const last = (pen ? stage.pickEdge : stage.pick)(e.clientX, e.clientY)
  pointer = last && { ...last }
  if (note) { canvas.className = onHandle(e) ? 'turn' : 'grab'; return }
  if (!pen) { const card = objAt(e, 'card'); canvas.className = card ? (onCorner(e, card) ? 'turn' : 'grab') : (tool === 'ball' && objAt(e, 'ball')) ? 'grab' : lootAt(e) ? 'poke' : ''; return }
  if (e.pointerId !== pen.id) return
  const batch = e.getCoalescedEvents?.() || [] // 有的浏览器会返回空列表
  for (const c of batch.length ? batch : [e]) {
    const p = stage.pickEdge(c.clientX, c.clientY)
    // 轻微跟随平滑，去掉手抖
    pen.x += (p.x - pen.dx - pen.x) * .65; pen.z += (p.z - pen.dz - pen.z) * .65
    if (!pen.s.mesh || !overBall(e)) trail(pen.x, pen.z, .055)
  }
})

/* 相片：拖中间挪动，拖角缩放并旋转，双指同时做这三件事，滚轮缩放。代写的预览用同一套手势，只是不旋转 */

function onCorner(e, o) {
  const p = stage.hitPoint(e.clientX, e.clientY, o.node), q = p && o.node.spin.worldToLocal(p.clone())
  return !!q && Math.abs(q.x) > .33 && Math.abs(q.z) > .42
}
// 当前手势的中心、跨度与角度：单指以相片中心为轴，双指取两指之间
function span() {
  const [p, q] = [...held.pts.values()], o = held.o, c = q ? p : stage.toScreen(o.x, o === note ? 0 : .4 * o.ev.k, o.z), t = q || p
  const mid = q ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : p
  return { len: Math.max(12, Math.hypot(t[0] - c[0], t[1] - c[1])), ang: Math.atan2(t[1] - c[1], t[0] - c[0]), at: stage.pickEdge(...mid) }
}
function grip() { held.ref = { ...span(), k: held.o.ev.k, a: held.o.ev.a, x: held.o.x, z: held.o.z } }
function handle() {
  const { o, ref, turn, pts } = held, now = span(), two = pts.size > 1
  if (o === note) {
    if (two || turn) o.ev.k = ref.k * now.len / ref.len
    if (two || !turn) { o.x = ref.x + now.at.x - ref.at.x; o.z = ref.z + now.at.z - ref.at.z }
    o.set = true; settle(); return
  }
  if (two || turn) world.poseCard(o, ref.a - (now.ang - ref.ang), ref.k * now.len / ref.len)
  if (two || !turn) world.moveCard(o, clamp(ref.x + now.at.x - ref.at.x, 11.5), clamp(ref.z + now.at.z - ref.at.z, 7))
  o.node.position.y = .22; dirty = true
}
const clamp = (v, m) => Math.max(-m, Math.min(m, v))
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const d = e.deltaY || e.deltaX
  if (note && !held) { note.ev.k *= Math.exp(-d * (e.ctrlKey ? .01 : .0015)); note.set = true; settle(); return }
  const o = !pen && !held && objAt(e, 'card')
  if (!o) return
  if (e.shiftKey) world.poseCard(o, o.ev.a + d * .003); else world.poseCard(o, o.ev.a, o.ev.k * Math.exp(-d * (e.ctrlKey ? .01 : .0015)))
  dirty = true
}, { passive: false })

// 滚着的雪球碰到另一颗：看画面上指着谁，或地面上挨着谁
function overBall(e) {
  const hit = objAt(e, 'ball'), o = hit?.balls.length < 3 ? hit : world.stackAt(pen.x, pen.z, .1)
  if (o || pen.s.over) world.hold(pen.s, o)
  return o
}

const side = x => clamp(x / (stage.area().w / 2 || 1), 1) // 画面左右，供声像使用
function trail(x, z, min) {
  const p = pen.s.ev.p, d = Math.hypot(x - p.at(-2) / 100, z - p.at(-1) / 100)
  if (d < min) return
  world.move(pen.s, int(x), int(z))
  sound.rub(d, tool, pen.s.pen.steps, side(x))
  if (Math.random() < .5) stage.puff(x, z, tool === 'broom' ? 5 : 2, tool === 'broom' ? 1.3 : .7)
}

function lift(e) {
  if (twin) {
    if (e.type === 'pointerup' && !twin.moved && performance.now() - twin.at < 350) undo()
    twin = null; return
  }
  if (drop) {
    if (e.pointerId === drop.id) { drop = null; if (e.type === 'pointerup' && pointer) put() }
    return
  }
  if (held) {
    if (!held.pts.delete(e.pointerId)) return
    if (held.pts.size) { held.turn = false; grip(); return } // 抬起一指后，剩下的一指继续拖动
    const { o, moved } = held
    held = null
    if (o === note) { // 点一下空处，字就挪到那里
      const p = !moved && e.type === 'pointerup' && stage.pick(e.clientX, e.clientY)
      if (p && !inNote(p)) { o.x = p.x; o.z = p.z; o.set = true; settle() }
      return
    }
    if (moved) { o.node.position.y = 0; sound.thump(); stage.puff(o.x, o.z, 8) }
    else if (e.type === 'pointerup') openPhoto({ o, img: o.ev.img, text: o.ev.text })
    return
  }
  if (!pen || e.pointerId !== pen.id) return
  if (pointer && !pen.s.over) trail(pointer.x - pen.dx, pointer.z - pen.dz, .02)
  world.end(pen.s)
  if (pen.s.mesh) { shown.placed = pointer; shown.hide = .4 }
  if (pen.s.ev.p.length === 2) { sound.dab(tool, side(pen.x)); stage.puff(pen.x, pen.z, 5) }
  pen = null
}
canvas.addEventListener('pointerup', lift)
canvas.addEventListener('pointercancel', lift)
canvas.addEventListener('pointerleave', () => { if (!pen) pointer = null })
canvas.addEventListener('contextmenu', e => e.preventDefault())

function undo() {
  if (pen) return
  if (player.on) player.skip()
  if (world.undo()) { sound.poof(); dirty = true }
}
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !e.isComposing) closeWrite()
  if (e.target.matches('input')) return
  if (note && e.key === 'Enter' && e.target === document.body) form.requestSubmit()
  if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo() }
})

/* ---- 代写、回放、寄信 ---- */

function stopPlay() { if (player.on) player.skip() }
function play(events, seconds, extra, done) {
  afterPlay = () => { afterPlay = null; dirty = true; done?.() }
  player.start(events, seconds, extra)
  if (calm) player.skip()
}
function inscribe(ev, done) {
  stopPlay()
  if (pen) { world.end(pen.s); pen = null }
  if (ev.length) play(ev, Math.min(12, 1.5 + ev.length * .22), { g: world.group++ }, done)
}

// 代写：边输入边在雪上预览，摆好位置和大小再落笔。note 为预览中的字
const form = $('#write'), guide = M.guide()
let note = null, draft = 0
stage.scene.add(guide)
function openWrite() { stage.resetZoom(); form.hidden = false; form.t.focus(); hinted = false; sketch() }
function closeWrite() {
  if (form.hidden) return
  if (held?.o === note) held = null
  draft++; note = null; form.hidden = true; canvas.className = ''; form.t.blur()
}
let hinted = false
async function sketch() {
  const id = ++draft, area = stage.area(), l = await layout(form.t.value, area)
  if (id !== draft) return
  if (!l?.strokes.length) { note = null; return }
  const old = note
  // 摆弄过之后继续打字，位置与字号保持不变
  note = { ...l, x: old?.x ?? area.cx, z: old?.z ?? area.cz, set: old?.set, ev: { a: 0, k: old?.set ? old.ev.k * old.size / l.size : .8 } }
  if (held && held.o === old) held = null
  guide.draw(note); settle()
  if (!hinted) { hinted = true; toast('拖动选位置，拖角调大小', 3200) }
}
// 整块字留在画面里适合写字的范围内，字号不小于看得清的下限
function settle() {
  const a = stage.area(), w = a.w * 1.05, d = a.d * 1.1, most = Math.min(w / note.w, d / note.d)
  const k = note.ev.k = Math.max(Math.min(most, .9 / note.size), Math.min(most, note.ev.k))
  note.x = a.cx + clamp(note.x - a.cx, (w - note.w * k) / 2); note.z = a.cz + clamp(note.z - a.cz, (d - note.d * k) / 2)
  guide.put(note.x, note.z, k)
}
const inNote = p => Math.abs(p.x - note.x) < note.w * note.ev.k / 2 && Math.abs(p.z - note.z) < note.d * note.ev.k / 2
function onHandle(e) {
  const w = note.w * note.ev.k / 2, d = note.d * note.ev.k / 2, c = stage.toScreen(note.x, 0, note.z)
  return [[-w, -d], [w, -d], [w, d], [-w, d]].some(([x, z]) => {
    const p = stage.toScreen(note.x + x, 0, note.z + z)
    return Math.hypot(e.clientX - p[0], e.clientY - p[1]) < Math.min(e.pointerType === 'touch' ? 32 : 20, Math.hypot(p[0] - c[0], p[1] - c[1]) * .5)
  })
}
form.t.oninput = e => { if (!e.isComposing) sketch() }
form.t.addEventListener('compositionend', sketch)
form.onsubmit = async e => {
  e.preventDefault()
  await sketch()
  if (!note) return
  const ev = ink(note, note.x, note.z, note.ev.k)
  form.t.value = ''; closeWrite()
  inscribe(ev, () => sound.chime())
}

function replay() {
  stopPlay()
  const ev = world.live().filter(e => !e.v)
  if (!ev.length) return toast('雪地还是空的')
  world.events = []; world.rebuild()
  play(ev, 12)
}

async function send() {
  stopPlay()
  const all = world.live().filter(e => !e.v), ev = all.filter(e => e.fig !== 'card')
  if (!ev.length) return toast('先在雪上写点什么')
  // 剪贴板写入必须在点击手势内发起，因此把编码过程作为 Promise 交给它
  const base = `${location.origin}${location.pathname}#`
  let lost = 0
  const url = encodeWithin({ events: ev, sky, weather }, 8000 - base.length).then(r => { lost = r.lost; return base + r.text })
  try {
    if (navigator.clipboard?.write && window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': url.then(u => new Blob([u], { type: 'text/plain' })) })])
    else await navigator.clipboard.writeText(await url)
    toast(lost ? `链接已复制；雪地太满，略去了最早的 ${lost} 笔` : ev.length < all.length ? '链接已复制，相片留在你这里' : '链接已复制，对方会看到你一笔笔写下', 3200)
  } catch { // 剪贴板不可用时，把链接选中供手动复制
    const box = $('#link'), input = box.querySelector('input')
    input.value = await url
    if (!box.open) box.showModal()
    input.focus(); input.select()
    toast(lost ? `复制这个链接；雪地太满，略去了最早的 ${lost} 笔` : '复制这个链接发给对方', 3200)
  }
}

/* ---- 拍立得 ---- */

function dropCard(img, text = '', fresh = false) {
  const a = stage.area(), r = () => Math.random() - .5
  world.place({ fig: 'card', x: int(r() * a.w * .75), z: int(a.cz + a.d * (.24 + Math.random() * .2)), r: Math.random() * 256 | 0, img, text, fresh })
  dirty = true
}
// 只留雪地本身：收起手里的道具再画一帧，须在同一任务内读取画布
function cleanFrame(k) {
  for (const c of [...Object.values(cursors), guide]) c.visible = false
  stage.render(0)
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = canvas.width * k; c.height = canvas.height * k
  g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0, c.width, c.height)
  return c
}
function flash() { const f = $('#flash'); sound.shutter(); f.className = ''; void f.offsetWidth; f.className = 'go' }
function snap() {
  if (player.on) player.skip()
  const small = cleanFrame(1 / stage.px), img = develop(small, small.width, small.height, false)
  flash()
  setTimeout(() => openPhoto({ img, text: '' }), 380)
}
// 整屏画面存成图片，至少放大到 1920 像素宽，像素边缘保持锐利
function screenshot() {
  const c = cleanFrame(Math.max(1, Math.ceil(1920 / canvas.width)))
  flash()
  c.toBlob(b => download(b, 'SnowTrace-screenshot.png'))
}
async function addPhotos(files) {
  const list = [...files].filter(f => f.type.startsWith('image/')).slice(0, 6)
  for (const f of list) {
    try { const img = await fromFile(f); if (list.length === 1) openPhoto({ img, text: '' }); else dropCard(img, '', true) } catch { toast('这张图片打不开') }
  }
}
$('#file').onchange = e => { addPhotos(e.target.files); e.target.value = '' }
addEventListener('dragover', e => e.preventDefault())
addEventListener('drop', e => { e.preventDefault(); if (!dlg.open) addPhotos(e.dataTransfer.files) })

// 相片窗口：刚拍好的（没有 o）与已经在雪地里的（o）共用
const dlg = $('#photo'), caption = dlg.querySelector('input')
let open = null
async function openPhoto(p) {
  const { o } = p, face = await drawCard(document.createElement('canvas'), await loadImage(p.img), '', 2)
  if (dlg.open) return
  open = p
  if (o) { o.veil = 0; o.node.veil.visible = false }
  dlg.querySelector('img').src = face.toDataURL()
  dlg.querySelector('.print').classList.toggle('new', !o)
  dlg.querySelector('[data-a=keep]').textContent = o ? '放回' : '放进雪地'
  dlg.querySelector('[data-a=toss]').textContent = o ? '收走' : '丢弃'
  caption.value = p.text
  dlg.showModal()
  // 电脑上可以直接打字；触屏先不弹键盘，点一下空白处再写
  const first = matchMedia('(hover: hover)').matches ? caption : dlg.querySelector('[data-a=keep]')
  first.focus()
}
dlg.onclick = async e => {
  const a = e.target === dlg ? 'keep' : e.target.dataset.a
  if (a === 'save') {
    const c = await drawCard(document.createElement('canvas'), await loadImage(open.img), caption.value.trim(), 5)
    c.toBlob(b => download(b, 'SnowTrace-photo.png'))
  } else if (a) { open.toss = a === 'toss'; dlg.close() }
}
caption.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) dlg.close() }
dlg.onclose = () => {
  const { o, img, toss } = open, text = caption.value.trim()
  open = null
  if (!o) { if (toss) sound.poof(); else { dropCard(img, text); toast('拖动能挪，拖角能缩放旋转，点开能改字', 3600) } return }
  if (!world.objs.includes(o)) return
  if (toss) world.removeCard(o); else { o.ev.text = text; o.paint() }
  dirty = true
}

// 触屏上用系统的分享面板，可以直接存进相册；不支持时下载文件
async function download(blob, name) {
  const files = [new File([blob], name, { type: blob.type })]
  if (touch && navigator.canShare?.({ files })) {
    try { return await navigator.share({ files }) } catch (e) { if (e.name === 'AbortError') return }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

/* ---- 录像 ---- */

let rec = null
function record() {
  if (rec) { rec.stop(); return }
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t))
  if (!type || !canvas.captureStream) return toast('这个浏览器不支持录像')
  const stream = canvas.captureStream(30), chunks = []
  for (const t of sound.tap.stream.getAudioTracks()) stream.addTrack(t)
  rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 })
  rec.ondataavailable = e => chunks.push(e.data)
  rec.onstop = () => {
    rec = null; btn.record.classList.remove('rec'); face('record', '录像', 'record')
    stream.getVideoTracks().forEach(t => t.stop())
    download(new Blob(chunks, { type }), `SnowTrace.${type.includes('mp4') ? 'mp4' : 'webm'}`)
  }
  rec.start(500); btn.record.classList.add('rec'); face('record', '停止录像', 'record')
}

/* ---- 主循环 ---- */

const shown = { y: .4, head: 0, hide: 0 }
function drawCursor(dt) {
  shown.hide -= dt
  if (shown.placed && !(pointer && Math.hypot(pointer.x - shown.placed.x, pointer.z - shown.placed.z) < .6)) shown.placed = null
  const free = !shown.placed && pointer && !held && !note && !dlg.open && !canvas.className && shown.hide <= 0
  const at = player.on ? player.at : pen ? { tool, x: pen.x, z: pen.z, down: true } : free ? { tool, x: pointer.x, z: pointer.z } : null
  const id = at && (at.tool === 'twig' ? 'stick' : at.tool)
  for (const [k, c] of Object.entries(cursors)) c.visible = k === id
  if (!at) return
  const c = cursorOf(id), ink = at.down ? (pen?.s || player.s)?.pen : null
  c.visible = !(id === 'ball' && at.down)
  let { x, z } = at, y = at.down ? (id === 'stick' ? -.1 : 0) : .3, hop = 0, head = 0, roll = 0

  if (ITEMS.includes(id)) { y = HOVER; c.rotation.y = yaw(id, nextR) }
  else if (id === 'ball') y = .5
  else if (ink?.t.print) { // 朝行进方向，左右脚交替迈到下一个落点
    const { t, fx, fz, side } = ink
    head = Math.atan2(-fx, -fz)
    if (ink.printed) {
      const k = Math.min(1, ink.acc / t.step), off = id === 'goose' ? 0 : t.off * side * (2 * k * k * (3 - 2 * k) - 1)
      x = ink.x - fz * off; z = ink.z + fx * off
      hop = Math.sin(Math.PI * k) * (id === 'goose' ? .05 : .26)
      if (id === 'goose') { c.walk((k + (side + 1) / 2) * Math.PI); roll = side * Math.sin(Math.PI * k) * .08 }
    }
  } else if (ink) roll = id === 'broom' ? Math.sin(ink.len * 5) * .3 : Math.sin(ink.len * 9) * .07
  if (id === 'goose' && !ink) c.walk(null)

  const ease = 1 - Math.exp(-dt * 22)
  shown.y += (y - shown.y) * ease
  shown.head += Math.atan2(Math.sin(head - shown.head), Math.cos(head - shown.head)) * ease
  c.position.set(x, shown.y + hop, z)
  if (!ITEMS.includes(id)) c.rotation.set(0, id === 'ball' ? 0 : shown.head, roll)
}

let prev = performance.now(), saveIn = 2
function frame(now) {
  update(Math.min(.05, (now - prev) / 1000))
  prev = now
  requestAnimationFrame(frame)
}
function update(dt) {
  if (!pen) idle += dt
  if (player.on) { const at = player.tick(dt); if (at?.down) sound.rub(at.len, at.tool, player.s?.pen.steps, side(at.x)) }
  world.tick(dt, weather)
  if (!calm) visitors.tick(dt, stage.area().w / 2 + .8, pointer, idle)
  sound.tick(weather, stage.night)
  drawCursor(dt); guide.visible = !!note
  stage.render(dt)
  if ((saveIn -= dt) < 0) { saveIn = 2; if (dirty && !letter && !player.on && !pen) { dirty = false; world.save(KEY) } }
}
const persist = () => { if (!letter && !player.on) world.save(KEY) }
addEventListener('pagehide', persist)
document.addEventListener('visibilitychange', () => { if (document.hidden) persist() })
addEventListener('resize', () => { stage.resize(); if (note) settle() })
// 屏幕键盘盖住的高度，相片窗口据此上移
const vv = window.visualViewport
vv?.addEventListener('resize', () => document.documentElement.style.setProperty('--kb', `${vv.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - vv.height))}px`))
addEventListener('hashchange', () => location.reload())

/* ---- 开场 ---- */

async function start() {
  const h = new Date().getHours()
  setWeather(1); setSky(h >= 5 && h < 9 ? 0 : h >= 9 && h < 16 ? 1 : h >= 16 && h < 19 ? 2 : 3, true); select('stick')
  requestAnimationFrame(frame)
  if (location.hash.length > 1) {
    try {
      const l = await decode(location.hash.slice(1))
      letter = true
      setSky(l.sky, true); setWeather(l.weather)
      stage.fit(l.events.flatMap(e => e.fig ? [[e.x / 100, e.z / 100]] : Array.from({ length: e.p.length / 2 }, (_, i) => [e.p[i * 2] / 100, e.p[i * 2 + 1] / 100])))
      toast('有人在雪上给你留了字')
      play(l.events, 12, {}, () => toast('接着写点什么吧', 2600))
      return
    } catch { toast('这封信被雪打湿了，看不清') }
  }
  if (world.load(KEY)) { world.group = Date.now(); return }
  const area = stage.area()
  inscribe(ink(await layout('SnowTrace', area), area.cx, area.cz), () => toast('按住拖动，写点什么', 4000))
}
start()

if (import.meta.env.DEV) window.__snow = { step: s => { for (; s > 0; s -= 1 / 60) update(1 / 60) }, world, stage, visitors, player, field, select, setSky, setWeather, snap, encode }
