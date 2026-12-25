'use strict';

function license(id,path){
  const template=$(id);
  if(template)return '<details class="license"><summary>许可全文</summary><pre>'+esc(template.content.textContent)+'</pre></details>';
  return '<a href="'+path+'" target="_blank" rel="noopener">许可全文</a>';
}

$('help').onclick=()=>modal('演奏与编辑',`
  <div class="guide">
    <h3>第一次试琴</h3>
    <p>从和弦练习开始，按 <kbd>Enter</kbd> 播放或暂停。映射一按 <kbd>Z</kbd> <kbd>C</kbd> <kbd>B</kbd> 试弹 C 大三和弦。按住空格延音，点击「延音」锁定。点「释放」立即停音。</p>
    <p>点「新建」或从工程名的菜单新建空白工程。选择演奏音色，点红圆录制，点方块结束并归位。原有音轨会同步回放，选用新音色时保留已有录音。左侧轨名再点一次可换整轨音色。</p>
    <p>右上方可切换「编曲」和「演奏」。演奏时滑过彩色音带，越靠右音高越高，越靠上力度越强。点「控制台」调整效果器、映射、MIDI 和力度。点击时间码切换小节和秒数。</p>
    <details open><summary>琴键与音轨</summary>
      <p>按住鼠标或手指滑过键盘可连续演奏。键上的短线标出同一采样分区。映射一的中央 C 在 Z，映射二在 R。无选区时，↑ ↓ 调八度，← → 调半音。用 MIDI 按钮可接入支持 Web MIDI 的设备。</p>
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
      <p>单击空白或拖动时间尺定位，Home 回到开头。滚轮上下浏览，Shift 滚轮横移，Ctrl 或 ⌘ 加滚轮围绕鼠标缩放时间，再加 Shift 缩放音高。</p>
      <p>点磁铁开关吸附，悬停或点旁边的拍数调精度和灵敏度。50% 对齐最近网格，按 Alt 拖动临时忽略吸附。悬停或右击节拍器调音量。速度、拍号和演奏力度都能用滚轮改。</p>
      <p>点击选中参数条后可用滚轮调节，也可直接拖动。按 Shift 微调，双击复位。</p>
    </details>
    <details><summary>波形与和弦</summary>
      <p>紫色是演奏和试听，青色是工程回放。点图例只切换波形显示，点击波形放大并沿曲线查看采样值。图中显示混响和主音量前的信号。</p>
      <p>点底部和弦区查看按键、含延音、回放或选区的各自候选。鼓组不参与分析。选择调性后点和弦试听，点 ＋ 在当前播放头插入。建议使用本机音符和调性规则，不连接外部服务。</p>
    </details>
    <details><summary>文件、草稿与兼容性</summary>
      <p>支持拖入旧版 KeyMidi JSON、标准 MIDI 或未压缩 SF2。保存工程 JSON 保留音轨、速度、效果和预设编号。从工程名菜单可以打开本机最近一次草稿。请另行保留自选 SF2，打开工程时再载入相同文件。</p>
      <p>每轨可以选不同的库，缺失项用内置同编号音色临时代替。MIDI 文件只含演奏和控制数据，其他播放器的音色可能不同。格式 0 合并到一轨，格式 1 分轨，均保留分段速度、拍号和通道消息。</p>
    </details>
    <details><summary>批量处理、步进和编排</summary>
      <p>「音符 → 音符处理」可预览和试听量化、摇摆、人性化、力度、扫弦、琶音、连奏、重叠整理、反转、镜像及调内音。有选区处理选区，无选区处理当前音轨。试听最长 16 秒。</p>
      <p>从网格或音符菜单开启调性高亮、调内吸附或只看已使用音高。按 Alt 暂停吸附。鼓轨始终保留原音高。</p>
      <p>点音轨选项打开「鼓组步进」。按行名试听，点按或拖动写入和擦除。Shift 加重，滚轮调整力度。触屏可切换连画。点「应用」后各小节修改一起写入。</p>
      <p>从循环菜单选择「段落与片段」。可以保存全轨或单轨的时间范围。拖动色块设目标拍，复制或移动音符。起音在区间内的长音完整保留。控制事件可按需勾选。移除标记保留音符。</p>
    </details>
    <details><summary>音色库与混音台</summary>
      <p>可一次拖入多份 SF2 和一个 JSON 工程。选用音色时会记录原库，重新打开工程后拖入原文件即可恢复。音色库名称旁的「…」可批量匹配编号、释放缓存或卸载。</p>
      <p>点星标收藏。点喇叭锁定试听对象，在下方分区图上滑动，横向控制音高，纵向控制力度。再次点喇叭解除锁定。</p>
      <p>点音轨区域的推子图标调混音。选中轨名，在下方调整声像、调音与效果发送。双击复位。「自动化」打开 MIDI 曲线。混音台调音仅影响本机合成，保留原音符。</p>
    </details>
    <details><summary>曲线、变速与 MIDI 设备</summary>
      <p>点力度右侧箭头选择 CC、弯音、触后、音色、速度或拍号。点击空白加入事件，横拖画渐变，拖点改时间和数值，滚轮微调，右键精确输入或删除。按 Esc 放弃整笔修改。下方变暗的音符尾段来自踏板。</p>
      <p>右键速度或拍号打开列表。可输入精确拍位，点列表左侧定位。速度框修改播放头所在段。使用控制台中的 MIDI 按钮连接设备、按通道分轨、选择输出或学习 CC。默认不向外部设备发送消息。</p>
    </details>
    <details><summary>音色、开源组件与许可</summary>
      <p>TimGM6mb.sf2 · © 2004 Tim Brechbill，© 2010 David Bolton · GPL-2.0-only ·
      <a href="https://packages.debian.org/trixie/timgm6mb-soundfont" target="_blank" rel="noopener">Debian</a></p>
      ${license('bankLicense','assets/GPL-2.0.txt')}
      <p>Tonal.js 6.20.1 · © 2015 danigb · MIT ·
      <a href="https://github.com/tonaljs/tonal" target="_blank" rel="noopener">GitHub</a></p>
      ${license('tonalLicense','assets/Tonal-LICENSE.txt')}
    </details>
  </div>
`,true);
