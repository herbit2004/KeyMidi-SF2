# MIDI 导入检查 · MIDI import check

在工程菜单选择「MIDI 导入检查…」。导入本身不会打开面板。检查在本机按需进行，打开后仍能播放、停止和切换语言。Esc、关闭按钮或点到编辑区都会结束检查。

## 怎么读结果

- **文件源轨**来自标准 MIDI 文件头中的 MTrk 数。分类按演奏音符、其他通道消息、节拍或调性、其他信息或空轨的顺序归类。每个来源只计一次。例如一个文件有 13 条源轨，其中 1 条只记节拍，其余 12 条各用一个音色，导入后看到 12 条演奏轨是正常的。
- **编辑轨**是当前工程中的轨道。一个源轨可以按通道与程序分成多个声部。没有按键的控制轨也可能影响同一通道上的其他声部。轨道行的 ↔ 表示共享控制通道。
- **演奏轨**至少有一个力度大于零、未被静音且有有效持续时间的音符。轨道静音、独奏和推子状态另行显示。**采样完整**表示这条演奏轨的所有有效音符都能命中本机音色库中的采样区域，包括使用 GM 代奏的音符。
- **采样覆盖**按实际按键时的程序、音色库、移调后音高和力度核对。它无法保证最终响度或音质，控制器、静音、推子和声部数仍会影响听感。
- **需关注**区分缺少音色、已有音色但音高或力度不在采样区间、GM 代奏、原库待匹配，以及解析时的提醒。同一音符可能涉及多个原因。采样覆盖的分母只对每个有效音符计一次。
- **曲线**按端口、组和通道列出实际 CC、弯音与触后。查看消息数量、数值变化次数和范围。图形保留密集峰值，点选后打开首次变化。两轨共享通道只统计一次，逐键触后按键分开。详见[曲线解读](capabilities.md)。
- **事件**显示速度、拍号和通道控制的次数、值域与首个位置。程序消息包含初始化和重复发送，切换次数只比较同一通道相邻两次已生效的 Bank / Program。仅改变 Bank 值、尚未发出程序消息时，原音色仍然有效。

点按音轨、提示行或「首个问题」可定位到关联拍位和音符。点按事件可查看对应曲线。定位会选择轨道、展开所在轨道组，并在需要时打开卷帘。隐藏轨道保持原状态。扫描不会改谱、换音色或发送 MIDI。播放中点定位会从所选位置重新播放，已启用的外部输出会同步追赶按键和控制器。原始 SysEx 不外发。

如果文件主音量曾经为零，点「事件」中标有「首次静音」的主音量行，会定位到这个端口和格式第一次归零的位置。

目标在当前 A–B 循环之外时，定位会暂停循环并保留范围，可以再点「循环」启用。区间包括 A 点，止于 B 点之前。练习模式下，越界跳转会提示并保留已按对的音、分数和当前进度。「回到开头」会回到练习起点。音流的 End 键停在最后一组待弹音。外部 MIDI 时钟锁定时由设备控制位置，停止外部跟随后可手动跳转。普通回放时主动定位到乐曲末尾会暂停在末尾。

原文件分类只保留在当前打开的文档中。编辑后，来源数字依然描述原文件，音符和音色覆盖则反映当前工程。重新打开没有文件头的工程时，面板直接显示编辑轨数量。检查按帧分批进行，每页最多绘制 24 行。工程或音色库发生变化后请点刷新。

## English

Choose **Inspect MIDI import…** from the project menu. This local, on-demand panel leaves transport and language controls available. Press Escape, close it or click outside to cancel the scan.

**Source tracks** counts the original MIDI track chunks, including timing, control-only and metadata tracks. The editor can split one source into several parts by channel and program. A ↔ marks a shared control channel. **Playing parts** have at least one active, positive-velocity note. **Fully mapped** counts parts for which every such note has a matching sample region, including GM fallbacks.

**Review** lists missing presets, uncovered pitch or velocity ranges, GM substitutions, bank fallbacks and parser messages. **Events** distinguishes program messages from changes between consecutive effective bank and program assignments on the same channel. Select a row to locate its first relevant note, control or tempo change. Hidden tracks stay hidden. Scanning sends no MIDI. Seeking during playback also updates any enabled MIDI output. Raw SysEx stays local. For a master volume row marked **first mute**, the target is the first zero value on that port and protocol. An explicit jump outside the A–B loop pauses looping without clearing the range. Out-of-range jumps during practice leave the score, position and any partially played chord intact. Rewind returns to the start of the exercise. In Flow, End goes to the last practice prompt. A locked external clock controls positioning until it stops. During ordinary playback, explicitly seeking to the end pauses there. The report measures sample coverage independently of the mixer and does not predict loudness or perceived sound quality.

**Curves** compares consecutive controller values within each port, group and channel. Poly pressure is counted separately for each key. Each row shows message and change counts and the range. Select it to locate the first change, or the first message of a fixed lane. The small plots use a local vertical scale. MIDI 2.0 and per-note totals are also listed under **Events**.

The source summary lives only with the imported document. When opening a saved project without a source header, the report shows the current editor tracks. Refresh after changing the project or bank. The scan processes small batches and displays up to 24 rows per page.
