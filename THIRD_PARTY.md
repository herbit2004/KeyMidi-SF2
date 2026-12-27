# 第三方数据与组件

所有运行时文件均随项目提供。程序启动只读站点本身的资源，独立 HTML 直接读取内嵌资源。下列外部网址用于核对来源。

## TimGM6mb.sf2

- 作者与版权信息为 © 2004 Tim Brechbill，© 2010 David Bolton。Debian 将音色数据标为 GPL-2.0-only。参见 [Debian 软件包说明](https://packages.debian.org/trixie/timgm6mb-soundfont) 和 [Debian 1.3-5 版权记录](https://metadata.ftp-master.debian.org/changelogs/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3-5_copyright)。
- 数据来源是 Debian 的 [timgm6mb-soundfont 1.3 原始归档](https://deb.debian.org/debian/pool/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3.orig.tar.gz)。归档 SHA-256 为 `af8f3a00e416dfb262bcaa904a1c84df04a51b72bbc1313aed012bc754bdf99b`。
- 项目中使用 [assets/TimGM6mb.sf2](assets/TimGM6mb.sf2) 原文件，5,969,788 字节，SHA-256 为 `c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854`。独立版保留完整 SF2 字节，采用 Base64 存储。没有将旧项目的 WAV 重打包。
- [GPL v2 全文](assets/GPL-2.0.txt) 对应 [SPDX GPL-2.0-only 文本](https://github.com/spdx/license-list-data/blob/main/text/GPL-2.0-only.txt)。分发时请保留原始 SF2、版权说明和许可全文。

## KeyMidi Ensemble · FluidR3 GM

- [KeyMidi-Ensemble.sf2](assets/KeyMidi-Ensemble.sf2) 是从 Frank Wen 的 FluidR3 GM 3.1 制作的管弦乐选集。原始数据 © 2000–2002, 2008 Frank Wen，以 MIT 许可发布。参见 [Debian 软件包](https://packages.debian.org/trixie/fluid-soundfont-gm)、[版权记录](https://metadata.ftp-master.debian.org/changelogs/main/f/fluid-soundfont/fluid-soundfont_3.1-5.3_copyright)和随项目提供的 [COPYING 原文](assets/FluidR3-LICENSE.txt)。独立 HTML 和合奏 SF2 的 INFO 区也包含该许可。
- 2026 年 12 月 27 日从 [Debian 原始数据归档](https://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont_3.1.orig.tar.gz) 取得。归档 SHA-256 为 `2621acaa1c78e4abdb24bdd163230cc577e61276936d6aa6e3180582142f0343`。[发行说明文件](https://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont_3.1-5.3.dsc)提供归档校验值。制作用的 `FluidR3_GM.sf2` 为 148,398,306 字节，SHA-256 为 `74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0`。
- [制作脚本](tools/ensemble.cjs)选取 24 个 GM 预设，保留 Bank 和 Program，按分区选取一个声道，重采样部分素材，调整循环边界、颤音速率、音域及少数采样的微调。输出含 246 个单声道采样，共 18,329,638 字节，SHA-256 为 `b6bacb862e1d0b69b5f82c8ff53d0a8d10d4dd71e3a6b7304d82d21e853ad54f`。本项目负责选集和修改，原作者没有为本项目背书。
- 原始 README 还致谢 Suren M. Seron、Scott Hanan、Steve Aupperle、Chris Gillman、Alex Taubr、Chris Prola、Andrew Klenk、Winfried Hubbe、Dylan、Tim、Gort、Uros Katic 和 Ethan Winer。

## Tonal.js

- [assets/tonal.min.js](assets/tonal.min.js) 为 6.20.1 的官方浏览器构建，© 2015 danigb，MIT。使用 `Chord.detect`、`Chord.get`、`Key`、`Midi`、`Note` 处理本地音符。
- 原文件来自 [tonaljs/tonal 的浏览器构建](https://github.com/tonaljs/tonal/blob/65ce7d8a9bbf614492af1d4c40a4f98b0108f742/packages/tonal/browser/tonal.min.js)。SHA-256 为 `db58c28c2b935b01edbbbb021bcac7efd1372b97f18063b2951bcc35f63d2951`。独立版省略指向调试用 source map 的注释。
- 随附 [MIT 许可及适用范围](assets/Tonal-LICENSE.txt)，来自[同一提交的许可文件](https://github.com/tonaljs/tonal/blob/65ce7d8a9bbf614492af1d4c40a4f98b0108f742/docs/LICENSE)。未引入文档网站或网站示例代码。

## 末班渡轮

[原创多轨工程](songs/ferry.json)由本项目的[编曲代码](js/ferry.js)生成。电钢琴、颤音琴和爵士吉他轮流呈示主题。第 33 至 80 小节为吉他、电钢琴、指弹贝斯各十六小节独奏，鼓在末八小节与贝斯对答。前奏与尾声用同一组下行四度呼应。全曲用内置 TimGM6mb 合成，未使用外部歌曲的录音或 MIDI。

## I Got Rhythm

- 乐曲出自音乐剧《Girl Crazy》。George Gershwin 作曲，原词作者 Ira Gershwin。本项目只演奏器乐版。依据 New World Music Corporation 在纽约出版的 [1930 年初版扫描件](https://commons.wikimedia.org/wiki/File:George_Gershwin_and_Ira_Gershwin_-_I_Got_Rhythm.pdf)，版号 S-354-4，第 2–3 页为主歌，第 4–5 页为副歌。
- 该初版已于 2026 年 1 月 1 日在美国进入公有领域。参见[杜克大学公有领域中心的 2026 年清单](https://cspd.law.duke.edu/publicdomainday/2026)和[美国版权局对 1930 年作品的说明](https://blogs.loc.gov/copyright/2025/12/lifecycle-of-copyright-1930-works-in-the-public-domain/)。这一说明限于美国的初版作品。后来的编曲、演奏录音和其他地区的保护期限应分别判断。
- [js/rhythm.js](js/rhythm.js) 取原谱声乐旋律，先奏副歌再奏主歌，保留副歌延伸句与两种结尾。乐队编配、吉他独奏、鼓组对答、摇摆时值、力度和控制曲线为此工程制作。全曲由内置 SF2 合成，不含歌词、第三方 MIDI、原谱文件或其他演奏录音。

## 曲库的五首八轨乐队版

以下均根据列明的美国早期印本制作器乐工程，采用本项目的节奏组、独奏、乐器分配及控制曲线。收录范围不含歌词、后期录音、其他乐手的改编、扫描件或下载的 MIDI。出版年代与公版范围按[美国版权局说明](https://www.copyright.gov/what-is-copyright/)和[杜克大学公有领域中心的 2026 年清单](https://cspd.law.duke.edu/publicdomainday/2026)核对，其他地区的期限及再使用条件需另行判断。

- **St. James Infirmary Blues** 使用 Carl Sandburg 编《[The American Songbag](https://commons.wikimedia.org/wiki/File:Carl_Sandburg_-_The_American_Songbag.pdf)》，Harcourt, Brace，1927 年，第 228–231 页的 *Those Gambler’s Blues*。按 A 组第 1、3、4、5、7 节的音高及时值编排，保留 6/8 和两拍律动。这是[早期旋律版本](https://balladindex.org/Ballads/San228.html)，与后来的爵士录音有别。[编曲](js/james.js)
- **St. Louis Blues** 采用 W. C. Handy 的 [1914 年孟菲斯 Pace & Handy 初版](https://commons.wikimedia.org/wiki/File:W._C._Handy_-_St._Louis_Blues_%281914,_Pace_and_Handy%29.pdf)，版号 The St. L. B. 4，第 2–5 页。原谱 2/4 的时值等比扩大为 4/4。中段转入 G 小调哈巴涅拉，回到布鲁斯副歌后加入吉他独奏。[编曲](js/st-louis.js)
- **Basin Street Blues** 采用 Spencer Williams 的 [Mayfair Music Corp. 1929 年纽约印本](https://archive.org/details/carner_44_2190/page/n1/mode/2up)，约翰霍普金斯大学 Sheridan 图书馆 Sam Carner 藏品 MS-MUS-0060，盒 44，文件夹 2190。第 2 页为钢琴引子及主歌，第 3 页为副歌与两种尾房。保留两种结尾，在两轮副歌之间插入十六小节钢弦吉他独奏。[编曲](js/basin.js)
- **Georgia on My Mind** 采用 Hoagy Carmichael 的 [Southern Music 1930 年纽约初版](https://imslp.org/wiki/Georgia_on_My_Mind_(Carmichael,_Hoagy)#IMSLP1009862)，IMSLP #1009862，第 3–5 页。原谱词作者 Stuart Gorrell。保留 F 大调、2/2 拍、序唱、AABA 和两个终止句。第二轮前十六小节用爵士吉他即兴段取代。[编曲](js/georgia.js)
- **Ain’t Misbehavin’** 采用 Thomas Waller 和 Harry Brooks 作曲的 [Mills Music 纽约 1929 年版](https://levysheetmusic.mse.jhu.edu/collection/155/004a)，约翰霍普金斯大学 Lester S. Levy 馆藏 155/004a，第 3–5 页。原谱词作者 Andy Razaf。保留主歌、副歌和两种尾房。次中音萨克斯与单簧管轮流呈示主题，吉他与颤音琴接续。[编曲](js/aint.js)

## 小编制爵士

本组依据约翰斯·霍普金斯大学 Levy 乐谱馆藏的三个美国公版印本进行器乐改编。曲库不含下载的演奏文件、唱词、录音或影印本。爵士伴奏、变奏、独奏与控制器曲线均在本项目内编写。

- **鸳鸯茶 · Tea for Two**　Vincent Youmans。[Harms 1924 年版 7076-4](https://levysheetmusic.mse.jhu.edu/collection/214/012) 第 3–6 页。[两件乐器的分工](docs/tea-for-two.md)。
- **我爱的人 · The Man I Love**　George Gershwin。[Harms 1924 年版 7276-4](https://levysheetmusic.mse.jhu.edu/collection/196/030) 第 3–6 页。[吉他与电钢琴](docs/the-man-i-love.md)。
- **你走之后 · After You’ve Gone**　Henry Creamer、Turner Layton。[Broadway Music Corporation 1918 年版](https://levysheetmusic.mse.jhu.edu/collection/151/004) 第 2–3 页。[三重奏编排](docs/after-youve-gone.md)。

## 古典独奏、室内乐和爵士改编

以下作品引用的谱面来自所列早期出版物。核对范围为美国公有领域，见[杜克大学公有领域中心 2022 年清单](https://cspd.law.duke.edu/publicdomainday/2022)和[美国版权局关于早期出版物的说明](https://www.copyright.gov/what-is-copyright/)。现代校订、新的编配、演奏录音各自的权利以及其他地区的期限需另行判断。发布内容为本项目制作的演奏数据和编配代码，不包含扫描件、歌词、第三方 MIDI、当代吉他谱或商业录音。

- **Habanera / 哈巴涅拉** 采用 Georges Bizet 的歌剧《卡门》第一幕第 5 曲。依据巴黎 Choudens Père et Fils [1875 年初版钢琴声乐谱，版号 A.C. 3082](https://imslp.org/wiki/Carmen_%28Bizet%2C_Georges%29#IMSLP108884)的印刷页 49–59，实际核对的[馆藏扫描件](https://archive.org/details/carmenopracomi00bize) SHA-256 为 `e394f5cf422fd3739e149c7c3de280887878666a459fca3208c00fced1aa61df`。与下列 1910 年节选版比对后，沿用初版两轮主歌的合唱复唱、华彩与延长记号。室内乐配器、演奏力度、换气、弓法和细部速度为本项目制作。「低弦轻弓」用同一音色库中的弦乐，同音衬托大提琴。[工程](songs/habanera.json) · [编配](js/habanera.js)
- **Habanera · After Hours** 改编自比才《卡门》第一幕第 5 曲。主题依据 [The University Society 1910 年版，IMSLP #13991](https://imslp.org/wiki/Carmen_%28Bizet%2C_Georges%29#IMSLP13991)，印刷页 976–978，版号 1-699-5 至 3-699-5。五页谱本 SHA-256 为 `d0f6812003a41e8569a26bfc9b2b00bcc4edaec72cca5ee359cdea140247ad77`。把两个 2/4 小节合在一个 4/4 小节里，保留半音下行、三连音与大小调转换。七轨编制、和声、波萨诺瓦与摇摆之间的转换、独奏、对答与尾声为本项目新写。[工程](songs/habanera-jazz.json) · [编曲](js/habanera-jazz.js)
- **夜雪来信 / Letters in Snow** 依据 James Pierpont 的《Jingle Bells》，采用 G. W. Bemis 编的 *College Songs and Popular Ballads for Guitar*，波士顿 Oliver Ditson 1888 年版，印刷页 109。核对[夏威夷州档案馆的扫描本第 112 页](https://files.hawaii.gov/dags/archives/M93/M93-17-135_o.pdf#page=112)，SHA-256 为 `9154dd40493d904e96d4a963f83f50ff3c38708ebf9b3a44bdc7592ee01ca590`。将八小节副歌从 G 大调移至降 B 大调，普通八分音符采用摇摆节奏，保留原谱的附点和十六分音符。第 5 小节钢琴奏出副歌，第 13 小节颤音琴接唱原旋律，加入低声部答句，第 113 小节全队再现。前奏、装饰音、即兴、过门、贝斯与刷鼓的对答、和声、伴奏及尾声为本项目新写。[工程](songs/bells.json) · [编曲](js/bells.js)
- **Le Cygne / 天鹅** 取自 Camille Saint-Saëns 的《Le Carnaval des animaux》第十三曲。采用[作曲家本人为大提琴与一架钢琴编配的版本](https://imslp.org/wiki/Le_carnaval_des_animaux_%28Saint-Sa%C3%ABns%2C_Camille%29#IMSLP526291)，巴黎 Durand & Schoenewerk，约 1887 年，版号 D.S. 3767，[法国国家图书馆原件](https://gallica.bnf.fr/ark:/12148/bpt6k1182776s)。核对 IMSLP #526291 的大提琴分谱与总谱，PDF 第 3、7–9 页，SHA-256 为 `4a0f63ceb13addc0ec5e423c695e95da41cdf66ed3a0337fbea736598a398c57`。保留 G 大调、6/4 拍和 28 小节。弓速、揉弦、呼吸和两手踏板按本次演奏处理。[工程](songs/swan.json) · [转录和演奏处理](js/swan.js)
- **月光 · 古典吉他**沿用下列 1905 年《月光》谱本的乐句和高声部。新编 [D 大调独奏吉他版](js/clair-guitar.js)将六弦降至 D，改写内声和低音，按指板音域进行八度移位。三条可编辑音轨分别记录同一把琴的歌唱声部、内声和低音，不含外部录音、现代吉他谱或下载的演奏数据。
- **Clair de lune / 月光** 取自 Claude Debussy 的《Suite bergamasque》第三曲。依据[巴黎 E. Fromont 1905 年印本](https://imslp.org/wiki/Suite_Bergamasque_%28Debussy%2C_Claude%29#IMSLP83536)，版号 E. 1404 F.，IMSLP #83536，印刷页 14–19。核对的整册 PDF 的 SHA-256 为 `bcb0ddcc2cbe8083ba002c221af8d19ef38b80008db54d453e49b5cbd44e838c`。另对照[纽约 G. Schirmer 约 1920 年版](https://imslp.org/wiki/Suite_Bergamasque_%28Debussy%2C_Claude%29#IMSLP962690)，版号 45008，IMSLP #962690，印刷页 16–21。第 36 小节转调前，初版高音处的还原号不清，采用[Schirmer 第 18 页](https://s9.imslp.org/files/imglnks/usimg/a/ac/IMSLP962690-PMLP2397-debussy_suite_bergamasque_schirmer.pdf#page=18)明示的 B♮。第 14 小节的低音延至整小节，第 21、23 小节内声的附点时值按 Schirmer 版。第 55 小节最高音两版均在第三条上加线上，记作 E♭6。保留 72 小节、9/8 拍、降 D 大调与中段转调。双手使用同一架三角钢琴，按乐句设计速度、触键、和弦滚奏、延音与柔音踏板。[工程](songs/clair.json) · [转录和演奏处理](js/clair.js)
- **Nessun dorma / 今夜无人入睡** 取自 Giacomo Puccini 的《Turandot》第三幕。依据[米兰 G. Ricordi 1926 年钢琴声乐谱](https://imslp.org/wiki/Turandot_%28Puccini%2C_Giacomo%29#IMSLP869125)，Guido Zuccoli 缩编，版号 119772，IMSLP #869125，印刷页 291–295。第 296 页进入下一场，未采用。六页 PDF 的 SHA-256 为 `36405eebbb6164a7e165534e981546a8a886e94b58e74850a3c5a40b0b59c80c`。按单把古典吉他的音域重新分配歌唱声部、远处的合唱与器乐答句，第六弦降至 D。保留三个 2/4 短小节，轮指、低音和内声采用本次编配，第 31 小节保留男高音最后的 A4，第 34 小节按第 295 页末行还原八度震音的上方低音线。为独奏另写第 35 小节，以低 D 弦起奏 D 大三和弦，旋律再落 A4。[工程](songs/dorma.json) · [指法和编配](js/dorma.js)

- **Barcarolle / 船歌**　肖邦 Op. 60 升 F 大调。按[1846 年巴黎初版](https://imslp.org/wiki/Barcarolle%2C_Op.60_%28Chopin%2C_Fr%C3%A9d%C3%A9ric%29#IMSLP334199)，Brandus et Cie，B. et Cie. 4609，IMSLP #334199 第 3–13 扫描页编写。[逐页对应](docs/barcarolle.md)。
- **Le Sacre du printemps / 春之祭**　斯特拉文斯基，第一部《引子》《春之预兆与少女之舞》。采用[1921 年柏林 Éditions Russes de Musique 总谱](https://imslp.org/wiki/The_Rite_of_Spring%2C_K015_%28Stravinsky%2C_Igor%29#IMSLP858822)，R.M.V. 197b，IMSLP #858822 印刷页 3–27，截止排练号 37 之前。此早期版本在美国属于公版，其他地区保护期可能不同，尤其请留意[欧盟地区期限及演绎范围](docs/rite.md)。
- **Winter Wind / 冬风**　肖邦 Op. 25 No. 11。[1879 年 Breitkopf & Härtel 版 C. II. 23.](https://imslp.org/wiki/Etudes%2C_Op.25_%28Chopin%2C_Fr%C3%A9d%C3%A9ric%29#IMSLP113725) 的第 38–44 扫描页。[录入与演奏处理](docs/winter-wind.md)。

## 管弦乐工程

以下均依历史原刻谱录入和缩编。工程里的速度、配器、力度与表情由本项目编写。曲库不分发扫描件、外部 MIDI 或演奏录音。

- **Amy Beach · Gaelic Symphony, Op. 32**　[1897 年 Arthur P. Schmidt 总谱 S.436](https://imslp.org/wiki/Symphony_in_E_minor%2C_Op.32_%27Gaelic%27_%28Beach%2C_Amy_Marcy%29#IMSLP27125)。[完整第二乐章与演奏说明](docs/gaelic.md)。
- **Richard Strauss · Don Juan, Op. 20**　[1890 年 Jos. Aibl 总谱 R.2641](https://imslp.org/wiki/Don_Juan%2C_Op.20_%28Strauss%2C_Richard%29#IMSLP18774)。[开场和圆号两个选段](docs/don-juan.md)。
- **Gustav Mahler · Symphony No. 8**　[1911 年 Universal Edition 总谱 U.E.2772 / 3000](https://imslp.org/wiki/Symphony_No.8_%28Mahler%2C_Gustav%29#IMSLP17066)。[第一部开篇与第二部结尾](docs/mahler.md)。

## 浔阳琵琶 · 春江花月夜

《江山如画》系列音乐会[节目表](https://tv.cctv.com/2022/10/03/VIDESb1bNiwRswx5vFEonfSq221003.shtml)用于选曲。谱源为李芳园编订《南北派十三套大曲琵琶新谱》卷下，光绪二十一年（1895）石印本，[浙江图书馆第二册影页 15–21](https://commons.wikimedia.org/wiki/File%3AZJLib-65e6fe79969db848e322aa0d-2_%E5%8D%97%E5%8C%97%E6%B4%BE%E5%8D%81%E4%B8%89%E5%A5%97%E5%A4%A7%E6%9B%B2%E7%90%B5%E7%90%B6%E6%96%B0%E8%AD%9C%E4%BA%8C%E5%8D%B7%E5%88%9D%E5%AD%B8%E5%85%A5%E9%96%80%E7%90%B5%E7%90%B6%E8%AD%9C%E4%B8%80%E5%8D%B7_%E7%AC%AC2%E5%86%8A.pdf)。采用公版古谱的主干旋律。节奏、取舍和合奏编排见[工程说明](docs/xunyang.md)。未使用电视演出音频或现代改编谱。

## 实现参考

- [旧 KEYS-MIDI 项目](https://github.com/herbit2004/KEYS-MIDI/tree/52fbdb881eb20a3fc0fca92042761addb70bd43b) 只用于核对键位、交互和工程数据。新实现没有引用其站点资源或依赖旧目录。
- [SoundFont 2.04 规格](https://www.polyphone.io/doc/files/sf_specifications_v2.04.pdf) 用于核对 RIFF 与分区参数。[FluidSynth 音色加载实现](https://github.com/FluidSynth/fluidsynth/blob/master/src/sfloader/fluid_defsfont.c) 用于核对初始衰减的兼容处理。音频解析和播放由本项目的 JavaScript 实现。
- 调制器参考 [SoundFont 技术规格第 8、9 章](https://musescore.org/sites/musescore.org/files/2023-01/sfspec24.pdf)和 [NAudio 的控制器曲线说明](https://naudio.github.io/NAudio/api/NAudio.Sampler.SoundFontModulatorMath.html)。压缩采样布局参考 [FluidSynth 的 SoundFont 3 格式说明](https://www.fluidsynth.org/wiki/SoundFont3Format/)。未引入这些项目的运行库。
- [测试用 Ogg 文件](tests/fixture-tone.ogg) 为本机用已有 FFmpeg 的正弦波源生成的单频测试信号，400 Hz、0.4 秒、16 kHz 单声道。仅用于自动检查本机 Vorbis 解码与循环，不包含录音作品，应用页面和独立版均无需加载它。
- [Google Design](https://design.google/) 作为悬停、内容跟随和转场节奏参考。

以上条款各自对应列出的音色与组件。项目自有代码的发布许可由仓库所有者决定。
