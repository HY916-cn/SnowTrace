// 舞台：低分辨率渲染 → RGB565 + Bayer 抖动 → 整数倍放大。
import * as THREE from 'three'
import { N, M, CELL, X0, Z0 } from './field.js'
import { pines, hut, glowMats } from './models.js'

const SKIES = [ // 晨、昼、昏、夜
  { top: '#a9b9e2', hor: '#f4d8d6', sun: '#ffd9bd', si: 2.5, sky: '#c3c9ef', gnd: '#e8cfd6', hi: .95, dir: [-.75, .5, -.45], night: .15 },
  { top: '#b4cbea', hor: '#cfdcee', sun: '#fff8ea', si: 2.35, sky: '#c9d8f4', gnd: '#dfe3ee', hi: 1.02, dir: [-.6, .66, -.45], night: 0 },
  { top: '#5a62a4', hor: '#f0a288', sun: '#ff9f70', si: 2.6, sky: '#8f93dc', gnd: '#d79fae', hi: .82, dir: [.8, .42, -.42], night: .6 },
  { top: '#131c3b', hor: '#41549a', sun: '#a6bcff', si: 1.05, sky: '#6d86dc', gnd: '#4a5aa6', hi: .72, dir: [-.55, .62, -.5], night: 1 },
]
const parse = s => ({ top: new THREE.Color(s.top), hor: new THREE.Color(s.hor), sun: new THREE.Color(s.sun), sky: new THREE.Color(s.sky), gnd: new THREE.Color(s.gnd), dir: new THREE.Vector3(...s.dir).normalize(), si: s.si, hi: s.hi, night: s.night })
const PRESETS = SKIES.map(parse)
// 长焦、较低的俯角：边缘的物体不会向外歪
const FOV = 26, PITCH = 36 * Math.PI / 180, SPAN = Math.tan(FOV * Math.PI / 360)
const FLAT = -5.6 // 这条线以外地面向下弯，露出地平线
export const baseY = z => (z < FLAT ? -.1 * (z - FLAT) ** 2 : 0)

