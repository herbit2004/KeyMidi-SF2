# KeyMidi SF2 v3.1 · 听清合奏的各个声部

建议先听[《唐璜》四支圆号](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-call)。点击播放，跟着圆号听到木管接句。想分辨其中一部，可以打开「曲库」，点击乐段，再按「突出声部」。缩略图上亮起的那一行保持原音量，其他音轨平滑降低约 11 dB。再按一次，原地听全奏。

切换乐段时，突出声部会跟着选段换轨。拖动定位、回到开头、换曲或打开副本会恢复全奏。试听使用曲目自己的效果，保留你的主音量。没有专门混音的曲目使用自然场景。试听不改工程、自动化曲线、撤销记录或导出。

试听时，松键后的余音也会跟随控制器曲线。跳到长音中间时，合成器保留起音时的乐器，并在计算单次采样的播放位置时追踪此前的音高变化。快速切换选段会释放上一段的发声名额，保留手上正在弹的音。

## 第一次打开

从 v3.1.2 起，打开曲库直达链接或随机启动时，收到工程就能看谱、切轨、定位和编辑。首次使用的音色库仍要下载。左侧显示当前文件的读取进度，播放键外圈也会提示进度。按一次播放会等音色就绪后从当前位置开始。再按一次、按停止或切到后台可以取消。下载完成时保留刚才的修改、选区和撤销记录。

音色还在读取时可以设置 WAV 的范围、采样率和位深。读取结束后才能开始渲染。若合奏库下载失败，编辑器会提示改用基础库代奏，此时建议重新载入合奏库再导出。若只有 TimGM 缺失，管弦声部可用，使用鼓组的曲目会提示相应打击乐暂时无声。

## 七段可以直接听的对照

| 乐段 | 可以跟着听的线条 |
| --- | --- |
| [施特劳斯《唐璜》第一主题](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-octaves) | 第一、第二小提琴以八度同行，铜管稍后接过旋律。弱奏处注意木管短句。 |
| [《唐璜》圆号主题](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-call) | 两组圆号唱出主题，持续的弦乐留在后方。切到[双簧管接句](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-oboe)听音色交接。 |
| [比奇《盖尔交响曲》第二乐章](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=gaelic-return) | 弱音高弦在木管、圆号上方慢慢展开。到[两支单簧管](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=gaelic-clarinets)，留意三次拨弦怎样逐次退后。 |
| [马勒第八交响曲开篇](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-viii) | 管风琴先起，合唱分句，长号从下方应答。两个合唱团唱同一个音时收一点，分开时再放出来。 |
| [马勒第八交响曲终章](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-finale-brass) | 圆号在台上延续，远处铜管在另一侧接入。回到[开头的极弱合唱](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=mahler-finale-breath)听强弱对比。 |
| [斯特拉文斯基《春之祭》引子](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=rite-solo) | 高音大管吹出第一句，单簧管、英国管逐步加入。重新校对了装饰音和临时变音。 |
| [《春之祭》春之预兆](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=augurs-pulse) | 先沿弦乐打拍，再听圆号的错位重音。这段按原谱保留粗粝的和声，缩短混响，让每一弓都能分开听。 |

原谱与取舍见[施特劳斯](don-juan.md)、[比奇](gaelic.md)、[马勒](mahler.md)和[斯特拉文斯基](rite.md)。比奇保留完整第二乐章，其他三部是选段。这些工程使用可编辑的 MIDI 分部缩编。合唱使用无歌词的元音采样，奏法和厅堂声场是模拟效果。旧的个人副本保持原样，重新从曲库打开可以听新版。

## 音准和音色

旧版内置 TimGM6mb 的圆号有一个叠加层偏低约 146 音分。以 D5 为例，应该接近 587.33 Hz 的这一层实际约为 539.7 Hz，和其他层同时持续时会多出一个不在谱上的音。问题在三个高区铜管采样的六帧循环。播放引擎只在原内置库命中特定采样、循环和调音特征时补偿。用户载入的音色库、原始 SF2 数据、MIDI 键号和弯音都保持原样。浏览器渲染复核中，D5 和降 E5 的目标频率分别比旧偏音位置高 42.8 和 41.7 dB。

