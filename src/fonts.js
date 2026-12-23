// 界面、相片题字共用的手写体（小赖字体，SIL OFL 1.1），按用到的字分片下载。
export const HAND = '"Xiaolai SC", "HanziPen SC", "Kaiti SC", KaiTi, cursive'

// 画布不会自己触发字体下载，绘制前先等用到的字就绪；离线时用后备字体
export async function loadHand(text) {
  try { await import('@chinese-fonts/xiaolai/dist/Xiaolai/result.css'); await document.fonts.load('20px "Xiaolai SC"', text) } catch { /* 使用后备字体 */ }
}
