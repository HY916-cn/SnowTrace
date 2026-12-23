// 从 hanzi-writer-data 提取笔画中线，按 Unicode 分片写入 public/strokes/。
// 每个坐标压成一个字符（0–91），点连写，笔画之间用空格隔开。
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { SIDE, BASE } from '../src/strokes.js'

const src = 'node_modules/hanzi-writer-data', out = 'public/strokes'
const q = v => String.fromCharCode(BASE + Math.max(0, Math.min(SIDE, Math.round(v / 1024 * SIDE))))
const shards = {}
for (const f of readdirSync(src)) {
  const ch = f.slice(0, -5)
  if (!f.endsWith('.json') || [...ch].length !== 1) continue
  const { medians } = JSON.parse(readFileSync(`${src}/${f}`))
  // 原始数据 y 轴向上，字框顶端为 900
  ;(shards[(ch.codePointAt(0) >> 8).toString(16)] ??= {})[ch] = medians.map(s => s.map(([x, y]) => q(x) + q(900 - y)).join('')).join(' ')
}
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const [k, v] of Object.entries(shards)) writeFileSync(`${out}/${k}.json`, JSON.stringify(v))
writeFileSync(`${out}/NOTICE.txt`, `笔顺与笔画中线提取自 hanzi-writer-data（源自 Make Me a Hanzi，字形出自文鼎科技字体），
本目录只保留笔画中线，并改为压缩的分片格式；依 Arphic Public License 使用与再分发，全文见同目录 ARPHICPL.TXT。
https://github.com/chanind/hanzi-writer-data
https://github.com/skishore/makemeahanzi
`)
copyFileSync(`${src}/ARPHICPL.TXT`, `${out}/ARPHICPL.TXT`)
console.log(Object.keys(shards).length, '片', Object.values(shards).reduce((a, s) => a + Object.keys(s).length, 0), '字')
