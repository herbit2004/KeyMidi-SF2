'use strict';

I18n.add({
  "选中一个音符，右键选「音符属性」可以输入精确拍位、音高、时长和力度。展开「滑音与精细力度」，用 CC84 选滑音起点，CC5 决定时间。按键和抬键的 14 位力度会单独写入 CC88。": "Select a note and right-click Note properties to edit its position, pitch, duration and velocity. Under Glide and fine velocity, CC84 sets the starting key and CC5 sets the time. Attack and release can each have a 14-bit velocity with CC88.",
  "选择 MIDI 输出后，可分别开启实时音符和演奏控制透传。弯音、触后、踏板和常用控制器会送往所选输出。换设备时需重新开启控制透传。": "Choose a MIDI output to enable live notes and, separately, live controls. Pitch bend, pressure, pedals and common controllers go to this output. Changing devices turns live controls off.",
  "按下播放，试听已载入的工程。载入中也能按，音色就绪后开始。再按一次或按停止可取消。": "Press Play to hear the current project. If it is still loading, playback starts when ready. Press Play again or Stop to cancel.",
  "映射一同时按": "In Layout 1, press",
  "试弹 C 大三和弦。按住空格延音，点击「延音」锁定。点「释放」立即停音。": "together for a C major chord. Hold Space to sustain, click Sustain to latch it or Release to stop every note.",
  "点「曲库」试听其他作品，也可以从左上角的工程名菜单新建空白工程。": "Use Library to preview more music or open the project menu at the top left to start a blank project.",
  "听清合奏中的一个声部": "Hearing one part in an ensemble",
  "在「曲库」选《唐璜》的圆号主题，点「四支圆号」开始试听。按「突出声部」放轻其他音轨，再按一次恢复全奏。切到另一个乐段时，缩略图上的亮条会跟着换轨。": "In Library, choose the horn theme from Don Juan and preview the four horns. Press Spotlight to lower the other tracks. Press it again for the full mix. Pick another passage and the highlighted row follows its featured part.",
  "试听不改工程。想单听一轨或保存调整，点「打开副本」，用音轨的 S 独奏或在混音台调整。合奏音色首次使用时载入，完整离线包也包含这套音色。": "Previews leave your project unchanged. To hear a track alone or save a change, open a copy and use S to solo a track or adjust it in the mixer. KeyMidi Ensemble loads on first use and is included in the complete offline pack.",
  "搜索帮助、功能或快捷键": "Search help, features or shortcuts",
  "没有找到相关说明，试试“弯音”或“MIDI”": "No matching topics. Try “pitch bend” or “MIDI”.",
  "如果其他软件把重叠同音的长短读反，选格式 1 并勾选“拆开重叠同音”。每次重按写入同通道的独立音轨，保留音长和松键力度。": "If another app swaps the durations of overlapping notes, choose Type 1 and Separate overlapping keys. Repeated notes use additional tracks on the same channel and retain their lengths and release velocities.",
  "默认键位": "Default keys",
  "播放或暂停": "Play or pause",
  "演奏、音流与录制": "Playing, note flow and recording",
  "把 MIDI 带到其他编辑器": "Taking MIDI to another editor",
  "打开 MIDI 后，从工程名菜单选「MIDI 导入检查」。先看源文件轨与演奏轨的对应关系，再检查实际使用的音色、鼓组和采样范围。缺少变体时可以代奏，保存 MIDI 保留文件里的编号。": "After opening a MIDI file, choose Inspect MIDI import in the project menu. Compare source and playing tracks, then check sounds, drum kits and sample coverage. A local substitute leaves the program number in the file intact.",
  "切到「曲线」看每个通道发送了多少条弯音、CC 或触后。连续重复同一个值会标为固定。点击有变化的行，可直接查看第一次变化。": "In Curves, check how many pitch bend, CC and pressure messages each channel sent. Repeated identical values are marked Fixed. Select a changing lane to go to its first change.",
  "一般选格式 1 保留原轨。设备只接受格式 0 时，先看合轨提示。同一通道的同音重叠可能出现先弹的音后松开，接收方却按先后顺序松键。可以保留分轨，或按提示分配空闲通道。": "Use Type 1 to keep source tracks. If a device needs Type 0, review merge warnings. Two notes on the same channel and key may be released in reverse order. Some players pair them in order of arrival. Keep separate tracks or use a spare channel when offered.",
  "在「保存」里打开 MIDI 导出设置。保留原始事件可以继续调曲线。写入推子与移调便于带走当前平衡。要保留听到的音色与效果，请导出 WAV。": "Open MIDI export settings under Save. Original events keeps your controller data editable. Faders & transpose includes your current balance. Export WAV to keep the sound and effects you hear.",
  "五线谱、歌词与旧文件": "Staff notation, lyrics and older files",
  "拖入 MusicXML 或 MXL。点谱面上的音符可在卷帘找到它，用方向键改音高。写回乐谱时另存 MusicXML，演奏曲线与混音请保留在工程里。": "Drop in a MusicXML or MXL file. Select a note on the staff to find it on the roll. Use the arrow keys to change pitch. Export MusicXML for the score. Keep the project for performance curves and the mix.",
  "从工程名菜单打开「歌词与时间戳」。分秒与拍位会联动。KAR 的歌词行可以转换为标准 FF 05，遇到旧编码可在「MIDI 文本编码」切换。打开 RMID 时使用本机音色库，另存原件可取回附带数据。": "Choose Lyrics & timing from the project menu. Beat and time fields stay in sync. You can convert KAR lines to standard FF 05 lyrics. For older files try MIDI text encoding. RMID plays with your local SoundFont. Export the original to recover attachments.",
  "独立序列、逐音表情与 MIDI 2.0": "Sequences, per-note expression and MIDI 2.0",
  "格式 2 的每条序列有各自的速度、拍号和音符。打开「独立序列」切换，导出全部序列可保留其他段落。SMPTE 时间码文件按绝对时间定位。": "Each Type 2 sequence has its own tempo, meter and notes. Switch under Independent sequences. Export all sequences to keep the others. SMPTE files use absolute time.",
  "普通 MIDI 1.0 的弯音会影响同通道上的全部持音。要让一个音单独滑动，选择逐音表情，按接收设备能力导出 MPE 或 MIDI 2.0 文件。": "Pitch bend in standard MIDI 1.0 affects all held notes on a channel. To bend just one note, use per-note expression and export MPE or MIDI 2.0 for a compatible device.",
  "练习与参考音频": "Practice and reference audio",
  "打开练习面板可放慢速度、等弹对再继续或循环提速。用 A–B 限定难点，先单练一轨，再合上伴奏。": "Open Practice to slow down, wait for the right notes or speed up on each pass. Set A–B around a tricky passage, practice one part and bring the accompaniment back in.",
  "拖入本机录音可沿波形对齐工程。需要移到另一台电脑时，另存便携工程包并确认包含参考音频和自选音色。": "Drop in a local recording to line it up with the project by waveform. When moving to another computer, check that your portable project includes the reference audio and external SoundFonts.",
  "离线使用与工程备份": "Offline use and backups",
  "在联网时从工程名菜单打开「离线使用」，按需下载曲库，等到提示就绪再离线。浏览器可能清理站点数据，重要录音请另存。单文件 HTML 已经包含内置曲库和音色。": "While online, choose Use offline from the project menu and download the library. Wait for Ready before going offline. Browsers may clear site data, so back up your recordings. The standalone HTML already includes the library and sounds.",
  "从版本对比检查最近一次保存后改过哪些音符和曲线。使用同步或合编时请另外保存一份本机备份，外部音色、参考音频和导入原件需要单独保留。": "Compare with the last saved version to check changed notes and curves. Save a local backup before syncing or collaborating. Keep external sounds, reference audio and original files separately."
});

