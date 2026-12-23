// 拍立得：任何画面都会缩小并抖动成像素照片，再装进白色相纸。
import { HAND, loadHand } from './fonts.js'

export const PW = 160, PH = 136
const FRAME = { w: 188, h: 222, x: 14, y: 14 }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

// 居中裁切；pixelate 用于外来照片，游戏画面本身已是像素风
export function develop(src, sw, sh, pixelate) {
  const c = document.createElement('canvas'), g = c.getContext('2d')
  c.width = PW; c.height = PH
  const k = Math.min(sw / PW, sh / PH), w = PW * k, h = PH * k
  g.imageSmoothingEnabled = pixelate; g.imageSmoothingQuality = 'high'
  g.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, PW, PH)
  if (pixelate) {
    const d = g.getImageData(0, 0, PW, PH)
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const t = (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16, i = (y * PW + x) * 4
      for (let n = 0; n < 3; n++) d.data[i + n] = Math.min(255, Math.floor((d.data[i + n] * .94 + 12) / 17 + t) * 17)
    }
    g.putImageData(d, 0, 0)
  }
  return c.toDataURL('image/png')
}

const cache = new Map()
export function loadImage(url) {
  if (!cache.has(url)) cache.set(url, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url }))
  return cache.get(url)
}

export async function drawCard(c, img, text = '', k = 1) {
  if (text) await loadHand(text)
  c.width = FRAME.w * k; c.height = FRAME.h * k
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#d9d8d2'; g.fillRect(0, c.height - k, c.width, k); g.fillRect(c.width - k, 0, k, c.height)
  g.drawImage(img, FRAME.x * k, FRAME.y * k, PW * k, PH * k)
  g.strokeStyle = '#1d2333'; g.lineWidth = k; g.strokeRect((FRAME.x - .5) * k, (FRAME.y - .5) * k, (PW + 1) * k, (PH + 1) * k)
  g.fillStyle = '#2b3350'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `${20 * k}px ${HAND}`
  g.fillText(text, c.width / 2, 186 * k, PW * k)
  return c
}

export async function fromFile(file) {
  const bmp = await createImageBitmap(file)
  const url = develop(bmp, bmp.width, bmp.height, true)
  bmp.close()
  return url
}
