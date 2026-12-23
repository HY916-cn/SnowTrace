// 规范笔顺：每个汉字的笔画中线，顺序与方向均按书写规则。
export const SIDE = 91, BASE = 35 // 字符 # 到 ~，其中 \ 由 JSON 转义

export const unpackStrokes = s => s.split(' ').map(t => {
  const p = []
  for (let i = 0; i < t.length; i += 2) p.push([(t.charCodeAt(i) - BASE) / SIDE - .5, (t.charCodeAt(i + 1) - BASE) / SIDE - .5])
  return p
})

const shards = new Map()
// 没有收录或加载失败时返回 null
export async function strokeOrder(ch) {
  const id = (ch.codePointAt(0) >> 8).toString(16)
  if (parseInt(id, 16) < 0x2e) return null
  if (!shards.has(id)) shards.set(id, fetch(`${import.meta.env.BASE_URL}strokes/${id}.json`).then(r => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : {})).catch(() => { shards.delete(id); return {} }))
  const s = (await shards.get(id))[ch]
  return s ? unpackStrokes(s) : null
}