function license(id,path){
  const template=$(id);
  if(template)return '<details class="license"><summary>许可全文</summary><pre>'+esc(template.content.textContent)+'</pre></details>';
  return '<a href="'+path+'" target="_blank" rel="noopener">许可全文</a>';
}

$('help').onclick=()=>{
  modal('演奏与编辑',`
  <div class="guide">
    <div class="row guideKeys">
      <label for="guideSearch">${icon('search')}
        <input type="search" id="guideSearch" autocomplete="off" spellcheck="false" placeholder="搜索帮助、功能或快捷键" aria-label="搜索帮助、功能或快捷键" aria-controls="guideTopics" maxlength="100">
      </label>
      <button id="guideShortcuts" aria-label="自定义快捷键…" title="自定义快捷键…">${icon('keyboard')}<span>自定义快捷键…</span></button>
    </div>
    <div class="guideHints"><small>默认键位</small>
      <span><kbd>Enter</kbd>播放或暂停</span><span><kbd>Space</kbd>延音</span><span><kbd>Ctrl / ⌘ K</kbd>命令搜索</span>
    </div>
    <div id="guideTopics">
    <p id="guideEmpty" role="status" hidden>没有找到相关说明，试试“弯音”或“MIDI”</p>
    <details open><summary>第一次试琴</summary>
      <p>按下播放，试听已载入的工程。载入中也能按，音色就绪后开始。再按一次或按停止可取消。</p>
      <p>映射一同时按 <kbd>Z</kbd> <kbd>C</kbd> <kbd>B</kbd> 试弹 C 大三和弦。按住空格延音，点击「延音」锁定。点「释放」立即停音。</p>
      <p>点「曲库」试听其他作品，也可以从左上角的工程名菜单新建空白工程。</p>
    </details>
    <details><summary>听清合奏中的一个声部</summary>
      <p>在「曲库」选《唐璜》的圆号主题，点「四支圆号」开始试听。按「突出声部」放轻其他音轨，再按一次恢复全奏。切到另一个乐段时，缩略图上的亮条会跟着换轨。</p>
      <p>试听不改工程。想单听一轨或保存调整，点「打开副本」，用音轨的 S 独奏或在混音台调整。合奏音色首次使用时载入，完整离线包也包含这套音色。</p>
    </details>
    <details><summary>跟着《I Got Rhythm》练习</summary>
      <p>点曲名旁的段落名跳到第 63 小节「吉他独奏」。选「主奏吉他」轨，打开「曲线 → 弯音」看推弦。切到「音量」或「表情」看强弱变化。想自己接一段，先将主奏吉他静音，再新建音轨跟着伴奏录音。</p>
      <p>第 95 小节起，管乐与鼓组各接一小节。第 103 小节主题再现。点左侧的 S 独听一轨，再点恢复。乐队工程可保存为 JSON、MIDI 或 WAV。</p>
      <p>George Gershwin 作曲。旋律取自 New World Music 1930 年出版的 <a href="https://commons.wikimedia.org/wiki/File:George_Gershwin_and_Ira_Gershwin_-_I_Got_Rhythm.pdf" target="_blank" rel="noopener">原谱第 2–5 页</a>。本版重新编配九个声部并创作吉他独奏，使用内置音色实时合成。</p>
    </details>
    <details><summary>演奏、音流与录制</summary>
    <p>右上角的 CH / EN 可切换语言。演奏、录音和回放会继续，工程名和自定义轨名保留原文。</p>
    <p>按 Ctrl K 或 ⌘ K 搜索命令。按 F2 在弹琴和键盘导航之间切换。导航时用 Tab 移动、回车确认。在钢琴上用左右键选音，按住空格试奏。</p>
    <p>点左上角的工程名，选择「新建工程」。选择演奏音色，点红圆录制，点方块结束并归位。原有音轨会同步回放，选用新音色时保留已有录音。左侧轨名再点一次可换整轨音色。</p>
    <p>右上方可切换「编曲」和「演奏」。演奏时，「音流」里回放音符向下落到琴键，弹奏音符从琴键向上升。切到「滑奏」后，在彩色音带上滑动，越往右音越高，越往上力度越强。点「控制台」调整效果器、映射、MIDI 和力度。点击时间码切换小节和秒数。</p>
    <p>音符越粗、越亮，力度越强。白线向上或向右弯表示音高升高，音量和表情控制轮廓的收放。淡尾是松键后的踏板延音。展开控制器曲线，当前轨长音内的深色细线显示所选控制器。</p>
    <p>在音流区滚动或上下拖动可定位，把想听的音拖到琴键处。按住 Alt 微调，按住 Ctrl 滚动可缩放。录音时锁定定位。</p>
    </details>
    <details><summary>练习与参考音频</summary>
      <p>打开练习面板可放慢速度、等弹对再继续或循环提速。用 A–B 限定难点，先单练一轨，再合上伴奏。</p>
      <p>拖入本机录音可沿波形对齐工程。需要移到另一台电脑时，另存便携工程包并确认包含参考音频和自选音色。</p>
    </details>
    <details><summary>把 MIDI 带到其他编辑器</summary>
      <p>打开 MIDI 后，从工程名菜单选「MIDI 导入检查」。先看源文件轨与演奏轨的对应关系，再检查实际使用的音色、鼓组和采样范围。缺少变体时可以代奏，保存 MIDI 保留文件里的编号。</p>
      <p>切到「曲线」看每个通道发送了多少条弯音、CC 或触后。连续重复同一个值会标为固定。点击有变化的行，可直接查看第一次变化。</p>
      <p>一般选格式 1 保留原轨。设备只接受格式 0 时，先看合轨提示。同一通道的同音重叠可能出现先弹的音后松开，接收方却按先后顺序松键。可以保留分轨，或按提示分配空闲通道。</p>
      <p>如果其他软件把重叠同音的长短读反，选格式 1 并勾选“拆开重叠同音”。每次重按写入同通道的独立音轨，保留音长和松键力度。</p>
      <p>在「保存」里打开 MIDI 导出设置。保留原始事件可以继续调曲线。写入推子与移调便于带走当前平衡。要保留听到的音色与效果，请导出 WAV。</p>
    </details>
    <details><summary>弯音、音量与精确渐变</summary>
      <p>卷帘上方点「曲线」，窄屏可点力度旁的箭头。绿点标出已有数据的项目。力度改变每次起音，音量 CC 7 还会改变正在响的音。亮点随播放头显示当前数值。</p>
      <p>点空白加点，横拖画渐变。拖动点可修改位置与数值，按 Shift 从已有点画渐变。滚轮微调，右键编辑或删除，Esc 放弃整笔。弯音悬停时显示半音数。</p>
      <p>再点「曲线」可输入精确渐变的起止拍、数值和形状，拍位从 0 开始。也可以右键选择起点。选弯音后再次打开曲线菜单，「弯音范围」可以输入半音数并写入标准 RPN 0。「弯音回正」在这个位置写入 0。同通道的轨道共用控制器。</p>
    </details>
    <details><summary>本地工程库与历史</summary>
      <p>点工程名或「保存」打开本地工程库。保存版本时可写备注、另存副本和保留已用音色。旧版本可以单独打开或恢复为新版本。已归档的工程可移回。</p>
      <p>自动草稿最多保留最近 8 份。需要延续上次进度时，在工程名菜单开启「启动时优先恢复草稿」。所有数据只存于当前浏览器，重要工程请另存 JSON 和原始音色文件。</p>
    </details>
    <details><summary>键盘分区与叠奏</summary>
      <p>右键琴键上方的音色名，或从混音台进入「分区」。选「左右分区」或「全域叠奏」，拖动色条两端设置音域。重叠部分同时触发，按力度上下限分层。键底颜色显示可触发的轨道。</p>
      <p>点轨名选中要调整的音色。起音、释放、滤波亮度和共振只影响该轨的合成和音频导出。每层分别录音，回放沿用已录入的音轨。外接 MIDI 的按通道分轨优先。</p>
    </details>
    <details><summary>录音设置与多遍择优</summary>
      <p>右键录音键，或从循环键旁的箭头进入「录音设置」。可以设置预备拍、录音量化网格与强度。应用后再点录制。</p>
      <p>叠录会保留已有内容。区间替换录完自动停止，提前结束也按整个 A–B 替换。多遍择优逐圈保留，停止后试听并选择其中一遍。在「录音版本」可切回原录音。备选版本随 JSON 保存。</p>
    </details>
    <details><summary>多轨片段</summary>
      <p>点音轨上方的视图按钮。选「合轨」在同一卷帘查看所有音符，音轨保持独立。选「分轨」把各声部分成独立卷帘，时间尺共享。点左侧轨名选择音轨，双击轨名恢复音域。直接框选、画音、拖动和改力度，滚动每轨的小键盘可调整该轨音域。按住 Ctrl 或 ⌘ 滚动缩放时间，加 Shift 缩放轨高。</p>
      <p>在视图按钮中选「片段」。拖中央移动或换轨，按 Alt 拖动复制，拖两端裁剪。Shift 多选。点时间尺定位后用剪刀分割，同轨多选可拼接。双击打开卷帘。右键查看更多操作。</p>
      <p>在片段视图选中一个或多个片段，点底部链形按钮或选「关联副本」。确认目标轨、起拍与次数后，修改任何一份的音符和控制事件都会同步。普通复制保持独立。裁剪、拆分或录制命中的片段会独立，点「解除关联」也能只保留当前内容。</p>
      <p>⌘ / Ctrl D 重复，⌘ / Ctrl L 循环试听。旧内容按小节显示，长音跟随起音。目标有片段时不会覆盖。⌘ / Ctrl Z 撤销。</p>
    </details>
    <details><summary>琴键与音轨</summary>
      <p>按住鼠标或手指滑过键盘可连续演奏。键上的短线标出同一采样分区。映射一的中央 C 在 Z，映射二在 R。无选区时，↑ ↓ 调八度，← → 调半音。用 MIDI 按钮可接入支持 Web MIDI 的设备。</p>
      <p>在音轨选项里新建轨道组，勾选需要一起混音的轨道。点组名折叠或展开，组音量与各轨音量相乘。折叠只收起列表、分轨和片段，眼睛才控制显隐与回放。解散组会保留每条音轨。</p>
      <p>悬停轨道突出显示音符。点击图标或眼睛可隐藏并静音，右键只显示这轨，再次右键全部显示。拖入列表调顺序，拖出编辑区切换演奏音色。M 单独静音，S 独奏。</p>
    </details>
    <details><summary>区间循环和快速剪辑</summary>
      <p>在时间尺顶部 A–B 区域拖出循环，拖两端调整，拖中间移动，双击清除。下层时间尺保留定位。Ctrl / ⌘ + L 循环选区。点循环旁的箭头可设置区间和预备拍。有区间并开启循环时，录制会逐圈叠加。</p>
      <p>用剪刀点音符切割。在「音符」中合并、静音、选择同音高和渐变。Ctrl / ⌘ + D 连续复制，Shift + Alt 拖动复制。按住 Shift 拖动力度区画渐变，按 Alt 改为曲线。</p>
    </details>
    <details><summary>拖动、框选与力度</summary>
      <p>双击空白或用画笔添加。鼠标输入工具按住多久就写多长，移出半行改为框选。点击已选音符取消单选，按住 Ctrl、⌘ 或 Shift 加选或减选。按下拖动的那枚音符是移动基准，拖左右边缘按比例拉伸选区。Esc 取消拖动。</p>
      <p>光标停在已选音符上滚轮调力度，每格 5，范围 0 到 100。越轻越透明，零力度静音。Shift 加滚轮可到 127，也能拖下方力度条或用右键菜单输入数值、切换音色。</p>
      <p>有选区时 ↑ ↓ 移半音，← → 移四分之一拍，按 Shift 改成半拍。Delete 删除。⌘ 或 Ctrl 搭配 A、C、X、V、Z、Y 分别全选、复制、剪切、粘贴、撤销、重做。</p>
    </details>
    <details><summary>时间轴、网格与效果器</summary>
      <p>单击空白或拖动时间尺定位，Home 回到开头。滚轮上下浏览，Shift 滚轮横移，Ctrl 或 ⌘ 加滚轮围绕鼠标缩放时间，再加 Shift 缩放音高。小屏幕可在「… → 时间轴缩放」里放大、缩小或适应工程范围。</p>
      <p>点磁铁开关吸附，悬停或点旁边的拍数调精度和灵敏度。50% 对齐最近网格，按 Alt 拖动临时忽略吸附。悬停或右击节拍器调音量。速度、拍号和演奏力度都能用滚轮改。</p>
      <p>点击选中参数条后可用滚轮调节，也可直接拖动。按 Shift 微调，双击复位。</p>
    </details>
    <details><summary>波形与和弦</summary>
      <p>紫色是演奏和试听，青色是工程回放。点图例只切换波形显示，点击波形放大并沿曲线查看采样值。图中显示混响和主音量前的信号。</p>
      <p>点底部和弦区查看按键、含延音、回放或选区的各自候选。缺音和多解时，建议只参考调性。右上角标明来源，琴键上的圆点表示最低音。鼓组不参与分析。和弦名称跟随各轨的半音移调。选择调性后点和弦试听，点 ＋ 在当前播放头插入。建议使用本机音符和调性规则，不连接外部服务。</p>
    </details>
    <details><summary>五线谱、歌词与旧文件</summary>
      <p>拖入 MusicXML 或 MXL。点谱面上的音符可在卷帘找到它，用方向键改音高。写回乐谱时另存 MusicXML，演奏曲线与混音请保留在工程里。</p>
      <p>从工程名菜单打开「歌词与时间戳」。分秒与拍位会联动。KAR 的歌词行可以转换为标准 FF 05，遇到旧编码可在「MIDI 文本编码」切换。打开 RMID 时使用本机音色库，另存原件可取回附带数据。</p>
    </details>
    <details><summary>独立序列、逐音表情与 MIDI 2.0</summary>
      <p>格式 2 的每条序列有各自的速度、拍号和音符。打开「独立序列」切换，导出全部序列可保留其他段落。SMPTE 时间码文件按绝对时间定位。</p>
      <p>选中一个音符，右键选「音符属性」可以输入精确拍位、音高、时长和力度。展开「滑音与精细力度」，用 CC84 选滑音起点，CC5 决定时间。按键和抬键的 14 位力度会单独写入 CC88。</p>
      <p>普通 MIDI 1.0 的弯音会影响同通道上的全部持音。要让一个音单独滑动，选择逐音表情，按接收设备能力导出 MPE 或 MIDI 2.0 文件。</p>
    </details>
    <details><summary>离线使用与工程备份</summary>
      <p>在联网时从工程名菜单打开「离线使用」，按需下载曲库，等到提示就绪再离线。浏览器可能清理站点数据，重要录音请另存。单文件 HTML 已经包含内置曲库和音色。</p>
      <p>从版本对比检查最近一次保存后改过哪些音符和曲线。使用同步或合编时请另外保存一份本机备份，外部音色、参考音频和导入原件需要单独保留。</p>
    </details>
    <details><summary>文件、草稿与兼容性</summary>
      <p>支持拖入旧版 KeyMidi JSON、标准 MIDI、SF2 或兼容的 SF3。SF3 需要浏览器能够解码库中的压缩采样。保存工程 JSON 保留音轨、速度、效果和预设编号。从工程名菜单可以打开本机最近一次草稿。请另行保留自选音色库，打开工程时再载入相同文件。</p>
      <p>在「保存」选择「MIDI 导出设置」核对通道、Bank、Program，按需选择可听音轨或把混音与移调写入 MIDI。直接导出会保留原始音符和控制器。GM 代奏仅在缺少变体时临时选用，写回文件用原编号。</p>
      <p>每轨可以选不同的库，缺失项用内置同编号音色临时代替。MIDI 文件只含演奏和控制数据，其他播放器的音色可能不同。格式 0 合并到一轨，格式 1 分轨，均保留分段速度、拍号和通道消息。</p>
    </details>
    <details><summary>导出 WAV 或分轨 ZIP</summary>
      <p>在「保存 → 导出音频…」选整曲、A–B 或所选音符。混音和当前轨各生成一份 WAV。分轨会在 ZIP 中生成对齐的独立 WAV。静音和隐藏轨不参与，开了独奏就只导出独奏轨。</p>
      <p>尾音为音符释放和效果预留时间。保留效果会写入混响、延迟与合唱。峰值归一化逐文件调整音量，做分轨混音时建议关闭。主音量会影响导出结果。</p>
      <p>所有渲染都在本机进行。导出中途可取消。浏览器没有自动下载时，点「再次保存」即可取回同一份文件。</p>
    </details>
    <details><summary>批量处理、步进和编排</summary>
      <p>「音符 → 音符处理」可预览和试听量化、摇摆、人性化、力度、扫弦、琶音、连奏、重叠整理、反转、镜像及调内音。有选区处理选区，无选区处理当前音轨。试听最长 16 秒。</p>
      <p>从网格或音符菜单开启调性高亮、调内吸附或只看已使用音高。按 Alt 暂停吸附。鼓轨始终保留原音高。</p>
      <p>点音轨选项打开「鼓组步进」。按行名试听，点按或拖动写入和擦除。Shift 加重，滚轮调整力度。触屏可切换连画。点「应用」后各小节修改一起写入。</p>
      <p>从循环菜单选择「段落与片段」。可以保存全轨或单轨的时间范围。拖动色块设目标拍，复制或移动音符。起音在区间内的长音完整保留。控制事件可按需勾选。移除标记保留音符。</p>
      <p>点曲名旁的段落名，或点工程名选「跳到段落」。列表按时间排列，显示小节号和时间。播放时跳段会继续播放，跳出 A–B 会暂停循环并保留范围。MIDI 保存全轨段落名称与起点，JSON 还保留终点和单轨片段。</p>
    </details>
    <details><summary>音色库与混音台</summary>
      <p>可一次拖入多个音色库和一个 JSON 工程。选用音色时会记录原库，重新打开工程后拖入原文件即可恢复。音色库名称旁的「…」可批量匹配编号、释放缓存或卸载。</p>
      <p>点星标收藏。点喇叭锁定试听对象，在下方分区图上滑动，横向控制音高，纵向控制力度。再次点喇叭解除锁定。</p>
      <p>点音轨区域的推子图标调混音。选中轨名，在下方调整声像、调音与效果发送。双击复位。「自动化」打开 MIDI 曲线。混音台调音仅影响本机合成，保留原音符。</p>
    </details>
    <details><summary>变速、转调、事件列表与 MIDI 设备</summary>
      <p>「曲线」下方可以打开事件列表，查看通道消息、音符、速度、拍号和调号。音符变暗的尾段来自踏板。</p>
      <p>转调时右键 BPM 或拍号，选择「调号」并添加，填入起始拍。和弦助手跟随播放头，修改调性只影响所在段。画笔按落笔处的调性吸附，已有音符保持原音高。</p>
      <p>右键速度或拍号打开列表。可输入精确拍位，点列表左侧定位。速度框修改播放头所在段。使用控制台中的 MIDI 按钮连接设备、按通道分轨、选择输出或学习 CC。默认不向外部设备发送消息。</p>
      <p>选择 MIDI 输出后，可分别开启实时音符和演奏控制透传。弯音、触后、踏板和常用控制器会送往所选输出。换设备时需重新开启控制透传。</p>
    </details>
    <details><summary>音色、开源组件与许可</summary>
      <p>TimGM6mb.sf2 · © 2004 Tim Brechbill，© 2010 David Bolton · GPL-2.0-only ·
      <a href="https://packages.debian.org/trixie/timgm6mb-soundfont" target="_blank" rel="noopener">Debian</a></p>
      ${license('bankLicense','assets/GPL-2.0.txt')}
      <p>KeyMidi Ensemble · FluidR3 GM · © 2000–2002, 2008 Frank Wen · MIT ·
      <a href="https://packages.debian.org/trixie/fluid-soundfont-gm" target="_blank" rel="noopener">Debian</a></p>
      ${license('ensembleLicense','assets/FluidR3-LICENSE.txt')}
      <p>Tonal.js 6.20.1 · © 2015 danigb · MIT ·
      <a href="https://github.com/tonaljs/tonal" target="_blank" rel="noopener">GitHub</a></p>
      ${license('tonalLicense','assets/Tonal-LICENSE.txt')}
    </details>
    </div>
  </div>
`,true);
  dialog.classList.add('guideDialog');
  const search=$('guideSearch'),pane=$('guideTopics'),empty=$('guideEmpty');
  const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\s+]/g,'');
  // Index both languages while the original text nodes are still present.
  // Skip complete license bodies so local and standalone search agree.
  const rows=[...pane.children].filter(el=>el.matches('details')).map(el=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let zh='',en='';
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(!node.parentElement.closest('.license')){
        const value=node.textContent;
        zh+=value;en+=I18n.en(value);
      }
    }
    return {el,terms:normalize(zh)+' '+normalize(en)};
  });
  search.oninput=()=>{
    const keys=search.value.trim().split(/\s+/).map(normalize);
    let hits=0;
    for(const {el,terms} of rows){
      el.hidden=!keys.every(key=>terms.includes(key));
      if(!el.hidden)hits++;
    }
    empty.hidden=hits!==0;
    pane.scrollTop=0;
    Motion.reveal(pane,2);
  };
  search.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&search.value){
      e.preventDefault();e.stopPropagation();
      search.value='';search.oninput();
    }else if(e.key==='Enter'||e.key==='ArrowDown'){
      e.preventDefault();e.stopPropagation();
      const entry=rows.find(r=>!r.el.hidden)?.el;
      if(!entry)return;
      if(e.key==='Enter')entry.open=true;
      entry.querySelector('summary').focus();
    }
  };
  $('guideShortcuts').onclick=()=>Shortcuts.open();
};
