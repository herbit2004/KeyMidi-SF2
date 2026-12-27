# 2.31.7 · 文件里的鼓道和主音量

如果鼓点听起来像钢片琴，或轨道有音符却一直没声音，打开「工程 → MIDI 导入检查」。在「需关注」确认文件里的系统声明，在「事件」点击对应项目，可定位到该类声明首次出现的位置。音量范围显示文件设定值，采样覆盖率只检查预设能否找到对应的采样。

例如，文件可以在第 1 通道写入 Program 8，再用 Roland GS 把该声部指定为鼓组。按普通通用 MIDI 规则会听到钢片琴，识别声部分配后，本机改用 TimGM 的 Room 鼓组。程序号、源轨和通道保持原样。换成自己的音色库并绑定预设后，按手动绑定试听。

## 什么会影响本机声音

| 文件声明 | 本机近似及限制 |
| --- | --- |
| GS 鼓组 | 使用默认设备 ID 的单参数声明，验证校验和。块 0 对应第 10 声部，块 1–9 对应第 1–9 声部，块 A–F 对应第 11–16 声部。MAP1 和 MAP2 均按鼓组处理。参见 [Roland SC-88Pro 的声部表](https://static.roland.com/assets/media/pdf/SC-88PRO_OM.pdf#page=198)、[鼓组分配](https://static.roland.com/assets/media/pdf/SC-88PRO_OM.pdf#page=199)与[校验示例](https://static.roland.com/assets/media/pdf/SC-88PRO_OM.pdf#page=210)。 |
| XG 声部模式 | 采用默认设备的前 16 个声部，模式 0 按旋律处理，模式 1–5 按鼓组处理。鼓组的分组编辑和厂商效果器不模拟。参见 [Yamaha MU100 的 Part Mode 表](https://data.yamaha.com/files/download/other_assets/9/318079/MU100E2.pdf#page=45)和[接收通道表](https://data.yamaha.com/files/download/other_assets/0/887490/YH773B0_dkven_stpro_om_eu_en_web.pdf#page=50)。 |
| 主音量 | 支持[通用广播的 14 位音量](https://static.roland.com/assets/media/pdf/JUNO-Gi_MI.pdf#page=5)、[GS 的 7 位音量](https://static.roland.com/assets/media/pdf/SC-88PRO_OM.pdf#page=196)和 [XG 的 7 位音量](https://data.yamaha.com/files/download/other_assets/8/331288/clp585_575_545_535_565gp_en_de_fr_es_mr_a0.pdf#page=21)。本机把设定值除以该格式的最大值再平方，作为独立增益。零为静音，最大值保持原响度。实际硬件的响应可能不同。 |
| 系统初始化 | 识别 [GM、GM2](https://static.roland.com/assets/media/pdf/JUNO-Gi_MI.pdf#page=5)、[GS](https://static.roland.com/assets/media/pdf/SC-D70_OM.pdf#page=48) 和 [XG](https://data.yamaha.com/files/download/other_assets/8/331288/clp585_575_545_535_565gp_en_de_fr_es_mr_a0.pdf#page=21)。仅清除该文件端口先前的声部分配和主音量推断。不会清空程序、控制器或踏板状态，也不截断当前音符。 |

- 本机近似只用于有源轨和明确通道、未手动绑定音色的 MIDI 1.0 文件声部。MPE、UMP、后来添加的轨道、参考音频和外部 MIDI 输出各自保持原路径。明确指定的 GM2 或 XG 银行优先。默认的 GS、XG 设备 ID 字节均为十六进制 `10`。
- 声部按起音时的声明判断。主音量随播放位置变化，在实时演奏工程和离线音频渲染时作用于文件音符。音量变化用约 4 毫秒的时间常数平滑，定位时直接读取当时值。手动弹键、单音试听及节拍器保持独立音量。文件音量不会改写 CC7、CC11、轨道推子或总线电平。
- 文件主音量在松键后继续控制仍能听到的采样层。恢复音量只让尚未结束的声音重新可闻，不会重新起音。声部另行指派、重新初始化或越过播放区间后，旧声部不再接收下一段的变化。原来的回声与混响残留可能继续衰减。
- 文件端口、同拍顺序、SMPTE 时间和格式 2 的序列边界分别处理。若检测到改写默认接收通道的声明，暂停该端口后续声部推断，直到新的系统初始化。已经起音的声部保留原音色。
- 完整单包 F0 中只有上表明确列出的声明参与检查。F7、分包、批量数据、其他设备 ID、无效校验和及未知内容均只作文件数据保留。原始 SysEx 从不执行或发送。端口名称也不会选择物理设备。
- 全部或部分静音的原轨不向其他声部提供系统声明，采用与「仅可听音轨」导出一致的来源规则。独立指挥轨的声明仍可用。导出原始文件始终返回原件。普通 MIDI 文件导出按现有设置保留原始包，可关闭「保留文件中的 SysEx」。本机推断不生成程序消息或控制器，写入混音也不会将文件主音量重复计入 CC7。

## Verification

Run `node --test tests/file-playback.test.cjs` for generated message fixtures, real TimGM region selection, gain scheduling, channel isolation, mute handling, original bytes, independent sequences and timestamp checks. The Node suite uses a simulated audio clock and no physical MIDI ports.

Open `tests/workflow.html?filePlayback` and `tests/workflow.html?filePlayback&en` for stereo rendering and bilingual inspection. Each reference render uses the original channel lane, a specified preset and the expected gain. This checks the local playback model against a fixed software reference. It does not compare the sound of external GS or XG hardware.
