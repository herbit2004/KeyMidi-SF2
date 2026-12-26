# 便携工程、版本比较与快捷键

## 带走一个工程

在「保存」或工程名菜单中选择「便携工程包」。列表会显示可编辑的 project.json 和用到的外部 SF2 / SF3 原件。内置库随应用提供。文件名相同的两套音色按内容区分，同一个文件只装入一次。

- 参考音频默认保留链接与偏移。勾选「打包参考音频原件」才会包含音频文件。
- 在缺失项旁的文件夹按钮可补齐原件。没有原件也可导出缺件包，之后按工程引用重连。
- 请自行保管原件，分享前核对自选音色和参考音频的许可。打包和读取均在本机处理。
- 在「导入」选择工程 ZIP 或将它拖入窗口。先查看缺失项，再打开独立副本。关闭预览不切换工程。
- 持久缓存默认关闭。打开时勾选保存，日后打开对应 JSON 或历史版本可以按内容恢复原件。在「本地工程库 → 音色库」可移除本机副本。清理浏览器数据也会删除本地副本。

标准 ZIP 内有 project.json、manifest.json、soundfonts/ 和可选的 audio/。manifest.json 的 format 为 KeyMidi-SF2，version 为 1。resources 中每项记录 kind、id、name、path 和 size，只有链接时 path 为 null 且 size 为 0。工程文件可单独解压编辑，重新压缩时保持原目录结构。支持存储模式和浏览器原生 DEFLATE 解压，不接受加密、分卷、ZIP64 或未登记资源。最多 128 项，展开后总计不超过 768 MiB，工程 JSON 上限 64 MiB，单个音色 512 MiB，参考音频 96 MiB。内容校验可发现不匹配的原件，无法证明来源可信。

## 比较版本

「本地工程库 → 版本历史 → 对比」默认从所选版本对照当前编辑。两个选择框均可指定任意历史版本，中间箭头可交换方向。展开有变化的轨道查看部分音符和控制事件。拍位按工程中的四分音符计。此操作不打开版本、不保存、不恢复。

旧工程没有固定音符标识，数量为按内容匹配得出的变化。先扣除完全相同的音符，再按同起音同音高、同起止拍或相同音高且移动不超过一拍配对。长距离移动可能计为删除和新增。每轨最多展示六个音符和六个控制器示例，总数仍按全部变化计算。

## 快捷键

从工程名菜单、键盘映射菜单或使用说明进入「自定义快捷键」。点按一条命令右侧的键位后直接按键，也可用下拉框指定组合。Esc 退出捕获。占用提示会列出冲突命令，清除原绑定后可重新分配。演奏键、延音和方向键保留。点「保存」生效，点「恢复默认」后也需要保存。

命令搜索可以使用 Shortcuts.list() 获取本地化名称、分组、当前快捷键和可用性。关闭命令面板后调用 Shortcuts.run(id)。通过 Shortcuts.register({id,label,group,key,run,enabled}) 注册其他命令。key 使用 KeyboardEvent.code，Mod 同时代表 Ctrl 和 Command，例如 Mod+Shift+KeyM。省略 key 可只注册命令。

---

# Portable projects, version comparison and shortcuts

Choose **Save → Portable project**. A standard ZIP contains editable project.json, manifest.json, and the original custom SoundFonts used by the project. Built-in sounds come with KeyMidi. Reference audio stays linked unless you explicitly include the file. Keep your originals and check licenses before sharing.

Import the ZIP or drop it into KeyMidi to review files before opening a copy. Missing originals can be located in the preview or reconnected later. Optional browser caching lets matching projects restore their files by content. Remove a copy from the SoundFonts tab in the local library. Clearing browser data also removes these copies.

In the local library, open version history and choose **Compare**. Select two saved revisions or compare with current edits. The arrow swaps sides. Expand a track to see examples. Historic notes have no lasting IDs. Comparisons match exact content first and use timing and pitch to pair nearby edits. Long moves may be counted as an addition and a removal. Comparing does not edit the project.

Choose **Customize shortcuts** from the project or keyboard mapping menu. Select a key, press a combination or use the two selectors. Escape cancels capture. Clear conflicting bindings before reassigning them. Playing keys, sustain and arrows remain available. Save to apply the edits or the restored defaults.
