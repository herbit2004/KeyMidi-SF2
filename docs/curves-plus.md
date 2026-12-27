# 多曲线编辑器 · Multi-lane editor

在卷帘上方点「曲线 → 多曲线编辑器」。原来的力度区、单条曲线、事件列表和精确渐变仍可直接使用。录制时请先结束录制。

- 需要精细控制音量、声像或表情时，在「精确渐变」选择 14 位。两条曲线共用一次撤销。参阅[成对 CC 与参数事件](parameter-controls.md)。
- 初始行包含力度、弯音、表情 CC 11、调制 CC 1 和工程速度。点「曲线」可再选其他 CC、通道触后或指定音高的复音触后，同时最多显示八行。点「对照」可把其他曲线按各自量程叠在当前行上。换音色、Bank、RPN、NRPN 和通道模式消息继续使用原事件列表，避免插值破坏消息组。
- 空白处拖框，可以跨行。按 Shift 追加或点掉一个点。点行名选中当前可见范围，⌘ / Ctrl A 选中视窗内各行。拖点整体平移，或在底部输入拍位和值。多选可以调整时长、幅度、平滑、简化、反转数值次序和上下翻转。时长以选区起点为轴，幅度以每行所选极值的中点为轴。
- ⌘ / Ctrl C 复制，点顶部标尺选粘贴位置，⌘ / Ctrl V 粘贴。选区内各行的相对拍距会保留，同一行同一 MIDI tick 的目标值将被替换。Delete 删除控制点，⌘ / Ctrl Z 撤销。速度第 0 拍只能改值。力度附着于起音，时间不随控制点移动，粘贴只改目标 tick 上的已有音符，删除恢复默认力度。
- 按住空格拖动画布，或切换平移工具。Ctrl / ⌘ 滚轮以光标为中心缩放。画笔可加点或拖出直线。选择「贝塞尔」，在一行上拖出范围，再拖动两个白色手柄，或先选两个端点按「贝塞尔」。试听不改工程，按 Enter 写入，Esc 取消。采样以工程 PPQ 为准，每拍最多 32 步，单段最多 4096 步。保留标准 MIDI 事件，不另存手柄。简化按阶梯播放值限制误差，默认容差为曲线量程的 1.5%。
- 选一个音符，在「音符」或右键菜单中打开「选中音符的通道曲线」，也可点击多曲线编辑器顶部的小音符。单音模式将弯音、表情等控制限制在音符范围，音尾恢复编辑前的通道值。点 MPE 可转到独立的逐音表情编辑，保留同通道上其他音符的曲线。MIDI 1.0 同一通道上的弯音和 CC 会同时改变重叠音。点「独立通道」可将此音和需要的控制状态移到新音轨。避开通道 10，无空闲旋律通道时不可用。
- 「跟随音符」默认关闭。开启后，卷帘移动、方向键、起音吸附或复制拖动会同时移动或复制实际按键区间内的连续 CC、弯音、通道触后及对应音高的复音触后。踏板开关、音色和通道命令保留原位。与其他音符共用且无法区分的点保留原位并提示。关闭编辑器仍保留本次会话的开关状态。
- **复音触后**绑定端口、通道和键号。只改时间时遵循「跟随音符」开关。改键、跨通道移轨、剪切粘贴或删除音符时，会同时处理原区间内对应琴键的触后。相同琴键有多个音符在响时，留下的声部保留控制点，改到不同音高的声部各取一份。和通道触后、弯音、踏板分开处理。

## English

To edit paired controllers, choose **14 bit** in **Set Ramp**. See [Paired CCs and parameters](parameter-controls.md).

Open **Curves → Multi-lane editor** above the roll. Choose up to eight lanes. Compare overlays them on the active lane using each lane’s range. The original single lane and event list stay available, including for ordered bank, RPN, NRPN and program messages.

Drag a box across lanes, Shift-click to adjust the selection or click a row label to select its visible points. Move selected points together, scale time and range in the lower inspector, smooth, simplify, reverse values or invert them. Copy, click the ruler and paste. Velocity stays tied to note attacks. Pasting updates existing attacks and deleting restores the default velocity. The initial tempo stays at beat zero. Hold Space to pan, or use Ctrl / ⌘ + wheel to zoom.

Drag a Bézier span and adjust the two handles. Audition the draft before pressing Enter to write the sampled CC, bend, aftertouch, velocity or tempo data. Escape cancels. Sampling uses the project PPQ and up to 32 steps per beat, capped at 4096 steps per span. Standard MIDI events are saved. The drawing handles are temporary.

Open **Note expression** for a single selected note, or click the note strip. The channel value is restored at the note end. For overlapping notes on the same channel, **Isolate** moves one note and its chased controls to a free melodic channel. **Link notes** optionally moves the matching continuous controls on roll drags, nudges, start snapping and duplicate drags. Ambiguous shared points, pedals and program events stay in place.
