# 演奏法、力度与鼓点 / Articulations, response and drums

## 乐器演奏法

音符工具菜单和轨道菜单可打开演奏法面板。先选轨道，再选该轨选区、A–B 或整轨。试听采用临时音符和控制曲线。应用后可单步撤销。

- 滑音、推弦和揉弦使用标准 MIDI Pitch Bend 近似。必要时临时扩大弯音范围，抬键后恢复原范围和弯音值。滑音的正值表示从目标音下方滑入。智能连奏与连弓只连接相邻声部，保留长停顿及同音重击。断奏改变实际按键时间。倚音、波音、颤音、轮指和滚奏以普通 MIDI 音符写入，速率按工程真实速度计算。
- 当轨道使用内置 TimGM6mb 时，闷音吉他、吉他泛音、拨弦与弦乐震音可调用真实的独立预设。其他音库可在自定义 MIDI 里选择自己的预设。面板显示首音匹配的采样。外部合成器对控制器和音色的解释可能不同。
- 通道级控制器也会影响同时发声的其他音符。选区内重合音共享包络，面板列出其他共用轨道、重合音和已有曲线情况。原事件保留，抬键时恢复原有状态。需要独立声部时可先分轨并分配其他通道。
- 自定义 MIDI 可组合 CC 渐变、调制、弯音和换音色。CC 1 单列为调制，−1 表示不写调制。填入名称并勾选「应用时保存」后随工程 JSON 保存，同时尝试保存到本机。相同名称会更新原预设。

## 力度响应

拖动五个节点或输入数值。分区先按原始输入力度选择，再按各轨曲线映射一次。轨道设置优先于同库同音色的工程设置。键盘、滑奏、MIDI 输入、实时演奏输出与新录音使用映射值，已有音符、回放和导出沿用存储力度。可明确选择改写此轨选区或整轨。选择音色级设置会移除此轨覆盖，其他轨自己的覆盖仍然保留。

## 高级步进

原鼓组步进面板展开「高级步进」。点空格写入，点已有鼓点读取参数，调整后点「更新此步」。每个格子可分为三连、六连或 2–16 次滚奏。Flam 从格点弱击，随后按毫秒间隔重击。概率按种子、音高和位置确定，改力度或重复试听不会重抽。换种子后更新此步即可重新抽取。跳过的格子保留静音记录以供再编辑，MIDI 和音频只输出实际演奏的音符。笔刷画圈仍按原有时值规则工作。

## English

Open **Articulations** in the note or track menu. Audition a selected track, loop or selection. The bundled muted and harmonic guitars, pizzicato and tremolo strings use dedicated SF2 presets. Pitch gestures, slurs and ornaments use MIDI approximations. Bends, programs and CCs affect the entire channel. Warnings show overlapping notes and shared parts. Name a custom controller preset and choose **Save on apply** to retain it in project JSON and local storage where available.

**Velocity response** maps live input once, after zone selection. Track overrides take priority over an instrument response within the project. Recorded notes retain mapped velocities. Playback and export use saved values. Existing notes only change when you request a write.

Open **Advanced** in the drum grid. Tap a new cell to paint, or an existing hit to inspect and update it. A seeded probability decision is stable at a given pitch and position. Skipped cells retain muted placeholders in project JSON. Audible subhits are ordinary MIDI notes.
