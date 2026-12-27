# MIDI 逐事件核对 · SMF event audit

从仓库根目录运行。已有两个文件时只需要 Python 3 标准库。自动转存另需本机 Node，使用可信的本地编辑器代码。工具只读原件，不联网，不播放，不写音乐文件，报告只输出文件名、计数、时间位置和诊断。MIDI 内容通过内存管道交给本机程序。

## 使用

~~~sh
# 直接比较原件和实际导出的两个文件
python3 -B tools/midi-audit.py original.mid --compare export0.mid --compare export1.mid --details

# 测试一个可信的本地版本，包含项目 JSON 保存再重开的路径
python3 -B tools/midi-audit.py --editor . --via both --format both /path/to/local-midi

# 优先检查音符与抬键配对，查看其他范围的统计
python3 -B tools/midi-audit.py --editor . --via both --format 1 --require notes /path/to/local-midi

# 另做 SMF 0 输入测试，独立合并原始事件，末尾保留最长 EOT
python3 -B tools/midi-audit.py --editor . --as-zero --via both --require report --json /path/to/local-midi

# 运行可复现的内存小样本测试
python3 -B tests/test_midi_audit.py
~~~

输入可以是单文件、若干文件或目录。目录只读取第一层的 .mid 和 .midi。自动转存调用 Midi.read、Midi.exchange、Midi.write，并保留全部轨道和原始事件模式。--via both 还会走一次 Project.json 和 Project.parse。报告中的 same_bytes_as_direct 比较两条路径各自导出的字节，和能否还原原始文件属于两个问题。--as-zero 只用于构造补充输入，先把原始各轨依次按拍位合并，移除分轨信息，再以此作为新基准。

## 阅读结果

每个比较的 events 统计原始事件缺少或新增的次数。位移或数值改变各贡献一次缺少和一次新增。normalized 把力度为零的 Note On 和释放力度为零的 Note Off 合并核对，保留事件的精确时间、通道和所有负载。运行状态、变长字段编码等字节差异另由 bytes 判断。

- checks 中的 attacks 和 releases 分别核对音高、通道、时间与按下和释放力度。pairs 优先在原轨中按先进先出配对，再从同通道同键的其他轨中取最早的按下。fifo_pairs 完全忽略轨号。合并 SMF 0 时两者可能不同。unmatched_off 是无对应按下的抬键，unterminated 是未结束的按键，zero_length 是同刻按下和抬起的音。配对按轨内 FF 21 端口号或 FF 09 设备名区分同号通道。CC120 与 CC123–127 会结束按键，CC121 和 CC122 不会。控制器抬键不计入独立的 releases 消息数。
- patch_at_attack 核对按下时最近一次程序消息生效的 Bank 和 Program，初始按 0 和 0 计算。单独的 CC0 与 CC32 只用于预选。control_at_attack 核对该时刻已有的连续控制器、弯音、通道压力及对应键的复音压力。pedal_at_release 核对放键时的 CC64 与 CC66。完整控制器事件仍逐条比较。
- tempo_map、meter_map、key_map 保留真正生效的变化。初始假设每四分音符 500,000 微秒、4/4、C 大调。重复或显式写入的默认事件仍计入原始差异。song_end 取最晚的轨尾，包括静默。PPQ 文件按精确分数拍位核对，SMPTE 文件按精确分数秒核对，29.97 使用 30000/1001。同一比较不混用两种时间基准，格式 2 的独立序列需另行测试。
- reordered 统计同刻共同事件中顺序发生变化的组数。raw 为原始顺序，all 为归一化的全部事件，channels 为全部通道消息的总顺序，per_channel 和 per_key 分别在每个通道或键上核对，controls 只核对通道内的控制消息。同刻跨轨采用文件轨号顺序。重复的相同事件按出现次序匹配，单纯插入与删除另计。
- `channel_destinations` 比较指定了非默认端口的完整通道消息，默认端口的消息由通道事件比较覆盖。`per_device` 还检查相同设备、通道、时刻内的次序。即使没有音符也会检查只有控制器的轨道。换轨后控制器和端口声明的数量可能不变，接收控制器的设备却有变化。此时 `channel` 仍可能相同，`performance` 会标记复核。
- `data_destinations` 核对歌词、私有数据、SysEx 等消息在各自文件轨上实际生效的 FF 09、FF 21 与 FF 20。通道消息只清除所在轨的 FF 20。设备名使用原始字节区分，结果不输出名称和内容。
- `packet_order` 核对同一时刻、同一端口中 F0 / F7 的内容和次序，以及哪些通道消息排在每个包后面。设备复位在按键之前或之后，会影响实际声音。这项检查只分析文件，不发送设备消息。
- `sequence_names` 单独核对首轨第一个名称。`part_labels` 核对声部名的时刻、设备、通道、文字原始字节和出现次数。优先采用原有前缀。对缺少前缀的非首轨 FF 03，仅在有声端口和通道唯一时推断归属。控制轨只用唯一的实际接收通道。格式 0 重新分轨时只新增名称会标作 `additional-part-labels`。
- `part-labels-and-routes-match` 说明合轨前后核对的名称、消息目标和通道事件相符。仍保留 `device-or-routing-data` 提醒，严格的 `performance` 保持待复核。若同时有 `track-identity-lost`，还要处理抬键配对。
- 未识别的 Meta、歌词、标记、轨名、乐器名和 SysEx 都按原始字节核对。report 不包含歌词、音符、设备数据的具体内容。--details 显示类型数量、首处差异位置与导入导出提示。--json 输出结构化汇总。

