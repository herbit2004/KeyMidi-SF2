# 成对 CC 与参数事件 · Paired CCs and parameters

## 编辑一个 14 位渐变

在卷帘上方的「曲线」里选音量 CC7。再次打开「曲线 → 精确渐变」，把「分辨率」从 7 位切换到 **14 位 · CC 7 + 39**。输入起止拍、数值和形状后应用。例：设为第 0 到 1 拍、1025 到 15361、直线。中点 8193 会写成 CC7 = 64、CC39 = 1。一次撤销恢复两条曲线原来的事件。

- 选择任一连续控制器的高位或低位都能进入。CC1/33 控制调制，7/39 控制音量，10/42 控制声像，11/43 控制表情。CC0/32 的音色库地址和 CC6/38 的参数输入各有自己的语义，使用事件列表。踏板开关不参与 14 位合并。
- 数值为 `高位 × 128 + 低位`，范围 0–16383。起止位置至少相差一个工程刻度。每拍最多 16 个间隔，一次最多 128 个间隔。选择 14 位会替换该区间内这两个编号的事件。每个采样先写高位，再写低位。普通画笔和默认的 7 位渐变仍只编辑选中的一行。
- 改高位会清除此前的低位，单独发送低位可以微调。低位曲线上的这种归零来自高位事件，不能单独拖动。多曲线框选复制两行时保持原有同刻顺序。只发过高位的旧工程沿用原来的 7 位播放比例。
- 同端口、同组、同通道的声部共用控制器。重叠演奏时可先用「独立通道」。单音曲线和临时演奏技巧在结束时恢复已有的低位。
- 原始 MIDI 保留输入事件。选择混音转换后，音量、声像按完整数值计算。低位单独变化经过缩放跨入另一个高位时，导出器会在相同拍位补写高位。整曲和分轨 ZIP 共用音量余量。若同刻两个字节间有起音，起音听到的高位也参与计算。

## 弯音与调音

用「弯音 → 弯音范围」设置 RPN 0。需要修改单条消息时打开「MIDI 事件列表」。RPN 用 CC101、100 选地址，NRPN 用 CC99、98。两类地址分别记忆，首次选定需要两个字节。之后可以只改其中一个字节。CC6 写入新的高位并清除原低位，CC38 细调。CC96 增加一步，CC97 减少一步，消息的数值字节不表示次数。

| 参数 | 本机初值 | CC96/97 每步 | 范围 |
| --- | --- | --- | --- |
| RPN 0 · 弯音范围 | ±2 半音 | 1 音分 | 0–127.99 半音，满 100 音分进一半音 |
| RPN 1 · 通道微调 | 0 音分 | 100/8192 音分 | 14 位数值 0–16383，8192 居中 |
| RPN 2 · 通道粗调 | 0 半音 | 1 半音 | −64 至 +63 半音，只使用高位 |

越界时停在端点。CC121 解除参数选择，清除当前弯音和表情，保留已设置的弯音范围、微调、粗调和音量、声像两字节。未知设备的 NRPN 步长与音色含义由接收端决定。

- **从中间播放**时，本机按拍位恢复已知状态。外部 MIDI 1.0 端口只追踪已有绝对写入的调音参数和可确定的 NRPN。不会重发先前的 CC96/97、无起值的低位或 MPE 分区设置。停止时仅把这次输出触及的调音维度还原到本机初值，无法读取设备先前的私人设置。
- **截取片段**时，未知厂商参数若有 CC6 起值，可以保留其后依赖该起值的相对序列。没有已知起值的片段前置操作会被略过并提示。要保留完整上下文，可将起点移至选择参数地址和发送 CC6 之前。曲内原有的操作仍照原顺序保留。
- **MIDI Clip** 里两条普通 CC 保持分开。完整、独立的 RPN/NRPN 可转换为原生参数；存在单字节改址、相对步进或其他依赖关系时，该通道相关参数序列保留为 MIDI 1.0 UMP，并提示。MIDI 2.0 原生 CC96/97 和原生相对参数保留在工程和 Clip，避免在普通 MIDI 设备上误触发调音。导出 MPE 时，成对 CC11/43 保持为成员通道控制器。

