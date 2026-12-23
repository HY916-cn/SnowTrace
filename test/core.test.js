import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { encode, encodeWithin, decode, pack, unpack, simplify } from '../src/codec.js'
import { Field } from '../src/field.js'
import { TREASURES } from '../src/loot.js'
import { handGlyph } from '../src/hand.js'
import { unpackStrokes } from '../src/strokes.js'
import { thin, trace, words, wrap, layout, ink } from '../src/glyph.js'

const letter = {
  sky: 3, weather: 1,
  events: [{ tool: 'stick', p: [-1100, -600, 0, 90, 1100, 600] }, { fig: 'lantern', x: -30, z: 210, r: 200 }, { tool: 'cat', p: [5, 5] }],
}

test('雪信往返无损', async () => assert.deepEqual(await decode(await encode(letter)), letter))

test('拒绝损坏或越界的雪信', async () => {
  const b = pack(letter)
  assert.throws(() => unpack(b.subarray(0, b.length - 3)))
  assert.throws(() => unpack(pack({ ...letter, events: [{ tool: 'stick', p: [9000, 0] }] })))
  await assert.rejects(decode('not-a-letter'))
})

test('简化保留拐角、去掉共线点', () => assert.deepEqual(simplify([0, 0, 50, 0, 100, 0, 100, 100]), [0, 0, 100, 0, 100, 100]))

test('落笔下凹且两侧起沿，覆雪后变浅', () => {
  const f = new Field(), pen = f.pen('stick', -1, 0)
  f.move(pen, 1, 0)
  assert.ok(f.at(0, 0) < -.1)
  assert.ok(f.at(0, .16) > 0)
  const deep = f.at(0, 0)
  f.fade(.5)
  assert.ok(Math.abs(f.at(0, 0) - deep / 2) < 1e-6)
})

test('足印与路径细分方式无关', () => {
  const a = new Field(), b = new Field()
  a.move(a.pen('cat', -2, 0), 2, 0)
  const pen = b.pen('cat', -2, 0)
  for (let x = -1.9; x < 2.05; x += .1) b.move(pen, x, 0)
  let diff = 0
  for (let i = 0; i < a.h.length; i++) if (Math.abs(a.h[i] - b.h[i]) > .02) diff++
  assert.ok(diff < 40, `差异 ${diff} 格`)
})

test('十字字形还原为两笔', () => {
  const S = 60, g = new Uint8Array(S * S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if ((Math.abs(x - 30) < 4 && y > 5 && y < 55) || (Math.abs(y - 30) < 4 && x > 5 && x < 55)) g[y * S + x] = 1
  assert.equal(trace(thin(g, S), S).length, 2)
})

test('汉字按规范笔顺：先横后竖，走之底最后写', () => {
  const of = ch => unpackStrokes(JSON.parse(readFileSync(`public/strokes/${(ch.codePointAt(0) >> 8).toString(16)}.json`))[ch])
  const [heng, shu] = of('十')
  assert.ok(heng.at(-1)[0] - heng[0][0] > .5 && shu.at(-1)[1] - shu[0][1] > .5)
  assert.deepEqual([...'雪迹我火国'].map(c => of(c).length), [11, 9, 7, 4, 8])
  assert.ok(of('迹').at(-1).at(-1)[0] > .3) // 末笔平捺收在右下
})

test('每种掉落物都能随雪信寄出并还原', () => {
  const events = TREASURES.map((fig, i) => ({ fig, x: i * 50 - 200, z: 60 - i * 20, r: i }))
  assert.deepEqual(unpack(pack({ events, sky: 1, weather: 0 })).events, events)
})

test('代写换行：英文不拆单词，汉字均匀分行', () => {
  const lay = (text, rows) => {
    const chars = [...text], glyphs = chars.map(c => ({ c, w: c === ' ' ? .5 : /[a-z]/i.test(c) ? .6 : 1, s: c === ' ' ? [] : [1] }))
    return wrap(words(chars, glyphs), rows).map(l => l.map(g => g.c).join('').trim())
  }
  assert.deepEqual(lay('SnowTrace', 2), ['Snow', 'Trace'])
  assert.deepEqual(lay('SnowTrace', 3), ['Snow', 'Trace'])
  assert.deepEqual(lay('hello my friend', 2), ['hello my', 'friend'])
  assert.deepEqual(lay('新年快乐呀', 2), ['新年快', '乐呀'])
  assert.deepEqual(lay('雪', 4), ['雪'])
})

test('手写字形覆盖字母、数字和常用标点，笔画都在字格内', () => {
  for (const c of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?-~&，。！？、♥') {
    const g = handGlyph(c)
    assert.ok(g && g.w > 0 && g.w < .7, c)
    for (const [x, y] of g.s.flat()) assert.ok(Math.abs(x) < .4 && Math.abs(y) < .6, `${c} ${x},${y}`)
  }
  assert.equal(handGlyph('t').s.length, 2)
})

test('代写按选定的位置和大小落笔', async () => {
  const l = await layout('Hi 2026', { w: 10, d: 6 })
  const span = ev => { const x = ev.flatMap(e => e.p.filter((_, i) => i % 2 === 0)); return [Math.min(...x), Math.max(...x)] }
  const [a, b] = span(ink(l, 0, 0)), [c, d] = span(ink(l, 3, -1, .5))
  assert.ok(Math.abs((c + d) / 2 - 300 - (a + b) / 4) <= 2)
  assert.ok(Math.abs((d - c) - (b - a) / 2) <= 3)
  assert.ok(b - a <= l.w * 100 + 5 && l.w <= 10 + 1e-6 && l.d <= 6 + 1e-6)
})

test('雪地太满时链接不超过上限，从最早的笔画开始略去', async () => {
  const wild = i => ({ tool: 'stick', p: Array.from({ length: 120 }, (_, k) => Math.round(Math.sin(k * 12.9898 + i * 78.233) * 800)) })
  const events = [{ fig: 'duck', x: 10, z: 20, r: 3 }, ...Array.from({ length: 3500 }, (_, i) => (i < 3100 ? { tool: 'twig', p: [i % 900, 5] } : wild(i)))]
  const { text, lost } = await encodeWithin({ sky: 1, weather: 0, events }, 8000), back = await decode(text)
  assert.ok(text.length <= 8000 && text.length > 6000)
  assert.equal(back.events.length, events.length - lost)
  assert.deepEqual(back.events[0], events[0])
  assert.deepEqual(back.events.at(-1), events.at(-1))
  assert.equal((await encodeWithin(letter, 8000)).lost, 0)
})
