// 打开页面时在后台算好声音素材，首次点按即可出声
import { shot, windLoop, string } from './dsp.js'

const SR = 44100, STRING_SR = 24000
const send = (group, key, rate, channels) => postMessage({ group, key, rate, channels }, channels.map(d => d.buffer))
for (const k of ['tick', 'tick', 'tick', 'crackle', 'crackle']) send('shots', k, SR, [shot(SR, k)])
send('wind', '', SR, [windLoop(SR), windLoop(SR)])
for (const m of [40, 47, 54, 61, 68, 75, 82]) send('piano', m, STRING_SR, string(STRING_SR, 'piano', m))
for (const m of [74, 86, 98]) send('glass', m, STRING_SR, string(STRING_SR, 'glass', m))
postMessage(null)
