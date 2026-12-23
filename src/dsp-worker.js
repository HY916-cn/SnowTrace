// 打开页面时在后台算好声音素材，首次点按即可出声
import { loop, shot, powder, windLoop, string } from './dsp.js'

const SR = 44100, STRING_SR = 24000
const send = (group, key, rate, channels) => postMessage({ group, key, rate, channels }, channels.map(d => d.buffer))
for (const k of ['stick', 'broom', 'ball']) send('rubs', k, SR, [loop(SR, k)])
for (const k of ['boot', 'dog', 'cat', 'goose', 'soft', 'dab']) for (let i = 0; i < 5; i++) send('shots', k, SR, [shot(SR, k)])
for (let i = 0; i < 2; i++) { send('shots', 'crackle', SR, [shot(SR, 'crackle')]); send('shots', 'powder', SR, [powder(SR)]) }
send('rubs', 'wind', SR, [windLoop(SR), windLoop(SR)])
for (const m of [40, 47, 54, 61, 68, 75, 82]) send('piano', m, STRING_SR, string(STRING_SR, 'piano', m))
for (const m of [74, 86, 98]) send('glass', m, STRING_SR, string(STRING_SR, 'glass', m))
postMessage(null)