const HASH = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`
const HEIGHT = `
uniform sampler2D uH;
float rawH(vec2 p){
  vec2 uv = (p - vec2(${X0.toFixed(4)}, ${Z0.toFixed(4)})) / vec2(${(N * CELL).toFixed(4)}, ${(M * CELL).toFixed(4)});
  return uv.x <= 0. || uv.y <= 0. || uv.x >= 1. || uv.y >= 1. ? 0. : texture2D(uH, uv).r;
}
float snowH(vec2 p){
  float far = min(p.y + ${(-FLAT).toFixed(2)}, 0.);
  return rawH(p) + .035 * sin(p.x * .9 + p.y * .5) * sin(p.y * 1.1 - p.x * .3) + .02 * sin(p.x * 2.1 - p.y * 1.7) - .1 * far * far;
}`

export function createStage(canvas, field) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap
  renderer.autoClear = false
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120)
  scene.fog = new THREE.Fog('#fff', 14, 24)

  const sun = new THREE.DirectionalLight('#fff', 1), hemi = new THREE.HemisphereLight('#fff', '#fff', 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 1024)
  Object.assign(sun.shadow.camera, { top: 11, bottom: -11, near: 1, far: 90 })
  sun.shadow.bias = -.002
  sun.shadow.normalBias = .02
  scene.add(sun, sun.target, hemi)
  const lamps = Array.from({ length: 5 }, () => { // 数量固定，避免增减灯光时重新编译着色器
    const l = new THREE.PointLight('#ffa14a', 0, 6, 1.6)
    l.position.y = -50; scene.add(l)
    return l
  })

  /* 雪面 */
  const tex = new THREE.DataTexture(field.h, N, M, THREE.RedFormat, THREE.FloatType)
  tex.needsUpdate = true
  const uni = { uH: { value: tex }, uSun: { value: new THREE.Vector3() }, uSunK: { value: 1 } }
  const snow = new THREE.MeshLambertMaterial({ color: '#f1f2f8' })
  snow.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vP;${HEIGHT}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position.xz; transformed.y = snowH(vP);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP;\nuniform vec3 uSun; uniform float uSunK;${HEIGHT}${HASH}`)
      .replace('#include <color_fragment>', `
        float px = max(fwidth(vP.x), fwidth(vP.y));
        float fine = clamp(1.4 - px * 9., .25, 1.);
        float grain = hash(floor(vP * 21.)) * .55 + hash(floor(vP * 9.) + 7.) * .3 + hash(floor(vP * 44.) + 3.) * .35;
        diffuseColor.rgb *= 1. + (grain - .6) * .3 * fine;
        float hh = rawH(vP);
        diffuseColor.rgb *= mix(vec3(.66, .75, .93), vec3(1.), smoothstep(-.16, -.01, hh));`)
      .replace('#include <normal_fragment_begin>', `
        float e = max(${CELL.toFixed(5)}, px * .5);
        vec3 wn = normalize(vec3(snowH(vP - vec2(e, 0.)) - snowH(vP + vec2(e, 0.)), 2. * e, snowH(vP - vec2(0., e)) - snowH(vP + vec2(0., e))));
        vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float shade = 1., h0 = hh + .008; vec2 dir = uSun.xz / uSun.y;
        for (int i = 1; i <= 14; i++) { float t = float(i) * .02; if (rawH(vP + dir * t) > h0 + t) { shade = 0.; break; } }
        reflectedLight.directDiffuse *= mix(1., shade, uSunK);`)
  }
  const groundGeo = new THREE.PlaneGeometry(56, 26, 520, 260).rotateX(-Math.PI / 2).translate(0, 0, -2)
  // 近处超出书写区的部分拉长，镜头拉远时仍能铺满画面
  for (let p = groundGeo.attributes.position, i = 0; i < p.count; i++) if (p.getZ(i) > 8) p.setZ(i, 8 + (p.getZ(i) - 8) * 6)
  const ground = new THREE.Mesh(groundGeo, snow)
  ground.receiveShadow = true
  ground.frustumCulled = false
  scene.add(ground)

  /* 天空 */
  const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uNight: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1 } }
  const fsq = new THREE.PlaneGeometry(2, 2), VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  const sky = new THREE.Mesh(fsq, new THREE.ShaderMaterial({
    uniforms: skyU, depthTest: false, depthWrite: false, vertexShader: VS,
    fragmentShader: `varying vec2 vUv; uniform vec3 uTop, uHor; uniform float uNight, uT, uAsp;${HASH}
      void main(){
        float y = smoothstep(.8, 1.02, vUv.y);
        vec3 c = mix(uHor, uTop, y);
        float n = smoothstep(.7, 1., uNight), x = vUv.x * uAsp;
        float band = .925 + .022 * sin(x * 3.1 + uT * .12) + .012 * sin(x * 7.3 - uT * .2);
        float a = smoothstep(band - .03, band, vUv.y) * smoothstep(band + .075, band, vUv.y) * (.55 + .45 * sin(x * 38. + sin(x * 5. + uT * .3) * 5.));
        c += n * a * mix(vec3(.05, .62, .36), vec3(.42, .16, .6), smoothstep(band, band + .06, vUv.y)) * .75;
        vec2 g = floor(vec2(x, vUv.y) * 150.); float s = hash(g);
        c += n * step(.988, s) * (.35 + .65 * step(.3, fract(s * 91. + uT * .25)));
        gl_FragColor = vec4(c, 1.);
      }`,
  }))
  sky.frustumCulled = false; sky.renderOrder = -10
  scene.add(sky)

  /* 远景 */
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wood = pines(Array.from({ length: 46 }, (_, i) => {
    const x = -20 + i * .9 + rnd() * .8, z = -7.7 - rnd() * 2.6
    return [x, baseY(z) - .1, z, .55 + rnd() * .75, rnd() * 6]
  }).filter(([x]) => Math.abs(x) > 1.5))
  const cabin = hut()
  scene.add(wood, cabin)

  /* 雪花 */
  const FL = 900, fp = new Float32Array(FL * 4)
  for (let i = 0; i < fp.length; i++) fp[i] = Math.random()
  const flakeGeo = new THREE.BufferGeometry()
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FL * 3), 3))
  flakeGeo.setAttribute('seed', new THREE.BufferAttribute(fp, 4))
  const flakeU = { uT: { value: 0 }, uWind: { value: 0 }, uC: { value: new THREE.Color() } }
  const flakes = new THREE.Points(flakeGeo, new THREE.ShaderMaterial({
    uniforms: flakeU,
    vertexShader: `attribute vec4 seed; uniform float uT, uWind;
      void main(){
        float fall = fract(seed.y - uT * (.07 + seed.w * .05));
        vec3 p = vec3(mod(seed.x * 30. + uWind * (1. + seed.w) + sin(uT * .8 + seed.z * 40.) * .35, 30.) - 15., fall * 9., seed.z * 15. - 8.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        gl_PointSize = seed.w > .45 ? 2. : 1.;
      }`,
    fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.); }',
  }))
  flakes.frustumCulled = false
  scene.add(flakes)

  /* 粒子：雪沫、烟花、炊烟 */
  const PN = 1400, pp = new Float32Array(PN * 3).fill(-99), pc = new Float32Array(PN * 3), pv = new Float32Array(PN * 5)
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3))
  pGeo.setAttribute('color', new THREE.BufferAttribute(pc, 3))
  const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false }))
  parts.frustumCulled = false
  scene.add(parts)
  let pi = 0
  const spark = (x, y, z, vx, vy, vz, life, g, c) => {
    pp.set([x, y, z], pi * 3); pc.set([c.r, c.g, c.b], pi * 3); pv.set([vx, vy, vz, life, g], pi * 5)
    pi = (pi + 1) % PN
  }
  const puffC = new THREE.Color()
  const puff = (x, z, n = 6, k = 1) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = (.3 + Math.random() * .8) * k
      spark(x, .05, z, Math.cos(a) * v, .7 * k + Math.random() * k, Math.sin(a) * v, .25 + Math.random() * .35, -5, puffC)
    }
  }

  /* 后期 */
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const postU = { t: { value: rt.texture }, res: { value: new THREE.Vector2() } }
  const post = new THREE.Mesh(fsq, new THREE.ShaderMaterial({
    uniforms: postU, depthTest: false, vertexShader: VS,
    fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 res;
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
      void main(){
        vec2 q = floor(vUv * res);
        vec3 c = clamp(texture2D(t, (q + .5) / res).rgb, 0., 1.);
        c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
        float d = b2(q * .5) * .25 + b2(q);
        vec3 lv = vec3(31., 63., 31.);
        gl_FragColor = vec4(floor(c * lv + d) / lv, 1.);
      }`,
  }))
  const postScene = new THREE.Scene(), postCam = new THREE.Camera()
  postScene.add(post)

  const cur = parse(SKIES[1]), hit = new THREE.Vector3()
  let target = PRESETS[1], weather = 1, density = 0, time = 0, zoom = 1, W = 1, H = 1, windX = 0, smoke = 0, wantZoom = 1

  // 地面上 z 处，画面半宽对应的世界宽度
  const halfAt = z => 1 / hit.set(1, 0, z).project(camera).x

  function aim() {
    const a = W / H, s = zoom * (a < 1 ? THREE.MathUtils.lerp(1.42, 1, Math.max(0, (a - .45) / .55)) : 1)
    camera.aspect = a
    const dist = (a < 1 ? 5.27 : 4.68) * s / SPAN // 画面中心处的半高固定
    camera.position.set(0, dist * Math.sin(PITCH), dist * Math.cos(PITCH))
    camera.rotation.set(-PITCH, 0, 0)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    // 阴影范围比可见的雪面更宽，影子才能从画面外连续移进来
    const sh = sun.shadow.camera
    sh.right = Math.max(14, halfAt(FLAT) + 5); sh.left = -sh.right; sh.updateProjectionMatrix()
    scene.fog.near = dist + 3.4 * s; scene.fog.far = dist + 13 * s
    // 竖屏放右侧；横屏右上角是功能图标，放左侧
    const half = halfAt(-8), side = a < 1 ? 1 : -1
    cabin.position.set(side * Math.min(.52 * half, 9), baseY(-8) - .05, -8); cabin.rotation.y = side * -.25
  }

  function resize() {
    W = innerWidth; H = innerHeight
    const px = Math.max(2, Math.round(Math.min(W, H * 1.5) / 400)), w = Math.ceil(W / px), h = Math.ceil(H / px)
    renderer.setSize(w * px, h * px, false)
    rt.setSize(w, h); postU.res.value.set(w, h)
    skyU.uAsp.value = w / h
    canvas.style.width = `${w * px}px`; canvas.style.height = `${h * px}px`
    stage.px = px
    aim()
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const cast = (x, y) => { ray.setFromCamera(ndc.set(x / W * 2 - 1, 1 - y / H * 2), camera); return ray }

  const stage = {
    renderer, scene, camera, lamps, spark, puff, px: 3,
    get night() { return cur.night },
    resize,
    pick(x, y) {
      const p = cast(x, y).ray.intersectPlane(plane, hit)
      return p && p.z > FLAT - .3 && Math.abs(p.x) < 11.9 && p.z < 7.4 ? { x: p.x, z: p.z } : null
    },
    // 落笔途中越过书写区时，贴着边界取点
    pickEdge(x, y) {
      const p = cast(x, y).ray.intersectPlane(plane, hit), top = FLAT - .29
      const q = p && p.z > top ? { x: p.x, z: p.z } : { x: ndc.x * halfAt(top), z: top }
      return { x: THREE.MathUtils.clamp(q.x, -11.8, 11.8), z: Math.min(q.z, 7.3) }
    },
    // 物体和它投在雪上的影子是否都在画面外
    outside(x, y, z, r = 1.2) {
      const v = new THREE.Vector3(), d = target.dir
      const off = (px, py, pz) => { v.set(px - Math.sign(px) * r, py, pz).project(camera); return Math.abs(v.x) > 1 }
      return off(x, y, z) && off(x - d.x / d.y * y, 0, z - d.z / d.y * y)
    },
    hit: (x, y, list) => cast(x, y).intersectObjects(list, true)[0]?.object,
    hitPoint: (x, y, node) => cast(x, y).intersectObject(node, true)[0]?.point,
    toScreen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2] },
    // 当前画面中适合写字的矩形
    area() {
      const l = stage.pick(W * .07, H * .3) || { x: -3, z: -4 }, top = stage.pick(W / 2, H * .24) || { z: -4 }, bot = stage.pick(W / 2, H * .8) || { z: 3 }
      return { cx: 0, cz: (top.z + bot.z) / 2, w: -2 * Math.max(l.x, (stage.pick(W * .07, H * .7) || l).x), d: bot.z - top.z }
    },
    setSky(i, now) { target = PRESETS[i]; if (now) blend(1) },
    setWeather(i) { weather = i },
    // 拉远镜头直到这些点都在画面内
    fit(points) {
      zoom = wantZoom = 1; aim()
      const v = new THREE.Vector3()
      const out = () => points.some(([x, z]) => { v.set(x, 0, z).project(camera); return Math.abs(v.x) > .93 || v.y > .78 || v.y < -.72 })
      while (zoom < 2.2 && out()) { zoom += .05; aim() }
      wantZoom = zoom
    },
    resetZoom() { wantZoom = 1 },
    render(dt) {
      time += dt
      blend(1 - Math.exp(-dt * 2.2))
      if (Math.abs(zoom - wantZoom) > .002) { zoom += (wantZoom - zoom) * (1 - Math.exp(-dt * 3)); aim() }
      density += ([0, 170, FL][weather] - density) * (1 - Math.exp(-dt * 1.5))
      flakeGeo.setDrawRange(0, Math.round(density))
      windX += dt * (weather === 2 ? 2.6 : .35)
      flakeU.uT.value = time; flakeU.uWind.value = windX
      skyU.uT.value = time
      if ((smoke -= dt) < 0) {
        smoke = .28
        const c = puffC.clone().multiplyScalar(.75)
        spark(cabin.position.x + .48, cabin.position.y + 2, -8, .12 + windX % .05, .55, 0, 2.6, 0, c)
      }
      let live = false
      for (let i = 0; i < PN; i++) {
        const o = i * 5, p = i * 3
        if (pv[o + 3] <= 0) continue
        live = true
        pv[o + 3] -= dt; pv[o + 1] += pv[o + 4] * dt
        pp[p] += pv[o] * dt; pp[p + 1] += pv[o + 1] * dt; pp[p + 2] += pv[o + 2] * dt
        if (pv[o + 3] <= 0 || (pv[o + 4] && pp[p + 1] < 0)) { pp[p + 1] = -99; pv[o + 3] = 0 }
      }
      if (live) pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true
      // ponytail: 有改动就整张上传（2.4MB），若低端机卡顿再改为按行局部上传
      if (field.hi >= field.lo) { tex.needsUpdate = true; field.lo = M; field.hi = -1 }
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera)
      renderer.setRenderTarget(null); renderer.render(postScene, postCam)
    },
  }

  function blend(k) {
    for (const c of ['top', 'hor', 'sun', 'sky', 'gnd']) cur[c].lerp(target[c], k)
    cur.dir.lerp(target.dir, k).normalize()
    for (const c of ['si', 'hi', 'night']) cur[c] += (target[c] - cur[c]) * k
    sun.color.copy(cur.sun); sun.intensity = cur.si
    sun.position.copy(cur.dir).multiplyScalar(45)
    hemi.color.copy(cur.sky); hemi.groundColor.copy(cur.gnd); hemi.intensity = cur.hi * Math.PI / 3 * 1.05
    // 极光在雪面上的微弱反光
    const n = Math.max(0, cur.night - .7) / .3
    if (n) { hemi.color.g += n * .05 * (1 + Math.sin(time * .5)); hemi.color.b += n * .05 * (1 + Math.sin(time * .37)) }
    scene.fog.color.copy(cur.hor); skyU.uTop.value.copy(cur.top); skyU.uHor.value.copy(cur.hor); skyU.uNight.value = cur.night
    uni.uSun.value.copy(cur.dir)
    puffC.set('#ffffff').lerp(cur.hor, .15 + cur.night * .45); flakeU.uC.value.copy(puffC)
    for (const m of glowMats) m.color.set('#ffcf7a').lerp(new THREE.Color('#ff9a3d'), .5).multiplyScalar(.75 + cur.night * .6)
  }

  resize()
  blend(1)
  return stage
}
