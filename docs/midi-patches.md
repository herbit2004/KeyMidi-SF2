# 2.31.4 · MIDI 银行、旋律与打击乐

同一组数字在设备上和在音色库里可能指向不同乐器。例如，某个 MIDI 文件在第 1 通道用 CC0 = 1、CC32 = 0、Program = 40 选择小提琴变体。把两个银行字节合起来会得到 128，恰好也是 TimGM 的打击乐银行。现在打开文件时用标准小提琴代奏。要真的换成刷鼓，在整轨音色中选择刷鼓预设。撤销可恢复原有选择和控制事件。

## 读入与演奏

表内 MIDI 通道从 1 计数，控制器和 Program 的值从 0 计数。工程的音色键以十进制银行号和 Program 组成，例如 `128:8`。原始 MIDI 银行号为 `CC0 × 128 + CC32`。

| 输入 | 未绑定外部音色时的处理 | 资料 |
| --- | --- | --- |
| 普通 GM 第 10 通道 | 采用对应鼓组。缺少该组时用标准鼓组。MPE 成员通道按旋律处理。 | [Roland SC-D70 手册](https://static.roland.com/assets/media/pdf/SC-D70_OM.pdf#page=48) |
| GM2 CC0 = 120 或 121 | 120 选鼓组，121 选旋律。例如第 11 通道的 120/0/8 使用 Room，第 10 通道的 121/0/40 使用小提琴。 | [Roland SC-D70 第 48 页](https://static.roland.com/assets/media/pdf/SC-D70_OM.pdf#page=48) |
| XG CC0 = 127 或 126 | 127 选鼓组。126 的音效组按移调后的实音选择相近的 GM 音效，支持 Program 0 和 1 的部分键，其余键用普通鼓组近似。 | [Yamaha MU128 第 56 页](https://uk.yamaha.com/files/download/other_assets/4/333774/MU128E.pdf#page=56) 和 [P-515 音效键位](https://data.yamaha.com/files/download/other_assets/7/1204367/p515_en_de_fr_es_pt_ja_dl_a0.pdf#page=9) |
| 非第 10 通道的 CC0 = 1、CC32 = 0 | 按旋律变体处理，避免与 SF2 鼓组银行重号。例如设备音色表中从 1 开始计数的 041 Violin Atk 对应 Program 40。 | [Roland SC-D70 第 59 页](https://static.roland.com/assets/media/pdf/SC-D70_OM.pdf#page=59) |

- Bank Select 要等后续的 Program Change 生效。已按下的长音沿用起音时的音色。从中间开始播放时，音量、表情等连续控制器使用定位处的值。详见 [Yamaha WF192XG 第 52 页](https://data.yamaha.com/files/download/other_assets/6/318076/WF192e.pdf#page=52)。
- 共享同一文件端口、组和通道的音轨共用该通道的控制器。相同拍位上排在换音事件前后的起音可以使用不同预设。卷帘试听、键盘分区提示、导入检查、实时播放和音频渲染按同一规则选择本地预设。
- 显式绑定的 SF2/SF3 使用用户指定的预设。缺失时仍显示重连提示，允许使用同号内置预设。打开其他音色库浏览时，未绑定的导入轨仍由内置库代奏。选择另一个音色演奏会保留原录音。更换整轨音色则会处理该轨的换音事件和通道归属。

## 导出与边界

原始文件、未改编工程的 SMF 0/1 以及 UMP 通道事件保留文件的 Bank Select 和 Program，不写入内置代奏编号。导出表按轨道首个有效起音显示银行，包含共用通道中来自其他轨道的事件。普通 GM 设备可能固定把第 10 通道当作打击乐，导出时会提示兼容性风险。MusicXML 的 GM 记谱投影将特殊音效组写为标准打击乐，不保证还原厂商音效。

从 2.31.7 开始，没有显式绑定预设的 MIDI 文件轨还可参考完整的 GS 和 XG 声部分配声明。打开「MIDI 导入检查」的「事件」查看采用的本机近似、仅保留的消息和所在拍位。系统初始化只清除先前的本地推断，播放器不执行或转发原始 SysEx。详见[文件里的鼓道和主音量](midi-file-playback.md)。相同名称的厂商音色和 TimGM 采样也可能有不同的音头、余音或打击乐键位。

## 验证范围

运行 `node --test tests/patch-roles.test.cjs`。用人工构造的短消息验证真实 TimGM 分区、原件及指定格式 0 样例的逐字节一致性、SMF 1 和 UMP 的通道与银行、分轨、导入检查、跨轨与端口、长音定位、透传、手动绑定和撤销。硬件通过模拟端口核对，Node 离线用例记录实际选择的分区。

在浏览器打开 `tests/workflow.html?patchRoles` 或 `?patchRoles&en` 并启动。六组消息分别进行真实的双声道离线渲染，每组与同样时序、控制器和音源下显式指定的预期音色逐样本比较。该检查验证软件内部的选音一致性，不代表与外部合成器波形相同。
