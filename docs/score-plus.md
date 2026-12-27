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

- 导入支持分谱和按小节排列的文件。移调乐器按各谱表转换为实际音高，和弦根音和转位低音随之移调。若提供调号的分谱仅更换移调乐器，则按原书面调号重新计算实际调号。结尾的整小节与不满小节的休止均可保留。支持变调、变拍、变速、弱起、复音、附点与连音。相同声部的同音延音线可跨小节和谱表。乐句连线不合并发音。提示音占用谱面时值，导入后静音。
- 同一份谱的各分谱一起展开常规反复和相邻的一、二房，也支持多个遍次共用的结尾。每段至多 16 遍。回到起点时恢复拍号、调号、速度、音色、力度和踏板状态。导出写出实际演奏顺序。嵌套、矛盾或超限的反复会提示并按谱面顺序读一次。D.C.、D.S.、Coda 等跳转不展开。
- 力度按拍位、声部和谱表读取，音符指定的力度优先。延音、选择延音和柔音踏板分别对应 CC64、66 和 67。谱面按松键时间记时值，实际尾音由踏板决定。支持音量 CC7、声像 CC10、常用音色切换与鼓件编号。只导出当前轨时会带入同一通道上其他轨持有的相关控制事件。
- 在「歌词与时间戳」中编辑歌词。导入按实际发音拍位和反复遍次读取各声部的歌词。从 MIDI 导入的歌词在选轨导出时按原轨、端口与通道前缀匹配。同拍多行用斜杠分隔显示，延长线只在起始处产生一条歌词。MIDI 以 FF 05 保存文字与时间，工程 JSON 另存行号、谱表、声部和延长线。
- 导出时，同声部同拍的歌词写入音符。若删掉原音符，或将歌词移到两个音符之间，文字仍留在原拍位。其他制谱软件会将其显示为谱面文字，保留该方向标记 ID 时可在本软件重开为歌词。多段文字会合并，纯哼唱记号会省略，并显示提示。导入最多 10 万条歌词，每条 64 KiB、合计 4 MiB，超限会提示。
- 保留工程 JSON 可继续无损编辑。MusicXML 导出省略静音音符、采样、混音器设置、弯音、逐音曲线和其他自动化。每轨至多显示两行，采用初始谱号。谱面奏法仅改变记谱。[倚音](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/grace/)按 make-time 记录演奏长度，导入也支持从前后音借时和延音线两端的 attack、release。微分音就近取半音。排版、歌词样式、复杂装饰、非标准调号与多端口路由不保证往返一致。
- 整个解析过程在本机进行，不加载 XML 指向的 DTD、外部实体和附件。XML 文件和压缩谱主文件限制为 32 MiB。解析最多处理 200 万个元素，共用重复的短标签内容后保留至多 60 万个节点。压缩包支持存储与 Deflate 方式。浏览器缺少原生 Deflate 解码时，可以打开解压出的 XML。

## English

Open **Notes → Staff notation** to split the current track with the piano roll. A note selected in one view is selected in the other. Click empty space to seek, double-click to insert, or draw with the pencil. Use the value menu to choose a dotted or triplet duration. Drag to move and transpose. Hold Alt to move chromatically. Double-click a note to edit pitch spelling, voice, staff, start, duration, velocity or articulation marks.

With the score focused, arrow keys move notes, Shift plus Up or Down moves an octave, Enter edits, Delete removes and Page Up or Page Down turns pages. Use Shift to select a phrase, then add a slur or tie adjacent matching pitches in More. The same menu includes clef, track and expanded display controls on small screens.

Open or drop a MusicXML file. Export all tracks, visible tracks or only the current track from Project, Save or the score menu. Import accepts partwise and timewise scores. Export writes MusicXML 4.0 partwise in XML or MXL. The editor uses concert pitch. It keeps performed timings when the displayed glyph approximates a free duration. Each track shows up to two staves and uses the initial clefs. The page warns when more than 1,200 notes would be shown.

On import, written pitches, chord roots and slash bass notes follow each staff’s transposition. When the part defining the key changes transposition alone, the editor recalculates the concert key from the written key. Final rests can include complete or partial measures. Matching ties can cross barlines and staves within a voice. Slurs leave attacks separate. Cue notes keep their written time and remain muted. Explicit note velocities take priority over dynamics by beat, voice and staff.

Parts share one playback order. Ordinary repeats and contiguous numbered endings expand up to 16 passes, including shared endings. The meter, key, tempo, instrument, dynamics and pedals return to their previous settings at the repeat. Export writes out the expanded performance. Nested, inconsistent or excessive repeats produce a warning and play once in written order. D.C., D.S. and coda jumps are not expanded.

MusicXML carries note lengths up to key release, plus damper, sostenuto and soft pedal events (CC64, 66, 67), volume (CC7), pan (CC10), common program changes and drum keys. Exporting a single part also brings across matching controls owned by other tracks on the same channel.

Use **Lyrics & timing** to edit syllables at their performed beats. Import follows voices and repeat passes. For selected parts, MIDI lyrics follow the source track, port and channel prefix. A slash separates simultaneous lines in the display. An extended syllable produces one lyric event. MIDI stores text and timing as FF 05. Project JSON also keeps verse, staff, voice and extension points.

MusicXML attaches lyrics to matching onsets in the same voice. A syllable moved between notes or left after deleting an onset becomes a text direction at its own beat. Keeping the direction ID allows KeyMidi to recognize it as a lyric on reimport. The importer warns when it joins text fragments, omits humming symbols or skips oversized lyrics. Import limits are 100,000 syllables, 64 KiB per syllable and 4 MiB in total.

Keep the project JSON for lossless editing. Score interchange omits muted notes, sound samples, mixer settings, pitch bends, per-note curves and other automation. Articulation symbols are visual. Grace notes use the specified playback duration or borrow time within the voice. Microtones are rounded. Layout, lyric styling, advanced notation and multi-port routing may change. Files are parsed locally, with a 32 MiB size limit. The reader processes up to two million elements and retains at most 600,000 distinct nodes after sharing repeated short leaves. Compressed MXL imports require native Deflate support.

## 格式参考 · Format references

- 音符次序、力度和连音遵照 W3C MusicXML 4.0 的 [note](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/note/)、[tie](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/tie/) 和 [time-modification](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/time-modification/) 定义。
- 多声部使用 [backup](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/backup/) 和 [divisions](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/divisions/) 表达位置。音色与打击乐使用 [midi-instrument](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/midi-instrument/) 和 [midi-unpitched](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/midi-unpitched/)。
- 演奏顺序参照 [barline](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/barline/)、[repeat](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/repeat/)、[ending](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/ending/)，谱表移调和提示音见 [transpose](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/)、[cue](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/cue/)。
- 方向偏移、力度和踏板参照 [offset](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/offset/)、[sound](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/sound/)、[pedal](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/pedal/)，音量和声像参照 [volume](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/volume/)、[pan](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/pan/)。
- 压缩谱内主文件由 [MXL 容器说明](https://www.w3.org/2021/06/musicxml40/tutorial/compressed-mxl-files/) 中的清单确定。
