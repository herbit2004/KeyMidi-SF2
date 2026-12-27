# MIDI 独立序列与歌词 · MIDI sequences and lyrics

## 选择与导出

打开 MIDI 格式 2 文件时先选一条序列。每条序列拥有独立的速度、拍号、控制器和音符。稍后从工程菜单的「独立序列」切换，工程 JSON 会保存原始文件、当前选择及其他序列的修改。

- 在「MIDI 导出设置」选择格式 2 可导出全部序列。原封未动的序列沿用原始字节，已编辑的序列重新编码。格式 0 或 1 只导出当前序列。
- 「导出原始文件」返回导入时的格式 2 文件，不含后续修改。未知扩展块或特定软件写入的私有信息需要原样保存时请使用此项。
- SMPTE 时间制保留原始 division。编辑器用速度图把绝对时间换算成四分音符拍位，保存时再把拍位换算为绝对帧内刻度。支持 -24、-25、-29（30000/1001 帧每秒）和 -30。
- 原始 F0 和 F7 数据保存在文件中，不交给音色引擎或 MIDI 设备。导入检查可从少量完整 F0 声明中读取鼓道和主音量，供[本机试听和音频渲染](midi-file-playback.md)使用。每条序列独立处理。若不希望其他播放器接收这些数据，导出格式 0 或 1 时取消「保留文件中的 SysEx」。格式 2 原始文件仍含原数据。
- 当前格式 2 源文件上限为 16 MiB、1024 条序列。每条序列的 SysEx 总量上限为 8 MiB、65536 个数据包。超过限制时保留原工程并报告错误。

## 编辑歌词

在工程菜单打开「歌词与时间戳」。点击已有条目，或在光标处新建。输入分秒时间、秒数或拍位，亦可按 50 ms 微调。点「更新歌词」或「添加歌词」保存该条，点「关闭」返回演奏。播放时底栏显示当前与下一条，左右按钮按歌词定位。

导入歌词直接使用 FF 05 元事件。只改位置时保留原有文本字节。新写入的文字使用 UTF-8，早期只识别 ASCII 的设备可能无法显示非英文字符。不会根据歌曲名称自动获取或补全歌词。

## English

Open a type 2 MIDI file and choose an independent sequence. Switch via the project menu. Use MIDI export settings to save all sequences as type 2, or the active sequence as type 0 or 1. **Export original** returns the exact imported file without later edits. Raw SysEx packets stay in the file. A read-only check can derive local part and volume estimates from selected complete declarations for each sequence. The software never executes or forwards the packets. Type 0 and 1 export can omit those packets. SMPTE timing and timecode offset are retained.

Open **Lyrics & timing** in the project menu. Enter minutes and seconds, decimal seconds, or beats. Step by 50 ms or use the cursor. Existing FF 05 bytes survive timing-only edits. New text uses UTF-8. Older ASCII-only players may display non-English characters differently.

## 规范与参考

格式与时间制依据 [MIDI Association 的 Standard MIDI Files](https://midi.org/standard-midi-files) 以及 [RP-001 第 4–7 页](https://lzzet.com/api/static/pdf/StandardMIDIFiles.pdf#page=6)。歌词应用兼容性参见 [SMF Lyric Meta Event Definition](https://midi.org/smf-lyric-meta-event-definition)。