## 退出条件

--require 默认使用 events。0 表示所选条件通过，1 表示此范围存在差异，2 表示输入无效、导出失败或工具错误。汇总里的 deltas_by_scope 独立列出每个范围的差异份数。

| 范围 | 检查内容 |
| --- | --- |
| bytes | 文件全部字节 |
| tracks | 格式、分辨率、附加块、音轨归属、轨内顺序和逐事件内容 |
| events | 精确时间、原始事件负载、次数、同刻顺序和实际消息目标，允许改变轨道布局 |
| channel | 归一化后的通道消息和通道内同刻顺序 |
| notes | 有效按下、音符配对、按下与释放力度、未结束音 |
| performance | 音符、时间与节拍、攻击与抬键控制状态，以及需要复查的设备消息、孤立按键、控制变化和重触发顺序 |
| report | 输出所有差异，仅在输入或运行出错时失败 |

performance 是用于排查的近似模型。通道默认状态、不同音源如何处理同键重叠、设备私有事件和踏板检测均可能影响实际声音。单独添加的首拍 Bank 或 Program 会显示在 initialization 和 review 中。单纯转换释放消息编码、跨通道重排、轨名变化也可能影响其他软件。核对结果无法证明真实设备的听感或字节级无损。

## English

Run from the repository root. Use --compare for local files or --editor with a trusted local editor tree to exercise the original-event export path in memory. The Python parser is independent of the editor. No playback, network, or intermediate music files are needed. --via both also reopens a JSON project and checks the resulting bytes against direct export. --as-zero creates a supplemental type 0 input in memory.

The default events check requires exact rational positions, message payloads, multiplicities and tie order. Track layout, bytes, normalized channel streams, note pairing and modeled performance have separate checks. Equal-time events from distinct tracks follow file order. Pairs prefer the same track, while fifo_pairs ignores track identity. Collapsing tracks can change overlapping notes even when the channel messages match. The report identifies possible playback risks without predicting a device's sound. Exit codes are 0 for the requested scope, 1 for differences and 2 for an error. Use --json for counts and first positions without MIDI payloads.

## 修改后的文件

用 `python3 -B tools/midi-edit-audit.py /path/to/music` 运行修改测试。加 `--as-zero` 会在内存里先独立合轨。脚本从原件中选中一条按键和各类指定控制消息的首个采样，改变力度或曲线值一个单位。Python 解码器构造预期结果，逐条比较轨号、位置、消息类型、值和同刻顺序。撤销须恢复原始字节，重做和项目存取须恢复修改后的字节。有空闲通道时还会用合并后的实际抬键核对配对、音色、表情和踏板。报告不包含可重放的演奏数据。

导出设置沿用原件的 0 或 1 格式，格式 2 可以导出所有独立序列。**导出原始文件** 保留导入时的字节，忽略后续修改。普通导出以当前工程的有效事件为准。在同格式完整导出时，编辑器逐条对照每个原轨，只有事件与结束时间一致才沿用原轨的原始编码。其他轨道会重新写入。按通道、乐器拆开的声部仍在原先的文件轨，旁路、静音音符、音轨和时段选区会影响导出的内容。文件内的 MIDI 通道是 0–15，界面用 1–16。Program 数字可以切换编号起点，不改事件。

