# 《鸳鸯茶》钢琴与原声贝斯二重奏

Vincent Youmans 的《Tea for Two》出自音乐剧《No, No, Nanette》。这版保留二小节引子、十六小节主歌和三十二小节副歌。第二遍副歌由两件乐器交替领奏，再以六小节尾句收束。全曲 88 小节，约 3 分 27 秒，降 A 大调，4/4 拍。

## 底本

唯一音乐来源为纽约 Harms Inc. 1924 年出版的二重唱钢琴谱，版号 7076-4。约翰斯·霍普金斯大学 [Lester S. Levy Collection 214.012 馆藏目录](https://levysheetmusic.mse.jhu.edu/collection/214/012) 收有 [公版原谱扫描](https://levysheetmusic.mse.jhu.edu/sites/default/files/collection-pdfs/Levy-214-012_0.pdf#page=3)。谱内第 3 页印有 MCMXXIV、出版者与版号。词作者 Irving Caesar，本工程仅演奏器乐。没有使用现代编曲、外部 MIDI 或录音。

| 谱页 | 本版小节 | 处理 |
| --- | --- | --- |
| 3 | 1–12 | 钢琴引子保留顶音与渐缓。主歌的两套唱词共用一遍旋律，钢琴在长音下作答 |
| 4 | 13–25 | 保留主歌收尾和副歌 A 段的附点四分音符。原声贝斯以一、三拍为主 |
| 5 | 26–36 | 第 25 小节的 C 跨小节延续。进入 C 大调后改用四拍行进贝斯，保留十六分短起。第 33–34 小节还原 E 落回降 E |
| 6 | 37–50、81–82 | 降 E 长音跨两小节，后接下行双句和渐弱。第一结尾转入贝斯主题，第二结尾的降 A 连成六拍半 |

## 合奏与编辑

- 第 51–58 小节贝斯将主题下移两个八度，再以经过音、短促跳进和回转变奏。钢琴让出低位，右手只在长音间隙回应。第 59–66 小节钢琴接回 C 大调段。第 67–74 小节两小节一换手，交接前保留短起。第 75 小节开始合奏，回到原谱第二结尾。
- 第 83–88 小节是这版的尾句。钢琴先问，贝斯接过下句，共同落在降 A 大六九和弦上。末和弦自低向高展开约 36 毫秒，踏板在末小节内松开。
- 和声配置、伴奏、第二遍变奏、尾句、速度与摇摆比例都是本次改编。两件乐器共享细分，八分音符的前半拍在 960 tick 内占 525–574 tick。旋律、内声部及贝斯分别配重，时值和离键力度依句法变化。没有随机错位。
- 内置 TimGM6mb 在通道 1、2 用 0:0 三角钢琴分别记录双手，在通道 3 用 0:32 原声贝斯。两手共用相同的 CC64 踏板轨迹，贝斯独立松弦。CC7、10、11、74、91 分别记录音量、声像、表情、明亮度与混响。全曲设有 13 个段落，每轨均可单独编辑。工程推子、贝斯释音和轨色由 JSON 保存，外部音源的实际音色和相对响度可能不同。

## 构建与核验

在仓库运行以下命令即可从手工编写的演奏谱重建工程并核对。

```sh
node tools/score.cjs tea-for-two
node --test tests/tea-for-two.test.cjs
```

回归测试覆盖主歌和首遍副歌的逐小节旋律、延音线、两种短起、贝斯主奏与钢琴回应的力度、双手跨度与同键冲突、踏板、内置音源匹配和十个跳转点。核验 1,238 个音经工程保存与标准 MIDI 0、1 两种格式往返后的通道、音高、按下与离键 tick、踏板余音、起落力度、音色和控制器，另核对速度及中文标记。采样层峰值是调度估算，演奏听感仍需试听。

### English source note

This instrumental duet uses Vincent Youmans’s 1924 Harms edition of *Tea for Two*, plate 7076-4, pp. 3–6, Johns Hopkins University, Lester S. Levy Collection 214.012. The 88 bars include the opening, one verse, an ABAC refrain, a second pass with bass lead and two-bar exchanges, and a six-bar tag. The voicings, bass part, instrumental answers, variations, swing and cadence were written for this edition. No lyrics, later arrangements or recordings were used.
