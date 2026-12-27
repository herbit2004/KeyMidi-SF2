# 《我爱的人》电钢琴与尼龙弦吉他二重奏

George Gershwin，《The Man I Love》。降 E 大调，4/4 拍。全曲保留四小节引子、十六小节主歌及两遍三十二小节副歌，共 84 小节，时长约 4 分 21 秒。电钢琴左手承担低音，吉他在旋律、低弦和分解和弦之间转换。

## 底本与段落

唯一音乐来源为纽约 Harms Inc. 1924 年版，版号 7276-4，约翰斯·霍普金斯大学 [Lester S. Levy Collection 196.030](https://levysheetmusic.mse.jhu.edu/collection/196/030)。采用扫描件第 3–6 页。第 3 页底部印有 MCMXXIV 年份、出版者和版号。Ira Gershwin 作词，本次为器乐改编。没有采用歌词、现代编曲、外部 MIDI 或录音。

| 扫描页 | 本版小节 | 谱面与演奏 |
| --- | --- | --- |
| 3 | 1–14 | 小行板开头独奏，内声部半音上行，第四小节两处延长。吉他在第 5 小节奏主歌，第 13 小节转给电钢琴 |
| 4 | 15–26 | 第 16 小节还原 A。第 17、19 小节首拍的旋律休止留给伴奏。慢速副歌从附点八分休止之后的十六分音符开始 |
| 5 | 27–39 | 第 29–33 小节，电钢琴主奏，吉他接过每小节末的四个半音下行。第 37 小节进入小调，第 38 小节前的倚音还原 F |
| 6 | 40–52、77–84 | 保留还原 B 长音、第二处还原 F 倚音和渐缓。第 52 小节双手半音双音引入第二遍。第二结尾的延音和两组琶奏后留一拍休止 |

## 合奏和演奏处理

- 第 21–26 小节在吉他旋律下方保留 G、降 G、F、还原 E、降 E、D 的内声部。第 45 小节归来时，电钢琴把这条线扩展为八度。进入小调中段的两轮相似乐句时，吉他和电钢琴交换主次。
- 第 53 小节起，吉他的中低弦接过旋律，拇指补低音。第 61–68 小节电钢琴将旋律拆成短句和三连音，吉他在间隙中弹双音。第 69 小节起两件乐器交替推进，第 77 小节撤去吉他，最后一段中途再交回主题。
- 末小节由踏板接住低音，双手分两次向上琶奏，每组跨度约 78 毫秒。第二组右手按谱提高八度，最上方到降 E7。第一、二遍均有独立的速度与力度处理。和声、第二遍变奏、装饰音时值、琶奏速度和声部交接均为本版选择，没有随机时间偏移。
- 通道 1 和 2 使用内置 TimGM6mb 的 0:4 电钢琴，双手共用 CC64 踏板轨迹。通道 3 为 0:24 尼龙弦吉他。六处独立长音加轻揉弦，按默认上下两半音弯音范围，偏移不超过 8 音分，松弦前回零。弯音作用于整个 MIDI 通道，给这些位置加和弦时可一并调整弯音。
- 工程包含 12 段标记和各轨片段。CC7、10、11、74、91、93 用于音量、声像、表情、明亮度、混响及合唱。外部设备对控制器和弯音的解释可能不同。推子、音色包络、效果发送量和选段名称保存在工程 JSON 内。

## 构建与核验

在仓库运行以下命令。

```sh
node tools/score.cjs the-man-i-love
node --test tests/the-man-i-love.test.cjs
```

回归测试核对主歌、首遍副歌和末段的旋律，检查引子延长、两组倚音、半音回应、三连音、两种结尾、段落标记和十个跳转点。1,282 个音均核验工程和标准 MIDI 0、1 格式读写后的通道、音高、起止 tick、离键、踏板余音、力度、弯音和控制器。另检查双手跨度、吉他同时按弦的品位组合、内置采样层与调度峰值。品位测试只判断每个时刻是否存在可行手型，未模拟整段换把和真人演奏。

### English source note

George Gershwin’s *The Man I Love* is arranged from the 1924 New York Harms edition, plate 7276-4, Levy Collection 196.030, scan pages 3–6. The electric piano and nylon-string guitar play the introduction, verse and two AABA refrains. The second pass includes a lower-register guitar variation, a short piano solo and a return to the printed second ending. Voicings, phrasing, dynamics, pedal timing and guitar vibrato are performance choices. No lyrics, modern arrangements or recordings were used.
