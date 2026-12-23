// 雪声来自真实录音（snow.mp3，由 scripts/sounds.mjs 切分），其余由 dsp.js 合成；乐曲见 music.js。
import { room } from './dsp.js'
import snowURL from './snow.mp3'
import CLIPS from './clips.json'
import { Music } from './music.js'

const LEVEL = .9, SONG = .4
const FEET = ['boot', 'dog', 'cat', 'goose']
// 连续摩擦声：音量，以及静止与快速移动时的亮度（低通频率）
const RUB = { stick: [.42, 1500, 5200], broom: [.4, 2400, 7600], ball: [.46, 500, 1900] }
const pick = list => list[Math.random() * list.length | 0]

const parts = [] // 后台算好的素材，末尾的 null 表示已齐
let arrive = null
const worker = new Worker(new URL('./dsp-worker.js', import.meta.url), { type: 'module' })
const snow = fetch(snowURL).then(r => r.arrayBuffer())
snow.catch(() => {}) // 取不到时只是没有雪声
worker.onmessage = e => { parts.push(e.data); arrive?.(); if (!e.data) worker.terminate() }

export class Sound {
  on = true
  start(ac) {
    if (this.ac) { this.ac.resume(); return }
    ac = this.ac = ac || new AudioContext()
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
    this.out = gain(this.on ? LEVEL : 0, ac.destination)
    this.tap = ac.createMediaStreamDestination?.()
    if (this.tap) this.out.connect(this.tap)
    const glue = ac.createDynamicsCompressor()
    Object.entries({ threshold: -16, knee: 12, ratio: 3, attack: .006, release: .22 }).forEach(([k, v]) => (glue[k].value = v))
    glue.connect(this.out)
    this.fx = gain(1, glue); this.song = gain(SONG, glue)
    const hall = ac.createConvolver()
    hall.buffer = this.buffer([room(ac.sampleRate), room(ac.sampleRate)])
    hall.connect(gain(.75, glue))
    this.hall = gain(1, hall); this.songHall = gain(.55, hall); this.song.connect(this.songHall)

    this.shots = {}; this.rubs = {}; this.strings = { piano: [], glass: [] }
    // 风分两层：低沉的底和飘忽的哨声
    this.wind = [['lowpass', 380, .2], ['bandpass', 850, 1.6]].map(([type, freq, q]) => {
      const f = ac.createBiquadFilter(), g = gain(0, this.fx)
      f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(g)
      return { f, g }
    })
    this.last = ac.currentTime; this.dist = 0; this.speed = 0; this.gust = 0; this.quiet = 0; this.stepAt = 0
    this.music = new Music(this)
    let i = 0
    arrive = () => { while (i < parts.length) this.accept(parts[i++]) }
    arrive()
    this.loaded = snow.then(b => ac.decodeAudioData(b.slice(0))).then(b => this.unwrap(b)).catch(() => {})
  }
  // 录音里的单步放进 shots，连续摩擦声循环播放、平时静音
  unwrap(buffer) {
    const { ac } = this
    for (const [key, v] of Object.entries(CLIPS)) {
      if (!RUB[key]) { this.shots[key] = v.map(([from, dur]) => ({ buffer, from, dur })); continue }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner()
      s.buffer = buffer; s.loop = true; s.loopStart = v[0]; s.loopEnd = v[0] + v[1]; s.start(0, v[0] + Math.random() * v[1])
      f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = RUB[key][1]; g.gain.value = 0
      s.connect(f).connect(g).connect(p).connect(this.fx)
      this.rubs[key] = { s, f, g, p }
    }
  }
  accept(part) {
    if (!part) { this.ready = true; return }
    const { ac } = this, { group, key, rate, channels } = part, b = this.buffer(channels, rate)
    if (group === 'shots') (this.shots[key] ||= []).push({ buffer: b })
    else if (group !== 'wind') this.strings[group].push([key, b])
    else {
      const s = ac.createBufferSource()
      s.buffer = b; s.loop = true; s.start(0, Math.random() * b.duration)
      for (const { f } of this.wind) s.connect(f)
    }
  }
  toggle() { this.on = !this.on; if (this.ac) this.out.gain.setTargetAtTime(this.on ? LEVEL : 0, this.ac.currentTime, .05); return this.on }

