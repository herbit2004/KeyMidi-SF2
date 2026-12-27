# KeyMidi SF2

[v3.1 交响乐试听与验证](docs/ensemble.md) · [v3.0 实测结果](docs/v3-results.md) · [一页实操验收](docs/acceptance.md) · [从 MIDI 导入到交付](docs/capabilities.md) · [离线使用](docs/offline.md)

[打开在线钢琴](https://herbit2004.github.io/KeyMidi-SF2/) · [云端工程库](#云端工程库) · [乐队示范](https://herbit2004.github.io/KeyMidi-SF2/?demo=rhythm) · [吉他独奏与弯音](https://herbit2004.github.io/KeyMidi-SF2/?demo=solo) · [常用交互](#常用交互) · [离线使用](#保存与开发) · [交付目标](docs/goals.md) · [MIDI 交换检查表](docs/capabilities.md)

在浏览器里用 SoundFont 弹奏、录音、编曲和交换 MIDI。可以直接弹内置音色，也可以拖入自己的 SF2。音色解析、合成、波形和和弦分析均在本机完成。无需账号、API 密钥、CDN 或软件包安装。

右上角的 **CH / EN** 随时切换中文和英文。窄屏仅显示可切换到的语言。也可直接打开[中文界面](https://herbit2004.github.io/KeyMidi-SF2/?lang=ch)或 [English](https://herbit2004.github.io/KeyMidi-SF2/?lang=en)。界面记住手动选择。音色和曲库同时接受中英文搜索，用户的工程名、音轨名和源文件保持原样。

## 第一次使用

1. 打开[在线版](https://herbit2004.github.io/KeyMidi-SF2/)，或双击本地构建生成的 `local/KeyMidi-SF2.html`。默认随机载入一首曲库乐曲，等待你按播放。本地草稿单独保留。
2. 按 **Enter** 试听或暂停。载入中也能按播放，音色和工程就绪后开始。再按一次或点停止可取消。映射一同时按 **Z C B** 弹 C 大三和弦，空格延音。「释放」可停止当前声音。点音色名选用或试听其他预设。
3. 从工程名菜单新建空白工程。点红圆录制，再点方块结束并归位。重新按 Enter 听结果。
4. 框选几个音符，拖中间移动，拖两端成组拉伸。把指针停在选区内的音符上滚动，观察填充透明度和下方力度条同步变化。
5. 从「保存」写出 JSON、MIDI、混音 WAV 或分轨 ZIP。重新编辑请保留 JSON 和自选的音色库文件。导入时可直接拖进窗口。使用说明在右上角的问号中。

## 找功能和离线使用

按 **⌘ K / Ctrl K**，输入“弯音”、`mixer` 或拼音首字母。命令旁会显示当前快捷键。切换 **F2** 可用 Tab 走访各控件，方向键选菜单，回车执行。再按 F2 恢复电脑键盘弹奏。也可从工程菜单进入[命令搜索](docs/palette.md)。

网页首次启动只读取当前曲目、目录和内置音色。需要全曲库离线使用时，从工程菜单打开[离线使用](docs/offline.md)，下载后确认就绪。个人工程和自选音色请另存 [JSON 或便携包](docs/portable.md)。

## 云端工程库

选一首作品，点击任一乐段开始试听。按**突出声部**可以在不中断播放的情况下放轻其他乐器，缩略图会标出正在听的音轨。再按一次恢复全奏。切换乐段时跟随新声部，自由定位、换曲或打开副本时恢复原混音。

v3.1 重新校对了比奇、施特劳斯、马勒和斯特拉文斯基的七个合奏工程，调整了配器与混音。可从[四支圆号](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-call)、[比奇的弱音弦乐](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=gaelic-return)或[马勒的合唱与长号](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-viii)开始，按 Enter 播放。首次使用时按需读取 18.33 MB 合奏音色。v3.1.2 允许在音色读取期间先看谱和编辑。按播放可以排队，再按一次可取消。普通 MIDI 默认仍使用 TimGM。已有本机副本保留上次保存的编配，重新从曲库打开可听新版。

旧窗口若显示「重连 · KeyMidi-Ensemble.sf2」，请在新标签页[打开最新版](https://herbit2004.github.io/KeyMidi-SF2/latest.html)。可以让原窗口继续录制，保存后再[完成离线更新](docs/offline.md)。

首页和旧的 `?demo=library` 链接默认随机载入一首可编辑的乐曲，停在开头。启动恢复草稿开启且有可用草稿时，会优先恢复。指定曲目或段落的直达链接仍打开对应副本。手动点「曲库」可按曲名、乐器或风格搜索。在分轨缩略图上点选位置，按试听，或直接选一个段落。打开副本会定位到选中的段落，点「回到开头」可从头开始。曲目的 MIDI 可单独下载。选中具名段落后点「复制链接」，收件人打开时会同时定位音轨和控制曲线。未手动选择段落时，链接和「打开副本」都从曲首开始。网页刷新目录后就能识别[新发布的 JSON 或 MIDI](songs/README.md)，离线版带有构建时的曲库。

- [浔阳琵琶 · 春江花月夜](https://herbit2004.github.io/KeyMidi-SF2/?demo=xunyang) · 9:31。李芳园 1895 年谱十段新编。可直接听[枫林箫声](https://herbit2004.github.io/KeyMidi-SF2/?demo=xunyang-xiao)和[归舟](https://herbit2004.github.io/KeyMidi-SF2/?demo=xunyang-home)。[古谱、段落和代奏说明](docs/xunyang.md)。
- [鸳鸯茶 · Tea for Two](https://herbit2004.github.io/KeyMidi-SF2/?demo=tea-for-two) · 3:27。钢琴和原声贝斯。第二遍[贝斯接过主题](https://herbit2004.github.io/KeyMidi-SF2/?demo=tea-for-two-bass)，接着听两件乐器[轮流接句](https://herbit2004.github.io/KeyMidi-SF2/?demo=tea-for-two-trade)。
- [我爱的人 · The Man I Love](https://herbit2004.github.io/KeyMidi-SF2/?demo=the-man-i-love) · 4:21。电钢琴负担低音，尼龙吉他唱出旋律。[小调中段](https://herbit2004.github.io/KeyMidi-SF2/?demo=the-man-i-love-bridge)后调换主奏。
- [你走之后 · After You’ve Gone](https://herbit2004.github.io/KeyMidi-SF2/?demo=after-youve-gone) · 3:41。颤音琴、爵士吉他和原声贝斯。听[吉他双音](https://herbit2004.github.io/KeyMidi-SF2/?demo=after-youve-gone-sixths)、[贝斯独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=after-youve-gone-bass)和[颤音琴应答](https://herbit2004.github.io/KeyMidi-SF2/?demo=after-youve-gone-mallets)。
- [德彪西 · 月光 · 古典吉他](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-guitar) · 4:11。独奏吉他，六弦降到 D。保留[钢琴版](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair)，两版同为 72 小节。可从[三次问答](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-guitar-questions)、[流水琶音](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-guitar-water)和[余韵](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-guitar-ending)对照速度、揉弦和换把。
- [肖邦 · 船歌](https://herbit2004.github.io/KeyMidi-SF2/?demo=barcarolle) · 8:58。升 F 大调作品 60，116 小节。可从[左手舟行](https://herbit2004.github.io/KeyMidi-SF2/?demo=barcarolle-boat)或[双颤音](https://herbit2004.github.io/KeyMidi-SF2/?demo=barcarolle-trills)进入，查看双手和换踏板的配合。[乐谱与处理](docs/barcarolle.md)
- 斯特拉文斯基《春之祭》第一部开头分成两个连续工程。从[引子](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=rite-opening)的大管独奏，到[春之预兆与少女之舞](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=rite-augurs)的交错重音。两段约 6 分钟，采用 1921 年总谱的前 247 小节。[配器、乐段与版本](docs/rite.md)
- [肖邦 · 冬风练习曲](https://herbit2004.github.io/KeyMidi-SF2/?demo=winter-wind) · 3:07。96 小节全曲。听[左手主题](https://herbit2004.github.io/KeyMidi-SF2/?demo=winter-wind-theme)、[六连音换手](https://herbit2004.github.io/KeyMidi-SF2/?demo=winter-wind-swap)和[弱奏推回主题](https://herbit2004.github.io/KeyMidi-SF2/?demo=winter-wind-piano)。末行的 28 个小音符分布在终止和弦之后的三拍。
- [比奇 · 盖尔交响曲第二乐章](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=gaelic) · 7:25。完整反复和两种结尾。可折叠圆号、木管、弦乐和打击乐，单听拨弦怎样接过木管的节奏。
- 施特劳斯《唐璜》分为[开场与第一主题](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan)和[圆号主题](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-horns)。开场 1:07，圆号主题 1:05。试着独奏弦乐组，观察演奏中切换的音色。
- 马勒第八交响曲选段 · [第一部开篇](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-viii) 2:07，[第二部神秘合唱至终曲](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-finale) 5:08。合唱由人声音色代奏，无歌词演唱。
- [卡门 · 哈巴涅拉](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera) · 3:16。单簧管和小提琴各唱一段。开头听大提琴的附点舞步，主奏进来后，低弦让出弱拍。单独静音「低弦轻弓」轨可听大提琴的原声部。[0:05 单簧管独唱](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-clarinet) · [0:31 弦乐应答](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-answer) · [0:44 大调副歌](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-refrain) · [1:10 木管复唱](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-choir) · [1:36 弦乐间奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-interlude) · [1:43 小提琴独唱](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-violin) · [2:47 全奏复唱](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-tutti) · [3:01 最后的警告](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-cadenza)。
- [卡门 · 哈巴涅拉 · After Hours](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz) · 4:41。三角钢琴和长笛轮唱主题。贝斯和康加鼓把波萨诺瓦带进摇摆段。尼龙吉他走双音，电钢琴弹出五连音，鼓组用半拍律动托住它，长笛把后半句交给吉他和钢琴。萨克斯只在回主题前客席八小节。
  - [0:10 半音下行](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-theme) · [0:44 大调副歌](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-major) · [1:06 贝斯与康加鼓](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-conga) · [1:16 尼龙弦独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-nylon)。
  - [1:58 电钢琴独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-rhodes) · [2:40 长笛独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-flute) · [3:22 中音萨克斯独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-alto) · [3:43 主题换手](https://herbit2004.github.io/KeyMidi-SF2/?demo=habanera-jazz-return)。
- [夜雪来信 · Letters in Snow](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells) · 4:01。钢琴先奏《铃儿响叮当》的完整副歌。第二遍颤音琴一手唱原旋律，另一手在长音下回答，吉他在第 16 小节末滑入。单簧管、爵士吉他、三角钢琴和低音提琴各有十六小节独奏。第 89 小节起，贝斯和刷鼓从两小节一答缩短到两拍。合奏再现时，第 114 小节全队停一拍，提前接回下一句。
  - [0:09 钢琴主题](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-theme) · [0:24 颤音琴接唱](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-repeat) · [0:40 单簧管即兴](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-horn) · [1:10 爵士吉他独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-sax) · [1:41 颤音琴过门](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-vibes)。
  - [1:48 钢琴独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-piano) · [2:18 低音提琴独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-bass) · [2:49 贝斯与刷鼓](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-brushes) · [3:20 单簧管与吉他接力](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-trade) · [3:35 合奏再现](https://herbit2004.github.io/KeyMidi-SF2/?demo=bells-return)。
- [天鹅 · Le Cygne](https://herbit2004.github.io/KeyMidi-SF2/?demo=swan) · 2:43。圣桑，大提琴与钢琴。三轨独立编辑，两个钢琴声部共用踏板。[0:05 大提琴进入](https://herbit2004.github.io/KeyMidi-SF2/?demo=swan-entrance) · [0:49 高音回旋](https://herbit2004.github.io/KeyMidi-SF2/?demo=swan-arc) · [1:51 长弓渐强](https://herbit2004.github.io/KeyMidi-SF2/?demo=swan-bow) · [2:24 高八度尾声](https://herbit2004.github.io/KeyMidi-SF2/?demo=swan-coda)。
- [月光 · Clair de lune](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair) · 4:28。德彪西，钢琴独奏。左右手分轨，9/8 拍。开头右手的降 D 与 F 跨过小节线，等左手接住再轻快回转。中段琶音推向高潮，再现高八度收轻。[0:53 自由速度](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-rubato) · [1:10 和弦应答](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-chords) · [1:41 左手琶音与延音踏板](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-flow) · [2:12 转入 E 大调](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-bridge) · [2:15 旋律力度](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-peak) · [2:34 柔音踏板](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-return) · [3:02 主题再现](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-reprise) · [4:11 渐慢尾声](https://herbit2004.github.io/KeyMidi-SF2/?demo=clair-coda)。
- [今夜无人入睡 · Nessun dorma](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma) · 2:35。普契尼，古典吉他独奏。旋律、内声、低音分轨，共用尼龙弦音色。[0:41 咏叹主题](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-theme) · [1:01 长音揉弦](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-vibrato) · [1:34 远处应答](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-echo) · [1:45 低音推进](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-bass) · [2:03 黎明的呼唤与速度曲线](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-finale) · [2:08 轮指渐强与逐音力度](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-tremolo) · [2:20 吉他尾奏，收在 A4](https://herbit2004.github.io/KeyMidi-SF2/?demo=dorma-close)。
- [Georgia on My Mind](https://herbit2004.github.io/KeyMidi-SF2/?demo=georgia) · 3:44。吉他序唱后是中音萨克斯主旋律。0:55 主题，1:38 长笛桥段，2:20 爵士吉他独奏。
- [St. James Infirmary Blues](https://herbit2004.github.io/KeyMidi-SF2/?demo=james) · 2:09。1927 年收录的早期旋律。小调 6/8，弱音小号、风琴和原声贝斯轮流带队。
- [Basin Street Blues](https://herbit2004.github.io/KeyMidi-SF2/?demo=basin) · 2:51。钢琴起句的八人小乐队。1:31 钢弦吉他独奏，2:10 铜管再现。
- [St. Louis Blues](https://herbit2004.github.io/KeyMidi-SF2/?demo=st-louis) · 3:06。1:06 切到小调和哈巴涅拉节拍，2:12 转入爵士吉他。
- [Ain’t Misbehavin’](https://herbit2004.github.io/KeyMidi-SF2/?demo=aint) · 2:59。刷鼓和原声贝斯托住旋律，单簧管、次中音萨克斯和颤音琴对答。第 33 至 40 小节能听到吉他长音下的鼓刷扫奏。
  - [1:14 鼓刷画圈](https://herbit2004.github.io/KeyMidi-SF2/?demo=aint-brushes) · [1:48 吉他独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=aint-solo) · [2:05 颤音琴对答](https://herbit2004.github.io/KeyMidi-SF2/?demo=aint-vibes)。
- [末班渡轮 · Last Ferry](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry) · 3:58。D 大调，八轨原创。吉他、电钢琴和指弹贝斯各独奏十六小节。听第 57 小节的电钢琴在四拍上弹三组和弦，第 69 小节贝斯接过相同节奏。第 81 小节颤音琴带回副歌，萨克斯只在句尾短答。
  - [1:20 吉他独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-solo) · [1:59 电钢琴独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-rhodes) · [2:19 电钢琴变奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-cross)。
  - [2:38 贝斯独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-bass) · [2:58 贝斯与鼓](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-drums) · [3:17 颤音琴再现](https://herbit2004.github.io/KeyMidi-SF2/?demo=ferry-return)。
- [I Got Rhythm](https://herbit2004.github.io/KeyMidi-SF2/?demo=rhythm) · George Gershwin，1930 年。双管、行进低音和吉他，段落见下表。

打开《月光》或《船歌》，在卷帘上方，时间尺用短刻度标记密集的速度变化。悬停可查看当前位置的速度、拍号和调性，拖动可定位到想听的地方。

具体的谱本、出处及编配处理见[曲库来源](THIRD_PARTY.md)。

## I Got Rhythm

按 **Enter** 从头听，点曲名旁的段落名选一段。也可以从工程名菜单进入曲库重新打开这首曲子。直达链接只在本次打开时跳过随机选择和自动恢复。单纯试听不会覆盖草稿，动手修改后会正常保存草稿。

| 位置 | 可以听到什么 | 可以试什么 |
|---|---|---|
| 第 1 小节 · 0:00 | 次中音萨克斯起句，小号接唱 | 独听两轨，观察力度、吐音和换气留白 |
| 第 35 小节 · 0:45 | 节奏放松，两小节引子带入小调主歌 | 打开电钢琴的 CC 64，查看踩踏板后的音尾 |
| 第 63 小节 · 1:24 | [32 小节吉他独奏](https://herbit2004.github.io/KeyMidi-SF2/?demo=solo)，行进贝斯和叮叮镲 | 拖动弯音点修改推弦，切到 CC 1、7、11 看调制、音量和表情 |
| 第 95 小节 · 2:06 | 铜管和鼓轮流演奏 | 打开鼓轨的力度区，对比军鼓重拍和轻击 |
| 第 103 小节 · 2:16 | 主题再现，三支管乐合奏 | 右键 BPM 看最后几小节怎样放慢收尾 |

全曲约 3 分 02 秒，降 B 大调，136 小节。旋律根据 [George Gershwin 1930 年版原谱](THIRD_PARTY.md#i-got-rhythm)核对。九个声部由[谱面代码](js/rhythm.js)一次生成普通工程数据，使用内置 TimGM6mb 合成。工程 JSON 保留混音和分段。标准 MIDI 可带走音符、控制事件、速度、调号和段落标记，实际音色随播放器而异。

## 分轨卷帘

从音轨栏上方的视图菜单选「合轨」「分轨」或「片段」。三种视图共用时间位置，缩放可分别调整。分轨时每轨都有独立音域和小键盘，切到片段可以整段移动。

- 选中轨名或琴键切换当前轨。双击轨名恢复这一轨的音域。指针放在某个小键盘上滚动，单独平移该轨音域。
- 直接画音、双击、拖动、拉伸或跨轨框选。悬停在选中音符上滚动调力度。底部控制区跟随当前轨。
- 在空白处滚动浏览其他音轨，Shift 滚动横移。⌘ / Ctrl 滚动缩放时间，同时按 Shift 缩放轨高。隐藏的音轨不占行。

## 标准 MIDI 交换

打开文件后，从工程名菜单选择[MIDI 导入检查](docs/midi-review.md)核对源轨和演奏轨、音色映射、鼓组与代奏。在「曲线」中看每个通道有多少消息真正改变了数值，点选即可跳到首次变化。可以打开 [RMID 和 KAR](docs/midi-wrappers.md)，识别 [SMPTE 时间码、独立序列和歌词](docs/midi-sequences-lyrics.md)。需要编辑谱面时，切到[五线谱](docs/score-plus.md)，与卷帘联动，导入或导出 MusicXML / MXL。

常规交换优先用格式 1 保留原轨。格式 0 合并文件轨，遇到同键重叠、跨端口或前缀问题时按预检提示处理。保留原件、保留演奏事件和复现音色对应不同目标，见[逐事件核对](docs/midi-audit.md)。

从「保存 → MIDI 导出设置」检查原始 Program、Bank 的 MSB / LSB 和通道。支持编号从 0 或 1 开始显示。快速导出保留原音高和事件，设置中可选择只导出可听音轨、将混音台推子与移调写入 MIDI。操作方法和边界见[交换检查表](docs/capabilities.md)。

选择弯音后再次打开「曲线 → 弯音范围」，输入起始拍与半音数。范围用标准 RPN 0 表示。导入的缺失音色变体会优先用 GM 代奏，保留原始音色编号。已用 macOS 自带的标准 MIDI 读写接口核对两个格式，见[验证记录](docs/verification.md)。

## 段落导航和转调

- 在工程名菜单的「段落与片段」里保存全轨段落，或导入带标记的 MIDI。点曲名旁的段落名查看小节和时间，点击即可跳转。窄屏从工程名菜单选「跳到段落」。播放时跳段会继续播放，暂停时只移动播放头。跳到 A–B 之外会暂时关闭循环并保留范围。
- 右键 BPM 或拍号，在「速度、拍号与调号」中按拍位增删、移动或修改调号。也可以用「音符 → 调性与音高折叠 → 插入调号」。和弦助手跟随播放头，修改调性只影响所在段，已有音符不变。网格高亮和画笔吸附按音符所在拍位判断。
- MIDI 0 和 1 都会保存起始调、转调和段落起点名称。保留段落终点和单轨片段请用工程 JSON。

## 演奏和编曲

- 深色工作区的音轨列表位于左侧。顶部可以打开混音台或添加音轨，底部点音色库文件名可选音色或加载本地库。右侧工具栏和卷帘各自分区，当前工具有淡紫色选框。
- 右上角切换「编曲」与「演奏」，不会中断录制或回放。默认「音流」中，实心回放音符落到琴键，演奏的描边音符从琴键上行，录音时两者叠加。琴键、滑奏和音流沿用编曲轨道配色，同音齐奏沿键心叠放，其他轨道的颜色从两侧和键顶露出。右上角切到「滑奏」可恢复原有的三八度多触点音带，向上增大力度。
- 音轨上的静音、独奏与可见性在悬停或键盘聚焦时出现。卷帘工具栏的「力度」开关展开力度区。点时间码可切换秒数和小节显示。
- 打开琴键上方的「控制台」调效果、力度、移调、映射和 MIDI。小屏幕用滑杆图标展开，主音量也在里面。键盘、音符和音轨之间会相互提示。减少动态效果偏好会关闭过渡动画。

## V2.0 曲线与播放

点钢琴卷帘上方的「曲线」选择 **弯音** 或 **音量 CC 7**。窄屏若只显示图标，点力度旁的箭头。菜单上的绿点表示当前轨或共用的 MIDI 通道已有数据。左边的按钮负责收起或重新显示当前曲线。

- 在空白处拖画渐变。拖已有的点可以移动它，按住 Shift 从点上拖出新渐变。用滚轮微调，右键可输入数值。弯音悬停提示会显示当前弯音范围对应的半音数。
- 展开曲线后，再点「曲线 → 精确渐变」或右键打开。输入起止拍和数值，选择直线、平滑 S 形、先慢后快或先快后慢。拍位从 0 开始。一次应用可以一次撤销。「弯音回正」在指定位置写入 0。
- 选中**力度**可单独调整每个音符的起音强度。**音量 CC 7** 也会影响已经按下的长音。回放时亮点跟随控制曲线，在宽屏工具栏还会显示数值。
- 下载[四秒练习工程](docs/examples/KeyMidi-Curves.json)后拖入页面。按 Enter 听风琴升高两个半音、回到原音，再逐渐消失。最后一拍末尾恢复音量，便于接着编辑。

和弦助手按识别结果、组成音与和弦建议分区。最低音用圆点标记，区分演奏、踏板保留的音、回放和选区。可能有多个答案时会列出候选，缺音时会提示补音。建议和试听都在本机完成。

## V1.10 本地工程库

从工程名或保存菜单打开「本地工程库」。选择「保存本地版本」可以附加备注，已经保存过的工程也能另存独立副本。同名工程各有自己的历史。打开旧版副本可独立编辑，「恢复为新版」会追加版本。归档的工程可随时移回。

- 编辑后自动保留草稿，最多保存最近 8 份。工程名菜单可「打开本地草稿」或开启「启动时优先恢复草稿」。启动中可以切换语言、展开和弦助手、混音台或切换视图。新建、选音色、弹奏、编辑或录制会优先，稍后收到的曲库数据不会覆盖当前工程。可在「自动草稿」里找回其他内容。录制停止后才写入这次录音。突然断电或浏览器被强制终止仍有可能丢失最近操作。
- 保存版本时可勾选同时保存外部 SF2 / SF3，或在音色选择器的「…」菜单点「保存到本机」。重开工程只加载需要的库，核对文件内容后自动重连。同一个库只保留一份，移除本机副本不会修改原文件。
- 工程、历史和已保留的音色仅存于当前浏览器、当前网站的 IndexedDB。不同浏览器、网址来源和独立文件可能使用不同的存储空间。存储配额、隐私设置、清除网站数据都会影响可用性。JSON 文件可独立保存和传输，外部音色仍需保留原文件。

## V1.9 键盘分区与音色

右键琴键上方的音色名，或从工程名菜单、音轨「…」、混音台进入「分区与音色」。选择「左右分区」或「全域叠奏」，也可勾选任意音轨，拖动色条两端或输入上下限。在空白工程中可直接添加音轨，取消会放弃这次调整。

- 启用后，键底颜色表示按当前力度能触发的音轨。重叠区同时发声，力度边界也可做分层。同一按键的各层一起松开、延音，分别写入各自音轨。分区只影响输入，修改分区不会重新分配原录音。
- 分区使用轨道移调前的音高。电脑键盘、屏幕琴键、演奏音带和默认 MIDI 输入都支持。外接 MIDI 的按通道分轨模式仍以输入通道为准。分区遵从隐藏、静音、独奏与各自 SF2 采样音域。
- 选中音轨名，可给音量包络增加起音时间或覆盖释放时长，用亮度和共振调节滤波。双击单个滑杆复位。效果用于新触发的声音、回放与音频导出，保存在 JSON 中。MIDI 文件只包含实际音轨和 MIDI 事件。

## V1.8 录音与择优

右键红圆，或点循环键旁的箭头进入「录音设置」。应用设置后点红圆开始。预备拍不会录入工程，录音量化可跟随卷帘、关闭或选独立网格。强度越小，越接近原始弹奏时间。仅调整新录音符起止时间，控制器保留实际时序。

- **叠录**为默认方式。A–B 循环时，下一圈可以听到已经录入的内容。
- **区间替换**从 A 录到 B 自动结束，按起音位置替换有新输入的轨道。提前停止也会应用整段 A–B。没有新音符时保留原音符，单独录入一种控制器会替换区间内同种控制器。原始录音保留在版本列表中。
- **多遍择优**循环录入最多 128 遍，空遍跳过。停止时先采用最后有音符的一遍，同时打开试听列表。每轨均可通过「录音版本」重选，也可撤销。原有伴奏正常回放，录入的各遍互不叠加。
- 区间替换和择优完成后自动恢复叠录。备选版本与区间一起写入 JSON，按录制时的绝对拍位保存。修改区间后再采用其他遍，当前修改也会另存为一个备选版本。MIDI 与音频只导出已采用的内容。

## V1.7 多轨片段

从左侧音轨视图菜单选择「片段」。新视图与卷帘共用音符、音色、节拍和播放头。已有片段保留名称，其余内容按小节临时分组。单纯打开视图不改工程。

- 拖动片段中间可横移或换轨，按 Alt 拖动可复制，拖动两端向内裁剪。拖空白新建区间，双击进入卷帘。按 Shift 多选，方向键逐格移动或切换目标轨。Esc 可取消拖动。
- 时间尺点击定位。选中片段后用剪刀分割，同轨多选可拼接。⌘/Ctrl D 向后重复一次，右键可指定次数。每次重复都会生成能独立编辑的音符。⌘/Ctrl L 设置 A–B 并循环试听。裁剪和删除均可撤销。
- 长音归起音所在片段，分割标记不重新触发长音。移动和复制包含片段内控制事件以及末端的踏板松开，速度与拍号留在原位置。切开跨片段的踏板动作时会补抬踏板，连同后续小节一起搬动可保留原来的延音时长。目标有片段会取消整批操作。旧工程中的重叠标记可在「段落与片段」调整。
- 触控板横滑或 Shift 滚轮移动时间轴，⌘/Ctrl 滚轮指针缩放。JSON 保留片段标记，MIDI 导出展开后的实际音符与控制事件。

## V1.5 导出音频与扩展音色

- 点「保存 → 导出音频…」，选择整曲、A–B 或仅选中音符。选择混音、当前轨或分轨。分轨 WAV 等长且起点对齐。大工程可按浏览器能力选择直接写 ZIP 或分包下载。逐轨压限或归一化后，叠加结果可能与混音不同。静音、隐藏、独奏和推子均生效。
- 采样率可选 44.1、48 或 96 kHz，位深可选 16 位、24 位 PCM 或 32 位浮点。可切换单声道、保留效果或设置 0–20 秒尾音。峰值归一化默认关闭，打开时每个文件单独调整到 98%。
- 确认预计时长和大小后开始导出。中途可取消。若浏览器没有自动下载，点完成提示里的「再次保存」即可复用刚生成的文件。全部音频留在本机处理。
- 除 SF2 外，也能载入浏览器支持解码的 SF3。音色库读取、解析分区和解码有各自的进度。载入失败会保留原库。支持预设与乐器的调制器、力度分层、左右采样分区、弯音灵敏度和 RPN 粗调、微调。[格式和限制](docs/compatibility.md#soundfont-引擎)

## V1.4 音符处理、步进与编排

- 打开「音符 → 音符处理」。有选区就处理选区，否则处理当前轨。灰色是原音符，彩色是预览。可调量化强度和摇摆，加入人性化偏移，压缩或扩展力度，画渐变，生成扫弦和琶音，处理连奏、重叠、反转、镜像或对齐调内音。试听最长 16 秒。应用后可一次撤销。
- 从网格或音符菜单选择「调性与音高折叠」。可以高亮大调或自然小调、吸附调内音、仅显示可见轨用到的音高。折叠时优先保留已使用的行。按 Alt 临时关闭吸附。
- 选中鼓轨后打开「音符 → 鼓组步进」。点行名试听，点击或拖动连续写入或擦除，滚轮调力度，Shift 加重。触屏可切换「连画」。循环试听只播放当前小节。切换小节仍保留未提交的编辑，点「应用」统一写回。
- 内置「刷鼓」的 D2、D♯2 分别是两种短刷击，E2 是画圈刷奏。步进器默认写两拍，细线表示持续时间，滚轮调力度。可在钢琴卷帘里拉长或缩短一圈，长按会连续扫奏。鼓手会在换到嗵鼓或叮叮镲前抬起刷子。可在《St. James Infirmary Blues》第 45 小节和《Ain’t Misbehavin’》第 33 小节试听。
- 刷奏由内置 TimGM6mb 的循环噪声采样加上随时间变化的音量和滤波实现。MIDI 0 / 1 会保留鼓通道、程序 40（从 0 起算）、键号、力度与音长。其他播放器以自己的鼓组映射和包络为准，若需还原相同刷声可导出 WAV。
- 「段落与片段」可从 A–B、所选音符或当前小节创建。选全部音轨或一条轨，保存名字与范围。拖下方色块设目标起拍，选择重复次数、是否带入控制事件，再复制或移动。标记用于定位和选择，复制后的音符可独立编辑。移除标记会保留音符。

## V1.3 多音色库和混音

- 点击琴键上方的音色名。从左上角下拉框切换音色库。可多选或拖入多个 SF2、SF3 文件，也能把一个 JSON 和它用到的库同时拖入。用星标收藏常用预设，「最近」显示当前库最近选用的音色。
- 横向移动查看音高分区，纵向移动查看力度层。点喇叭固定试听对象，再在图上按下或滑动试听。图表聚焦时也可用方向键。
- JSON 保留各轨的音色库关联。下次打开时拖入原文件，即使改名也能按内容重连。点库名旁的「…」可按编号重新匹配、释放解码缓存或卸载。请自行保留外部库文件。
- 点击音轨列表上方的推子图标打开混音台。拖动各轨音量，点轨名编辑声像、移调、微调、延迟、混响和合唱。双击参数复位。「自动化」打开该轨的 MIDI 控制曲线。混音参数保存在 JSON 中。默认导出 MIDI 保留原音高与事件，另有写入推子与移调选项。

## V1.2 控制曲线与 MIDI 设备

- 点「曲线」或力度旁的箭头选择 CC、弯音、触后、Program、速度或拍号。点空白加点，拖动画渐变，拖点调整，滚轮微调，右键输入精确值。事件列表可编辑音符、通道消息、速度、拍号、调号或标记。
- 右键速度或拍号可进入分段时间列表。播放、定位、节拍器与回放时间码共用同一条时间轴。变暗的音尾标出踏板延长的时间。
- 「控制台 → MIDI」可连接输入，选择接收方式和外部输出，或将旋钮绑定到效果器。首次连接需要浏览器授权。默认仅使用本机合成器，未选择输出前不会向设备发送消息。
- 「保存」可以导出分轨 MIDI 格式 1 和合轨 MIDI 格式 0。导入的 PPQ 文件沿用原分辨率，新建工程默认 480 PPQ。SMPTE 文件按时间码处理。

## V1.1 快速剪辑

- 在 A–B 上尺拖出循环，拖两端调边界，拖中间平移，双击清除。下尺可定位。Ctrl / ⌘ + L 循环所选。点循环旁的箭头设置 1 或 2 小节预备拍。开启区间循环后可逐圈叠录。
- Ctrl / ⌘ + D 连续复制，Shift + Alt 拖动复制。剪刀直接点选切割。「音符」菜单提供合并、静音和选择同音高。按 Shift 点卷帘左侧音名选中该音高。
- 在下方力度区空白处拖出力度渐变。按 Shift 可以从现有力度条上起笔，按 Alt 改画曲线。有选区只改选区，Esc 还原。也可从「音符」输入两端数值。

## 常用交互

| 区域 | 操作 |
|---|---|
| 键盘 | 按住鼠标或手指滑奏。悬停看分区与真实采样名。映射一的 Z、映射二的 R 是中央 C。窄屏「宽键」配下方滑条移动键区。 |
| 转调 | 无选区时上下键改八度，左右键改半音。点击重置恢复默认。点击「延音」锁定或解锁踏板。 |
| 选音 | 先列出重建的 22 个旧乐器入口。搜索新旧名称、ID 或编号，按 Bank 筛选。点喇叭试听，点名称选用。演奏选音优先复用已有轨，有录音时保留原轨。点当前轨名可更换整轨音色。 |
| 轨道 | 悬停突出音符。从色标、轨名或眼睛起拖，在列表内排序，拖出编辑区切换演奏音色，放回卷帘或按 Esc 取消。点色标或眼睛隐藏并静音，右键单独显示，再次右键显示全部。M 静音，S 独奏。 |
| 卷帘 | 双击空白添加，画笔可直接拖出时长。鼠标输入模式按住计时，移开超过半行转框选。点击已选音符取消这一个，按 Ctrl、⌘ 或 Shift 加减选。Esc 取消正在进行的拖动。 |
| 音符 | 左右键移动四分之一拍，按 Shift 移半拍，上下键移半音。滚轮每次改变 5 点力度，Shift 加滚轮可到 127。右键可输入数值、换音色或剪贴。 |
| 时间轴 | 单击空白或拖时间尺定位，Home 回到开头。滚轮上下浏览，Shift 滚轮横移。Ctrl 或 ⌘ 加滚轮以指针为中心缩放时间，再按 Shift 缩放音高。 |
| 吸附与效果 | 悬停节拍器、磁铁、保存按钮查看操作。磁铁控制吸附开关，精度和灵敏度可调，按 Alt 拖动临时跳过吸附。点击参数条选中后滚轮调整，也可拖动，Shift 微调，双击复位。 |
| 编辑快捷键 | Ctrl 或 ⌘ 搭配 A、C、X、V、Z、Y 分别全选可见轨、复制、剪切、粘贴、撤销、重做。Delete 删除，Ctrl 或 ⌘ 加 S 保存工程。 |

## 波形与和弦

紫色显示演奏及试听，青色显示工程回放，使用同一时间窗口和振幅比例。点图例只切换显示，点波形放大，移动鼠标查看两路瞬时采样值。波形取自效果器和主音量之前，节拍器单独输出。画布最多约 30 帧/秒，减少动态效果时降至 12 帧/秒，静音停绘。

点击底部和弦区查看按键、延音、回放与选区的各自结果。右上角标明来源，松手后保留上次匹配。和弦名称旁列出类型与转位，展开「其他解读」可查看不常见的解释。小键盘的圆点标记最低音。识别使用当前 MIDI 音符和混音台的半音移调。插入建议时会自动反向换算为卷帘音高。鼓组、零力度音符和没有共同发声时段的选区不会拼成和弦。保留多个合理候选，缺音时提示不确定。为避免大选区拖慢界面，超过 128 个音符的选区跳过分析。

选择调性后可查看三个本地规则建议。鼠标悬停预览键位，点击名称试听，按「插入时长」选择拍数后点「＋ 插入」，即可在暂停时写入当前旋律轨。调外或不确定的输入只展示调内常用和弦。建议没有概率或置信度，也不会自动修改工程。

## 保存与开发

重要录音请手动保存 JSON，并备份使用的外部音色库。快捷键 ⌘ / Ctrl S 会继续导出 JSON。

源码是普通静态文件。已有 Python 3 时，在项目目录执行下列命令，访问 [本机预览](http://127.0.0.1:8765/)。

```sh
python3 tools/serve.py
```

独立 HTML 可通过下面的命令重新生成。`local/` 是生成目录，默认被 Git 忽略。生成后可将单个 HTML 拷贝到别处使用。源码版直接按文件方式打开而未构建时，可手动选取 `assets/TimGM6mb.sf2`。

```sh
python3 tools/build.py
```

- [v3.0 任务表与验收进度](docs/v3.md)
- [兼容范围及 22 件乐器映射](docs/compatibility.md)
- [音色库、组件、版本和许可](THIRD_PARTY.md)
- [验证方法、实测记录及限制](docs/verification.md)

独立项目无需旧工程目录。内置 TimGM6mb.sf2 使用 GPL-2.0-only，KeyMidi Ensemble 源自 MIT 许可的 FluidR3 GM。和弦工具采用 Tonal.js 6.20.1，MIT。
