# 练习与参考音轨 · Practice and reference audio

## 练习

打开录制键旁的下拉菜单，选择「练习模式」。勾选自己演奏的声部，其余轨道作伴奏。曲目已有左右手分轨时优先使用分轨名，其余音轨以 C4 为默认分界，可在高级选项中更改。音高按卷帘音符判断，同拍同音的多个声部只需按一次。

- 「等我弹对」会在目标拍暂停伴奏和参考音频，和弦弹齐后继续。「跟着节拍」按设定的时间窗口判断。可分别调整判定容差与起音合并范围。
- 可以选整曲、已有 A–B、所选音符、当前小节或已有段落，也可以直接输入四分音符拍位。练习面板显示提示音、命中、准确率和进度。出错后可点「难点循环」重练本轮失误最多的小节。
- 重复练习可设定逐轮提速。准确率达到 90% 且没有漏音才提速，最高原速。练习速度不写入工程，结束后恢复先前倍速和循环开关。按 Esc 退出练习。开始录音、编辑乐谱或换工程也会退出。

## 参考音轨

在工程菜单打开「参考音轨」，或拖入自己的 WAV、MP3 等本地音频。单个文件最多 96 MiB、时长 20 分钟、解码后 320 MiB。格式支持取决于浏览器。不会上传文件。

- 参考波形上拖动可定位，按住 Shift 或选中 A–B 再拖动可建立循环。点文件名调整以秒为单位的偏移，正值延后，负值提前，也可以让音频从播放光标开始。
- 音轨随播放、暂停、停止、循环和临时速度变化。正常速度采用 Web Audio 调度。变速时尽量使用浏览器保调播放，短循环和未支持的浏览器使用变速采样，音调会随速度改变。
- 参考录音只用于监听，不混入音频或 MIDI 导出。工程 JSON 仅保存引用和监听参数。重新打开后若提示缺失，选择原文件重连，会先核对文件内容。用「替换音频」可主动更换参考文件。

## English

Open **Practice** beside Record. Select target tracks. Named hands take priority over the adjustable C4 split. A single key satisfies the same pitch across tracks. Wait mode pauses accompaniment and reference playback until the whole group is played. In-time mode uses an adjustable timing window. Practice a passage, selected range or difficult bar repeatedly. A complete round with at least 90% accuracy can increase speed up to original tempo. Esc exits and restores the previous rate and loop state.

Choose **Reference audio** in the project menu or drop a local recording. Drag the waveform to seek. Shift-drag or select A–B to loop. Positive offsets delay audio. Negative offsets advance it. Native pitch preservation is used where supported. Very short loops and fallback playback can shift pitch. Audio is monitored locally, excluded from renders and MIDI, and stored as a reference in JSON. Relink the original file or explicitly choose a replacement.
