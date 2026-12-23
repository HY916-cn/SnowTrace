// 全部低模都由基本体拼成，合并为一个带顶点色的网格。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const SNOW = '#f4f6fc', COAL = '#23283a', CARROT = '#ee7f2d', RED = '#cf3b34', WOOD = '#7a4f35'

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n)
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)
const cone = (r, h, n = 7) => new THREE.ConeGeometry(r, h, n)

// part = [几何体, 颜色, 位置, 旋转, 缩放]
function merge(parts) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color()
  return mergeGeometries(parts.map(([geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.applyMatrix4(m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...s)))
    g.deleteAttribute('uv')
    c.set(color)
    const n = g.attributes.position.count, col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }))
}

// 表面撒一层像素噪点，让模型和雪面质感一致
export const matte = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })
matte.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;')
    .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 vq = floor(vO * 26.); diffuseColor.rgb *= .92 + .1 * fract(sin(dot(vq, vec3(12.9, 78.2, 37.7))) * 43758.5);')
}
const lit = color => new THREE.MeshBasicMaterial({ color })

function mesh(parts) {
  const m = new THREE.Mesh(merge(parts), matte)
  m.castShadow = m.receiveShadow = true
  return m
}

/* ---------- 雪地摆件 ---------- */

const duckGeo = () => merge([
  [ball(.4), SNOW, [.05, .3, 0], [0, 0, 0], [1.2, .78, .8]],
  [ball(.25), SNOW, [-.33, .72, 0]],
  [cone(.16, .34, 6), SNOW, [.52, .48, 0], [0, 0, -.9]],
  [box(.24, .07, .17), SNOW, [-.6, .68, 0], [0, 0, .06]],
  [ball(.045, 0), COAL, [-.47, .8, .17]], [ball(.045, 0), COAL, [-.47, .8, -.17]],
  [ball(.22), SNOW, [.1, .36, .27], [0, 0, -.25], [1.25, .7, .45]], [ball(.22), SNOW, [.1, .36, -.27], [0, 0, -.25], [1.25, .7, .45]],
])
const rabbitGeo = () => merge([
  [ball(.38), SNOW, [.1, .3, 0], [0, 0, 0], [1.15, .85, .82]],
  [ball(.25), SNOW, [-.32, .56, 0]],
  [ball(.13), SNOW, [-.2, .98, .1], [.12, 0, -.3], [.55, 2, .42]], [ball(.13), SNOW, [-.2, .98, -.1], [-.12, 0, -.3], [.55, 2, .42]],
  [ball(.12), SNOW, [.54, .34, 0]],
  [ball(.045, 0), RED, [-.47, .63, .15]], [ball(.045, 0), RED, [-.47, .63, -.15]],
  [ball(.13), SNOW, [-.24, .1, .16], [0, 0, 0], [1.4, .7, .8]], [ball(.13), SNOW, [-.24, .1, -.16], [0, 0, 0], [1.4, .7, .8]],
])
const pineParts = () => [
  [cyl(.08, .1, .3, 5), WOOD, [0, .15, 0]],
  [cone(.5, .6, 7), '#2f6650', [0, .5, 0]], [cone(.4, .55, 7), '#38765b', [0, .85, 0], [0, .4, 0]], [cone(.28, .5, 7), '#438a69', [0, 1.2, 0], [0, .9, 0]],
  [cone(.35, .2, 7), SNOW, [0, .74, 0]], [cone(.27, .2, 7), SNOW, [0, 1.08, 0], [0, .4, 0]], [cone(.18, .24, 7), SNOW, [0, 1.36, 0], [0, .9, 0]],
]

