# MIDI 孤立抬键 · Unmatched Note Offs

有些标准 MIDI 文件会在同一时刻对同一通道、同一音高发送两次抬键。第一条会结束按键，第二条找不到对应的按下。导入时，编辑器将多出的抬键保存在工程中。它们不会生成音符，也不会发往采样器或实时 MIDI 端口。

若要尽量保留原始事件，请导出**所有音轨**并选择**保留原始事件**。导出 MIDI 0 或 1 时仍会检查最终通道和精确到文件刻度的按键区间。如果后加的音符还在按住、同刻新按键的先后顺序不明，或原通道已失去归属，导出预览会提示略过有风险的孤立抬键。工程中的原始数据仍然保留，撤销改编后可以重新导出。选择局部范围、仅可听音轨、分轨 ZIP、写入混音或重排 MPE 通道时，也会略过这类文件附加事件。

全局插删小节时，事件跟随拍位移动，删除区间内的事件会被移除。格式 2 中未修改的独立序列保留原始字节，只有改编过的序列需要重写和重新检查。原始文件导出始终保持导入时的内容。

## File behavior

Duplicate and unmatched Note Offs are retained in the project for file exchange only. Use **All tracks** and **Original events** for a full MIDI 0 or 1 round trip. Export skips releases that could cut a newly held note short or lack a reliable owner. A same-tick attack requires a known later order in the same original track. The preview warns about omissions and the source remains editable.

These releases stay out of device playback, track archives, partial or mixed exports and remapped MPE output. Global bar edits move or remove events with their positions. Unedited format 2 sequences retain their original bytes.

## 数据与测试

- 可选字段 p.smf.orphanOffs 仅记录 beat、source、channel、key、release 和同刻 order。zeroOn 表示原始零力度 Note On，detached 表示原始文件中该通道没有对应的音符或控制轨。字段有范围校验，最多 65,536 条。不会接受任意状态字节。
- 导出按实际通道和键位归组，对全部可导出音符比较量化后的起止刻度。抬键时刻使用实际按键长度，踏板延长的尾音单独处理。SMPTE 文件沿用原始帧率与速度映射。无对应乐器轨的孤立事件在需要时写入指挥轨。
- 运行 node --test tests/orphan*.test.cjs 可检查重复释放、力度、零力度编码、同刻重按、跨轨同音、踏板、撤销、模拟输出、SMPTE、SysEx、格式 2 与工程校验。集成测试还覆盖 MPE、选区、分轨 ZIP 和全局插删小节。
- 如已有本地授权的 Mutopia 第七交响曲第一乐章样本，可额外运行下面的命令。测试从指定文件读取，所有转换仅在内存中完成，不下载或分发样本。

    KEYMIDI_ORPHAN_SAMPLE=local/interop/files/Beethoven-Symphony7-I-Mutopia.mid node --test tests/orphan*.test.cjs

该样本为 384 PPQ，包含 23,281 条按下和 23,299 条抬键。额外 18 条全部是同刻同键的重复抬键。直接转存以及 JSON 重开后分别导出格式 0 和 1，四次均匹配 47,948 项事件。独立检查按拍位、事件类型、通道、实际负载和出现次数比较，涵盖通道消息、SysEx、速度、拍号、调号、歌词和标记。比较不涵盖整份文件的字节编码、音轨拆分方式、所有同刻事件的顺序或外部设备的听感。
