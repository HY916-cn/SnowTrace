// 背景音乐：一首写好和声与旋律的慢板小曲，每遍的力度、留白与音色略有不同。
// 和弦为 [低音, 分解和弦…]，旋律为 [拍, 音高, 时值内的相对力度]，音高是 MIDI 编号
const C = {
  D: [38, 57, 61, 66], AC: [37, 57, 64, 69], Bm: [47, 57, 62, 66], G: [43, 59, 62, 66],
  DF: [42, 57, 62, 69], Em: [40, 55, 62, 66], As: [45, 57, 62, 64], A: [45, 57, 61, 64], Fm: [42, 57, 61, 64],
}
const SECTIONS = {
  a: {
    bars: ['D', 'AC', 'Bm', 'G', 'DF', 'G', 'Em', 'As'],
    tune: [[0, 78, 1], [1.5, 76, .7], [2, 74, .85], [4, 76, .95], [5.5, 73, .7], [6, 69, .8], [8, 74, .95], [9.5, 73, .65], [10, 74, .8], [12, 78, 1], [14, 74, .75],
      [16, 81, 1], [17.5, 78, .75], [18, 76, .8], [20, 74, .9], [21.5, 71, .65], [22, 74, .8], [24, 76, .9], [25.5, 78, .75], [26, 79, .9], [28, 76, .85]],
  },
  sparse: {
    bars: ['D', 'AC', 'Bm', 'G', 'DF', 'G', 'Em', 'A'],
    tune: [[0, 78, .9], [3, 81, .7], [4, 76, .85], [8, 74, .85], [11, 78, .65], [12, 71, .8], [16, 69, .8], [18, 74, .8], [20, 78, .9], [24, 79, .85], [26, 78, .7], [28, 73, .8], [30, 76, .65]],
  },
  b: {
    bars: ['Bm', 'G', 'DF', 'A', 'Em', 'Fm', 'G', 'As'],
    tune: [[0, 78, .85], [1, 81, .8], [2, 83, 1], [4, 81, .9], [6, 78, .8], [8, 76, .8], [9, 78, .7], [10, 74, .85], [12, 73, .85], [14, 76, .75],
      [16, 79, .9], [17, 78, .7], [18, 76, .85], [20, 73, .8], [21, 76, .8], [22, 81, .95], [24, 83, 1], [25.5, 81, .8], [26, 78, .85], [28, 76, .8]],
  },
  rest: { bars: ['G', 'DF', 'Em', 'As'], tune: [[2, 86, .4], [7, 81, .4], [10, 83, .4]] },
}
const FORM = ['a', 'sparse', 'b', 'a', 'rest'], KEYS = [0, -2, 3, 0, -4]
const BEAT = 60 / 66

export class Music {
  constructor(sound) { Object.assign(this, { sound, part: 0, bar: 0, next: 0, key: 0 }) }

  // 每次提前排好一小节
  tick(t, night) {
    if (this.next < t - 1) this.next = t + .6 // 刚开始，或页面刚回到前台
    if (t < this.next - .35) return
    const name = FORM[this.part % FORM.length], { bars, tune } = SECTIONS[name], beat = BEAT * (1 + night * .1), at = this.next, s = this.sound
    const human = () => at + Math.random() * .022, chord = C[bars[this.bar]], soft = name === 'rest' ? .7 : 1
    const note = (kind, b, midi, gain, pan) => s.note(kind, midi + this.key, gain * (.88 + Math.random() * .24), human() + b * beat, pan)

    s.pad(chord.slice(1).map(m => m + this.key), at, beat * 4, .5 + night * .3)
    note('piano', 0, chord[0], .25 * soft, -.2)
    note('piano', 1, chord[1], .17 * soft, -.12)
    note('piano', 2, chord[2], .2 * soft, 0)
    if (Math.random() < .7) note('piano', 3, chord[3], .16 * soft, .1)
    if (Math.random() < .3) note('piano', 3.5, chord[2], .11 * soft, 0)

    for (const [b, midi, v] of tune) {
      if (b < this.bar * 4 || b >= this.bar * 4 + 4) continue
      const q = b - this.bar * 4
      if (name === 'rest') { note('glass', q, midi, .3 * v, .3); continue }
      if (v < .72 && Math.random() < .25) continue // 弱拍上的经过音偶尔留白
      note('piano', q, midi, .42 * v, .15)
      if (Math.random() < .12 + night * .45) note('glass', q + .02, midi + 12, .1 * v, .4)
    }

    this.next += beat * 4
    if (++this.bar < bars.length) return
    this.bar = 0
    if (++this.part % FORM.length === 0) this.key = KEYS[this.part / FORM.length % KEYS.length]
  }
}