const once = f => { let v; return () => (v ??= f()) }
const G = {
  duck: once(duckGeo), rabbit: once(rabbitGeo), pine: once(() => merge(pineParts())),
  // 埋在雪下的小物件
  coin: once(() => merge([[cyl(.2, .2, .05, 10), '#f2c53d', [0, .2, 0], [1.2, 0, 0]], [box(.08, .08, .07), '#a87a1c', [0, .2, 0], [-.37, 0, 0]]])),
  bell: once(() => merge([[cone(.2, .34, 8), '#f2c53d', [0, .2, 0]], [cyl(.21, .22, .06, 8), '#d99f2b', [0, .06, 0]], [ball(.06, 0), COAL, [0, .02, .1]], [box(.24, .1, .07), RED, [0, .39, 0]]])),
  acorn: once(() => merge([0, 1, 2, 3, 4].map(i => [cone(.21 - i * .035, .17, 7), i % 2 ? '#8a5a3a' : '#a9713f', [0, .08 + i * .085, 0], [0, i * .45, 0]]))),
  mitten: once(() => merge([[ball(.18), RED, [0, .12, -.08], [0, 0, 0], [1, .55, 1.35]], [ball(.09), RED, [.19, .1, .02], [0, -.5, 0], [1.3, .6, .8]], [cyl(.15, .15, .14, 8), SNOW, [0, .12, .2], [1.57, 0, 0], [1, 1, .65]]])),
  key: once(() => merge([[new THREE.TorusGeometry(.12, .035, 5, 8), '#8fb4e0', [-.18, .17, 0], [.5, 0, 0]], [box(.36, .05, .05), '#8fb4e0', [.1, .17, 0]], [box(.05, .12, .05), '#8fb4e0', [.26, .11, 0]], [box(.05, .09, .05), '#8fb4e0', [.16, .13, 0]]])),
  mole: once(() => merge([
    [ball(.27), '#8a6248', [0, .2, 0], [0, 0, 0], [1, 1.25, .95]], [ball(.15), '#e9d3bd', [0, .14, .16], [0, 0, 0], [1, 1.3, .7]],
    [ball(.075, 0), '#f08fa0', [0, .34, .28]], [ball(.04, 0), COAL, [.1, .43, .2]], [ball(.04, 0), COAL, [-.1, .43, .2]],
    [ball(.08), '#7a5540', [.17, .5, 0]], [ball(.08), '#7a5540', [-.17, .5, 0]],
    [ball(.075), '#f3b8ad', [.2, .12, .22], [0, 0, 0], [1.2, .6, 1.2]], [ball(.075), '#f3b8ad', [-.2, .12, .22], [0, 0, 0], [1.2, .6, 1.2]],
  ])),
}
const lanternGeo = once(() => merge([
  [cyl(.34, .38, .1, 8), SNOW, [0, .05, 0]],
  ...[0, 1, 2, 3].map(i => [box(.07, .46, .07), '#b9d6ee', [Math.cos(i * Math.PI / 2 + .78) * .27, .32, Math.sin(i * Math.PI / 2 + .78) * .27]]),
  [cyl(.34, .3, .1, 8), '#d6e6f6', [0, .58, 0]], [cone(.3, .2, 8), SNOW, [0, .72, 0]],
]))
const flameMat = lit('#ffcf7a')
export const glowMats = [flameMat]

export function figure(name) {
  const g = new THREE.Group()
  if (name === 'lantern') {
    const m = new THREE.Mesh(lanternGeo(), matte)
    m.receiveShadow = true
    const f = new THREE.Mesh(cyl(.17, .19, .4, 6), flameMat)
    f.position.y = .32
    g.add(m, f)
    return g
  }
  if (name === 'firework') return firework()
  if (name === 'box') return musicBox()
  if (name === 'globe') return globe()
  const m = new THREE.Mesh(G[name](), matte)
  m.castShadow = m.receiveShadow = true
  g.add(m)
  return g
}

