# 同时透传演奏控制

想让外部音源跟着键盘弯音、触后和踏板演奏时，在 **MIDI 设备** 中主动连接设备并选择输出。若工程有多个文件端口，先指定发送端口。勾选 **同时发送实时演奏音符**，再勾选 **同时透传演奏控制**。两个选项都能用 Tab 聚焦、空格切换。

演奏控制默认关闭。关闭实时音符、换输出设备、切换发送端口或打开尚未选定端口的多端口工程后，需要重新勾选。此选项只对当次输出有效，不写入工程、草稿或同步数据。请避免把同一端口的输出送回输入。

## 发给外部音源的内容

- 按现有的当前轨、分轨或键盘分区路由发送。多个分区命中同一个输出通道时，一次按键只发一对音符。按键力度沿用音轨的力度曲线。真实 Note Off 保留松键力度，零力度 Note On 按松键处理。
- 支持 14 位弯音、通道压力和按键压力。按键压力跟随该输入实际按下的琴键。手动选轨后，松键仍送回按下时的通道。
- 常用控制器包括 CC1、2、4、5、7、8、10、11 及其低位 CC33、34、36、37、39、40、42、43，还有 CC64–79 和 CC91–95。快速连续变化会合并，保留最新值。踏板开关变化和按松键边界优先发送，录音仍接收原始变化。
- CC84 等到同一输入通道的下一次按键，CC88 等到下一次按键或松键。前缀和对应音符一起发送。零力度 Note On 和普通 Note Off 都会消耗 CC88。只有普通 Note Off 使用它的低位，实时透传保留这两种状态，录音为带前缀的零力度 Note On 单独留标记。未命中分区、找不到音色或未成功发送的按键不会把前缀带给后一个音符。
- 外部音源已经收到延音或选择性延音踏板时，在实际松键处发 Note Off。踏板随后控制尾音，本机合成和录音仍各自保留踏板时长。半途启用时，如果设备没收到此前的踩下动作，已有声音沿用本机延长至抬踏板的处理。

## 切换与限制

关闭控制透传会取消等待中的变化，并只恢复实际透传过的控制项。播放中优先恢复当前拍的音轨自动化，空闲时采用常用中性值，例如弯音居中、压力为零、音量 100、表情 127、声像 64。应用无法读取硬件原先的旋钮位置。文件回放和演奏共用通道时，接收端按消息到达顺序执行。需独立控制时请分配不同通道。

已通过 CC 学习绑定到效果器的旋钮由本机处理。演奏控制不直接转发 SysEx、系统或时钟消息、CC120–127、RPN/NRPN、数据输入、银行选择和程序切换。实时音符仍按原有逻辑在起音前按需选择音色，播放停止仍保留现有的安全复位。MIDI Clock 的单独设置不受此开关影响。

设备断开或发送失败时只能尽力复位。接收端实际支持哪些控制、精度和踏板行为取决于其 MIDI 实现。

## Live controls

In **MIDI Devices**, connect and select an output. If the project has several source ports, select one. Enable **Also send live notes**, then **Also send live controls**. This switch starts off, belongs to the current output and is never saved with a project. Avoid routing the output back to its input.

The selected route carries pitch bend, channel and key pressure, pedals, common performance CCs and release velocity. CC84 and CC88 stay next to their matching note. Both release forms consume CC88. Only Note Off uses its low byte. A zero-velocity Note On keeps its original status when forwarded. Rapid changes are coalesced on output only. Learned knobs stay local. The switch does not forward SysEx, channel modes, system commands, bank or program changes, or RPN/NRPN messages. Existing note preset selection, transport reset and MIDI Clock settings still apply.

Turning off controls restores the active automation or conventional neutral values for controls actually sent. Hardware knob settings cannot be read back. Use separate channels for independent playback and live gestures.
