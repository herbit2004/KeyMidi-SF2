# 旧工程兼容与 SF2 映射

依据 [旧版 instruments.json](https://github.com/herbit2004/KEYS-MIDI/blob/52fbdb881eb20a3fc0fca92042761addb70bd43b/instruments.json) 中的乐器 ID 匹配。旧配置里的 17 个采样器、5 个合成器在演奏面板中都有入口。钢琴、吉他等变体按用途分配到 TimGM6mb 的不同预设，声音会随新库改变。编号均从 0 开始。

| 旧名称 | 原 instrument | 原 MIDI Program | 新入口 | Bank:Program | SF2 名称 | 分区数 |
|---|---|---:|---|---|---|---:|
| 采样钢琴 | `sampledPiano` | 0 | 三角钢琴 | `0:0` | Piano 1 | 33 |
| 采样老钢琴 | `sampledOldPiano` | 0 | 老式钢琴 | `0:3` | Honky Tonk | 54 |
| 采样Rhodes | `sampledRhodes` | 4 | Rhodes电钢琴 | `0:4` | E.Piano 1 | 18 |
| 采样DX7 | `sampledYamahaDX7` | 16 | DX7电钢琴 | `0:5` | E.Piano 2 | 6 |
| 采样吉他 | `sampledGuitar` | 24 | 钢弦吉他 | `0:25` | Steel Guitar | 9 |
| 采样吉他2 | `sampledGuitar2` | 24 | 爵士吉他 | `0:26` | Jazz Guitar | 13 |
| 采样闷音电吉他 | `sampledMutedGuitar` | 25 | 闷音吉他 | `0:28` | Guitar Mutes | 8 |
| 采样尼龙吉他 | `sampledNylonGuitar` | 25 | 尼龙吉他 | `0:24` | Nylon Guitar | 11 |
| 采样清音电吉他 | `sampledCleanElectricGuitar` | 27 | 清音电吉他 | `0:27` | Clean Guitar | 7 |
| 采样贝斯 | `sampledBass` | 32 | 指弹贝斯 | `0:33` | Fingered Bass | 5 |
| 采样弦乐 | `sampledString` | 48 | 弦乐合奏 | `0:48` | Strings CLP | 18 |
| 采样小号 | `sampledTrumpet` | 56 | 小号 | `0:56` | SoloTrumpet | 7 |
| 采样单簧管 | `sampledClarinet` | 71 | 单簧管 | `0:71` | Clarinet | 9 |
| 采样木琴 | `sampledXylophone` | 13 | 木琴 | `0:13` | Xylophone | 12 |
| 采样竖琴 | `sampledHarp` | 46 | 竖琴 | `0:46` | Harp LP | 4 |
| 采样萨克斯风 | `sampledSacphone` | 66 | 次中音萨克斯 | `0:66` | Tenor Sax (TB) v2.3 | 7 |
| 采样打击乐 | `sampledPercussion` | 0 | 标准鼓组 | `128:0` | Standard | 62 |
| 合成钢琴 | `piano` | 0 | 明亮钢琴 | `0:1` | Piano 2 | 27 |
| 合成吉他 | `guitar` | 24 | 泛音吉他 | `0:31` | Guitar Harmonics | 8 |
| 合成电吉他 | `electricGuitar` | 27 | 过载电吉他 | `0:29` | Overdrive Guitar | 15 |
| 合成贝斯 | `acousticBass` | 32 | 原声贝斯 | `0:32` | Acoustic Bass | 5 |
| 合成低音提琴 | `uprightBass` | 43 | 低音提琴 | `0:43` | Contrabass | 5 |

### 还原边界

- [旧音色配置](https://github.com/herbit2004/KEYS-MIDI/blob/52fbdb881eb20a3fc0fca92042761addb70bd43b/instruments.json) 中，17 个采样乐器合计 288 个音高条目，包括 47 个打击乐条目。另有 5 个合成器。新项目使用内置 SF2 的 PCM 采样和生成参数，保留旧 ID 与键位。原来各乐器的单音 WAV、合成器音色及效果链没有随项目分发。
- 保留了旧版 `sampledSacphone` 的拼法。旧配置有多组吉他共用导出编号，DX7 的编号为 16。新项目按实际预设选取不同吉他，把 DX7 对应到第二种电钢琴。鼓组使用 Bank 128，MIDI 第 10 通道。
- 老式钢琴、DX7 和合成器等名称表示旧版入口。乐器会使用表中实际的采样，不能保证听感与旧库相同。音符颜色沿用原乐器的色相，深色提高明度。显式指定的音轨颜色优先。
- 旧版两个键位表各有 41 键。未移调时范围为 MIDI 36 至 76，即 C2 到 E5。映射一的 Z 和映射二的 R 为 C4。八度偏移 ±3，半音偏移 ±11。键位依据 [KeyMapper.js](https://github.com/herbit2004/KEYS-MIDI/blob/52fbdb881eb20a3fc0fca92042761addb70bd43b/js/KeyMapper.js)。

## 工程 JSON

依据[旧版录制与编辑代码](https://github.com/herbit2004/KEYS-MIDI/blob/52fbdb881eb20a3fc0fca92042761addb70bd43b/js/MidiEditor.js)核对字段。以下最小旧格式可以直接导入。

```json
{
  "tracks": [{
    "instrument": "sampledRhodes",
    "notes": [
      {"midiNote": 60, "startTime": 1.25, "endTime": 2.0, "velocity": 80, "played": false}
    ]
  }],
  "bpm": 120,
  "beatsPerMeasure": 4
}
```

- 起止位置都以四分音符为一拍，换成秒时乘以 `60 / bpm`。示例中的音在 0.625 秒开始，1 秒结束。新项目保存时添加 ISO 时间戳，并把播放时的临时标志 `played` 重置为 false。旧版未写完的空结束时间按四分之一拍补全。结束早于开始时拒绝导入，零时长按一个 480 PPQN 的 tick 补足。
- 新增工程字段包括 `title`、`denominator`、`key`、`font` 及 `fx`。音轨可额外包含 `patch`、`name`、`level`、`visible`、`mute`、`solo` 和 `color`。解析时显式 `patch` 优先，再按旧 ID 查表。找不到旧 ID 时默认选用钢琴。旧版之外的音色另用 `sf2:Bank:Program` 标记。
- 新预设和新字段无法保证由旧程序识别。工程保留 0–127 力度。普通滚轮以 5 为步长，沿用旧版 0–100 区间。Shift 加滚轮、力度条和数值框可编辑至 127。高于 100 的音符有额外亮条。力度 0 的音符保存在 JSON 里，回放及 MIDI 导出时忽略。
- V1.3 起，每轨的 `fontId` 和 `fontName` 标明音色库，`patch` 表示该库内的 Bank:Program。内置库标识为 `builtin`。外部文件在支持 Web Crypto 的环境按 SHA-256 匹配，文件内容相同即使重命名也可恢复。在缺少该接口的非安全来源中，需手动匹配。JSON 不嵌入采样。自选音色库默认只在当前页面保留，从 V1.10 起可选择存到本机。
- 旧工程未指定每轨音色库时，内置 GM 音色优先。可在音色库管理中按编号批量匹配。已绑定的库失联时仅使用内置同编号预设临时代替，未找到对应预设或分区时保留音符并静音。恢复原库后重新播放。
- 混音参数为 `level`、`pan`、`transpose`、`detune`、`echoSend`、`roomSend` 与 `chorusSend`。各参数独立于 MIDI 自动化。移调在查找分区之前生效，超出覆盖范围不会假造采样。混音推子、调音与各轨额外效果仅作用于本机合成，不改写 MIDI。

## MIDI 文件

延续[旧版导出器](https://github.com/herbit2004/KEYS-MIDI/blob/52fbdb881eb20a3fc0fca92042761addb70bd43b/js/MidiExporter.js)的 480 PPQN 和鼓通道约定。

- 读写标准 MIDI 格式 0 和 1，保留 PPQ 时间精度、通道、音高、按键和抬键力度、Bank Select、Program Change、CC、14 位弯音、通道触后与复音触后。按音色拆开的音轨保留通道并共享控制消息。自动分配最多 15 个旋律通道，鼓组使用第 10 通道。格式 0 合并事件，格式 1 包含独立的速度轨。
- 拍位按四分音符计。工程头部的速度与拍号表示初始值，后续变化写入 `tempos` 和 `meters`。标记与提示点存入 `markers`。控制器写入各轨的 `events`。音符的 `endTime` 包括踏板尾音，减去可选 `tail` 才是松键位置。导出 MIDI 使用独立的松键时间。自由拍按 4/4 导出。
- 本机合成器响应常用控制器，包括 CC1、7、10、11、64、66、67、71、74、91、93 和 RPN 0 弯音范围、RPN 1 微调、RPN 2 粗调。自定义调制器也可使用其他 CC。控制器可以编辑、写入 MIDI 和发送给外设。不同设备对同一个控制器的听感可能不同。
- 支持常用文本和调号元事件。导出会重建音轨及事件顺序。格式 2、SMPTE 时间、SysEx 与设备私有扩展不在支持范围内。MIDI 不嵌入 SF2 采样或界面设置，完整恢复请用 JSON。
- 参阅 MIDI Association 的[文件格式说明](https://midi.org/standard-midi-files)和[控制器与 RPN 编号](https://midi.org/midi-1-0-control-change-messages)。

## SoundFont 引擎

- 支持未压缩的 RIFF sfbk 2.x、16 位 smpl 和可选的 24 位 sm24。解析预设、乐器、分区、键位和力度交集、分层、采样点偏移、根音、调音、声像、循环、力度、音量及调制包络、滤波、部分 LFO 与互斥组。自带库为 2.01、16 位、520 个采样，Bank 0 含 128 个预设，Bank 128 含 8 个鼓组。
- 音色库二进制一次读入，按触键解析相应区域的 PCM 缓冲。每个库设置约 64 MiB 解码缓存目标，单个过大的采样可超过目标。浏览器最多同时保留 144 个发声层，复杂的多层音色占用多层。
- 解析 `imod`、`pmod`。乐器局部分区替换全局同标识调制，乐器级映射可以覆盖默认项，预设级调制再叠加。来源包括键位、力度、CC、弯音及范围、通道与复音触后。支持线性、凹凸、开关、方向和极性、第二来源、绝对值与部分联动。内置库可读出 455 条乐器调制记录。
- 音高、声像、衰减、部分 LFO 深度、滤波及效果发送可在持音时跟随控制消息。采样偏移、包络时长与 LFO 初始速度等在触键时计算。立体声使用音色库内各自指定左右声像的分区。音色中的 ROM 采样、厂商私有扩展及全部调制目的地尚未覆盖。Web Audio 的包络、滤波、颤音、混响和限幅与其他合成器可能有差异。
- 依据 [FluidSynth 的 SF3 说明](https://www.fluidsynth.org/wiki/SoundFont3Format/) 读取 RIFF SoundFont 3。兼容起始 PCM 区和后续独立压缩采样。压缩采样按字节起止位置截取，循环点相对解码后单个采样。使用浏览器本机解码器，已测单声道 Ogg Vorbis。解码失败或不是单声道时停止导入，保留之前的音色库。压缩采样合计解码后超过 512 MiB 会中止。卸载该库才能释放整套解码数据，释放缓存只清理按需生成的 AudioBuffer。
- 和弦识别按实际输入和各轨的半音移调计算。按键灯与卷帘保留原始音高。弯音、微调、颤音、调制器和效果器造成的音响变化不参与和弦识别。

## WAV 与分轨 ZIP

- 使用本机 OfflineAudioContext 和同一套音色库与合成器。音轨音量、声像、调音、控制事件、变速、主音量及压限会影响结果。不录入外部设备回送、实时试听或节拍器。关闭「保留效果发送」会绕过延迟、合唱和混响。
- 整曲从第 0 拍开始。A–B 对范围内有音符响起的轨道先从工程起点渲染，再裁到 A，跨过 A 的长音会保留先前的演奏状态。到 B 时抬键，再按选择的秒数保留尾音。选区从最早选中音符起算。分轨模式按原轨号加轨名命名，保留各轨相对起点。各轨独立经过压限，分别做峰值归一化也会改变平衡，分轨相加可能与总混音不同。
- 16/24 位有符号 PCM，或带 fact 块的 32 位浮点。单声道取左右均值。ZIP 采用无压缩存储、UTF-8 文件名和 CRC32。渲染、编码与输出的估算合计超过 512 MiB 时提前提示。估算不含全部浏览器及音色内存，低内存设备可能更早到达上限。A–B 的估算包括预渲染，可用仅选中音符缩短计算时间。
- 只在按键时循环的采样，离线松键后从计算出的采样位置接续播放。连续弯音、颤音或滑动调制下的释放位置为近似值。

## 段落与音符处理

- JSON 的 `sections` 和轨道的 `clips` 各存一组 `{name,start,end}`，起点包含在区间内，终点不包含。以音符起点为准，延伸过终点的长音仍按完整长度复制。既有音符不会因叠加被清除。勾选控制曲线时也带入终点处的踏板释放。共用通道的其他轨可能同时收到控制事件。
- 复制、移动直接修改音符和可选的通道事件。原有变速、变拍与其他标记均留在时间轴。标记名称与范围只写入工程 JSON，生成的音符及控制事件照常写入 MIDI。
- 鼓组步进按当前拍号的每拍细分。非网格上的原始鼓点显示在最近的格子中。保留未编辑鼓点的实际时间，步进试听跟随格子。多音重叠的格子会同时调整或擦除，悬停显示数量。
- 批量时间处理使用实际抬键位置，应用后依照原有控制曲线重新计算延音。试听使用本地合成器，不发外部 MIDI 消息。

## 片段、录音和演奏分区

- 片段视图读取已有的 `tracks[].clips`。未命名的小节按当前拍号就地分组，只有编辑后才会产生标记。拆分保留长音，裁剪可截断长音。移走持续踏板的一端时，保留的一侧与移出的一侧会按需要补入抬踏板事件。一起选中的连续片段保留跨小节的踏板。
- `tracks[].takes` 是录音区间数组。每组包含 `start`、`end`、`choice` 与 `versions`。备选版本包含名称、音符和通道事件，位置为录音时的绝对拍位。当前套用的数据同时存在于轨道的普通音符和事件列表，回放只读后者。移动片段不会迁移原始录音历史。
- `layers` 启用分区。每轨可选 `zone`，其中 `low/high` 和 `min/max` 分别为输入音高、力度的闭区间。各轨的 `tone` 保存 `attack`、`release`（毫秒）、`brightness`（半音）和 `resonance`（dB）。这些在录制和回放时分别作用于输入分配和本机合成。
- 直接拖画或输入渐变都会写入普通 MIDI 事件，每拍最多取 16 个间隔，每次渐变至多 128 个间隔。保留首尾，省去中间相同的值。导出时按文件的 PPQ 取整。弯音提示依据 RPN 0 的范围换算，默认上下两个半音。音色库自带的调制器也可能影响实际听感。
- 本地工程 ID、版本索引及保存的原始音色文件存放在浏览器的 IndexedDB，JSON 只记录音色引用和工程内容。自选音色文件需要明确选择保存。不同来源、隐私窗口和独立 HTML 的可用空间与持久性可能不同。