// 八音盒：盖子绕后沿打开，小人平时藏在盒里
function musicBox() {
  const g = new THREE.Group()
  g.add(mesh([[box(.5, .26, .36), '#b8433f', [0, .13, 0]], [box(.52, .05, .38), '#f2c53d', [0, .04, 0]], [box(.09, .1, .03), '#f2c53d', [0, .2, .19]], [cyl(.03, .03, .14, 5), '#d99f2b', [.31, .14, 0], [0, 0, 1.57]]]))
  g.lid = new THREE.Group(); g.lid.position.set(0, .26, -.18)
  g.lid.add(mesh([[box(.52, .07, .38), '#cf5a50', [0, .035, .18]], [box(.3, .02, .16), '#f2c53d', [0, .075, .18]]]))
  g.doll = mesh([[cone(.13, .16, 8), '#f08fa0', [0, .1, 0]], [cyl(.03, .04, .12, 5), '#f7c4cc', [0, .2, 0]], [ball(.06), '#f3c199', [0, .3, 0]], [ball(.035, 0), WOOD, [0, .37, 0]], [box(.26, .025, .025), '#f3c199', [0, .22, 0], [0, 0, .5]]])
  g.doll.visible = false
  g.add(g.lid, g.doll)
  return g
}

const glass = new THREE.MeshLambertMaterial({ color: '#cfe9ff', transparent: true, opacity: .38 })
function globe() {
  const g = new THREE.Group(), dome = new THREE.Mesh(ball(.27, 2), glass)
  dome.position.y = .36
  g.add(mesh([[cyl(.22, .27, .16, 10), WOOD, [0, .08, 0]], [cyl(.2, .2, .05, 10), SNOW, [0, .19, 0]], [cone(.12, .18, 6), '#2f6650', [0, .32, 0]], [cone(.09, .16, 6), '#438a69', [0, .43, 0]], [ball(.035, 0), '#f2c53d', [0, .53, 0]]]), dome)
  return g
}

const firework = () => mesh([[cyl(.09, .09, .4, 6), RED, [0, .42, 0]], [cone(.13, .18, 6), '#f2c53d', [0, .7, 0]], [cyl(.02, .02, .6, 4), WOOD, [.09, .2, 0]]])

