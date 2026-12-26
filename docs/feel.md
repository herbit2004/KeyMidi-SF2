# 律动模板与乐句速度 · Groove and phrase tempo

## 律动模板

从卷帘「音符 → 律动模板」进入，也可点网格菜单。上方选择参考声部、已选音符或本机 MIDI 文件。导入参考仅提取律动，不会载入另一个工程。可选网格和 1、2、4、8 小节的循环。

- 下方指定卷帘选区、当前音轨的 A–B 段或整轨。鼓组可按 MIDI 音高分别匹配底鼓、军鼓、镲等，还可仅处理其中一个鼓件。匹配模式下参考缺少的鼓件保留原样。
- 模板按循环内的网格位置统计力度、实际按键长度和时差的中位数。Swing 取反拍与正拍偏移的中位数之差，时差分量保留扣除 Swing 后的微小偏移。所有混合比例均可单独调整，同一输入重复处理没有随机差异。力度为零或静音的音符跳过。
- 上方短条显示模板各位置的偏移与力度。下方灰色表示原音，轨色表示结果。先切换「原版」「试听」，再点「应用」。原来的音高、抬键力度、控制器和音轨结构保留，踏板尾音重新计算。一次撤销还原整个操作。
- 保存图标展开命名、保存、导出 JSON 与移除。模板保存在当前浏览器的本机存储中，同名保存会更新。若存储不可用，可手动导出模板文件，下次在同一入口导入。旋律模板只含统计信息，不含原曲的逐音序列。

## 乐句速度

「音符 → 乐句速度」、「曲线 → 乐句速度」和节拍器右键均可打开。上方概览条拖动框选，或用首尾拍值精准定位。编辑的速度对整个工程生效，超出选区后恢复原速度曲线。

- **整体变速** 按同一比例调整选区内每个速度点，保留原有起伏。
- **小节边界** 在下方时间图中拖动内部小节线，或选择节线并输入相对于选区起点的秒数。相邻两段重新分配时长，总时长、拍号、音符拍位和段内相对快慢保持不变。
- **敲击** 点击按钮或按空格。第一下标记起点，之后每个间隔覆盖一拍、一个四分音符或一小节。只替换已敲入的部分。复合拍号中的「每拍」按拍号分母计算。
- **渐快渐慢** 在首尾百分比之间平滑过渡，并保留原有局部变化。**停顿** 通过拉长选区结尾的一小段增加指定时长，已按住的音会延长，后续起音会推迟。两者都写成标准 MIDI 速度事件。
- **练习倍速** 只改变回放时钟，范围 0.25×–2×。节拍器菜单也可直接调节或恢复 1×。顶部 BPM 保持可编辑的原谱速度，节拍器旁显示临时倍速。录制期间使用原速，结束后恢复临时倍速。载入其他工程会回到 1×。工程 JSON、MIDI、音频导出和历史不写入倍速。

## English

**Notes → Groove templates** extracts timing, accents, held length and swing from a track, selected notes or local MIDI. Select the source grid and cycle. Match drum pitches separately or work on one kit piece. The timing control blends deviations left after separating swing. A/B the original and preview, then apply once. Muted or zero-velocity notes stay unchanged. Local template storage supports named updates and portable JSON files.

**Notes → Phrase tempo** lets you drag a range in the overview. Scale the original tempo contour, move internal bar lines on the time axis, capture a different tempo for each tap, draw smooth percentage ramps, or extend a phrase ending with a hold. Edits preserve score beats and restore the tempo beyond the range. Use Undo to restore the entire operation.

**Practice speed** is available from Curves and the metronome. The temporary 0.25×–2× playback clock follows the original tempo map. Recording uses the original rate and loading another project resets the multiplier. Project data, MIDI, audio export and edit history stay unchanged.

## Integration

- Read the original clock from `s.timing`. `s.clock` reflects the current playback or practice clock.
- `s.setPracticeRate(rate)` accepts a number between 0.25 and 2, returns false while recording or for invalid input, and replans a running session at the existing beat. Restore with `s.setPracticeRate(1)`.
- `s.playbackClock()` returns the scaled clock used in `Session.replan`. External synchronization can replace the clock after this assignment. `Session.scaledClock(clock, rate)` builds an independent preview clock.
- When the multi-lane editor is present, the optional `s.followExpression(saved)` hook applies the same overlap rules to groove edits.
