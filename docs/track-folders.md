# 轨道组

打开左栏任意音轨的「…」菜单，选「新建轨道组」。输入组名，勾选成员，调整组音量后应用。非相邻轨也能归为一组，分组本身保留工程里的原始轨序。轨道组在第一条成员轨的位置出现。每条轨最多属于一个组。

- 用「移到轨道组」或「移出轨道组」调整归属。拖到组标题会把该轨放在组内第一位，拖到成员轨可调整顺序并加入目标组。拖到未分组的轨道会移出原组。
- 点组名或片段区的彩色概览可折叠和展开。左栏、片段区、分轨卷帘和混音台随之收起。叠加卷帘仍显示所有已打开眼睛的轨道。折叠状态只保存在本机，可撤销的工程历史和 JSON 均不包含它。
- 组标题的眼睛统一控制成员轨的显隐和回放。部分显示时，第一次点按会显示整组。组静音保留每条轨自己的静音开关。组独奏会先筛选可听组，再从中应用单轨独奏。
- 在混音台调整组推子，或在组设置中输入组名和调节音量。各轨音量乘以组音量得到实际增益，双击组推子回到 100%。音频混音和分轨导出使用相同的实际增益。MIDI 默认保留原始事件，「仅可听音轨」使用组静音与独奏，写入混音时才将合成增益折算到 CC7。
- 组标题的「…」菜单可以编辑组员、添加当前轨或解散组。解散会保留所有音轨、音符和事件。此类修改可以撤销。录制过程中组设置和折叠开关暂时锁定。

## 工程数据与整合

可选的 `p.folders` 数组保存 `{id,name,level,mute,solo}`。成员通过 `t.folder` 指向组 ID。组音量范围为 0 到 2。未分组的轨道省略此字段。空组可保留，最后一组解散后工程不再包含 `folders`。重载时检查标识唯一、成员可解析、组名有效和音量范围。

追加另一个已验证工程时，两个重映射函数接收的对象层级不同。下例假设 `incoming` 是调用者独立持有的工作副本，`s.p` 是当前工程。先完成冲突检查，再执行一次追加和提交。

```js
const importedFolders = Project.folders.rekey(incoming, s.p);
ClipLinks.rekey(incoming.tracks, s.p.tracks);
if (importedFolders.length) (s.p.folders ??= []).push(...importedFolders);
s.p.tracks.push(...incoming.tracks);
s.commit();
```

- `Project.folders.rekey(incoming, existing)` 接收两个工程对象，原地改写来稿中与目标冲突的组 ID 及其轨道引用，返回来稿的组数组。只追加部分轨道时先筛选 `incoming.tracks`，并保留对应的 `incoming.folders`。
- `ClipLinks.rekey(incoming.tracks, existing.tracks)` 接收两个音轨数组，为来稿内每个关联片段组分配新 ID，清理被筛选后只剩一份的关联，返回旧 ID 到新 ID 的 `Map`。两个函数均不追加数据，只修改来稿。
- `s.trackView.rows` 包含组标题和未折叠的轨道。`lines.get(t)` 给出左栏行号，折叠成员指向组标题。`position.get(t)` 给出可用片段轨的序号，折叠成员没有序号。`trackIndex.get(t)` 才是实际工程下标。
- `Project.folders.mix(p)` 提供 `level(t)` 和 `audible(t)`。更改组归属、静音、可见状态或独奏后重新计算。`s.refreshTracks()` 可在按通道录制增加音轨时单独更新行和混音状态，保留进行中的录音和历史。

---

# Track folders

Open a track’s **…** menu and choose **New track folder**. Choose a name and member tracks, then apply. Members can come from different parts of the track list. Grouping preserves the project’s original track order. Each track can belong to one folder.

Click the folder’s name or colored summary in the arranger to fold it. The track list, parts, clips and mixer follow that preference. The overlay still shows every visible track. Fold preferences stay on this device. Click the eye to show or hide all members and change playback. A partially visible folder becomes fully visible on the first click.

Folder mute preserves individual mute settings. Soloed folders narrow the eligible tracks before individual solos apply. A folder fader multiplies each track’s own gain. Double-click to reset it to 100%. Mix and stem bounces follow these controls. Standard MIDI export retains original events. Choose audible tracks or include mixer settings to apply filtering or project gain to CC7.

Use **Move to folder** or **Remove from folder** to change membership. Dropping a track on a folder puts it first. Dropping it on a track adopts that track’s membership and position. **Dissolve folder** keeps all tracks, notes and controls. You can undo these edits. Recording locks folder controls until the take ends.