七个合奏工程另外使用 KeyMidi Ensemble。它从 Frank Wen 的 FluidR3 GM 3.1 选出 24 个 GM 预设和 246 个采样，保留 GM 编号。来源、许可、修改和校验值见[第三方数据说明](../THIRD_PARTY.md#keymidi-ensemble--fluidr3-gm)。104 条音轨使用这套音色，5 条鼓组轨使用 TimGM6mb。乐句的力度、起音、释放、音量、表情、位置及混响按分部设置。部分木管和独唱长音在起音以后逐渐带入颤音，换气前收回。

- 网页只在播放或打开需要它的工程、主动选择音色库或下载完整离线包时读取合奏库，文件约 18.3 MB。浏览曲名和选段不触发加载。首次加载遇到网络错误时暂用内置 GM，保留绑定，可在音色下拉菜单中重试。
- 新建工程与普通 MIDI 默认使用 TimGM6mb。要用合奏音色，可在音色库顶部切换到 KeyMidi-Ensemble.sf2。单文件版和完整[离线包](offline.md)都包含两套音色。
- KeyMidi 工程保留音色绑定和混音。MIDI 可以传递音符、控制器、节拍和音色编号，但无法把 SF2 采样和工程混响带到另一台合成器。需要复现这里的声音时请保留工程，或导出 WAV。

## 渲染检查

浏览器以 44.1 kHz 双声道渲染，保留工程混音和三秒尾声，不做响度归一化。峰值和整曲均方根用 dBFS 表示。强弱跨度按高于 −70 dBFS 的 200 毫秒窗口计算，取第 90 和第 10 百分位音量之差。最后一列按采样层数计入延音、释放和 140 毫秒预排余量，依次为正常速度、两倍速、仅用 TimGM 正常速度的估算。当前播放上限为 144 层，设备能否实时运行还取决于实际负载。

| 工程 | 音符 | 轨内事件 | 峰值 | 均方根 | 强弱跨度 dB | 估算峰值层数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| don-juan | 4,334 | 6,164 | −2.66 | −18.48 | 13.12 | 100 / 131 / 142 |
| don-juan-horns | 1,564 | 4,396 | −2.04 | −19.98 | 14.87 | 76 / 109 / 132 |
| gaelic | 9,481 | 6,025 | −2.42 | −21.41 | 13.27 | 68 / 103 / 104 |
| mahler-viii | 3,064 | 3,616 | −2.98 | −21.80 | 13.69 | 57 / 82 / 124 |
| mahler-finale | 3,265 | 5,522 | −2.38 | −19.85 | 14.07 | 66 / 77 / 132 |
| rite-opening | 3,360 | 1,881 | −4.98 | −23.61 | 11.24 | 81 / 120 / 87 |
| rite-augurs | 11,529 | 2,555 | −1.33 | −23.10 | 13.69 | 88 / 142 / 130 |

七个工程共 109 轨、36,597 个发声音符。逐音核对包括音色切换时刻、力度和音域，全部命中原生采样区。全曲库 27 首共 89,617 个发声音符、约 105 分钟，未发现缺失采样或削波。渲染检查可以发现漏音、失真和音量失衡的线索。校谱与听感还需另行判断。

## 开发复核

仓库已包含可播放的选集。只有需要从原始数据重新制作 SF2 时才需要另备相同的 FluidR3 GM 3.1 文件。生成工具读取本机文件，不获取网络资源。

```sh
node tools/ensemble.cjs /path/to/FluidR3_GM.sf2 local/rebuilt.sf2
cmp assets/KeyMidi-Ensemble.sf2 local/rebuilt.sf2
node --test tests/brass-tuning.test.cjs tests/ensemble.test.cjs
node --test tests/preview-playback.test.cjs
node --test tests/mahler.test.cjs tests/gaelic.test.cjs tests/don-juan.test.cjs tests/rite.test.cjs
```

在本机静态服务打开以下页面。交互检查使用隔离的测试工程。

- `tests/audio.html` 核对 TimGM 预设和圆号长音频谱。
- `tests/workflow.html?ensembleUI` 验证按需加载、切歌取消、声部切换、试听效果隔离和工程重开。在运行 `python3 tools/build.py` 后可加 `&package&en` 检查英文单文件版。
- `tests/workflow.html?coldBanks` 暂缓两套音色的网络响应。加 `&reversed` 可切换到合奏库先返回，加 `&reversed&missingKit` 模拟基础库不可用，加 `&plain` 核对普通曲目的单库加载。
- `tests/workflow.html?ensembleStartup` 在解析时暂停，检查编辑、撤销、播放队列、切换窗口、新建、WAV 导出和代奏提示。
- `tests/workflow.html?catalog&oldLink&passage` 验证曲库、选段、旧链接和不同窗口宽度。
- `tests/workflow.html?renderLibrary&repeat=mahler-finale` 完整渲染曲库，并把马勒终章重复渲染一次，以核对两次输出的差异。
