// 全部声音实时合成：踩雪、风、八音盒、烟花。
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19]

export class Sound {
  on = true
  start() {
    if (this.ac) { this.ac.resume(); return }
    const ac = this.ac = new AudioContext()
    this.out = ac.createGain(); this.out.gain.value = this.on ? .9 : 0
    this.tap = ac.createMediaStreamDestination()
    this.out.connect(ac.destination); this.out.connect(this.tap)
    const b = this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const w = ac.createBufferSource(), f = ac.createBiquadFilter()
    this.wind = ac.createGain(); this.wind.gain.value = 0
    w.buffer = b; w.loop = true; f.type = 'lowpass'; f.frequency.value = 420
    w.connect(f).connect(this.wind).connect(this.out); w.start()
    this.next = ac.currentTime + 3; this.deg = 4; this.acc = 0
  }
  toggle() { this.on = !this.on; if (this.ac) this.out.gain.setTargetAtTime(this.on ? .9 : 0, this.ac.currentTime, .05); return this.on }

  burst(freq, q, dur, gain, type = 'bandpass', to = freq) {
    if (!this.ac) return
    const { ac } = this, t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = this.noise; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur)
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 1.5, dur)
  }
  tone(freq, dur, gain, type = 'sine', to = freq, at = 0) {
    if (!this.ac) return
    const { ac } = this, t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur)
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .02)
  }
  // 随移动距离撒出细碎的踩雪声
  crunch(len, tool) {
    if (!this.ac) return
    const every = { stick: .07, twig: .07, broom: .16, ball: .1 }[tool] || .3
    this.acc += Math.min(len, .5)
    for (; this.acc > every; this.acc -= every) {
      if (tool === 'broom') this.burst(2600, .6, .09, .07)
      else if (tool === 'ball') this.burst(500 + Math.random() * 500, 1, .07, .22)
      else if (every === .3) this.burst(900 + Math.random() * 500, 1.2, .11, .3)
      else this.burst(1500 + Math.random() * 2400, 1.8, .045, .15)
    }
  }
  thump() { this.burst(420, .8, .16, .5, 'lowpass', 120); this.tone(130, .14, .22, 'sine', 60) }
  poof() { this.burst(1800, .5, .4, .22, 'bandpass', 400) }
  shutter() { this.burst(3800, 1, .03, .4); setTimeout(() => this.burst(2400, 1, .05, .35), 90); setTimeout(() => this.tone(210, .5, .05, 'sawtooth', 260), 230) }
  chime() { [0, 4, 7, 12].forEach((n, i) => this.bell(n + 12, .11, i * .08)) }
  bell(n, gain, at = 0) { const f = 392 * 2 ** (n / 12); this.tone(f, 1.6, gain, 'sine', f, at); this.tone(f * 3.01, .5, gain * .22, 'sine', f * 3.01, at) }
  click() { this.burst(3200, 3, .03, .16) }
  squeak() { this.tone(900, .09, .07, 'triangle', 1700); this.tone(1200, .1, .06, 'triangle', 2100, .11) }
  hush() { if (this.ac) this.next = this.ac.currentTime + 1.5 } // 背景旋律先停一停
  whistle() { setTimeout(() => this.tone(700, .7, .05, 'triangle', 1900), 330) }
  boom() { this.burst(900, .4, 1.1, .6, 'lowpass', 90); this.tone(90, .5, .4, 'sine', 40); setTimeout(() => this.burst(5200, .7, .7, .06), 180) }

  tick(weather, night) {
    if (!this.ac) return
    const t = this.ac.currentTime
    this.wind.gain.setTargetAtTime([.02, .035, .15][weather] * (1 + .5 * Math.sin(t * .4) + .3 * Math.sin(t * 1.1)), t, .4)
    if (t < this.next) return
    this.deg = Math.max(0, Math.min(8, this.deg + [-2, -1, -1, 1, 1, 2][Math.random() * 6 | 0]))
    this.bell(SCALE[this.deg], .026 + night * .022)
    if (Math.random() < .25) this.bell(SCALE[Math.max(0, this.deg - 2)] - 12, .02)
    this.next = t + [.45, .45, .9, .9, 1.8, 3.4][Math.random() * 6 | 0]
  }
}
