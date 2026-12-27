# MIDI 编辑与交换检查表

范围是用 SoundFont 演奏、编曲和交换标准 MIDI 文件。演奏时可以随时回到琴键，精确编辑时使用卷帘、曲线和事件列表。核对时参考了 [MIDI Association 的标准文件说明](https://midi.org/standard-midi-files)、[Control Change 和 RPN 表](https://midi.org/midi-1-0-control-change-messages)、[Steinberg 的卷帘](https://www.steinberg.help/r/cubase-pro/15.0/en/cubase_nuendo/topics/midi_editors/midi_editors_key_editor_r.html)和[控制器编辑说明](https://www.steinberg.help/r/cubase-pro/15.0/en/cubase_nuendo/topics/midi_editors/midi_editors_controller_display_r.html)。

| 要做的事 | 入口与已检查的行为 | 边界 |
|---|---|---|
| 选择音色 | 点击琴键上方的音色名、在音轨菜单更换整轨，或拖入 SF2。可按 Bank、编号、名字搜索，查看采样覆盖、琴键与力度分层。内置 128 种旋律音色和 8 种鼓组逐个离线发声 | SF3 依赖浏览器解码，外部自定义音色需要匹配原库。调制器覆盖见[格式说明](compatibility.md) |
| 演奏录音 | 鼠标、触控、双键位、延音、CC 120 / 123 停音、节拍器、预备拍、叠录、区间替换、循环多次录音、试听选择和输入量化 | 外部 MIDI 按模拟端口测试，未在实体键盘上验证 |
| 改音与编排 | 叠加与分轨卷帘输入、框选、滚轮力度、拉长缩短、切分合并、复制移动、量化、音阶吸附、琶音、鼓步进。多轨片段视图支持剪辑、循环与编排 | 本次测试使用桌面浏览器和模拟触点。小屏布局通过检查不代表真机手势已验收 |
| 曲线与精确事件 | 曲线菜单提供力度、14 位弯音、音量、表情、声像、踏板、调制、音色切换和触后。任意 CC 可按编号打开。弯音范围通过标准 RPN 0 调整，支持小数和整组撤销 | 同一 MIDI 1.0 通道共享弯音和 CC。逐键触后独立。独立弯音可用 [MIDI 2.0 或 MPE](expression.md)，转普通 MIDI 前需确认精度和通道分配 |
| 时间轴 | 速度、变速、拍号、变拍、调号、转调、标记、跳段和 A–B 循环。保留 MIDI 轨尾休止与复合拍的节拍器间隔 | 以四分音符为计时单位。段落的终点和单轨片段边界仅保存在工程中 |
| 混音与监听 | 静音、独奏、推子、声像、调音、效果发送、压限、实时演奏和回放双波形。和弦助手按转位、踏板及不完整和弦分别提示 | 波形反映本地合成音频，和弦来自音符数据。混音台内的合成参数不属于通用 MIDI |
| 导入与保存 | 旧 JSON 兼容、本地版本、自动草稿、工程包、整曲与分轨音频、SMF 格式 0/1/2、SMPTE 时间制和 UMP Clip。系统原生 MIDI 库与手工字节样本参与交叉检查 | [格式 2 的独立序列](midi-sequences-lyrics.md)与 MIDI 2.0 的高精度事件分开处理。SysEx 留在文件内，设备私有扩展与第三方编辑器的支持程度各异 |

## 带去其他编辑器

1. 从「保存 → MIDI 导出设置」检查音轨、通道、Bank 和 Program。一般多轨选格式 1。要求单轨的设备选格式 0，通道仍独立。按需选择仅可听音轨。
2. **编号**用 0 或 1 起算不会改变实际文件。例如爵士吉他的原始 Program 为 26，采用 1 起算的列表显示 27。标准鼓组使用第 10 通道，SF2 鼓库的内部编号 128 不直接当作 GM 旋律 Bank。
3. **交换原始事件**时保留原音高与已写入的曲线。需要推子和移调时，用「写入推子与移调」另导出。它把钢琴卷帘中的音高与逐键触后一起移调，将音量、声像、混响和合唱近似换成 CC 7、10、91、93。为保护原始工程，导出不修改撤销栈。
4. **声音复现**取决于目标合成器采用的音色、Bank 规则和对 RPN、CC 的响应。缺少 GM 变体时本机可以代奏，导出仍写原编号。要保持同样的混响、延迟、微调和采样响应，请另存 JSON 与对应 SF2，或导出 WAV、分轨 ZIP。

## 范围与复验

可在工程内分区、分层，调包络、滤波和预设，源音色库保持不变。独立制库工具还会编辑原始采样、循环点、预设分区并重写 SF2，详见 [Polyphone 制库教程](https://www.polyphone.io/en/documentation/tutorials/create-a-soundfont-from-scratch)。这些制库功能、第三方插件宿主、音频录音棚和乐谱排版不在本轮范围。

完整证据见[验证记录](verification.md)。可用 `node --test tests/*.test.cjs` 复验。安装了 Xcode 或开发命令行工具的 macOS 会在临时目录编译 [Apple AudioToolbox 检查器](../tests/apple-midi.c)，其他系统跳过这一项。网页中的[交换测试](../tests/workflow.html?exchange)使用隔离存储，不读写个人工程。
