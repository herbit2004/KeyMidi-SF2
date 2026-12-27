# 逐音表情、MPE 和 MIDI 2.0

## 使用

- 选中一个音符，打开**音符工具 → 逐音表情**。点按添加控制点，拖动调节，Shift 拖动只改变数值。左右方向键在相邻控制点间选择，Shift 加左右键微调位置，上下键微调数值，Delete 删除。工具内可撤销和重做。试听只在本机采样器播放所选音，按 Escape 放弃，应用后工程历史只增加一步。
- **精确数值与力度**可输入 16 位按键、抬键力度与 32 位控制值。弯音范围以半音为单位，对当前音符的全部弯音生效。控制点跟随音符移动和伸缩。图形呈现离散 MIDI 控制值。
- 在**控制曲线 → MIDI 2.0 控制器**中选择轨道所属的组与通道，查看或输入 CC、压力、通道弯音、绝对或相对 RPN / NRPN。滚动事件列表时保留当前事件附近的选项。按应用写入当前事件，删除操作可在工程内撤销。原有 MPE 成员轨的分组由分区管理。同组同通道共用控制数据。
- 在**工程**或**保存 → MIDI 2.0 与 MPE**切换导出方式。先看通道占用、分区和具体精度影响。直接导出普通 MIDI 时，含逐音数据的项目也会先打开转换预检。导出不会修改工程。

## 文件和降级

- 打开或拖入 `.midi2` 读取 UMP MIDI Clip File。保留 16 位按键和抬键力度、音符属性、32 位控制值、逐音数据、组别以及时钟精度。力度为零的 MIDI 2.0 Note On 仍是一颗音，本地及普通 MIDI 将其映射至最轻的非零力度。原始数值在 JSON 和 Clip File 中保留。修改普通力度或控制值时，仅对应的高精度数据从新值重新计算。
- 识别 MIDI 1.0 UMP、MIDI 2.0 Channel Voice、速度和拍号。无法解释的消息以 UMP 字保存在工程中，写回 Clip File，不交给本机设备。设备专用消息只应在可信接收端打开。低精度 MIDI 1.0 输入可转换为 MIDI 2.0。未配对的 Bank 或依赖之前参数选择的 RPN、NRPN 序列保留为 MIDI 1.0 UMP。参阅[成对 CC 与参数事件](parameter-controls.md)。
- 单一 MIDI 2.0 通道上的逐音弯音灵敏度由 RPN 0/7 共同控制。未给定时本编辑器以 ±48 半音作为预览值。不同灵敏度或同音高的逐音曲线重叠时，先分通道。如灵敏度在音符内部改变，保留原消息，本机以起音时的范围演奏。动态分配 MPE 成员时会合并通道弯音与逐音弯音。
- 普通 `.mid` 导入时只根据明确的 MPE 配置 RPN 0/6 识别分区，避免误改普通演奏。自动识别下区和上区，追踪管理通道踏板，提取各成员的弯音、压力、CC74 和 CC11。若使用 CC11/43，两个字节保留在成员通道上。同一通道在分区内外切换的复杂数据保留原始控制事件并给出提示。成员内多个音同时发声时，它们继承该成员共享的控制器。
- 导出 MPE 时，按量化后实际发声区间分配相邻成员通道，尾音写入音长，复用前复位。声部不足、鼓组占用分区或组别冲突时停止转换并提示。选择**普通 MIDI**会明确舍弃逐音数据。两种 SMF 默认使用 7 位力度，可选 14 位力度。控制器是单条 7 位或成对 14 位 CC 和 14 位弯音，额外 UMP、原生相对参数和内部音色设置需保留工程。绝对 RPN / NRPN 依据可用位宽投影。复杂的通道级参数或音色切换在 MPE 多音色接收器上的表现取决于设备。
- 本地回放支持逐音弯音、压力、亮度和表情，实际响应取决于 SF2 音色。通道级 CC 和弯音使用工程的 7/14 位投影。设备专用控制器、扩展参数和相对参数不映射到本机音色。原有 Web MIDI 端口只在用户启用后传输普通 MIDI 1.0 消息，不能传输原生 UMP 或此处的离线 MPE 编配。不同组的相同通道不得串到同一 MIDI 1.0 端口。本功能不探测或打开硬件。

### 原生分区和转换

从 .mid 读入有明确配置的 MPE 后，导出 MPE 时选择「自动分区」。看到「沿用原 MPE 分区」，表示按原文件写回管理和成员通道、配置和复位消息，包括仅用于设置的源轨。支持保持原时刻的按键和抬键力度修改、音高修改，以及能唯一对应到原消息的逐音数值修改。多端口文件按各自的地址分区，文件输出端口不会打开系统设备。