## English

Select a volume lane, then open **Curves → Set Ramp**. Choose **14 bit · CC 7 + 39** to replace both lanes over the selected range. A linear ramp from 1025 to 15361 over one beat gives 8193 at the midpoint, sent as CC7 = 64 followed by CC39 = 1. Undo restores both lanes together. The 7-bit setting and freehand drawing affect the selected lane only.

The two-byte value is `128 × MSB + LSB`. A new MSB clears the previous LSB. CC1/33, 7/39, 10/42 and 11/43 control modulation, volume, pan and expression. Bank Select and Data Entry remain discrete. Both parts share a channel when their port, group and channel match. Raw export keeps the event stream. Mixed export scales both volume and pan bytes, including low-byte-only changes and per-track ZIP output.

RPN and NRPN addresses are remembered independently. Relative MIDI 1.0 steps use one cent for bend range, 100/8192 cent for fine tuning and one semitone for coarse tuning. The value byte is ignored. CC121 clears the current selector and bend but retains the programmed tuning, volume and pan. Seeking never repeats earlier increments or decrements on a MIDI 1.0 port. Stop returns only affected tuning dimensions to editor defaults. Without a known absolute value, move the selection start back to the address and Data Entry MSB.

A MIDI Clip can keep dependent MIDI 1.0 parameter sequences in their original UMP form. Native MIDI 2.0 CC96/97 do not change RPN values. Keep the project or MIDI Clip for native relative controllers and 32-bit precision.

## 规范依据与验证边界

- [MIDI Association 的 CC 与 RPN 表](https://midi.org/midi-1-0-control-change-messages)列出 CC96、97、RPN 0–2 的单位及 Null Function。[MIDI 1.0 详细规范，第 44 页](https://www.freqsound.com/SIRA/MIDI%20Specification.pdf#page=44)说明高位清除低位。[第 49–50 页](https://www.freqsound.com/SIRA/MIDI%20Specification.pdf#page=49)说明参数选择和调音分辨率。[AMEI MIDI 1.0 日文规范，第 51–52 页](https://amei.or.jp/midistandardcommittee/MIDI1.0.pdf#page=51)说明两组地址独立、Data Entry 字节规则及增减量消息的占位字节。
- [RP-018 官方说明](https://midi.org/response-to-data-increment-decrement-controllers)可查推荐事项及文件名。公开查看器未显示附件全文。每步单位依公开参数定义实现，并用[独立的 RP-018 解读](https://notebook.community/hschh86/usersong-extractor/documents/Investigationing%20III%20-%20The%20Messages)交叉核对。复位参照 [RP-015](https://midi.org/response-to-reset-all-controllers)。
- [M2-104-UM v1.1.2 第 54 页](https://amei-music.github.io/midi2.0-docs/amei-pdf/M2-104-UM_v1-1-2_UMP_and_MIDI_2-0_Protocol_Specification.pdf#page=54)与[第 57 页](https://amei-music.github.io/midi2.0-docs/amei-pdf/M2-104-UM_v1-1-2_UMP_and_MIDI_2-0_Protocol_Specification.pdf#page=57)明确通道弯音灵敏度的音分字段为 0–99。此处采用该定义。[附录 D.3.3](https://amei-music.github.io/midi2.0-docs/amei-pdf/M2-104-UM_v1-1-2_UMP_and_MIDI_2-0_Protocol_Specification.pdf#page=104)说明两条普通 CC 独立转换及 CC96/97 的协议差异。为保留编辑语义，依赖选择状态的旧消息可直接保留为 [MIDI Clip 支持的 MIDI 1.0 UMP](https://amei.or.jp/midistandardcommittee/MIDI2.0/MIDI2.0-DOCS/M2-116-U_v1-0_MIDI_Clip_File_Specification.pdf#page=12)。
- 运行 `node --test tests/params-integrity.test.cjs`，以及 `tests/workflow.html?parameters` 和 `?parameters&en`。测试使用人工构造的事件、内存端口和音频参数记录。真实外设对低位、调音和厂商参数的支持仍需查设备手册。
