# 和弦轨 / Chord track

点卷帘左上角 A–B 下方的「和弦」展开或收起和弦轨。点轨道左端的省略号，或从音符菜单进入「和弦轨」。

- **分析**可以使用整曲、A–B、选中音符或选区覆盖的时间。鼓轨、生成的伴奏及静音音符不参与。按实音和按键时长分析，忽略踏板延音。自动模式依据拍号和新和弦起音划分，亦可选择逐拍、半小节或整小节。问号表示证据不足。确认其中一种解读，或保留候选稍后修改。原有手工标记默认受保护。
- **编辑**时点击标记可查看组成音与外音、选择候选、设置转位、修改时长或删除标记。可输入 Cmaj9/E、Dm7、C6/9 或 N.C.。起点和时长采用四分音符，起点从零计。点空白位置可添加。拖动中部移动，拖动边缘缩放，交界处两段共同调整。Alt 暂停吸附，Esc 取消拖动。键盘聚焦后左右键切换标记，Shift 加左右键调右边界。卷帘音符底部的青绿线为和弦音，橙线为和弦外音，跨和弦长音会分段标色。
- **写入伴奏**提供两种贝斯、三种键盘和一种弦乐模式。先试听，确认后才写入。默认跳过带问号的候选。新建伴奏轨后可自行修改音色和音符。勾选「随和弦轨联动」后，对和弦的编辑和伴奏重算共享一次撤销。只有仍与生成版本一致的伴奏轨可以联动或覆盖。手工改动过的音符原样保留。复制伴奏轨得到独立普通轨。
- JSON 保存标记、候选和联动设置。标准 MIDI 包含已写入的伴奏音符，不保存分析候选和联动设置。

Use **Chord track** in the note menu or the toggle under A–B. Analyze the song, loop or selection, then review uncertain readings marked with a question mark. Analysis ignores drums, generated backing, muted notes and pedal tails. Click a marker to edit its symbol, inversion and duration. Drag its body or edges, or focus it and use Shift plus left/right to resize. Green and orange lines distinguish chord tones and other pitches.

Preview a backing pattern before writing it to its own track. Linked generated parts follow marker edits until you edit the notes by hand. Ordinary tracks are never replaced. Save JSON to keep candidates and links. MIDI includes written backing notes.
