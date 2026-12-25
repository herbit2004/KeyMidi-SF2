# 第三方数据与组件

所有运行时文件均随项目提供。程序启动只读站点本身的资源，独立 HTML 直接读取内嵌资源。下列外部网址用于核对来源。

## TimGM6mb.sf2

- 作者与版权信息为 © 2004 Tim Brechbill，© 2010 David Bolton。Debian 将音色数据标为 GPL-2.0-only。参见 [Debian 软件包说明](https://packages.debian.org/trixie/timgm6mb-soundfont) 和 [Debian 1.3-5 版权记录](https://metadata.ftp-master.debian.org/changelogs/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3-5_copyright)。
- 数据来源是 Debian 的 [timgm6mb-soundfont 1.3 原始归档](https://deb.debian.org/debian/pool/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3.orig.tar.gz)。归档 SHA-256 为 `af8f3a00e416dfb262bcaa904a1c84df04a51b72bbc1313aed012bc754bdf99b`。
- 项目中使用 [assets/TimGM6mb.sf2](assets/TimGM6mb.sf2) 原文件，5,969,788 字节，SHA-256 为 `c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854`。独立版保留完整 SF2 字节，采用 Base64 存储。没有将旧项目的 WAV 重打包。
- [GPL v2 全文](assets/GPL-2.0.txt) 对应 [SPDX GPL-2.0-only 文本](https://github.com/spdx/license-list-data/blob/main/text/GPL-2.0-only.txt)。分发时请保留原始 SF2、版权说明和许可全文。

## Tonal.js

- [assets/tonal.min.js](assets/tonal.min.js) 为 6.20.1 的官方浏览器构建，© 2015 danigb，MIT。使用 `Chord.detect`、`Chord.get`、`Key`、`Midi`、`Note` 处理本地音符。
- 原文件来自 [tonaljs/tonal 的浏览器构建](https://github.com/tonaljs/tonal/blob/65ce7d8a9bbf614492af1d4c40a4f98b0108f742/packages/tonal/browser/tonal.min.js)。SHA-256 为 `db58c28c2b935b01edbbbb021bcac7efd1372b97f18063b2951bcc35f63d2951`。独立版省略指向调试用 source map 的注释。
- 随附 [MIT 许可及适用范围](assets/Tonal-LICENSE.txt)，来自[同一提交的许可文件](https://github.com/tonaljs/tonal/blob/65ce7d8a9bbf614492af1d4c40a4f98b0108f742/docs/LICENSE)。未引入文档网站或网站示例代码。

## 实现参考

- [旧 KEYS-MIDI 项目](https://github.com/herbit2004/KEYS-MIDI/tree/52fbdb881eb20a3fc0fca92042761addb70bd43b) 只用于核对键位、交互和工程数据。新实现没有引用其站点资源或依赖旧目录。
- [SoundFont 2.04 规格](https://www.polyphone.io/doc/files/sf_specifications_v2.04.pdf) 用于核对 RIFF 与分区参数。[FluidSynth 音色加载实现](https://github.com/FluidSynth/fluidsynth/blob/master/src/sfloader/fluid_defsfont.c) 用于核对初始衰减的兼容处理。音频解析和播放由本项目的 JavaScript 实现。
- 调制器参考 [SoundFont 技术规格第 8、9 章](https://musescore.org/sites/musescore.org/files/2023-01/sfspec24.pdf)和 [NAudio 的控制器曲线说明](https://naudio.github.io/NAudio/api/NAudio.Sampler.SoundFontModulatorMath.html)。压缩采样布局参考 [FluidSynth 的 SoundFont 3 格式说明](https://www.fluidsynth.org/wiki/SoundFont3Format/)。未引入这些项目的运行库。
- [测试用 Ogg 文件](tests/fixture-tone.ogg) 为本机用已有 FFmpeg 的正弦波源生成的单频测试信号，400 Hz、0.4 秒、16 kHz 单声道。仅用于自动检查本机 Vorbis 解码与循环，不包含录音作品，应用页面和独立版均无需加载它。
- [Google Design](https://design.google/) 作为悬停、内容跟随和转场节奏参考。

以上条款各自对应列出的音色与组件。项目自有代码的发布许可由仓库所有者决定。
