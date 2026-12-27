# 《你走之后》摇摆三重奏

Creamer & Layton，《After You've Gone》。颤音琴、爵士吉他和原声贝斯三重奏，C 大调，4/4 拍。工程保留 20 小节的副歌句长。中间插入两遍器乐变奏，前后两遍完整陈述主题。共 104 小节，约 3 分 41 秒。

## 底本

唯一音乐来源为纽约 Broadway Music Corporation 1918 年版声乐钢琴谱，约翰斯·霍普金斯大学 [Lester S. Levy Collection 151.004](https://levysheetmusic.mse.jhu.edu/collection/151/004)。采用扫描件第 2、3 页。第 2 页下方版权行标有 MCMXVIII 和出版者。未使用歌词、现代编曲、其他 MIDI 或录音。

| 扫描页 | 本版小节 | 段落 |
| --- | --- | --- |
| 2 | 1–4 | 中板引子以末句音型开场，颤音琴与爵士吉他一问一答。原谱最高音留到结尾 |
| 2 | 5–8 | 两小节反复前奏奏两次。第二次把吉他的上行句移低两个八度，让贝斯接手 |
| 2 | 9–24 | 十六小节主歌按一遍旋律演奏。保留第 13、15 小节的半音下行，第 19–20 小节的跨节延音和第 24 小节的小倚音 |
| 3 | 25–44 | 第一遍副歌，颤音琴先奏，吉他接唱，再交还颤音琴。保留第 29、30 小节同音再击，第一结尾以三次短促重音回转 |
| 3 | 45–64 | 第一遍器乐变奏。吉他从上行主题发展到单音长句与六度双音。贝斯改为四拍行进，颤音琴留出连续整小节的空白 |
| 3 | 65–84 | 第二遍器乐变奏。贝斯用上行音型开头，颤音琴在第 73 小节接话。两小节贝斯、两小节吉他、两小节颤音琴后回到第一结尾 |
| 3 | 85–104 | 回归完整副歌，吉他先奏。第 101 小节开始逐渐放宽，第二结尾保留主音与其上方的三和弦，最后一拍休止 |

## 演奏与编辑

三条轨分别采用内置 TimGM6mb 的 0:11 颤音琴、0:26 爵士吉他和 0:32 原声贝斯，MIDI 通道为 1、2、3。原谱提供主题、引子、反复前奏和结尾。声部分配、摇摆比例、和弦配置、器乐变奏、过渡、速度曲线及演奏细节由本版编写。

- 每拍 960 tick，两件旋律乐器和贝斯共用同一个八分音符分割点，随句法在 540–590 tick 间变化。通常以第一、第三拍支撑，吉他独奏段改用四拍低音。没有随机时间或力度偏移。
- 颤音琴长句用 CC64 保留选定和声，换和弦前制音。短音依靠触槌与松槌间隔分句。第 25–32 和 73–76 小节加强主奏并减轻吉他和弦。贝斯主奏时，吉他移向中音区并减少触弦次数。
- 普通吉他和弦按相邻弦 4 毫秒拨开，标记斜线的和弦改成 15 毫秒。贝斯保持单音，重拨前留出止弦时间。CC7、10、11、74、91、93 保留音量、声像、表情、明亮度、混响与合唱。音色包络、推子、轨色和片段保存在 JSON，外部音源的衰减与效果会有差别。
- 工程包含 16 组标记与分轨片段。曲库提供十处跳转，弱拍入口跟随实际拨弦时刻。

## 构建与核验

在仓库运行以下命令。

```sh
node tools/score.cjs after-youve-gone
node --test tests/after-youve-gone.test.cjs
```

测试逐小节核对主歌、首次副歌及末次回归的音高，检查延音线和两种结尾、独奏交接、摇摆细分、颤音琴制音及同时按弦。另核验 1,431 个音的内置采样层，以及工程和标准 MIDI 0、1 两种格式读写后的通道、音高、起止 tick、落键与离键力度、踏板余音、控制器、速度和标记。指法检查只验证同时发声的音存在可行位置，未模拟演奏者换把。采样层峰值为调度估算。

### English source note

This trio is arranged from Creamer & Layton’s *After You've Gone*, Broadway Music Corporation, New York, 1918, Levy Collection 151.004, scan pages 2–3. It follows the four-bar opening, twice-played vamp, one verse and twenty-bar chorus in common time. A guitar chorus and a bass-led exchange separate the two complete statements of the theme. The vibraphone part, guitar voicings, bass lines, variations and swing phrasing were written for this arrangement. No lyrics, newer arrangements, external MIDI or recordings were used.