合轨前会分别在每个端口、通道和键号上核对抬键顺序。先按下的长音和后来按下的短音同时占用一个键时，合轨后接收方可能先结束长音。此时可保留格式 1，或选择分配空闲通道。已经合轨的文件重新编辑后，同一轨内也可能出现这种情况，快捷导出和按轨 ZIP 同样会检查。分配只改变导出副本，复制音色、弯音和控制器，避开第 10 通道、鼓组、已占用通道和有明确归属的通道前缀。遇到跨轨抬键、孤立抬键、设备包、逐音表情等不能安全改派的情况，请另存工程。坚持保留原通道时，需要明确接受时长、抬键力度或踏板衔接的变化。切换选择或导出设置后需重新确认。接收设备的配对规则、通道用途和音源仍可能影响听感。

[标准 MIDI 文件规范](https://amei.or.jp/midistandardcommittee/MIDI1.0.pdf#page=142)规定，格式 0 或格式 1 首轨的 FF03 表示序列名。合轨时保留原曲名，用 FF20 指明通道，FF04 记录可对应的声部描述。未改名的旧编码文字沿用原字节。若同一通道对应多个不同名称，会保留文字并提示分轨，无法由单一通道名区分各轨。FF20 会在下一个通道消息或前缀处结束。独立歌词、私有资料和 SysEx 不得借用这个前缀。[FF09 设备名](https://midi.org/smf-device-name-and-program-name-meta-events)用于文件路由，明确合并端口时，轨名不会重新引入已移除的设备。

运行 `python3 -B tools/midi-convert-audit.py /path/to/music` 可独立核对可安全合轨的单端口 SMF 0/1。脚本按原格式回存，再合轨、保存工程、转回分轨并再次合轨。Python 解码器逐项比较标题与通道名称的原始字节、音符配对、起音时的音色和控制状态、抬键时的踏板状态。编辑器另核对名称可唯一对应的有声声部。结果仅显示计数。遇到无法安全分配通道或需要人工选择端口的文件，脚本报告未验证。

普通 MIDI 原件在 16 MiB 以内时随本机工程保存，工程 JSON 和便携包也含原件。不要把包含私有数据的工程交给他人。同步快照会排除原件。原始 SysEx 与未配对抬键不发送到乐器。回放可参考[白名单内的鼓道和主音量声明](midi-file-playback.md)。厂商专用数据可保留，软件不执行私有指令。跨格式、裁剪、写入混音和重新分配通道不保证字节相同。与其他软件交流时请确认对方是否使用相同的音源、鼓组与弯音范围。

Run `python3 -B tools/midi-edit-audit.py /path/to/music` for independent comparison after edits, undo, redo, save and reload. Type 0 may pair overlapping keys differently. The export dialog offers type 1 or, where possible, duplicates shared controls on a spare channel. Original downloads ignore edits. An embedded source up to 16 MiB remains in local project JSON and portable archives and is excluded from sync sessions. Keep private data out of shared projects.

Quick export and per-track ZIP check repeated notes on each port and channel. Choose spare channels, keep the original tracks when possible, or explicitly accept changed releases. A type 0 file carries the sequence title in FF03 and can describe individual channels using FF20 and FF04. If several names share a channel, keep type 1 to distinguish the original tracks. Run `python3 -B tools/midi-convert-audit.py /path/to/music` for an independent, in-memory check of safely convertible single-port files. Only aggregate counts are printed.

## 多端口与分轨

一个管弦乐文件可能在 P1 和 P2 上都有第 1 通道。前者的弯音、踏板和换乐器指令不会作用到后者。端口号在界面从 P1 起算，在文件中从 0 起算。导入器识别 [FF 21 数字端口](https://spessasus.github.io/spessasynth_core/extra/about-multi-port/) 和 [FF 09 设备名](https://educypedia.karadimov.info/library/The_MIDI_Specification.pdf#page=176)。遇到轨内切换，后续事件归属新端口。文件内的设备名不会自动连接本机设备。

格式 1 的完整导出默认沿用源文件轨。也可以改选编辑器轨，把按通道或 Program Change 拆分的各声部分开写入。多轨共用通道时，接收软件可能按轨号处理同一时刻的事件。若需要保留原始顺序，请使用源文件轨。端口和通道在轨道设置或 MIDI 设备中调整。向单个外接设备发送时需指定一个文件端口，切换工程会清除旧选择。

将多端口工程导出为格式 0 时，只有通道足够且没有鼓组冲突、逐音表情或不可安全重映射的附加消息，才可选择合并并改派空闲通道。重新分配只影响导出的副本。原本就在格式 0 内切换端口的文件，可以按原结构回存。部分应用不识别端口指令，交换前需确认接收端的多端口能力。

SMF type 1 defaults to the original file tracks. Choose editor tracks for separate parts. Shared channel messages at equal ticks may be ordered differently by receivers. Numeric ports and named devices isolate program and controller state. File names never open hardware. Select one source port for a physical output. Where possible a type 0 conversion can reassign spare channels in the exported copy. Keep type 1 if the destination supports multiple ports.

### 重叠同音与外部软件

同一通道的 C4 还没松开，又按下第二个 C4。如果第一次在第 0 刻度按下，第二次在第 12 刻度按下，松键分别在第 24 和 36 刻度，按先后配对时两个音各长 24 刻度。先释放后按的音时，时长就变成了 36 和 12，松键力度也可能交换。[MIDI 1.0 规范，第 97 页](https://amei.or.jp/midistandardcommittee/MIDI1.0.pdf#page=97)允许接收端自行处理同通道同键的多次按下。

**在「保存 → MIDI 导出设置」选格式 1**。遇到同轨、同端口、同通道的叠音时，可勾选「拆开重叠同音」。普通导出默认保持原布局。这里按实际松键检查，延音踏板的余音不算键仍按着。

- 导出的附加文件轨单独保留每对按键和松键。相同通道和端口仍共享乐器、弯音和控制器。鼓组继续使用自己的鼓通道。附轨不重复发送初始化。为保持同刻的先后关系，有时还要把相邻音符移到附轨。
- 选项只影响当前导出的格式 1 或分轨 ZIP。改变选择范围需重新勾选。文件轨不再逐个对应原轨，重开后可能看到更多声部。外部软件若合并同通道、隔离轨道控制器，或者把事件发送到同一台硬件，结果仍取决于它的处理方式。
- 跨轨抬键、未配对的松键、管理通道和成员通道关联的 MPE，或无法同时保留的控制次序，可能限制这项处理。导出会提示，避免打乱配对或歌词的通道归属。单轨格式 0 可按前文处理合轨冲突。
- 验证云端工程库时，用 `python3 -B tools/midi-apple-audit.py --library` 对每首工程直接导出格式 1，再加 `--as-zero` 测试编辑器实际生成的格式 0。两轮都会对原件和指定事件的编辑副本进行原生读取，并独立复查消息顺序、撤销、重做和工程保存重开。内置曲目的 MIDI 留在内存，不会改写曲库。
- 在已配置 Apple 开发工具的 macOS 上运行 `python3 -B tools/midi-apple-audit.py /path/to/music`，或加 `--as-zero` 模拟单轨输入。脚本用本机 AudioToolbox 读取原件、实际编辑结果和拆轨副本。独立 SMF 读取器再按端口检查时值、起音音色、控制与踏板。只支持 PPQ 时间，输出统计值，音乐不落盘。不能用这个结果代替其他宿主、具体设备或主观听感实测。

**Overlapping notes in other apps.** If a reader assigns the first release to the newest press, select **Save → MIDI Export Settings → Type 1 → Separate overlapping keys**. Additional tracks retain the same channel and port. Do not merge them back if the receiving app depends on track boundaries. Sustain alone does not count as an overlap.

### 曲库与分轨导出

在仓库内运行 `node tools/library-audit.cjs`，或加 `--transpose` 把非鼓轨交替上移或下移一个半音后复查。脚本只在内存中处理当前曲库，每曲输出两行 JSON。对每种 SMF 格式分别读取轨道块、通道、音符、弯音与控制器值、同类事件顺序、速度与拍号。再通过本机回读检查原起落时刻、踏板、程序、实际命中的 TimGM 分区、音量曲线和微调。另核对按轨 ZIP 成员的 MIDI 内容与对应通道。采用 `--limit` 可检查旧的逐轨限幅。用 `--report` 可在发现预期之外的差异时继续输出记录。

该检查专用于现有的独立通道曲库，有显式端口、同通道不同轨、UMP 或逐音表达的外部文件另行测试。分贝数基于推子和采样层起音增益，已扣除有意施加的整体降低量。音分误差是通道粗调、微调及本机偏移的合计差值。两项数值都不能代替换音源后的试听。
