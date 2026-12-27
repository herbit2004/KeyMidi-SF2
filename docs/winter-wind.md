# 肖邦《冬风》练习曲

Frédéric Chopin，《a 小调练习曲》Op. 25 No. 11，96 小节全曲。工程为独奏钢琴，右手和左手各有独立的音符、力度与控制器。两条轨均用内置 TimGM6mb 的 0:0 三角钢琴，MIDI 通道为 1 和 2。

## 底本

仅依据 1879 年莱比锡 Breitkopf & Härtel 出版的《Chopin’s Werke》Band II，No. 23，Etude XXIII，版号 C. II. 23.。使用了 IMSLP #113725 所收公版刻谱的 PDF 第 38–44 页，对应谱内第 3–9 页和括号页码 81–87。开头四小节慢板计入小节编号。没有引用现代版校订、外部 MIDI 或录音。

| 谱内页 | PDF 页 | 小节 | 核对位置 |
| --- | --- | --- | --- |
| 3 | 38 | 1–16 | 单音引子、两次延长、快板的高八度线与第 8 小节跨谱表 |
| 4 | 39 | 17–28 | 低音琶奏、八度线在六连音中途起止、第 28 小节附点三连音 |
| 5 | 40 | 29–40 | 第 33–34 小节越过谱表的右手、左手三连音和多处还原记号 |
| 6 | 41 | 41–52 | 双手互换、左手谱号切换、第 45 小节八度和第 49、51 小节低音呼应 |
| 7 | 42 | 53–64 | 纵向波浪线和弦、跨小节低音 E、两处短促强奏后的休止 |
| 8 | 43 | 65–80 | 两句弱奏、连续半音低音、主题重现和结尾分歧 |
| 9 | 44 | 81–96 | 第 82–83 小节八度线、尾声 6 对 4 与 6 对 3、末行两手八度音阶 |

## 演奏与编辑

- 工程以四分音符为一拍，快板开头每分钟 138 拍，对应谱面二分音符 69。慢板没有节拍器数字。两处延长、句间呼吸和末段渐宽由时间线表示，保留拍号和书面休止。总时长约 3 分 07 秒，含最后一小节的休止。
- 独立分轨遵照声部走向。跑动跨入另一行谱表时仍在原手轨上。第 41–44 小节主题交给右手，左手六连音相应收弱。第 65 小节留出两次短暂安静，再通过第 67 小节的半音低音推向再现。
- 谱面垂直波浪线对应自下而上的短琶奏。其余和弦共用相同起点。八度、内声、拇指落点和主题顶音分别配重。没有人声采样、随机错位或随机力度。
- 谱上踏板范围用于决定和声边界。演奏版在半音下降与换区时补换踏，在终止和弦补踏。两轨同步记录 CC64，左手个别低音用 CC66 单独保留。CC67 控制弱音，CC11、74、91 表示表情、明亮度和混响。实际离键与余响分开存储，后续同键重击前先松指。
- 末页小音符音阶没有给出均分比。此版在第 95 小节先让主和弦响一拍，两手相差八度的 28 个音占用其余三拍。由慢转快，再略放宽到第 96 小节的短促高音 A。采用 1,680 PPQ，每一级为 180 tick。此处时值、其余句内速度、力度、踏板细分和空间感均为本次演奏处理。
- 标记和可编辑片段用于定位，部分段落名由本工程补写。MIDI 可保存音符和控制器，其他音源对延音、弱音和明亮度的响应会有差别。工程内混响发送量、颜色和选段名称保留在 JSON。

## 构建和核验

`js/winter-wind-score.js` 保存实音八度与书面声部，时间单位为一拍的六分之一。`js/winter-wind.js` 生成可复现的演奏数据。在仓库运行以下命令。

```sh
node tools/score.cjs winter-wind
node --test tests/winter-wind.test.cjs
```

测试逐一核验 3,173 次落键的来源、音高、通道、起止 tick、手指离键、踏板余音、起落键力度和控制器状态，并核对两种标准 MIDI 格式的速度、标记、尾拍与 JSON 恢复。另按每个音的实际力度查找内置音源采样层，以原速和双倍速估计调度峰值。测试不能判定每处谱面读法，也不代表不同钢琴或外部设备的实测音色。

### English source note

The complete 96-bar performance uses only the Leipzig 1879 Breitkopf & Härtel engraving of Chopin’s Étude in A minor, Op. 25 No. 11, plate C. II. 23., pages 3–9 (81–87), IMSLP #113725, PDF pages 38–44. The two editable piano tracks retain cross-staff hand assignments. Dynamics, tempo inflections, pedal refreshes and the placement of the final 28 small notes are performance decisions. The last run begins one beat after the tonic chord and spans three beats before the final octave.
