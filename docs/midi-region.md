# 合并与分段导出 MIDI · MIDI merge and region export

## 把其他 MIDI 加到当前工程

在工程菜单选择「合并 MIDI…」，或按住 Shift 拖入一个 `.mid` / `.midi` 文件。常规打开和直接拖入沿用原来的载入方式。

- 勾选源轨。一个 MIDI 轨道有多个通道时，按通道显示。连续换音色拆出的声部一起导入。只选演奏轨时，仍保留该通道在其他轨上的控制事件。
- 选择工程起点、当前播放头、指定小节或工程末尾。小节从 1 开始，按当前工程已有变拍定位。预览条的上排是原工程，下排是新增部分。
- 按拍位保留音符相对拍数。按秒数会同时参考两个工程的速度变化，换算音符、松键和控制器位置。默认保留当前工程速度。采用源速度后，插入段所有轨道一起变速。若之后还有原有内容，恢复原来的速度。现有拍号和调号不变。
- 自动改派冲突通道。已有鼓组或旋律通道已满时，新轨可在本机独立演奏。多套独立鼓组应单轨或使用分轨 ZIP 导出，避免共享第 10 通道造成串音。
- 点「合并音轨」后新增音轨，不覆盖原轨。一次撤销还原此前的工程和速度图。

## 导出

在工程或保存菜单打开「MIDI 导出设置…」。也可以从音符、循环、音轨右键或片段菜单直接选择相应导出范围。

- 音符、轨道事件与 UMP 控制合计达到 24,576 条时，预检和生成使用本地后台线程。检查中可以改范围、格式和混音，新选择会让旧结果失效。生成时可取消。浏览器无法建立后台线程时会分步回退，单步可能短暂停顿。
- 支持所有音轨、仅可听音轨、当前轨、自选轨、选中音符、循环 A–B、选中片段和指定起止拍。拍位从 0 开始。选中音符只包含选中的音，多个不相邻片段保留空档。
- 区间从第 0 拍重新计时，范围含左端、不含右端。保留起点处速度、拍号、调性、Bank 和 Program、弯音范围、调音、踏板、表情、触后及其他控制器状态。右端关闭仍踩下的踏板。
- 截断长音在起点重新触发。只靠踏板维持的尾音用一个工程刻度的按键近似，无法从采样的中间位置恢复。分开选择的片段保留中间的空档，在下个片段前恢复空档内的弯音归零、触后和控制器复位。
- 同通道多个声部删掉一段后，不同文件轨上的换音色、踩踏板和抬键可能挤在同一刻。格式 1 默认为原轨顺序，必要时仅在导出副本上调动相关通道消息并提示。如果空出的控制轨会让 FF 20 通道前缀延续到独立文字，程序会先检查能否让这组相邻轨整体换序，保留音符、歌词及抬键与轨名的对应。接收软件对跨轨同刻事件的执行顺序会有差异。若无法同时维持同音配对和控制顺序，会提示冲突位置。请先保存工程，再把冲突声部分到独立通道。
- 按轨 ZIP 各含一份格式 1 文件，使用统一的起点和总时长。原始 MIDI 保留控制事件。可选把推子、声像、发送和移调写入。MIDI 不包含 SF2 采样或本机效果链。

## English

Use **Project → Merge MIDI…** or Shift-drop one MIDI file. Choose source tracks and insert at the start, playhead, a measure or the end. Measure numbers start at 1. Beat alignment preserves relative beats. Seconds alignment maps the original elapsed time through both tempo maps. Source tempo is opt-in and applies to all tracks in the inserted span. Existing music after it returns to its original tempo.

The editor reserves occupied channels and includes controllers owned by omitted parts of a shared channel. Conflicting drum kits and overflow tracks receive private local lanes. Export those independently in a ZIP. Merging appends new tracks and can be undone in one step.

**MIDI export settings** supports all or audible tracks, the current track, chosen tracks, selected notes, loop, selected clips and a custom beat range. Beat positions start at zero. Exports preserve intentional gaps between clips. Each ZIP member shares the same timeline origin and length. Large projects use a cancellable local worker for review and encoding where supported. Changing options replaces a pending review.

At a cut, the editor restores tempo, meter, key, active and pending banks, programs, pitch range, tuning, pedals, pressure and controller values. Held notes are retriggered. Pedal-only tails begin with a brief key press. Between separate selected clips, resets of bends, pressure and controllers are restored. When edits move messages onto the same tick on a shared channel, a type 1 export may move individual messages across file tracks. Check the export notice. A receiver's tie handling may differ. Unsafe combinations of message order and unison pairing produce a warning instead of a silent swap. Use project JSON to keep sampler and mixer settings.

## 全局小节

在编辑菜单或片段菜单打开「插入或删除小节」，可按当前小节或 A–B 包含的完整小节填入范围。输入数量时会显示变动秒数、音符数量和跨界长音。

- 插入沿用起始小节拍号，原小节首的速度和拍号用于新小节。默认让跨界音结束，并在空小节前收起踏板，接回时恢复。勾选「让跨过插入点的长音持续」可延长这些声音。
- 删除按原拍号图计数，包含起始小节，不包含结束边界。移除在区间内起音的音符，接续从之前延伸到后方的长音。保留后半段的速度、调性、音色、弯音与控制器状态。删除点之前的 RPN / NRPN 操作维持顺序。
- 工程所有音轨、段落、标记、片段、录音版本和 A–B 一同移动。提交时暂停并定位到编辑位置，整次操作可以一次撤销。
