# 命令搜索 · Command palette

在工程或编辑菜单中选择「命令搜索…」。默认按 ⌘ K 或 Ctrl K 打开。单独按 K 不会打开搜索。两套演奏键位均保持原样。

- 搜索支持中文、英文、拼音首字母、常见别称和当前快捷键。可尝试「混音台」、`mixer`、`hyt`、`dcyp`、`Ctrl S`。
- 搜索「弯音」「音量曲线」或输入 `CC 11`、`CC74` 等编号，按 Enter 直接打开当前轨对应的曲线。支持 CC 0–127。仅切换显示，不写入事件。
- 用上下方向键移动，Page Up 或 Page Down 翻页，Enter 执行，Esc 关闭。也可以点按结果。输入法选字期间的回车不会触发命令。
- 灰色项当前无法执行。需要选区、录音或特定视图的命令会沿用原有操作条件。
- 在「自定义快捷键」中可以改绑搜索键。已有操作使用 ⌘ K 或 Ctrl K 时保留原绑定，可从菜单打开搜索。
- 只在本机记住最近 5 个成功执行的命令编号。查询文字不写入工程或本地存储。

Open **Search commands…** from the project or edit menu, or press ⌘ K / Ctrl K. Pressing K alone leaves search closed. Both playing layouts retain their original keys. Search using English or Chinese names, aliases, Pinyin initials or the current keyboard shortcut. Move with the arrow keys, page with Page Up or Page Down, run with Enter and dismiss with Escape. Touch and pointer selection are supported.

Search for **Pitch bend** or type a controller number such as `CC 11` or `CC74`. Press Enter to open that lane on the current track. This changes the view without adding events. Numbers from 0 to 127 are supported.

Unavailable actions are dimmed. The same shortcut registry handles selected notes, selected clips and recording restrictions. An existing custom binding takes priority over the new default. You can change the palette shortcut under **Customize shortcuts…**. The editor stores up to five recent command IDs on this device. It does not save query text.

## 注册扩展命令

使用现有的 `Shortcuts.register` 注册。新的命令会出现在搜索和快捷键设置中，无需创建第二个处理器或模拟按键。中文名称及分组在 `I18n` 中提供英文译名。可选的 `search` 和 `initials` 接受单个字符串或数组。默认无按键绑定，仍可通过菜单和搜索执行。

```js
I18n.add({'谱面视图':'Staff view'})
Shortcuts.register({
  id:'score.view',
  label:'谱面视图',
  group:'工作区',
  icon:'note',
  search:['五线谱','乐谱','notation','musicxml'],
  initials:['wxp','yp','pmst'],
  enabled:()=>!s.recording,
  run:()=>ScoreEditor.show(true)
})
```

`Shortcuts.list()` 仍返回精简的本地化列表。`Shortcuts.list(true)` 另带原始名称、英文名称、分组译名、搜索提示词和图标。新增默认按键可指定 `optionalDefault:true`，以保护旧的自定义绑定。

## 用 Tab 导航

电脑键盘默认用于演奏，Tab 是琴键，空格是延音。按 **F2** 或在「命令搜索」中选择「键盘导航」，Tab 和 Shift Tab 即可在各个控件之间移动，回车可打开当前菜单。菜单内用方向键移动，Esc 关闭。也能从「控制台 → 键盘映射」切换。录入文字或使用弹窗时，先退出输入框或关闭弹窗。F2 可自定义，已有绑定优先。该模式只在当前页面有效。

- 导航时琴键显示音名。整台钢琴只占一个 Tab 停靠位置。左右移动半音，上下移动八度，Home / End 到两端。按住空格或回车弹当前音。
- 再按 F2 返回键盘弹奏。切入时松开电脑键盘上仍按住的音和空格延音。触摸、鼠标、外接键盘和手动锁定的延音仍可用。原有录音、编辑和播放状态保持不变。

## Keyboard navigation

By default Tab plays a note and Space sustains it. Toggle **F2** or choose **Keyboard navigation** in command search or the console’s keyboard mapping menu. Tab and Shift Tab move between controls. Enter activates a button. Arrow keys navigate menus and Esc closes them. Close any modal or leave text fields first. You can remap F2. An existing assignment takes precedence. This mode lasts only for the current page.

The piano becomes one Tab stop with note names. Move by semitone with Left or Right, by octave with Up or Down, or to either end with Home or End. Hold Space or Enter to play. Switching to navigation releases computer keys and Space sustain. It leaves ongoing pointer and MIDI performances, latched sustain and transport controls intact. Press F2 again to resume playing on the computer keyboard.