只改一条普通 CC 的值时，如果轨道、时间、顺序和消息类型仍能逐条对应，会先在原分区内尝试写回，再重新提取逐音表情、松键与踏板进行比对。只有与当前编辑结果相符时才沿用。这样可以保留未使用的成员、音前设置和音后复位。更换音色库、参数选择和数据输入等有特殊含义的消息不走此快捷路径。

新增、删除或移动音符、改变表现曲线的时间、修改通道控制等操作可能需要重新分配成员。此时对话框会提示，已有单个分区时先尝试原方向。若改变共用控制会影响其他音，也会重新分配。要保留逐音数据的全精度编辑状态，请另存工程。

成员重新分配后，按该音起音与持续期间的状态写入呼吸 CC2/34、脚控 CC4/36 等连续控制器，以及 [MIDI 协会定义的开关、声音控制器与效果深度](https://midi.org/midi-1-0-control-change-messages)（CC68–83、91–95）。两字节控制器中，先写低位再写高位可能清掉低位，编辑和导出按实际次序处理。踏板尾音、弯音范围和通道都会随分配换算，不能据此恢复硬件的全部私有参数。要保留源文件和消息上下文，请同时保存工程。

### 一次按键或松键的消息

[滑音控制 CC84](https://midi.org/midi-1-0-control-change-messages) 和[高分辨率力度前缀 CC88](https://midi.org/high-resolution-velocity-prefix) 保留为可编辑控制器。录音时，即使浏览器在同一时刻收到多条消息，也按原到达顺序区分先踩踏板和先松键，保留独立的参数增量和每次按键的力度低位。控制可以提前几个拍点发出。按端口、组和通道查找下一个真正的按键（CC84）或按键、松键（CC88），遇到 CC121 清空待用值。移动和复制时，消息跟随已配对的键，在原位能安全保留的提前量照旧。若中间插入了另一个键，优先保持原本的配对。相邻重奏、选择延音和零时长音仍区分按下和抬起。

从中间向外部设备播放时，恢复保持中的音和各自的力度低位，再补发未消费的前缀。不会为长音重新滑入。分配 MPE 成员时，能配对的前缀随按键或松键写入新通道，成员踏板尾音折入音长。找不到按键或松键的消息会在重分配时提示。局部导出略过未配对的松键时，同时略过属于它的力度低位，防止误用到下一个音。普通原件回存不需重新分配。

### 在内置音源中听见滑音和精细力度

- 在「曲线」里选「其他 CC…」。先用 CC5 设时间，CC37 可补低位。CC65 达到 64 后按前一个音高滑入。要在和弦中只移动一个音，可以在目标音前用 CC84 指定滑音起点的 MIDI 键号。它只指向下一个按键，不依赖 CC65 的开关。举例，按住 C4 和 E4，把 CC84 设为 60，接着按 D4。此时 C4 连到 D4，E4 保持。接续声部以 D4 的松键与踏板控制收音。参见 [MIDI 1.0 第 49–50 页](https://amei.or.jp/midistandardcommittee/MIDI1.0.pdf#page=49)。
- SF2 分区用 7 位力度选择。按键带 CC88 时，力度调制按高低位组合的 14 位数值计算。MIDI 2.0 按键使用仍与当前力度相符的原始 16 位值。固定力度的 SF2 分区尊重自身设置。松键力度保留在事件中，松键后的包络由音色和音轨决定。
- 卷帘和音流的中心线把滑音与弯音叠加显示，音符位置、选区和原始事件保持不变。悬停可查看起点、目标、预计毫秒和已有的精细力度。滑音曲线按本机音源设计，CC5 在 0 时立即换音，64 时约 128 毫秒，127 时约 1.13 秒。硬件速度可能不同。
- 同一通道里已有发声中的源键时，普通旋律声部沿用源采样和包络，不重复起音。源键已结束、只试听目标音、单独导出不含源键的选区、逐音表情或需隔离声部时，使用目标音自己的采样滑入。鼓组不做自动滑音。音色采样本身已经播放完毕时，改变音高不会让它重新发声。

**Portamento and velocity.** Set CC5 (optional CC37) in **Curves → Other CC**. Switch on CC65 for successive pitches, or use CC84 before an attack to move just one sounding key in a chord. The centre line in Roll and Flow includes this glide. CC88 adds precision to velocity modulation while original sample layers and file messages stay intact. External synths may respond differently.

转为普通 MIDI 时，重叠同音可能配错抬键。导出受阻时，优先保留分轨，或在允许时选「分配空闲通道」。确认接受配对变化只对当前转换有效，切换格式后会取消。

## English quick start

Select one note and open **Note tools → Per-note expression**. Click to add, drag to adjust, and press Delete to remove a point. Use **Precision and velocity** to inspect exact values. Compare Before and After, then Apply. Escape discards the draft. **MIDI 2.0 controls** in the automation menu manages groups and channel controllers.

Use **MIDI 2.0 & MPE** under Project or Save to review the selected conversion. Clip File keeps 16-bit velocities, 32-bit controllers, note attributes and groups. MPE assigns member channels through the end of each sustained voice. Basic MIDI omits per-note expression. Both SMF choices reduce resolution. Keep the project JSON for the original document and use a trusted receiver for clips containing extra UMP packets. The local sampler uses projected channel controls and the selected instrument's articulation. Physical MIDI 1.0 ports do not stream native UMP or this offline MPE arrangement.

## 数据结构

- [逐音表情](#使用)和选中音符范围内的通道曲线共用同一个选区。卷帘、音流、悬停信息与试听使用同一组控制消息。按 Shift 拖放 .midi2 可合并到当前工程。
- The stored form is `note.expression = {range, points:[{at,type,value,number?}]}`. Position runs from zero to one over the sounding span. Bend semitones equal `(value / 2147483648 - 1) * range`. Pressure, CC74 and CC11 use `value / 4294967295`. Types are bend, pressure, cc, assign and manage. Attribute and velocity fields live in `note.midi2`. The effective 16-bit velocity is `MPE.velocity(note, release=false)`. A 32-bit channel event stores its original word in `event.midi2`. The corresponding accessor is `MPE.control(event)`.
- Track additions are `midiGroup` (zero-based), `umpControls` and `mpe = {manager,count}`. The project may carry `midi2 = {ppq,extra,lead?}`. Retain these fields during parsing, history and cross-version copying. Original tie order is honored while the event stays at its source beat. Name and local UI fields are never encoded into device-specific UMPs.
- The local sound path uses `MidiEvents.compile` and `lane.expression(from,to,seconds,note)` for live transport, seeks, auditions and audio bounces. The sampler applies voice-local `state.noteCents` alongside ordinary channel tuning. Session practice speed and external-clock hooks remain outside the file converters.
- Call `Midi2.read(bytes,title)` and `Midi2.write(project)` for native interchange. `Midi2.prepare(project)` supplies routes and warnings before `Midi2.pack(plan)`. `MPE.render(project,{mode:'mpe',zone:'auto'})` returns an isolated SMF projection plus manager, count and warnings. Other choices are upper/lower zones and basic mode. Pass the projected project into `Midi.write`. Direct `Midi.write` also handles advanced projects. `Midi.exchange` applies mix and scope before projection.
- Browser regression entry points are `tests/workflow.html?mpePlus` and `?mpePlus&en`. Node coverage runs with `node --test tests/mpe-plus.test.cjs`. Fixtures are short synthetic events, including independently assembled big-endian words. These tests do not exercise physical hardware.

## 编辑一个音符

在卷帘里右键单个音符，选「音符属性」。也可选中它，按 Ctrl / ⌘ K 搜索「音符属性」，或从「事件列表 → 音符」进入。起点从第 0 拍算，时长只计按住琴键的时间。只改力度会保留原来的精确拍位与踏板延长。

展开「滑音与精细力度」可设置这个音的滑入起点（CC84）和按键、抬键的完整 14 位值（CC88）。上方的普通力度会随之更新。滑音时间取当前位置的 CC5，值为 0 时会直接换音。清空一个可编辑的细节字段会移除它对应的控制，其他和弦音仍按原来的方式发音。MIDI 2.0 原生 16 位值在「逐音表情」里编辑。

**Note properties.** Right-click a note, open it in the event list or select it and find **Note properties** with Ctrl / ⌘ K. **Glide and fine velocity** targets this key. CC5 sets the slide time. Clear an editable field to remove its control. Use **Per-note expression** for native 16-bit values.

## 交换高精度力度

有额外精度的音符导出为 MPE 或普通 MIDI 时，「MIDI 2.0 与 MPE」会显示「保留 14 位按键与松键力度」。只在接收端支持 [CC88](https://midi.org/high-resolution-velocity-prefix) 时开启。听感仍取决于接收音源与力度映射。

- 从原生 16 位值提取高 14 位。在相关按键或松键之前写低位 CC88。极轻的按键至少写 128，以免高位 0 被当作松键。没有额外精度时沿用普通力度，对已有的同值前缀不会重复写。冲突时停止转换，原工程仍保留完整数据。
- 从普通 MIDI 导出 MIDI 2.0 Clip 时，匹配到按键或抬键的 CC88 并入 16 位力度。真实 Note Off 可用低位。零力度 Note On 会消耗前缀，松键值仍为 0。已有原生 16 位值时同时保留原来的 MIDI 1.0 消息，并在预检中提示。
- 转换只发生在输出副本。用于长期存档的完整数值和逐音属性仍应保存在工程或 MIDI 2.0 Clip 中。实时透传使用 MIDI 1.0，外接设备需要自行识别 CC88。

**High-resolution velocities.** For a compatible receiver, enable **Keep 14-bit attack and release velocities** when converting fine velocities to SMF or MPE. CC88 carries the low seven bits. Conversion back to a MIDI 2.0 clip folds matched prefixes into the velocity word. Keep the project or the original MIDI 2.0 clip for all 16 bits and note attributes.

## 从视频时间码导出 MIDI 2.0 Clip

采用 SMPTE 的文件按帧和子帧计时。Clip 要用每四分音符的刻数（PPQ）。导出预览会显示最终 PPQ。能用工程原网格准确表示的，沿用该网格。否则会根据音符、控制、变速和末尾休止的实际位置选择更细的网格。转换不会改工程的编辑网格。

例如每秒 25 帧、每帧 80 格，在 120 BPM 下相邻两格相距半毫秒。相隔一格的两条音量消息，用 1,000 PPQ 即可分别表示。若无法在合法的精度和填充量内逐条表示，预检提示取整，重合的消息仍按原时刻先后写出。保存原工程或原文件才能继续使用原来的帧率。

**SMPTE to Clip.** Export chooses a grid for the actual events and trailing rest. When it needs to round, the preview shows the destination PPQ. Events that fall on the same tick keep their source order. The original timecode and editing grid stay in the project.

## 标准依据

- MIDI Association 发布的 [MPE M1-100-UM](https://midi.org/mpe-midi-polyphonic-expression) 定义分区及成员表达。
- [MIDI Clip File M2-116-U](https://midi.org/midi-clip-file-specification-smf-midi-2-0) 与 [MMA / AMEI 公开版本](https://amei.or.jp/midistandardcommittee/MIDI2.0/MIDI2.0-DOCS/M2-116-U_v1-0_MIDI_Clip_File_Specification.pdf) 说明文件头、配置头、Delta Clockstamp、片段起止和时间基准。
- [UMP 与 MIDI 2.0 M2-104-UM](https://midi.org/universal-midi-packet-ump-and-midi-2-0-protocol-specification) 及 [MMA / AMEI v1.1.1](https://amei.or.jp/midistandardcommittee/MIDI2.0/MIDI2.0-DOCS/M2-104-UM_v1-1-1_UMP_and_MIDI_2-0_Protocol_Specification.pdf) 涵盖 Channel Voice、逐音管理、灵敏度、音符属性与数值缩放。

## 移调、踏板与剪接

- 带绝对音高属性的键上移两格时，实际音高和导出的音高属性同步移高两个半音。原先的半音小数仍然有效。只改变按键力度不会重算音高。
- 改音长会按比例移动逐音点。只改变踏板抬起时间会保留各点的原拍位。早抬踏板后，晚于尾音的点在逐音面板虚线右侧另列，位置读数可超过 100%。点按或用左右键选择。将控制点拖回虚线左侧，或在精确位置输入小于 100 的百分数，即可在发声区使用。加长延音也可听到原来的数据。MPE 转换仅写可听区间，完整信息仍可另存为工程和 MIDI 2.0 Clip。
- 同一组、同一通道上同键重奏时，两颗正在响的音可能共用一条压力消息。保存时只写一次这条原消息，同值但分别录入的多条事件照常保留。旧文件已有的重复事件无法推断录制意图，不会自动删除。
- 切分时后半音符从切点当时的控制状态接续。连回去时移除衔接用的重复点。如果两组同音重叠曲线、弯音范围、音高属性或选择延音状态无法由一颗音表达，编辑器会保留选择、提示原因，可改用独立声部。

With an imported MPE file, **Auto zone** keeps the original manager and member messages when the source still represents the edit. Repositioning a note or reshaping a gesture may require reallocating members. Each file port has its own zones. For overlapping keys in basic MIDI, keep separate tracks or use spare channels when offered. Accepting a change to note releases applies only to the current export.
