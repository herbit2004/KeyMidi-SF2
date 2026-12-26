# 关联片段

在片段视图点选一个片段，按 Shift 可多选。点底部的链形按钮，或在片段操作菜单选「关联副本」。选择第一条目标轨、起拍与份数。色带预览会显示原片段和落点，可接在选区之后，或跳到空闲末尾。一次最多重复 64 份。目标已经有片段或事件时，整批操作会保留原状。

建立后，片段带有链形标记。点选一份，同组其他片段也会高亮。双击进入卷帘，或从事件列表修改音符与控制消息。任意一份都能编辑，一次撤销可还原整组。音符按起音归属，跨段长音保留完整按键长度。按下和抬起踏板应位于同一片段，收尾处的抬起归前一段。轨道音色、名称、分组及混音独立。

| 操作 | 结果 |
| --- | --- |
| 移动或重命名 | 保持关联 |
| 常规重复、Alt 拖动、复制粘贴、复制整轨 | 新副本独立 |
| 在片段内录制、裁剪、拆分或拼接 | 触及的片段独立，其他关联成员继续同步 |
| 同一步将多份改成不同内容 | 分别保留编辑，断开冲突的成员 |
| 解除关联 | 保留当前位置和内容，最后单独剩下的一份自动独立 |

JSON 保存每份实际音符和事件，并在各轨的 clips 中以可选 link 标识关联组。旧工程没有这个字段时保持独立。导入的标记重叠或内容不一致时保留各自数据。MIDI 和音频按已经展开的真实音轨输出，无需对方软件支持关联。

## 集成说明

- ClipLinks 的同步发生在 Session.commit 建立历史快照和刷新时间索引之前。把内容变更当成一次提交。处理中途和录制进行中不做跨片段写入。
- 在已经通过校验的时间编辑工作副本上，插入小节前调用 ClipLinks.beforeTimeEdit(p, at)，删除时传入 ClipLinks.beforeTimeEdit(p, start, end)。平移保留原标记的 link。只在插删位置穿过片段内部或跨边界的按键时主动拆开。最后使用 s.commit('', false, 'time')，以防边界补写的控制事件被镜像到同组其他位置。
- 追加独立工程前调用 `Project.folders.rekey(incoming, s.p)` 处理两个完整工程，再调用 `ClipLinks.rekey(incoming.tracks, s.p.tracks)` 处理两个音轨数组。两个函数只修改来稿。前者返回应追加的组数组，后者返回关联 ID 映射并清理单份关联。见[轨道组整合示例](track-folders.md#工程数据与整合)。
- 文件夹折叠时，片段编辑器可按可见音轨排列落点。传给 Clips.apply 的 allTracks 应包含全部音轨，以便计入折叠成员。

---

# Linked clips

Select clips in the arranger, using Shift to extend the selection. Choose the chain button in the footer or **Linked copies** in the clip menu. Set the first destination track, start beat and number of copies. The preview shows the source and proposed placement. **At end** finds a position after existing clips. Occupied destinations reject the entire edit.

Selecting a linked clip highlights its siblings. Double-click to edit notes, or use the event list to change controls. Edits on either side update the group in one undo step. A note belongs to its onset window and keeps its full key length. Pair pedal presses and releases inside the window. A release at the right edge closes the preceding clip. Track names, presets, grouping and mixer settings remain independent.

Moving or renaming keeps the link. Ordinary duplication, Alt-drag and copy/paste make independent copies. Trimming, splitting, joining or recording into a clip detaches the affected member. Divergent simultaneous edits keep each local result. **Unlink** also keeps the current content. A final member left alone becomes independent.

Project JSON keeps the relationship alongside each clip's actual notes and events. MIDI and audio use the ordinary expanded track data.
