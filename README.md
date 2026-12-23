<div align="center">

# SnowTrace

**一片刚落的雪，拿根树枝写点什么。**

[![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Docker](https://img.shields.io/badge/Docker-nginx-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

[![Stars](https://img.shields.io/github/stars/HY916-cn/SnowTrace?logo=github&label=Stars)](https://github.com/HY916-cn/SnowTrace/stargazers)
[![Forks](https://img.shields.io/github/forks/HY916-cn/SnowTrace?logo=github&label=Forks)](https://github.com/HY916-cn/SnowTrace/network/members)
[![Last Commit](https://img.shields.io/github/last-commit/HY916-cn/SnowTrace?logo=git&logoColor=white)](https://github.com/HY916-cn/SnowTrace/commits/main)
[![Repo Size](https://img.shields.io/github/repo-size/HY916-cn/SnowTrace)](https://github.com/HY916-cn/SnowTrace)
[![Issues](https://img.shields.io/github/issues/HY916-cn/SnowTrace?logo=github&label=Issues)](https://github.com/HY916-cn/SnowTrace/issues)

低分辨率 3D、16 位抖动与像素图标，<br/>
在浏览器里写字、踩脚印、堆雪人、拍一张拍立得。

![雪夜里写着 SnowTrace，旁边有雪人、冰灯、雪鸭、相片和路过的狐狸](docs/preview.png)

</div>

---

## 核心特性

- **树枝写字**：笔画会压出凹痕、挤起雪沿，明暗随日光方向变化；越过边界时笔迹贴边继续。
- **手写代写**：边输入边在雪上预览，选好位置和大小，树枝再一笔笔写下来。9574 个汉字按规范笔顺书写，字母、数字和标点是一套单线手写字形，每次落笔都略有不同。
- **滚雪球堆雪人**：雪球越滚越大，松手后可以抓起来接着滚；拖到另一颗上叠放，三颗就是雪人。
- **脚印与摆件**：猫爪、狗爪、雁足、靴子；雪鸭、雪兔、小松树、冰灯和烟花。
- **雪下的小物件**：用扫帚扫出来，点一下各有反应——摇铃让摆件一起蹦，松果长成小松树，发条钥匙让雪鸭走一圈，雪鼠会钻走再冒头，还有八音盒、雪花球、手套和硬币。
- **拍立得**：拍完直接题字，再选放进雪地、存图或丢弃；放下的相片能拖动、缩放、旋转，也可以放入自己的照片，自动转成像素风。
- **全屏截图**：一键导出整片雪地，画面里没有按钮和光标。
- **时辰与天气**：清晨、白天、黄昏、极光夜；雪停、小雪、大雪。雪会慢慢盖住字迹，离开期间也在下。
- **声音**：雪声来自真实录音，划雪、扫雪、滚球跟着手速变化，脚印一步一响；背景是一首钢琴小曲，入夜后放慢，由代码合成。
- **手机与平板**：双指缩放旋转，摆件按住看准、松手放下，手写笔书写时忽略手掌；横竖屏各有布局。
- **雪信**：整片雪地编码进链接，对方打开会看到书写的全过程。

## 玩法说明

| 想做的事 | 操作 |
| --- | --- |
| 代写选位置和大小 | 点「代写」输入文字，拖动预览或点一下空处来定位，拖四角、滚轮或双指调大小，再点「写」 |
| 导出相片 | 点「拍立得」，题字后选「存图」；雪地里的相片点开也能存 |
| 导出全屏画面 | 点「截图」，得到不带界面的 PNG |
| 放入自己的照片 | 点「塞张相片」选择图片，或直接把图片拖进页面 |
| 摆弄相片 | 拖中间挪动，拖四角缩放并旋转；滚轮缩放，<kbd>Shift</kbd> + 滚轮旋转；触屏用双指 |
| 改字或收走相片 | 点开相片 |
| 找出埋着的小物件 | 用扫帚扫雪，每片新雪下埋着三件；换成别的工具点它，再扫一下即可清掉 |
| 关闭掉落物 | 点右上角的木箱图标，扫雪就不再扫出东西，选择会被记住 |
| 关闭路过的动物 | 点右上角的狐狸图标，选择会被记住 |
| 撤销 / 重来 | 「撤销」、<kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>，或在雪地上双指轻点；「新雪」铺平整片雪地 |
| 录下过程 | 点「录像」开始，再点一次结束并保存视频 |

雪地、相片与设置只保存在当前浏览器。「寄出」的链接不包含相片，长度不超过 8000 字符，写得太满时略去最早的笔画并给出提示。

## 本地开发

需要 Node.js 22.12 或更高版本。

```bash
git clone https://github.com/HY916-cn/SnowTrace.git
cd SnowTrace
npm install
npm run dev
```

| 命令 | 作用 |
| --- | --- |
| `npm test` | 验证雪面高度场、笔顺数据与雪信编码 |
| `npm run build` | 输出静态站点到 `dist/`，可部署到任意静态托管 |
| `npm run strokes` | 从 `hanzi-writer-data` 重新生成笔顺分片 |
| `npm run sounds -- <录音 613849> <录音 378056>` | 从两段原始录音重新切出雪声，需要 ffmpeg |

用 Docker 运行，打开 `http://localhost:8013`：

```bash
docker build -t snowtrace . && docker run -d --name snowtrace -p 8013:80 snowtrace
```

## 项目结构

```text
src/
  main.js        输入、工具条、主循环
  world.js       事件列表、摆件、雪球、撤销、存档、回放
  field.js       雪面高度场：刻痕、足印、清扫、覆雪
  stage.js       three.js 场景、雪面着色器、天空、像素后期
  models.js      低模            icons.js     像素图标
  glyph.js       代写排版        strokes.js   笔顺数据读取
  hand.js        手写字形        fonts.js     手写字体加载
  codec.js       雪信编码        polaroid.js  相片
  visitors.js    狐狸与大雁      sound.js     音效与混音
  dsp.js         琴声与风声合成  music.js     背景乐曲
  snow.mp3       雪声录音切片    clips.json   切片位置
  loot.js        雪下的小物件与各自的反应
public/strokes/  笔顺分片，按需加载
scripts/         笔顺数据与雪声切片的生成脚本
test/            单元测试
```

## 致谢

- 视觉风格参考 [ooak records 的 Snowfield](https://ooak-records.com/)，代码、模型、图标与乐曲为本项目自制。
- 笔顺数据来自 [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) 与 [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data)，依 [Arphic Public License](public/strokes/ARPHICPL.TXT) 使用。
- 界面与相片题字使用[小赖字体](https://github.com/lxgw/kose-font)，依 [SIL Open Font License 1.1](public/FONT-LICENSE.txt) 使用，分片来自 [@chinese-fonts/xiaolai](https://www.npmjs.com/package/@chinese-fonts/xiaolai)。
- 雪声剪自 Freesound 上的 [Footsteps_Mountain_Boots_Snow_Walk_Mono](https://freesound.org/s/613849/)（Nox_Sound）与 [sfx_snow_footstep-01](https://freesound.org/s/378056/)（bajko），均为 CC0。

---

## License

本项目采用 [MITNC-1.0](LICENSE) 协议授权。笔顺数据与小赖字体分别沿用致谢中列出的许可证。

2026 ©SnowTrace Contributors All rights reserved.
