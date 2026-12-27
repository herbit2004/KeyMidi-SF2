# 五线谱与 MusicXML · Staff notation and MusicXML

## 在谱面上编辑

从「音符 → 五线谱」展开当前音轨。两边共享同一音符、选区、播放位置与撤销历史。

- 谱面操作中的「简化短休止」默认开启。无手工记谱标记的长音与下一音之间，短于三十二分音符且不超过前音时值 24% 的换指间隙只在显示时合并。录音、回放与 MusicXML 原样保留间隙。
- 点音符即可定位卷帘。点空白定位播放头，双击空白落音。画笔可直接轻点写入。时值后缀 T 表示三连音。
- 拖动音符改变开始拍和音高，按 Alt 拖动按半音改变音高。双击音符或点编辑按钮，可设定声部、谱表、升降记号、时值、力度和奏法标记。
- 谱面聚焦时，左右键移位，上下键按半音移调，Shift 配合上下键移八度。Enter 编辑，Delete 删除，Page Up 和 Page Down 翻页，Esc 依次取消拖动、退出画笔、收起放大和关闭谱面。
- Shift 多选同轨音符后，从更多菜单添加乐句连线。相邻同音还可以「连结同音」，合为一次发声。跨小节长音自动显示延音线。
- 小窗口的时值、编辑、谱号、乐器和放大功能都能从更多菜单进入。横向滚动可查看密集谱面。
- 五线谱按实际 MIDI 音高显示，混音器的试听移调不改谱。附点、连音按音符实际时值推算。非规则录音时值以最近的符形近似显示，保留起止位置。鼓件使用 MIDI 编号对应谱位。每页超过 1,200 个音符时提示并限制当前页的绘制数量。

## 文件交换

「打开文件」和拖放接受 `.musicxml`、`.xml`、`.mxl`。工程菜单、保存菜单或五线谱更多菜单可导出全部、可见或当前轨。导出的 MusicXML 4.0 分谱文件可选普通 XML 或 ZIP 容器。

- 支持分谱及按小节排列的文件。处理升降号、调号、拍号与速度变化，复音、声部、休止、弱起、延音线、附点和连音。音量从音符力度或谱面力度方向读取。移调乐器导入后转换成实际音高。保留常用和弦标记、鼓件、MIDI 音色、通道和音色切换。
- 工程 JSON 保留原始编辑数据。MusicXML 用于乐谱交换，省略静音音符、踏板尾音、采样、混音以及其他自动化；谱面奏法标记只改变记谱。每轨可显示至多两行，采用初始谱号。反复段按书写顺序读取一次。[倚音](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/grace/)按 make-time 记录演奏长度。导入支持从前后音借时和连线两端的 attack、release。缺少时值时在该声部内估算短音，其他声部不跟着挪动。微分音就近取半音。排版、歌词、复杂装饰、任意非标准调号和演奏控制不保证往返一致。
- 整个解析过程在本机进行，不加载 XML 指向的 DTD、外部实体和附件。XML 文件和压缩谱主文件限制为 32 MiB。压缩包支持存储与 Deflate 方式。浏览器缺少原生 Deflate 解码时，可以打开解压出的 XML。

## English

Open **Notes → Staff notation** to split the current track with the piano roll. A note selected in one view is selected in the other. Click empty space to seek, double-click to insert, or draw with the pencil. Use the value menu to choose a dotted or triplet duration. Drag to move and transpose. Hold Alt to move chromatically. Double-click a note to edit pitch spelling, voice, staff, start, duration, velocity or articulation marks.

With the score focused, arrow keys move notes, Shift plus Up or Down moves an octave, Enter edits, Delete removes and Page Up or Page Down turns pages. Use Shift to select a phrase, then add a slur or tie adjacent matching pitches in More. The same menu includes clef, track and expanded display controls on small screens.

Open or drop a MusicXML file. Export all tracks, visible tracks or only the current track from Project, Save or the score menu. Import accepts partwise and timewise scores. Export writes MusicXML 4.0 partwise in XML or MXL. The editor uses concert pitch. It keeps performed timings when the displayed glyph approximates a free duration. Each track shows up to two staves and uses the initial clefs. The page warns when more than 1,200 notes would be shown.

Keep the project JSON for lossless editing. Score interchange omits muted notes, pedal tails, sound samples, mix settings and general automation. Articulation symbols are visual. Repeats are read once, grace notes use the specified playback duration or borrow time within the voice and microtones are rounded. Layout, lyrics and advanced notation may change. Files are parsed locally, with a 32 MiB size limit. Compressed MXL imports require native Deflate support.

## 格式参考 · Format references

- 音符次序、力度和连音遵照 W3C MusicXML 4.0 的 [note](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/note/)、[tie](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/tie/) 和 [time-modification](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/time-modification/) 定义。
- 多声部使用 [backup](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/backup/) 和 [divisions](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/divisions/) 表达位置。音色与打击乐使用 [midi-instrument](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/midi-instrument/) 和 [midi-unpitched](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/midi-unpitched/)。
- 压缩谱内主文件由 [MXL 容器说明](https://www.w3.org/2021/06/musicxml40/tutorial/compressed-mxl-files/) 中的清单确定。