// 雪夹：沿 z 向把模型切成两半，合拢后再张开
export function mold(name) {
  const src = G[name](), pos = src.attributes.position, color = name === 'duck' ? '#f2b632' : '#ec8aa0'
  const g = new THREE.Group(), halves = [1, -1].map(side => {
    const v = []
    for (let i = 0; i < pos.count; i += 3) {
      if ((pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) * side < 0) continue
      for (let k = 0; k < 3; k++) v.push(pos.getX(i + k) * 1.12, (pos.getY(i + k) - .4) * 1.1 + .43, pos.getZ(i + k) * 1.14)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    geo.computeVertexNormals()
    const c = new THREE.Color(color), col = []
    for (let i = 0; i < v.length / 3; i++) col.push(c.r, c.g, c.b)
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    const shell = new THREE.Mesh(geo, matte), arm = mesh([
      // 手柄一端埋进壳壁，外面套一块连接座
      [box(1.66, .1, .1), color, [.93, .3, .2 * side], [0, .16 * side, 0]],
      [box(.3, .24, .16), color, [.5, .3, .25 * side], [0, .16 * side, 0]],
      [box(.36, .15, .14), '#3f5f97', [1.7, .3, .075 * side], [0, .16 * side, 0]],
    ])
    shell.castShadow = true
    const half = new THREE.Group()
    half.add(shell, arm); g.add(half)
    return half
  })
  g.open = k => halves.forEach((h, i) => { h.position.z = (i ? -1 : 1) * k * .42; h.rotation.y = (i ? 1 : -1) * k * .12 })
  g.open(1)
  return g
}

const ballGeo = once(() => {
  const g = ball(1, 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { // 同一顶点在各面上取相同扰动，避免裂缝
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .05 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - y * 4)
    p.setXYZ(i, x * k, y * k, z * k)
  }
  return merge([[g, SNOW]])
})
export function snowball() {
  const m = new THREE.Mesh(ballGeo(), matte)
  m.castShadow = m.receiveShadow = true
  return m
}
// 第三颗雪球落上去时补齐的五官，以头部半径为单位
export const face = () => mesh([
  [cone(.16, .8, 6), CARROT, [0, 0, 1.2], [Math.PI / 2, 0, 0]],
  [ball(.13, 0), COAL, [-.33, .3, .88]], [ball(.13, 0), COAL, [.33, .3, .88]],
  ...[-2, -1, 0, 1, 2].map(i => [ball(.07, 0), COAL, [i * .17, -.42 + i * i * .045, .86]]),
  [cyl(1, 1.05, .32, 10), RED, [0, -.85, 0]], [box(.34, .95, .16), RED, [.55, -1.35, .95], [-.2, 0, .12]],
  [cyl(1.02, 1.02, .12, 10), '#2b3350', [0, .72, 0]], [cyl(.66, .7, .85, 10), '#2b3350', [0, 1.15, 0]], [cyl(.72, .72, .18, 10), RED, [0, .88, 0]],
])
export const arms = () => mesh([
  [cyl(.05, .08, 1.5, 5), WOOD, [-1.35, .35, 0], [0, 0, .95]], [cyl(.05, .08, 1.5, 5), WOOD, [1.35, .35, 0], [0, 0, -.95]],
  [cyl(.04, .05, .45, 4), WOOD, [-1.65, .75, 0], [0, 0, .1]], [cyl(.04, .05, .45, 4), WOOD, [1.65, .75, 0], [0, 0, -.1]],
  [ball(.09, 0), COAL, [0, .3, .97]], [ball(.09, 0), COAL, [0, -.15, 1]],
])

/* ---------- 光标工具：尖端在原点 ---------- */

function leg(fur, pad, stripe) {
  return mesh([
    [ball(.2), fur, [0, .13, .02], [0, 0, 0], [1, .72, 1.05]],
    [ball(.085), pad, [-.12, .08, -.15]], [ball(.085), pad, [0, .09, -.2]], [ball(.085), pad, [.12, .08, -.15]],
    [cyl(.17, .13, 1.1, 8), fur, [0, .72, .16], [.24, 0, 0]],
    ...[.5, .8, 1.08].map(y => [cyl(.152 + y * .015, .148 + y * .015, .09, 8), stripe, [0, y, .06 + y * .13], [.24, 0, 0]]),
  ])
}
export const cursors = {
  stick: () => mesh([
    [cyl(.055, .028, .8, 6), '#6d4630', [.12, .38, .09], [.22, 0, -.3]], [cyl(.066, .055, .85, 6), WOOD, [.33, 1.14, .2], [.12, 0, -.2]],
    [cyl(.02, .035, .5, 5), WOOD, [.12, 1.12, .13], [0, 0, .75]], [ball(.09, 0), '#5f9a5c', [-.06, 1.32, .13], [0, 0, .7], [.7, 1.4, .3]], [ball(.08, 0), '#77b06d', [.06, 1.36, .15], [0, 0, -.2], [.6, 1.5, .3]],
  ]),
  broom: () => mesh([
    [cone(.36, .5, 9), '#d9a94f', [0, .25, 0], [0, 0, 0], [1.2, 1, .6]], [cyl(.13, .17, .14, 8), RED, [0, .46, 0], [0, 0, 0], [1.1, 1, .7]],
    [cyl(.045, .045, 1.5, 6), WOOD, [.24, 1.15, .14], [.18, 0, -.32]],
  ]),
  cat: () => leg('#f0a04b', '#ffd9d2', '#d67a2c'),
  dog: () => { const m = leg('#93623f', '#5b3a28', '#7f5233'); m.scale.setScalar(1.25); return m },
  boot: () => mesh([
    [box(.32, .1, .78), COAL, [0, .05, 0]], [box(.3, .2, .44), RED, [0, .19, -.15]], [box(.3, .75, .32), RED, [0, .47, .2]],
    [box(.36, .13, .38), SNOW, [0, .88, .2]], [cyl(.13, .13, .5, 7), '#3f5f97', [0, 1.15, .2]],
  ]),
  goose: () => goose(),
}

/* ---------- 访客 ---------- */

export function goose() {
  const g = new THREE.Group()
  g.add(mesh([
    [ball(.27), '#8d7a68', [0, .52, .04], [0, 0, 0], [.85, .8, 1.35]], [ball(.2), '#e9e4da', [0, .44, .1], [0, 0, 0], [.85, .75, 1.3]],
    [cone(.13, .3, 5), '#5b4d42', [0, .58, .46], [1.75, 0, 0]],
    [cyl(.06, .1, .5, 6), '#6b5a4c', [0, .83, -.27], [-.25, 0, 0]], [ball(.105), '#5b4d42', [0, 1.1, -.35], [0, 0, 0], [.9, .9, 1.15]],
    [cone(.05, .2, 5), CARROT, [0, 1.08, -.52], [-Math.PI / 2, 0, 0]],
    [ball(.022, 0), '#111111', [.085, 1.13, -.4]], [ball(.022, 0), '#111111', [-.085, 1.13, -.4]],
  ]))
  g.rotation.order = 'YXZ' // 先定朝向，再点头、摇摆
  g.legs = [.09, -.09].map(x => {
    const l = mesh([[cyl(.022, .022, .34, 4), CARROT, [0, -.17, 0]], [box(.13, .025, .18), CARROT, [0, -.335, -.05]]])
    l.position.set(x, .35, .02); g.add(l)
    return l
  })
  // k 为步态相位，null 表示站立
  g.walk = k => g.legs.forEach((l, i) => { l.rotation.x = k === null ? 0 : Math.sin(k + i * Math.PI) * .6 })
  g.wings = [1, -1].map(s => {
    const w = mesh([[box(.62, .04, .34), '#6b5a4c', [.31 * s, 0, 0]], [box(.4, .035, .24), COAL, [.78 * s, 0, .05]]])
    w.position.set(.16 * s, .64, .04); g.add(w)
    return w
  })
  g.flap = k => g.wings.forEach((w, i) => { const s = i ? -1 : 1; w.rotation.set(0, k === null ? -s * 1.35 : 0, k === null ? -s * .25 : s * k); w.scale.x = k === null ? .55 : 1 })
  g.flap(null)
  return g
}

export function fox() {
  const F = '#d9692f', W = '#f6efe6', g = new THREE.Group()
  g.rotation.order = 'YXZ'
  g.add(mesh([
    [box(.26, .26, .72), F, [0, .44, 0]], [box(.2, .1, .5), W, [0, .31, -.05]],
    [box(.28, .25, .26), F, [0, .66, -.45]], [box(.13, .1, .2), W, [0, .59, -.66]], [box(.06, .05, .05), COAL, [0, .63, -.77]],
    [cone(.08, .2, 4), F, [.09, .87, -.42]], [cone(.08, .2, 4), F, [-.09, .87, -.42]],
    [box(.04, .05, .02), COAL, [.08, .69, -.585]], [box(.04, .05, .02), COAL, [-.08, .69, -.585]],
  ]))
  g.legs = [[.09, -.27], [-.09, -.27], [.09, .27], [-.09, .27]].map(([x, z]) => {
    const l = mesh([[box(.08, .34, .09), COAL, [0, -.17, 0]]])
    l.position.set(x, .35, z); g.add(l)
    return l
  })
  g.tail = mesh([[ball(.13), F, [0, 0, .24], [0, 0, 0], [1, 1, 2]], [ball(.09), W, [0, 0, .48], [0, 0, 0], [1, 1, 1.3]]])
  g.tail.position.set(0, .5, .34); g.add(g.tail)
  return g
}

/* ---------- 远景 ---------- */

export function pines(list) {
  const m = new THREE.Mesh(mergeGeometries(list.map(([x, y, z, s, r]) => merge(pineParts()).scale(s, s * 1.15, s).rotateY(r).translate(x, y, z))), matte)
  m.castShadow = true
  return m
}

export function hut() {
  const g = new THREE.Group(), win = lit('#ffcf7a')
  glowMats.push(win)
  g.add(mesh([
    [box(1.7, .9, 1.2), '#8b5a3c', [0, .45, 0]],
    [box(1.35, .16, 1.6), SNOW, [-.5, 1.12, 0], [0, 0, .62]], [box(1.35, .16, 1.6), SNOW, [.5, 1.12, 0], [0, 0, -.62]],
    [box(.9, .62, 1.1), '#8b5a3c', [0, .95, 0], [0, 0, Math.PI / 4], [.8, 1, 1]],
    [box(.24, .7, .24), '#5c4a48', [.5, 1.5, 0]], [box(.3, .1, .3), SNOW, [.5, 1.88, 0]], [box(.34, .6, .06), '#54372a', [.42, .3, .61]],
  ]))
  const w = new THREE.Mesh(box(.42, .36, .06), win)
  w.position.set(-.35, .52, .61); g.add(w)
  return g
}

/* ---------- 相片卡 ---------- */

export function card(canvas) {
  const map = new THREE.CanvasTexture(canvas), g = new THREE.Group()
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.NearestFilter
  map.generateMipmaps = false
  const base = mesh([[box(1.1, .04, 1.3), '#ffffff']])
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .28 }))
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(.94, .8).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7d8f96', transparent: true }))
  face.position.y = .024; face.receiveShadow = true
  veil.position.set(0, .03, -.17); veil.visible = false
  // 相纸始终斜倚着朝向镜头，在自己的平面内转动；抬高到最低的角刚好着地
  const tilt = new THREE.Group(), spin = new THREE.Group()
  spin.add(base, face, veil); tilt.add(spin); tilt.rotation.x = .42; tilt.scale.setScalar(1.35)
  g.add(tilt)
  const pose = (a, k) => {
    spin.rotation.y = a; g.scale.setScalar(k)
    tilt.position.y = (.65 * Math.abs(Math.cos(a)) + .55 * Math.abs(Math.sin(a))) * .55 + .02
  }
  return Object.assign(g, { map, veil, spin, pose, free() { map.dispose(); face.geometry.dispose(); face.material.dispose(); veil.geometry.dispose(); veil.material.dispose(); base.geometry.dispose() } })
}

// 代写的预览：细线字样、虚线框与四个角的把手
export function guide() {
  const g = new THREE.Group(), flat = { depthTest: false, depthWrite: false, transparent: true, fog: false }
  const text = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#0a2a8a', ...flat }))
  const frame = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#0a2a8a', ...flat }))
  const dot = (color, size) => new THREE.Points(frame.geometry, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, ...flat }))
  g.add(text, frame, dot('#0a2a8a', 7), dot('#ffffff', 5))
  g.children.forEach((c, i) => { c.renderOrder = 20 + i; c.frustumCulled = false })
  g.visible = false; g.position.y = .04
  const fill = (o, pts) => o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, 0, z]), 3))
  return Object.assign(g, {
    draw({ strokes, w, d }) {
      fill(text, strokes.flatMap(s => s.slice(1).flatMap((p, i) => [s[i], p])))
      fill(frame, [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]])
      frame.computeLineDistances()
    },
    put(x, z, k) {
      g.position.x = x; g.position.z = z; g.scale.set(k, 1, k)
      frame.material.dashSize = .16 / k; frame.material.gapSize = .12 / k
    },
  })
}
