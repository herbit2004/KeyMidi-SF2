# 演奏与录制 · Recording and performance

从红色录制键旁的下拉箭头进入。右键录制键可直接打开录音设置。

- **分段拼接**　完成「多遍择优」后，在「录音版本」选择「分段拼接」。点一行选定来源，拖选或输入起止拍，按「使用这段」。可按小节线、一拍、四分之一拍吸附，也可自由选取。点击顶端色块能重新选择该段。试听只在本机播放。保存会创建新版本，可撤销或切换回任一原版。工程 JSON 保留拼接方案，MIDI 只带采用的内容。
- **按键细节**　同一 MIDI 通道可以把抬键力度、滑音和逐键触后记在另一条文件轨。覆盖录音和拼接会检查这些消息属于哪一次按键。保留原演奏的版本还原时，提前出现的控制仍要对准当时的琴键，不会给后来插入的音。两个按键共用同一条触后时，保留还需要的那一份。拼接后长音持续到 B 点之外时，逐键触后会跟到该音的实际结束，包括踏板延长和归零。提前切断的音不会把后面的压力送到下一次按键。
- **步进录入**　时值按全音符的分数表示。打开附点可延长一半。电脑键盘、屏幕琴键和 MIDI 设备均可输入，单音按下即前进，和弦在全部松开后写入当前轨。点休止跳过一个时值。面板撤销键或 ⌘/Ctrl Z 逐步退回。Esc 或播放、录音会退出。
- **追溯录音**　默认关闭。打开后仅在当前标签页内存中保留最近 15、30、60 或 120 秒的实时 MIDI 输入，最多 16,384 条。停止缓存、换工程或离开页面会清空，也可手动清空。没有音频采集，不回收回放、正式录音或步进输入。试听后点「找回演奏」，从当前光标另建音轨，保留音色、力度和踏板。主动找回后的音符属于普通工程内容。
- **录音补偿**　若录下的音符普遍偏晚 50 ms，在「录音设置」填 50，偏早则填 -50。范围为 -250 至 500 ms。只影响后续录制，在量化前按实际秒数计算，不改工程速度和监听。
- **MIDI Clock**　在控制台的 MIDI 设备中主动连接设备，选择一个输入后才可跟随，选择输出后才可发送。两种模式互斥，默认关闭。24 个脉冲对应一个四分音符，定位采用 MIDI Song Position Pointer 的十六分音符单位。跟随模式支持开始、继续、停止和定位，丢失时钟会暂停，不会触发录音或修改速度标记。使用前请检查设备回路。

## English

Punch-in and comping keep the original slide, fine velocity and poly pressure with the keys they address, even when their messages live on a separate track. When a comp ends on a held note, its poly pressure follows the note past B through its release, accounting for pedal holds and channel cuts. Pressure belonging only to a discarded tail stays out of the next attack.

Open the arrow beside Record. Right-click Record for recording settings.

- **Comp takes** in the take browser combines dragged or typed beat ranges. Select a source, choose a range, then use the section. Preview locally and save a new version. Project JSON keeps the editable cuts and source takes. MIDI only exports the chosen result.
- **Step input** writes to the current track using computer, screen or MIDI keys. Dotted values add half their length. Chord mode advances on the last release. Rest advances without notes. Undo one step with the panel or Cmd/Ctrl Z. Escape, play and record leave this mode.
- **Recent playing** is off by default. It keeps up to 16,384 live MIDI entries for 15–120 seconds in this tab. Switching projects, leaving, clearing or disabling removes the buffer. It does not record audio. Recover adds ordinary tracks at the cursor.
- **Input offset** shifts new recordings before quantization. Use positive milliseconds for late notes and negative for early notes. The session range is -250 to 500 ms.
- **MIDI Clock** is off by default. Select a single input for follow or an output for send. Clock runs at 24 pulses per quarter. Start, continue, stop and sixteenth-note song positions follow transport only. Loss of clock pauses playback. Avoid MIDI feedback loops.