  buffer(channels, rate = this.ac.sampleRate) {
    const b = this.ac.createBuffer(channels.length, channels[0].length, rate)
    channels.forEach((d, i) => b.copyToChannel(d, i))
    return b
  }
  play({ buffer, from = 0, dur }, { gain = 1, rate = 1, at = 0, pan = 0, cut = 0, hall = 0, to = this.fx } = {}) {
    const { ac } = this, s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner()
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = pan
    let end = s
    if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; end = s.connect(f) }
    end.connect(g).connect(p).connect(to)
    if (hall) { const h = ac.createGain(); h.gain.value = hall; p.connect(h).connect(this.hall) }
    s.start(Math.max(ac.currentTime, at), from, dur ?? buffer.duration)
  }
  shot(kind, o) { if (this.ac && this.shots[kind]) this.play(pick(this.shots[kind]), { ...o, rate: (o.rate || 1) * (.92 + Math.random() * .16), at: this.ac.currentTime + (o.wait || 0) }) }
  note(kind, midi, gain, at, pan = 0, to = this.song) {
    const near = this.strings[kind].reduce((a, b) => (!a || Math.abs(b[0] - midi) < Math.abs(a[0] - midi) ? b : a), null)
    if (near) this.play({ buffer: near[1] }, { gain, rate: 2 ** ((midi - near[0]) / 12), at, pan, to, hall: to === this.fx ? .5 : 0 })
  }
  // 铺在琴声下面的弦乐，缓起缓落
  pad(notes, at, dur, gain) {
    const { ac } = this, f = ac.createBiquadFilter(), g = ac.createGain()
    f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = .2
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain * .05, at + dur * .5); g.gain.linearRampToValueAtTime(0, at + dur * 1.45)
    f.connect(g).connect(this.song)
    for (const m of notes) for (const cents of [-6, 6]) {
      const o = ac.createOscillator()
      o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.detune.value = cents
      o.connect(f); o.start(at); o.stop(at + dur * 1.5)
    }
  }
  tone(freq, dur, gain, type = 'sine', to = freq, at = 0, hall = 0) {
    if (!this.ac) return
    const { ac } = this, t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(.03, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + dur)
    o.connect(g).connect(this.fx); o.start(t); o.stop(t + dur + .02)
    if (hall) { const h = ac.createGain(); h.gain.value = hall; g.connect(h).connect(this.hall) }
  }

  // 工具移动了 len；steps 是已踩下的足印数，每个足印响一声。pan 为画面左右 -1–1
  rub(len, tool, steps = 0, pan = 0) {
    if (!this.ac) return
    this.pan = pan
    if (FEET.includes(tool)) {
      if (steps !== this.steps && this.ac.currentTime > this.stepAt) { this.step(tool, pan); this.stepAt = this.ac.currentTime + .06 }
      this.steps = steps; return
    }
    this.tool = tool; this.dist += len
  }
  step(tool, pan = 0) {
    const [clip, gain, rate, cut] = { boot: ['boot', .68, 1, 0], dog: ['paw', .62, .9, 0], cat: ['paw', .42, 1.3, 0], goose: ['paw', .5, .72, 3200] }[tool]
    this.shot(clip, { gain, rate, cut, pan: pan * .5, hall: .03 })
  }
  dab(tool, pan = 0) { if (FEET.includes(tool)) this.step(tool, pan); else this.shot('dab', { gain: tool === 'broom' ? .2 : .32, pan: pan * .5 }) }
  thump() { this.shot('soft', { gain: .55, hall: .05 }) }
  poof() { this.shot('powder', { gain: .42, hall: .08 }) }
  shutter() { // 快门两声，随后马达吐出相纸
    this.shot('crackle', { gain: .25, rate: 2.4 }); this.shot('tick', { gain: .5, rate: 2.1 }); this.shot('tick', { gain: .4, rate: 1.7, wait: .085 })
    if (!this.ac) return
    const { ac } = this, t = ac.currentTime + .24, o = ac.createOscillator(), w = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), d = ac.createGain()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(96, t); o.frequency.linearRampToValueAtTime(122, t + .12); o.frequency.linearRampToValueAtTime(112, t + .75)
    w.frequency.value = 31; d.gain.value = 9; w.connect(d).connect(o.frequency)
    f.type = 'bandpass'; f.frequency.value = 760; f.Q.value = .8
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075, t + .05); g.gain.setValueAtTime(.075, t + .62); g.gain.linearRampToValueAtTime(0, t + .78)
    o.connect(f).connect(g).connect(this.fx)
    for (const n of [o, w]) { n.start(t); n.stop(t + .8) }
    this.shot('tick', { gain: .22, rate: 1.4, wait: .98 })
  }
  // 提示音与背景音乐同调
  bell(n, gain, wait = 0) { if (this.ac) this.note('glass', 69 + n + this.music.key, gain * 1.3, this.ac.currentTime + wait, 0, this.fx) }
  chime() { [5, 9, 12, 17].forEach((n, i) => this.bell(n + 12, .1 - i * .012, i * .095)) }
  click() { this.shot('tick', { gain: .16, rate: 2.6 }) }
  squeak() { this.tone(880, .1, .05, 'sine', 1650); this.tone(1150, .12, .045, 'sine', 2050, .12) }
  hush() { if (this.ac) this.quiet = this.ac.currentTime + 1.2 } // 八音盒响着时，背景音乐让开
  whistle() { this.tone(620, .75, .035, 'sine', 1750, .33, .3) }
  boom() {
    this.tone(92, .7, .5, 'sine', 34, 0, .3); this.shot('soft', { gain: .8, rate: .55, hall: .5 }); this.shot('powder', { gain: .5, rate: .45, hall: .5 })
    this.shot('crackle', { gain: .3, wait: .22, hall: .35 }); this.shot('crackle', { gain: .2, rate: 1.3, wait: .5, hall: .35 })
  }

  tick(weather, night) {
    if (!this.ac) return
    const t = this.ac.currentTime, dt = Math.min(.1, t - this.last)
    if (dt < .008) return
    this.last = t
    // 手速决定摩擦声的强弱、快慢与亮度；停手立刻安静
    const v = this.dist / dt; this.dist = 0
    this.speed += (v - this.speed) * (1 - Math.exp(-dt / (v > this.speed ? .03 : .07)))
    const twig = this.tool === 'twig', k = 1 - Math.exp(-this.speed / 2.4)
    for (const [id, { s, f, g, p }] of Object.entries(this.rubs)) {
      const [vol, lo, hi] = RUB[id], mine = id === (twig ? 'stick' : this.tool)
      g.gain.setTargetAtTime(mine && this.speed > .02 ? vol * k ** .6 * (twig ? .7 : 1) : 0, t, .018)
      if (!mine) continue
      f.frequency.setTargetAtTime(lo + (hi - lo) * k, t, .03); s.playbackRate.setTargetAtTime((twig ? 1.18 : .85) + .3 * k, t, .04)
      p.pan.setTargetAtTime((this.pan || 0) * .5, t, .05)
    }
    // 阵风：慢慢游走，偶尔扬起
    this.gust += (-this.gust * .35 + (Math.random() - .5) * 3.2) * dt ** .5 * .5
    const blow = Math.max(.35, 1 + this.gust * .7 + .25 * Math.sin(t * .23)), [low, high] = this.wind
    low.g.gain.setTargetAtTime([.05, .075, .2][weather] * blow, t, .5)
    high.g.gain.setTargetAtTime([.012, .02, .13][weather] * blow * blow, t, .7); high.f.frequency.setTargetAtTime(620 + 330 * blow, t, .8)

    this.song.gain.setTargetAtTime(t < this.quiet ? .03 : SONG, t, t < this.quiet ? .15 : .9)
    if (this.ready) this.music.tick(t, night)
  }
}
