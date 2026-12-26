# 条件筛选与批处理 / Filter & batch edit

从音符工具、编辑菜单或轨道菜单打开「条件筛选」。已有选区时默认在原选区内查找。各页签的条件相交，可选 A–B、自定四分音符起止拍或多轨。自定时间从第 0 拍算起，含起点、不含终点。轨名末尾的 ◌ 表示隐藏轨，选中其音符会显示该轨。

- 音名可用 C、Eb、F♯4 或 MIDI 编号，用逗号分隔。C 覆盖各八度，C4 只匹配 60。音高按卷帘输入值计算，鼓件按轨道移调后的采样键计算。
- 时值以工程 ticks 计，排除延音踏板。小节拍位从 1 开始，按各段拍号的分母计算。声部比较同轨同时起音，先分组再筛选音名。容差默认为零，增大后可容许轻微抢拍。
- 检查只提供候选。同音重复仅标记同轨、同起点、同音高的多余音符。重叠按前一个音是否抬键判断。保护开启时，超短和重叠检测跳过鼓组及 90 ms 内有邻近起音的音符，重叠还须达到 18 ms。力度异常以轨道或鼓件自身的中位数和中位绝对偏差为参考。重音单列。
- 在列表取消勾选可排除个别音符。灰色代表原音，轨色代表预览。默认只选中，调整、静音、复制、提取或移动需主动选择。提取按来源分别建新轨，保留音色、混音和控制曲线。移入已有轨时采用目标轨的音色与曲线。一次应用可一步撤销。取消恢复原选区。

Open **Filter notes** from the note, edit or track menu. Filters intersect across tabs. A custom range uses zero-based quarter notes and excludes its end. In-bar positions start at one and follow each local meter. Durations use project ticks and exclude pedal tails. Names accept pitch classes, octave-specific notes and MIDI numbers. Chord voices compare simultaneous attacks per track before other constraints.

Review flags are suggestions. Exact duplicates keep the strongest and then longest attack. Short-note and overlap protection skips drums and neighboring attacks within 90 ms. Uncheck any match to spare it, then select, audition or apply. Extraction creates a separate part for each source with its sound and automation. Moving adopts the destination sound and automation. One undo restores a batch edit. Cancel restores the initial selection.
