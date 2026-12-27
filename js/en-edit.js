'use strict';

I18n.add({
  '右上角的 CH / EN 可切换语言。演奏、录音和回放会继续，工程名和自定义轨名保留原文。':'Use CH / EN in the upper right to switch languages. Playback, recording and held notes continue. Your project and track names stay unchanged.',
  // Arrangement and clips
  '录制中':'Recording',
  '拖动片段编排 · 按 Shift 多选 · 双击编辑音符':'Drag to arrange · Shift-click to select more · Double-click to edit notes',
  '返回叠加卷帘':'Back to Overlay',
  '分轨卷帘 · 按音轨分行编辑音符':'Split Tracks · Edit each track in its own piano roll',
  '分轨卷帘，单击选择音轨，双击空白添加音符，滚动左侧小键盘改变音域':'Split piano roll. Click to select a track, double-click empty space to add a note, or scroll over the keyboard to change the pitch range.',
  '钢琴卷帘，点击时间尺定位，拖动框选，双击空白添加音符':'Piano roll. Click the ruler to move the playhead, drag to select notes, or double-click empty space to add a note.',
  '先在上方时间尺点选片段内的分割位置':'Click the ruler inside the clip to set the split point first',
  '音轨已变更，请重新复制片段':'The tracks have changed. Copy the clips again.',
  '打开钢琴卷帘':'Open Piano Roll','双击':'Double-click','在播放头分割':'Split at Playhead',
  '拼接选中片段':'Join Selected Clips','循环试听':'Loop Preview','重复…':'Repeat…','重复片段':'Repeat Clips',
  '追加次数':'Copies','按选区总长度向后重复，保留各轨之间的间隔。每份都能独立修改。':'Repeat the full selection, keeping the spacing between tracks. You can edit each copy independently.',
  '重复':'Repeat','1 – 64 次':'1–64 copies','重命名…':'Rename…','片段名称':'Clip Name','应用':'Apply',
  '撤销':'Undo','重做':'Redo','剪切':'Cut','复制':'Copy','粘贴到当前轨':'Paste to Current Track',
  '删除所选片段和内容':'Delete Selected Clips and Contents','段落与片段标记…':'Section and Clip Markers…',
  '适应工程范围':'Fit Project','缩放':'Zoom',
  '标记重叠 · 请右键调整片段标记':'Markers overlap · Right-click to edit clip markers',
  '向内拖动裁剪 · 可撤销':'Drag inward to trim · You can undo this',
  '拖动移动，Alt 拖动复制，双击编辑':'Drag to move, Alt-drag to copy, double-click to edit',
  '新片段':'New Clip','移动':'Move','新建':'New','裁剪':'Trim','Esc 取消':'Esc to cancel',
  '片段范围无效':'Invalid clip range','请先选择片段':'Select a clip first',
  '片段标记有重叠或太短，请先在「段落与片段」调整':'Clip markers overlap or are too short. Adjust them in Sections & Clips first.',
  '目标音轨超出范围':'Destination track is out of range','片段':'Clips','音符超出工程范围':'Notes fall outside the project',
  '未知的片段操作':'Unknown clip operation','重复次数须在 1 到 64 之间':'Enter 1 to 64 repeats',
  '请只选一个片段':'Select just one clip','请在同一轨按 Shift 选择多个片段':'Shift-click to select multiple clips on the same track',
  '片段已发生变化，请重新选择':'The clip has changed. Select it again.',
  '裁剪手柄只能向内拖动':'Drag trim handles inward only','请分批移动或重复片段':'Move or repeat clips in smaller groups',
  '目标位置已有片段，原内容已保留':'A clip already occupies this position. No changes were made.',

  // Note tools
  '先写入音符，或在其他轨道上选择音符':'Add notes first or select notes on another track',
  '每拍等分':'Divisions per beat','上行':'Ascending','下行':'Descending',
  '量化与摇摆':'Quantize & Swing','量化强度':'Quantize strength','摇摆':'Swing','音尾':'Note ends',
  '保留原时长':'Keep duration','同时量化':'Quantize ends too',
  '50% 为均分，增加摇摆会推迟每对网格中的第二拍。':'At 50%, the grid is straight. Raise Swing to delay the second step in each pair.',
  '人性化':'Humanize','时间偏移':'Timing variation','力度偏移':'Velocity variation',
  '在正负范围内微调，时间按各段的实际速度计算。':'Vary timing and velocity in either direction. Timing follows the tempo in each section.',
  '力度压缩与扩展':'Velocity Compression & Expansion','动态范围':'Dynamic range','中心力度':'Center velocity',
  '整体偏移':'Overall offset','最低力度':'Minimum velocity','最高力度':'Maximum velocity',
  '100% 保持原动态。低于 100% 时强弱更接近，高于它时强弱对比更大。':'100% keeps the original dynamics. Lower values narrow the velocity range and higher values widen it.',
  '力度渐变':'Velocity Ramp','起点':'Start','终点':'End','形状':'Shape','直线':'Linear','先慢后快':'Ease in','先快后慢':'Ease out',
  '按音符的起点改变力度，同一拍上的音符保持相同力度。':'Velocity follows the start time of each note. Notes that start together get the same velocity.',
  '扫弦':'Strum','方向':'Direction','交替':'Alternating','相邻间隔':'Note spacing','每音力度变化':'Velocity per step','和弦容差':'Chord tolerance',
  '同轨中接近同时起音的音符组成一组，逐个错开。':'Group notes that start close together on the same track and stagger their attacks.',
  '琶音':'Arpeggiate','往返':'Up and down','发音长度':'Gate','八度数':'Octaves',
  '在每组和弦原有的时间内，按选定顺序交替发声。':'Play notes in the chosen order within each chord’s original duration.',
  '连奏':'Legato','提前抬键':'Gap',
  '同轨同时起音的音符延伸或缩短到下一组起点。最后一组保留原时长。':'Extend or trim each group of notes to the next onset on the same track. The final group keeps its duration.',
  '整理重叠':'Remove Overlaps',
  '同轨同音高的重复音合为一枚，保留较大力度和较长时值。相邻音的抬键时间截到下一次起音。':'Merge duplicate notes of the same pitch on each track, keeping the higher velocity and longer duration. Trim overlaps at the next onset.',
  '时间反转':'Reverse Time','按所选音符的时间范围左右翻转，保留每个音符的时长。':'Reverse the selection in time while keeping each note’s duration.',
  '音高镜像':'Invert Pitches','中心音':'Pivot note',
  '围绕中心音上下翻转，超出的部分限制到 MIDI 音域。':'Mirror notes around the pivot pitch and limit the result to the MIDI range.',
  '对齐调内音':'Snap to Scale','参考调性':'Key','等距时':'On ties','向上':'Move up','向下':'Move down',
  '将调外音移到相邻调内音。跳过鼓组并保留工程调性。':'Move out-of-key notes to the nearest scale tone. Drums and the project key stay unchanged.',
  '音符处理':'Note Tools','处理方式':'Operation','原始与处理后音符预览':'Preview original and processed notes',
  '灰色 · 原音符':'Gray · Original notes','试听':'Preview','换一组':'Randomize Again','取消':'Cancel','选区':'Selection',
  '处理后':'Result','停止':'Stop','可撤销':'You can undo this',
  '高亮调内音':'Highlight Scale Notes','画笔和拖动吸附调内音':'Snap Drawn and Dragged Notes to Scale','Alt 暂停':'Alt to bypass',
  '只看已用音高':'Show Used Pitches Only','对齐调内音…':'Snap to Scale…','工程调性…':'Project Key…','插入调号…':'Insert Key Signature…','播放头':'Playhead',
  '编辑超出时间范围':'Edit falls outside the time range','最低力度不能高于最高力度':'Minimum velocity cannot exceed maximum velocity',
  '琶音过长，请分段处理或降低密度':'Arpeggio is too long. Process smaller sections or use fewer steps.',
  '请将播放头或剪刀放在音符内部':'Place the playhead or scissors inside a note',
  '请选择同一轨道上的同音高音符':'Select notes of the same pitch on one track',

  // Drum step sequencer
  '请先关联可用的音色库':'Link an available SoundFont first',
  '这个预设在当前移调下没有可用采样':'This preset has no samples at the current transposition',
  '大鼓':'Bass drum','底鼓':'Kick','边击':'Side stick','军鼓':'Snare','拍手':'Clap','电军鼓':'Electric snare',
  '高音刷击':'High brush tap','低音刷击':'Low brush tap','画圈刷奏':'Brush swirl',
  '默认两拍一圈，音符时值决定圈长':'Note length sets the swirl duration. Two beats by default.',
  '低筒鼓':'Low floor tom','闭镲':'Closed hi-hat','中低筒鼓':'High floor tom','踏镲':'Pedal hi-hat','低嗵鼓':'Low tom',
  '开镲':'Open hi-hat','中嗵鼓':'Low-mid tom','高嗵鼓':'Hi-mid tom','强音镲':'Crash','叮叮镲':'Ride',
  '鼓组步进':'Drum Sequencer','上一小节':'Previous bar','下一小节':'Next bar','每拍步数':'Steps per beat',
  '全部鼓件':'All drums','常用鼓件':'Main drums','连画':'Paint','清空本小节':'Clear Bar','音高 · 采样':'Pitch · Sample',
  '轻触切换，滑动滚动。开启连画后滑动可一次写入多个鼓点。':'Tap to toggle a step or swipe to scroll. Turn on Paint to draw several hits in one swipe.',

  // MIDI messages and harmony
  'MIDI 同刻顺序有误':'Invalid MIDI event order at the same tick','MIDI 同刻位置':'MIDI tick position','MIDI 同刻顺序':'MIDI event order at the same tick',
  '大调':'Major','小调':'Minor','节拍器时钟':'MIDI clocks per click','记谱单位':'Notation unit',
  '事件列表格式错误':'Invalid event list format','事件位置':'Event position','变速':'Tempo change','变拍分母错误':'Invalid time signature denominator',
  '变拍':'Meter change','MIDI 通道':'MIDI channel','未知 MIDI 事件':'Unknown MIDI event','弯音':'Pitch Bend',
  '事件数值':'Event value','事件编号':'Event number','调制':'Modulation','滑音时间':'Portamento Time','数据 MSB':'Data Entry MSB',
  '音量':'Volume','声像':'Pan','表情':'Expression','数据 LSB':'Data Entry LSB','数据增一':'Data Increment','数据减一':'Data Decrement','延音':'Sustain','滑音':'Portamento',
  '滑音时间低位':'Portamento Time LSB','滑音起点':'Portamento Source','力度低位':'Velocity LSB',
  '选择延音':'Sostenuto','柔音':'Soft Pedal','共振':'Resonance','释放':'Release','起音':'Attack','亮度':'Brightness',
  '混响':'Reverb','合唱':'Chorus','全部静音':'All Sound Off','复位控制器':'Reset All Controllers','本机控制':'Local Control','全部抬键':'All Notes Off',
  '全通道模式关':'Omni Mode Off','全通道模式开':'Omni Mode On','单音模式':'Mono Mode On','复音模式':'Poly Mode On',
  '复音触后':'Poly Aftertouch','通道触后':'Channel Pressure','音色切换':'Program Change','速度':'Tempo','拍号':'Time Signature','力度':'Velocity',
  '大三和弦':'Major triad','小三和弦':'Minor triad','减三和弦':'Diminished triad','增三和弦':'Augmented triad',
  '大七和弦':'Major seventh','小七和弦':'Minor seventh','属七和弦':'Dominant seventh','大六和弦':'Major sixth',
  '减七和弦':'Diminished seventh','半减七和弦':'Half-diminished seventh','挂二和弦':'Suspended second','挂四和弦':'Suspended fourth',
  '第一转位':'1st inversion','第二转位':'2nd inversion','第三转位':'3rd inversion',
  '演奏':'Live','含延音':'With sustain','按键':'Held keys','回放':'Playback','未同时发声':'No overlap','(省5)':'(no 5th)','音不全':'Incomplete','待确认':'Uncertain',

  // Automation lanes and event list
  '音色':'Preset','收起':'Collapse','展开':'Expand','右键切换':'Right-click to switch',
  '精确渐变…':'Set Ramp…','弯音范围…':'Pitch Bend Range…','编辑速度…':'Edit Tempo…',
  '当前音轨':'Current Track','有数据':'Has data','已有数据':'Has data','演奏与音色':'Performance & Presets',
  '复音触后…':'Poly Aftertouch…','按键触后':'Key Pressure','MIDI 音高':'MIDI note','其他 CC…':'Other CC…',
  '控制器编号':'Controller number','其他控制器与按键':'Other Controllers & Keys','整个工程':'Project',
  '变速与变拍列表':'Tempo & Meter Changes','MIDI 事件列表':'MIDI Event List','控制曲线与 MIDI 事件':'Automation and MIDI events',
  '半音':'Semitones','开':'On','关':'Off','切换曲线':'Switch Lane',
  '右键编辑':'Right-click to edit','拖出渐变':'Drag to draw a ramp','点击添加':'Click to add',
  '请先结束录制':'Stop recording first','渐变':'Ramp','开始拍':'Start beat','结束拍':'End beat',
  '起始值':'Start value','结束值':'End value','平滑 S 形':'Smooth S-curve',
  '同一通道的音轨共用曲线。':'Tracks on the same channel share this curve.',
  '应用渐变':'Apply Ramp','结束拍要大于开始拍':'The end beat must be later than the start beat.',
  '弯音范围':'Pitch Bend Range','起始拍 · 0 为曲首':'Start beat · 0 is the start of the song','上下各多少半音':'Semitones up and down',
  '从此处生效，直至下一次范围变化。写入标准 RPN 0，保留原弯音曲线。':'Applies here until the next range change. Writes standard RPN 0 and keeps the existing pitch bend curve.',
  '同一通道的各轨共用。':'All tracks on this channel share the range.',
  '弯音回正':'Center Pitch Bend','复位':'Reset','编辑事件':'Edit Event','添加事件':'Add Event','删除事件':'Delete Event',
  '选择曲线':'Choose Lane','事件列表':'Event List','速度变化':'Tempo Change','调号':'Key Signature','音符':'Notes',
  '段落标记':'Section Marker','控制器':'Controller','工程起点':'Project start','位置 · 从第 0 拍开始':'Position · Beats start at 0',
  '调性':'Key','和弦建议和调内音高亮会跟随调号。已有音符保持原来的音高。':'Chord suggestions and scale highlights follow the key signature. Existing notes keep their pitches.',
  '每小节拍数':'Beats per bar','拍长':'Beat unit','名称':'Name','音高':'Pitch','按键时长 · 拍':'Key duration · beats','抬键力度':'Release velocity',
  'Program · 从 0 开始':'Program · Starts at 0','数值':'Value','通道事件':'Channel Events','速度、拍号与调号':'Tempo, Meter & Key',
  '标记':'Markers','控制器 CC':'Control Change','自由':'Free','自动通道':'Auto channel','工程':'Project',
  '筛选消息':'Filter messages','所有事件':'All Events','新增类型':'Event type to add','添加':'Add','定位到此处':'Move playhead here',
  '删除':'Delete','没有事件。选择类型，在播放头处添加。':'No events yet. Choose a type to add one at the playhead.',
  '上一页':'Previous','下一页':'Next',

  // Splits, layers and mixer
  '请先结束录音':'Stop recording first','音色库尚未就绪':'The SoundFont is still loading',
  '分区与音色':'Zones & Presets','启用键盘分区':'Enable keyboard zones','左右分区':'Split Keyboard','全域叠奏':'Layer All',
  '勾选参与演奏的音轨，拖动色条两端划分音域。重叠区同时发声，录音按轨保存。':'Select tracks and drag the ends of each bar to set its key range. Overlapping zones play together and record to separate tracks.',
  '音轨':'Tracks','新轨音色':'New track preset','添加音轨':'Add Track','试听本轨':'Preview Track','本轨音色恢复默认':'Reset this track’s tone settings',
  '音域':'Key range','最低音':'Lowest note','最高音':'Highest note','最小力度':'Minimum velocity','最大力度':'Maximum velocity',
  '原音':'Default','仅演奏当前音轨':'Play current track only','启用':'Enable',
  '左右分区最多可以划分 128 轨':'You can split the keyboard across up to 128 tracks',
  '该音区内的试听键没有对应采样':'There is no sample for the preview key in this zone',
  '中':'C','拖动调整，双击复位，聚焦时可用滚轮':'Drag to adjust, double-click to reset, or scroll while focused',
  '静音':'Mute','独奏':'Solo','分区':'Zones','在控制区编辑音量、声像或效果发送':'Edit volume, pan or effect sends in the automation lane',
  '自动化':'Automation','重置这一轨的混音':'Reset this track’s mix','当前轨已隐藏':'Track hidden',
  '移调':'Transpose','微调':'Fine Tune','延迟':'Delay','音分':'Cents','起音延迟':'Attack Delay','释放时间':'Release Time','滤波亮度':'Filter Brightness',

  // Recording and takes
  '叠录':'Overdub','区间替换':'Replace','多遍择优':'Loop Takes',
  '保留已有音符。开启 A–B 循环后，每一圈都会叠加。':'Keep existing notes. When A–B looping is on, each pass adds another layer.',
  '到 B 自动停止，提前结束也会替换整个 A–B。没有新音符时保留原音符。':'Recording stops at B. Stopping early still replaces the whole A–B range. If you record no new notes, the original stays intact.',
  '在 A–B 循环录制，每一遍独立保存。停止后可以逐遍试听，选择要保留的一遍。':'Record each pass through A–B as a separate take. Stop to preview the takes and choose one.',
  '结束录制':'Stop Recording','录制':'Record','右键设置':'Right-click for settings','录制 / 完成录制':'Start or stop recording',
  '替换录音':'Replacement Take','录音设置':'Recording Settings','A 起拍':'A · Start beat','B 终点':'B · End beat',
  '预备拍':'Count-in','直接录制':'No count-in','1 小节':'1 bar','2 小节':'2 bars','录音量化':'Input quantize',
  '跟随卷帘吸附':'Use piano roll snap','关闭，保留原始时间':'Off · Keep original timing','录音版本':'Takes','应用设置':'Apply Settings',
  '量化仅调整新录音符的起止时间。':'Quantize adjusts only the start and end times of newly recorded notes.',
  '点红圆开始。完成后恢复叠录，备选版本保存在工程 JSON 中。':'Click the red circle to start. Overdub resumes when you finish. Alternate takes are saved in the project JSON.',
  'B 终点至少要比 A 起拍晚 1/16 拍。':'B must be at least 1/16 beat after A.',
  '还没有区间录音':'No takes recorded in a range yet','选择录音':'Choose Take','音轨与录音区间':'Track and recording range',
  '点播放按钮试听，选中一遍后点「采用」。原录音和其他版本都会保留。':'Click Play to preview a take, select it, then click Use Take. The original and all other takes stay available.',
  '关闭':'Close','采用':'Use Take','已采用':'In use','未录入内容，原录音已保留':'Nothing recorded. The original take is unchanged.',
  '替换录音完成 · 可从录音版本恢复':'Recording replaced · Restore the original from Takes',
  '找不到所选录音':'Selected take not found','请重新打开录音列表':'Reopen the take list','切换前的编辑':'Edits Before Switching',
  '备选录音太多，请先导出工程':'Too many alternate takes. Export the project first.',
  '请先设置 A–B 录音区间':'Set an A–B recording range first','原录音':'Original Take','录音组格式有误':'Invalid take group format',
  '录音起点':'Recording start','录音终点':'Recording end','缺少录音版本':'Missing takes','录音选择':'Selected take',
  '录音内容有误':'Invalid take data','录音超出区间':'Take falls outside the recording range','录音':'Recording',

  // Piano roll, sections and session
  '网格与量化':'Grid & Quantize','已折叠音高':'Used pitches only','调内吸附':'Snap to scale',
  '已折叠音高 · 网格与量化':'Used pitches only · Grid & Quantize','调内吸附 · 网格与量化':'Snap to scale · Grid & Quantize',
  '已折叠音高 · 调内吸附 · 网格与量化':'Used pitches only · Snap to scale · Grid & Quantize',
  '拖动划定循环 · 双击清除':'Drag to set the loop · Double-click to clear',
  '拖出力度渐变 · Alt 弯曲':'Drag for a velocity ramp · Hold Alt to curve it',
  '点击选用 · 双击适配音域':'Click to select · Double-click to fit the pitch range','点击试听':'Click to preview','滚轮移音域':'Scroll to shift the range',
  '在左侧显示音轨后即可编辑':'Show a track on the left to edit it',
  '区间需要有效的起点和终点':'Enter a valid start and end for the range',
  '起拍应为非负数，重复次数应在 1–64 之间':'Start at beat 0 or later and enter 1–64 repeats',
  '一次处理的事件过多，请分段编排':'Too many events. Arrange a smaller section at a time.',
  '片段超出工程时间范围':'Clip falls outside the project timeline','已暂停区间循环，保留 A–B 范围':'Loop paused · A–B range kept',
  '播放位置由外部 MIDI 时钟控制':'Position is controlled by the external MIDI clock',
  '请先结束练习，再更改 A–B 循环':'End practice before changing the A–B loop',
  '练习中只能定位到练习范围内':'Jump limited to the practice range',
  '循环':'Loop','段落':'Section','段落与片段':'Sections & Clips','范围':'Range','起拍':'Start beat','定位':'Locate',
  '拖动区间设置目标起拍，按 Alt 暂时跳过吸附':'Drag the range to set the destination beat. Hold Alt to bypass snap.',
  '选择音符':'Select Notes','移除标记':'Remove Marker','目标起拍':'Destination beat','复制次数':'Copies',
  '同时处理控制曲线和换音色事件':'Include automation and program changes',
  '拖动上方色块选择目标拍。按起音归属片段，复制或移动时与目标音符合并。速度、拍号和其他标记保留在原位。':'Drag the bar above to choose the destination beat. Clips include notes that start inside them. Moved or copied notes merge with existing notes. Tempo, meter and other markers stay in place.',
  '移动一次':'Move Once','＋ 选区':'+ Selection','＋ 当前小节':'+ Current bar','全部音轨':'All Tracks',
  '全部音轨 · 段落':'All Tracks · Section','更新标记':'Update Marker','保存标记':'Save Marker','请先更新标记':'Update the marker first',
  '此音高或力度没有可用分区':'No zone matches this pitch and velocity','请选择可用的音色':'Choose an available preset',
  '该音色未覆盖此音高或力度':'This preset does not cover this pitch or velocity',
  '请先加载音色库':'Load a SoundFont first','请先录制或添加音符':'Record or add notes first','已保存 128 遍循环录音':'Saved 128 loop takes',

  // Hardware MIDI
  'MIDI 发送中断':'MIDI transmission interrupted','MIDI 输出':'MIDI output','分区 MIDI 输出':'Zone MIDI output',
  '自动':'Auto','鼓组':'Drums','10 · 鼓组':'10 · Drums','等待 MIDI 输入设备':'Waiting for MIDI input','连接 MIDI 设备':'Connect a MIDI device',
  '当前浏览器不支持 Web MIDI，请使用支持的浏览器':'Web MIDI is unavailable here. Use a browser that supports it.',
  '未获得 MIDI 访问权限，电脑键盘仍可演奏':'MIDI access denied. You can still play with the computer keyboard.',
  'MIDI 设备':'MIDI Devices','当前音轨通道':'Current track channel',
  '设为相同通道的音轨共用控制消息。第 10 通道通常用于鼓组。':'Tracks on the same channel share control messages. Channel 10 is usually for drums.',
  '输入':'Input','全部输入':'All inputs','接收方式':'Input routing','当前轨':'Current Track','按通道分轨录制':'Record by channel',
  '输出':'Output','仅本机合成':'Local synth only','同时发送实时演奏音符':'Also send live notes',
  '同时透传演奏控制':'Also send live controls',
  '弯音、触后、踏板、松键力度及常用控制器。请先选择输出并开启实时音符。':'Pitch bend, pressure, pedals, release velocity and common controls. Choose an output and enable live notes first.',
  '按通道分轨时，录制会自动添加缺少的通道。外部输出会发送音符与控制器，接入设备前请避免 MIDI 回路。':'Recording by channel creates tracks for missing channels. External output sends notes and controller messages. Check for MIDI feedback loops before connecting.',
  '学习目标':'Learn target','取消学习':'Cancel Learn','学习 CC':'Learn CC','转动硬件控制器…':'Move a hardware control…',
  '延迟时间':'Delay','反馈':'Feedback','延迟强度':'Echo mix','混响衰减':'Decay','预延迟':'Pre-delay','混响强度':'Reverb mix','主音量':'Master volume',
  '学习后，该 CC 在本次会话控制对应效果，不写入音轨。':'The mapped CC controls the effect for this session and stays out of the recorded track.',
  '连接支持 Web MIDI 的设备后，可以按通道录制、选择外部输出或将硬件旋钮绑定至效果器。':'Connect a Web MIDI device to record by channel, choose an external output, or map hardware knobs to effects.',
  '断开设备':'Disconnect','连接设备':'Connect','完成':'Done',

  // Standalone units and fragments can also appear in compact controls.
  '拍':'beat','小节':'bar','轨':'track','步':'step','遍':'take','第':'No.','音':'note','个音符':'notes','事件':'events','个片段':'clips','项':'items',
  '已选':'Selected','已剪切':'Cut','已复制':'Copied','等分':'divisions','每拍':'Per beat','通道':'Channel','到':'to','已设置':'Set',
  '轨参与':'tracks enabled','，其中':', including','轨被静音或隐藏':'muted or hidden tracks',
  '录制中 ·':'Recording ·','拍　·':'beats ·','个片段 ·':'clips ·','·　拖动移动，Alt 拖动复制，双击编辑':'· Drag to move, Alt-drag to copy, double-click to edit',
  '拍　·　Esc 取消':'beats · Esc to cancel','处理后 ·':'Result ·','音，可撤销':'notes · You can undo this',
  '点击或拖动写入、擦除 · 滚轮调力度 · Shift 重音 ·':'Click or drag to toggle · Scroll for velocity · Shift for accents ·',
  '· 第':'· No.','· 力度':'· Velocity','小节 ·':'bar ·','· 点击':'· Click to','，右键切换':', right-click to switch','· 已有数据':'· Has data',
  '半音  (':'st  (','· 右键编辑':'· Right-click to edit','· 拖出渐变':'· Drag to draw a ramp','· 点击添加':'· Click to add',
  '。从第 0 拍开始计数，替换区间内的同类事件。':'. Beats start at 0. This replaces events of the same type in the range.',
  '弯音范围 ·':'Pitch Bend Range ·','拍　力度':'beats　Velocity','延音 +':'Sustain +','当前轨已隐藏 ·':'Track hidden ·',
  '录制 ·':'Record ·','· 右键设置':'· Right-click for settings','· 点红圆开始':'· Click the red circle to start',
  '拍 · 录音组':'beats · Take group','音符 ·':'notes ·','· 可撤销':'· You can undo this',
  '已折叠音高 ·':'Used pitches only ·','调内吸附 ·':'Snap to scale ·','拍 · 第':'beats · Bar','拍  ·  力度':'beats  ·  Velocity','音 ·':'notes ·',
  '· 点击选用 · 双击适配音域':'· Click to select · Double-click to fit the pitch range','· 点击试听':'· Click to preview',
  '· 点击试听 · 滚轮移音域':'· Click to preview · Scroll to shift the range','完成 ·':'Done ·','个音符，可撤销':'notes · You can undo this',
  'MIDI 发送中断 ·':'MIDI transmission interrupted ·','MIDI 输出 ·':'MIDI output ·','分区 MIDI 输出 ·':'Zone MIDI output ·','· 鼓组':'· Drums','已学习 CH':'Mapped CH',

  // Help is split at links, keyboard shortcuts and disclosure controls.
  '许可全文':'Full License','演奏与编辑':'Playing & Editing',
  '第一次试琴':
    'First steps',
  '按':
    'Press',
  '播放或暂停。默认随机载入一首乐曲，本地草稿单独保留。载入时按播放会在就绪后开始，再按一次或点停止可取消。点「曲库」或工程名菜单中的「云端工程库」，可试听、跳到独奏、打开可编辑副本或下载 MIDI。映射一按':
    'to play or pause. KeyMidi opens a random song by default and keeps local drafts separate. Press Play during loading to start when ready. Press it again or click Stop to cancel. Click Library or choose Cloud Library from the project menu to preview a song, jump to a solo, open an editable copy or download the MIDI file. With keyboard layout 1, press',
  '播放或暂停。默认随机载入一首乐曲，本地草稿单独保留。载入时按播放会在就绪后开始，再按一次或点停止可取消。点「曲库」或工程名菜单中的「内置工程库」，可试听、跳到独奏、打开可编辑副本或下载 MIDI。映射一按':
    'to play or pause. KeyMidi opens a random song by default and keeps local drafts separate. Press Play during loading to start when ready. Press it again or click Stop to cancel. Click Library or choose Built-in Library from the project menu to preview a song, jump to a solo, open an editable copy or download the MIDI file. With keyboard layout 1, press',
  '试弹 C 大三和弦。按住空格延音，点击「延音」锁定。点「释放」立即停音。':
    'to play a C major triad. Hold Space for sustain or click Sustain to latch it. Click Release to silence all notes.',
  '跟着《I Got Rhythm》练习':
    'Play along with I Got Rhythm',
  '点曲名旁的段落名跳到第 63 小节「吉他独奏」。选「主奏吉他」轨，打开「曲线 → 弯音」看推弦。切到「音量」或「表情」看强弱变化。想自己接一段，先将主奏吉他静音，再新建音轨跟着伴奏录音。':
    'Click the section name next to the song title and jump to Guitar Solo at bar 63. Select Lead Guitar and open Curves → Pitch Bend to see the bends. Switch to Volume or Expression to see the dynamics. To record your own solo, mute Lead Guitar and add a new track.',
  '第 95 小节起，管乐与鼓组各接一小节。第 103 小节主题再现。点左侧的 S 独听一轨，再点恢复。乐队工程可保存为 JSON、MIDI 或 WAV。':
    'From bar 95, the horns and drums trade one-bar phrases. The theme returns at bar 103. Click S to solo a track and click again to hear the band. Save the project as JSON or export MIDI or WAV.',
  'George Gershwin 作曲。旋律取自 New World Music 1930 年出版的':
    'Music by George Gershwin. The melody comes from ',
  '原谱第 2–5 页':
    'pages 2–5 of the original score',
  '。本版重新编配九个声部并创作吉他独奏，使用内置音色实时合成。':
    ', published by New World Music in 1930. This nine-part arrangement includes an original guitar solo and plays in real time with the built-in SoundFont.',
  '点左上角的工程名，选择「新建工程」。选择演奏音色，点红圆录制，点方块结束并归位。原有音轨会同步回放，选用新音色时保留已有录音。左侧轨名再点一次可换整轨音色。':
    'Click the project name in the upper left and choose New Project. Choose a preset, click the red circle to record and click the square to stop and rewind. Existing tracks play along. Choosing another preset keeps previous recordings. Click the selected track name again to change the preset for the whole track.',
  '右上方可切换「编曲」和「演奏」。演奏时，「音流」里回放音符向下落到琴键，弹奏音符从琴键向上升。切到「滑奏」后，在彩色音带上滑动，越往右音越高，越往上力度越强。点「控制台」调整效果器、映射、MIDI 和力度。点击时间码切换小节和秒数。':
    'Switch between Arrange and Perform in the upper right. In Note Flow, playback notes fall toward the keys and notes you play rise from them. In Glide, slide right for higher notes and up for stronger attacks. Open Console to adjust effects, key mapping, MIDI and velocity. Click the time display to switch between bars and seconds.',
  '弯音、音量与精确渐变':
    'Pitch bend, volume and precise ramps',
  '卷帘上方点「曲线」，窄屏可点力度旁的箭头。绿点标出已有数据的项目。力度改变每次起音，音量 CC 7 还会改变正在响的音。亮点随播放头显示当前数值。':
    'Click Curves above the piano roll. On smaller screens, use the arrow beside Velocity. Green dots mark lanes with data. Velocity sets the attack of each note. Volume (CC 7) also affects notes already sounding. The bright dot shows the value at the playhead.',
  '点空白加点，横拖画渐变。拖动点可修改位置与数值，按 Shift 从已有点画渐变。滚轮微调，右键编辑或删除，Esc 放弃整笔。弯音悬停时显示半音数。':
    'Click empty space to add a point or drag horizontally to draw a ramp. Drag a point to change its time and value. Shift-drag from a point to start a ramp there. Scroll for fine adjustments, right-click to edit or delete, or press Esc to cancel the stroke. Hover over a bend to see its size in semitones.',
  '再点「曲线」可输入精确渐变的起止拍、数值和形状，拍位从 0 开始。也可以右键选择起点。选弯音后再次打开曲线菜单，「弯音范围」可以输入半音数并写入标准 RPN 0。「弯音回正」在这个位置写入 0。同通道的轨道共用控制器。':
    'Reopen Curves to set the start and end beats, values and shape of a ramp. Beats start at 0. You can also right-click to choose the start point. In the Pitch Bend lane, open Curves → Pitch Bend Range to set the range in semitones using standard RPN 0. Center Pitch Bend writes 0 at this position. Tracks on the same channel share controllers.',
  '本地工程库与历史':
    'Local library and version history',
  '点工程名或「保存」打开本地工程库。保存版本时可写备注、另存副本和保留已用音色。旧版本可以单独打开或恢复为新版本。已归档的工程可移回。':
    'Click the project name or Save to open the Local Library. When saving a version, you can add a note, save a copy and keep the SoundFonts in use. Open older versions separately or restore one as a new version. You can also restore archived projects.',
  '自动草稿最多保留最近 8 份。需要延续上次进度时，在工程名菜单开启「启动时优先恢复草稿」。所有数据只存于当前浏览器，重要工程请另存 JSON 和原始音色文件。':
    'KeyMidi keeps up to eight recent drafts. Turn on Restore Draft on Startup in the project menu to pick up where you left off. Drafts are stored only in this browser. Back up important projects as JSON and keep the original SoundFont files.',
  '键盘分区与叠奏':
    'Keyboard splits and layers',
  '右键琴键上方的音色名，或从混音台进入「分区」。选「左右分区」或「全域叠奏」，拖动色条两端设置音域。重叠部分同时触发，按力度上下限分层。键底颜色显示可触发的轨道。':
    'Right-click the preset name above the keyboard or open Zones from the Mixer. Choose Split Keyboard or Layer All, then drag the ends of each bar to set its key range. Overlapping zones play together. Set velocity limits to trigger different layers. Colors along the bottom of each key show which tracks it can play.',
  '点轨名选中要调整的音色。起音、释放、滤波亮度和共振只影响该轨的合成和音频导出。每层分别录音，回放沿用已录入的音轨。外接 MIDI 的按通道分轨优先。':
    'Click a track name to adjust its sound. Attack, release, filter brightness and resonance affect only that track’s local synthesis and audio export. Each layer records to a separate track. Playback uses the recorded tracks. Recording external MIDI by channel takes priority over zones.',
  '录音设置与多遍择优':
    'Recording settings and loop takes',
  '右键录音键，或从循环键旁的箭头进入「录音设置」。可以设置预备拍、录音量化网格与强度。应用后再点录制。':
    'Right-click Record or use the arrow beside Loop to open Recording Settings. Set the count-in, input quantize grid and strength. Apply the settings, then click Record.',
  '叠录会保留已有内容。区间替换录完自动停止，提前结束也按整个 A–B 替换。多遍择优逐圈保留，停止后试听并选择其中一遍。在「录音版本」可切回原录音。备选版本随 JSON 保存。':
    'Overdub keeps existing notes. Replace stops at B and replaces the entire range even if you stop early. Loop Takes saves each pass separately. Stop to audition the takes and choose one. Open Takes to return to the original. Project JSON includes alternate takes.',
  '多轨片段':
    'Split tracks and clips',
  '点音轨上方的视图按钮。选「合轨」在同一卷帘查看所有音符，音轨保持独立。选「分轨」把各声部分成独立卷帘，时间尺共享。点左侧轨名选择音轨，双击轨名恢复音域。直接框选、画音、拖动和改力度，滚动每轨的小键盘可调整该轨音域。按住 Ctrl 或 ⌘ 滚动缩放时间，加 Shift 缩放轨高。':
    'Use the view button above the tracks. Overlay shows all notes in one piano roll while keeping the tracks separate. Split gives each part its own piano roll with a shared ruler. Click a track name on the left to select it or double-click to fit its pitch range. Select, draw and drag notes or edit velocity directly. Scroll over a track’s keyboard to change its pitch range. Ctrl/⌘-scroll to zoom in time. Add Shift to adjust track height.',
  '在视图按钮中选「片段」。拖中央移动或换轨，按 Alt 拖动复制，拖两端裁剪。Shift 多选。点时间尺定位后用剪刀分割，同轨多选可拼接。双击打开卷帘。右键查看更多操作。':
    'Choose Clips from the view button. Drag a clip to move it in time or to another track. Alt-drag to copy, drag an edge to trim, or Shift-click to select more clips. Click the ruler and use the scissors to split at the playhead. Join multiple clips on the same track. Double-click to open the piano roll or right-click for more actions.',
  '⌘ / Ctrl D 重复，⌘ / Ctrl L 循环试听。旧内容按小节显示，长音跟随起音。目标有片段时不会覆盖。⌘ / Ctrl Z 撤销。':
    'Press ⌘/Ctrl+D to duplicate or ⌘/Ctrl+L to preview a loop. Existing material appears in bars. Long notes stay with the bar where they start. Clips never overwrite other clips. Press ⌘/Ctrl+Z to undo.',
  '琴键与音轨':
    'Keyboard and tracks',
  '按住鼠标或手指滑过键盘可连续演奏。键上的短线标出同一采样分区。映射一的中央 C 在 Z，映射二在 R。无选区时，↑ ↓ 调八度，← → 调半音。用 MIDI 按钮可接入支持 Web MIDI 的设备。':
    'Hold and slide across the keys with a mouse or finger to play continuously. Short lines mark keys in the same sample zone. Middle C is Z in layout 1 and R in layout 2. With no selection, use ↑ ↓ for octaves and ← → for semitones. Click MIDI to connect a Web MIDI device.',
  '悬停轨道突出显示音符。点击图标或眼睛可隐藏并静音，右键只显示这轨，再次右键全部显示。拖入列表调顺序，拖出编辑区切换演奏音色。M 单独静音，S 独奏。':
    'Hover over a track to highlight its notes. Click its icon or eye to hide and mute it. Right-click to show just that track, then right-click again to show all. Drag within the list to reorder tracks or outside the editor to play a track’s preset. M mutes a track and S solos it.',
  '区间循环和快速剪辑':
    'Range looping and quick edits',
  '在时间尺顶部 A–B 区域拖出循环，拖两端调整，拖中间移动，双击清除。下层时间尺保留定位。Ctrl / ⌘ + L 循环选区。点循环旁的箭头可设置区间和预备拍。有区间并开启循环时，录制会逐圈叠加。':
    'Drag across the A–B strip above the ruler to set a loop. Drag either end to resize, drag the middle to move, or double-click to clear. Use the lower ruler to move the playhead. Ctrl/⌘+L loops the selection. The arrow beside Loop opens range and count-in settings. In Overdub, each pass adds another layer.',
  '用剪刀点音符切割。在「音符」中合并、静音、选择同音高和渐变。Ctrl / ⌘ + D 连续复制，Shift + Alt 拖动复制。按住 Shift 拖动力度区画渐变，按 Alt 改为曲线。':
    'Click a note with the scissors to split it. Open Notes to join or mute notes, select matching pitches or create a ramp. Press Ctrl/⌘+D to duplicate repeatedly or Shift+Alt-drag to copy. Shift-drag in the velocity lane to draw a ramp. Hold Alt to bend the curve.',
  '拖动、框选与力度':
    'Dragging, selection and velocity',
  '双击空白或用画笔添加。鼠标输入工具按住多久就写多长，移出半行改为框选。点击已选音符取消单选，按住 Ctrl、⌘ 或 Shift 加选或减选。按下拖动的那枚音符是移动基准，拖左右边缘按比例拉伸选区。Esc 取消拖动。':
    'Double-click empty space or use the pencil to add a note. With the mouse input tool, hold to set note length. Moving half a row switches to box selection. Click a selected note to deselect it. Hold Ctrl, ⌘ or Shift to add or remove notes. The note you grab anchors the move. Drag either edge to stretch the selection proportionally. Esc cancels the drag.',
  '光标停在已选音符上滚轮调力度，每格 5，范围 0 到 100。越轻越透明，零力度静音。Shift 加滚轮可到 127，也能拖下方力度条或用右键菜单输入数值、切换音色。':
    'Scroll over a selected note to adjust velocity in steps of 5 from 0 to 100. Softer notes look more transparent and zero velocity silences a note. Shift-scroll to reach 127. You can also drag the velocity bars below or right-click to enter a value or change presets.',
  '有选区时 ↑ ↓ 移半音，← → 移四分之一拍，按 Shift 改成半拍。Delete 删除。⌘ 或 Ctrl 搭配 A、C、X、V、Z、Y 分别全选、复制、剪切、粘贴、撤销、重做。':
    'With notes selected, ↑ ↓ moves by a semitone and ← → moves by a quarter beat. Hold Shift for half-beat steps. Delete removes notes. Use ⌘ or Ctrl with A, C, X, V, Z or Y to select all, copy, cut, paste, undo or redo.',
  '时间轴、网格与效果器':
    'Timeline, grid and effects',
  '单击空白或拖动时间尺定位，Home 回到开头。滚轮上下浏览，Shift 滚轮横移，Ctrl 或 ⌘ 加滚轮围绕鼠标缩放时间，再加 Shift 缩放音高。小屏幕可在「… → 时间轴缩放」里放大、缩小或适应工程范围。':
    'Click empty space or drag on the ruler to move the playhead. Home returns to the start. Scroll vertically or Shift-scroll horizontally. Ctrl/⌘-scroll to zoom in time around the pointer. Add Shift to zoom in pitch. On small screens, open … → Timeline Zoom to zoom in, zoom out or fit the project.',
  '点磁铁开关吸附，悬停或点旁边的拍数调精度和灵敏度。50% 对齐最近网格，按 Alt 拖动临时忽略吸附。悬停或右击节拍器调音量。速度、拍号和演奏力度都能用滚轮改。':
    'Click the magnet to toggle snapping. Hover over or click the beat value beside it to set the grid and sensitivity. At 50%, notes snap to the nearest grid line. Hold Alt while dragging to bypass snap. Hover over or right-click the metronome to adjust its volume. Scroll to change tempo, time signature or playing velocity.',
  '点击选中参数条后可用滚轮调节，也可直接拖动。按 Shift 微调，双击复位。':
    'Drag a control to adjust it, or click it first and scroll. Hold Shift for fine adjustments. Double-click to reset.',
  '波形与和弦':
    'Waveforms and chords',
  '紫色是演奏和试听，青色是工程回放。点图例只切换波形显示，点击波形放大并沿曲线查看采样值。图中显示混响和主音量前的信号。':
    'Purple shows live playing and previews. Teal shows project playback. Click a legend item to toggle its waveform without changing the audio. Click the waveform to enlarge it and follow the trace to inspect sample values. The display shows the signal before reverb and master volume.',
  '点底部和弦区查看按键、含延音、回放或选区的各自候选。缺音和多解时，建议只参考调性。右上角标明来源，琴键上的圆点表示最低音。鼓组不参与分析。和弦名称跟随各轨的半音移调。选择调性后点和弦试听，点 ＋ 在当前播放头插入。建议使用本机音符和调性规则，不连接外部服务。':
    'Click the chord area at the bottom to see possible chords for held keys, sustained notes, playback and the selection. If notes are missing or several chords fit, suggestions use only the key. The source appears at the top right. A dot marks the bass note. Analysis skips drums and respects each track’s transposition. Choose a key, click a chord to preview it, or click + to insert it at the playhead. Suggestions run locally using notes and key signatures.',
  '文件、草稿与兼容性':
    'Files, drafts and compatibility',
  '支持拖入旧版 KeyMidi JSON、标准 MIDI、SF2 或兼容的 SF3。SF3 需要浏览器能够解码库中的压缩采样。保存工程 JSON 保留音轨、速度、效果和预设编号。从工程名菜单可以打开本机最近一次草稿。请另行保留自选音色库，打开工程时再载入相同文件。':
    'Drop in a legacy KeyMidi JSON, standard MIDI, SF2 or compatible SF3 file. SF3 requires a browser that can decode its compressed samples. Project JSON keeps tracks, tempo, effects and preset numbers. Open the most recent local draft from the project menu. Keep custom SoundFonts separately and reload the same files when reopening a project.',
  '在「保存」选择「MIDI 导出设置」核对通道、Bank、Program，按需选择可听音轨或把混音与移调写入 MIDI。直接导出会保留原始音符和控制器。GM 代奏仅在缺少变体时临时选用，写回文件用原编号。':
    'Open Save → MIDI Export Settings to review channels, banks and programs. You can export audible tracks only or apply the mix and transposition to MIDI. Direct export keeps the original notes and controllers. If a preset variation is missing, GM fallback is temporary and export keeps the original numbers.',
  '每轨可以选不同的库，缺失项用内置同编号音色临时代替。MIDI 文件只含演奏和控制数据，其他播放器的音色可能不同。格式 0 合并到一轨，格式 1 分轨，均保留分段速度、拍号和通道消息。':
    'Each track can use a different SoundFont. Missing presets temporarily use matching numbers in the built-in bank. MIDI stores performance and control data, so other players may sound different. Format 0 combines tracks and format 1 keeps them separate. Both preserve tempo and meter changes and channel messages.',
  '导出 WAV 或分轨 ZIP':
    'Export WAV or a stem ZIP',
  '在「保存 → 导出音频…」选整曲、A–B 或所选音符。混音和当前轨各生成一份 WAV。分轨会在 ZIP 中生成对齐的独立 WAV。静音和隐藏轨不参与，开了独奏就只导出独奏轨。':
    'Open Save → Export Audio… and choose the whole song, the A–B range or selected notes. The mix and current-track options each produce one WAV. Stems create a ZIP of time-aligned WAV files. Export skips muted and hidden tracks. If solo is active, only soloed tracks are exported.',
  '尾音为音符释放和效果预留时间。保留效果会写入混响、延迟与合唱。峰值归一化逐文件调整音量，做分轨混音时建议关闭。主音量会影响导出结果。':
    'Leave a tail for note releases and effects. Keep effects to include reverb, delay and chorus. Peak normalization adjusts each file separately. Turn it off to preserve the balance between stems. Master volume affects the export.',
  '所有渲染都在本机进行。导出中途可取消。浏览器没有自动下载时，点「再次保存」即可取回同一份文件。':
    'Audio renders on your device. You can cancel during export. If the browser skips the download, click Save Again to retrieve the same file.',
  '批量处理、步进和编排':
    'Note tools, step sequencing and arranging',
  '「音符 → 音符处理」可预览和试听量化、摇摆、人性化、力度、扫弦、琶音、连奏、重叠整理、反转、镜像及调内音。有选区处理选区，无选区处理当前音轨。试听最长 16 秒。':
    'Open Notes → Note Tools to preview and hear quantize, swing, humanize, velocity changes, strumming, arpeggios, legato, overlap cleanup, time reversal, pitch inversion and scale snapping. Tools affect selected notes or, with no selection, the current track. Audio previews last up to 16 seconds.',
  '从网格或音符菜单开启调性高亮、调内吸附或只看已使用音高。按 Alt 暂停吸附。鼓轨始终保留原音高。':
    'Use the Grid or Notes menu to highlight scale notes, snap to the scale or see used pitches only. Hold Alt to bypass snap. Drum notes keep their original pitches.',
  '点音轨选项打开「鼓组步进」。按行名试听，点按或拖动写入和擦除。Shift 加重，滚轮调整力度。触屏可切换连画。点「应用」后各小节修改一起写入。':
    'Open Drum Sequencer from the track options. Click a row name to audition it. Click or drag to write and erase hits. Hold Shift for accents or scroll to change velocity. On touchscreens, turn on Paint to draw multiple hits. Click Apply to save edits across all bars at once.',
  '从循环菜单选择「段落与片段」。可以保存全轨或单轨的时间范围。拖动色块设目标拍，复制或移动音符。起音在区间内的长音完整保留。控制事件可按需勾选。移除标记保留音符。':
    'Choose Sections & Clips from the Loop menu to save a range for one track or all tracks. Drag the colored bar to set the destination beat, then copy or move the notes. Notes that start inside the range keep their full length. Include control events if needed. Removing a marker keeps the notes.',
  '点曲名旁的段落名，或点工程名选「跳到段落」。列表按时间排列，显示小节号和时间。播放时跳段会继续播放，跳出 A–B 会暂停循环并保留范围。MIDI 保存全轨段落名称与起点，JSON 还保留终点和单轨片段。':
    'Click the section name beside the song title, or choose Jump to Section from the project menu. Sections appear in time order with bar numbers and timestamps. Playback continues after a jump. Jumping outside A–B pauses the loop and keeps its range. MIDI stores section names and start points for all tracks. JSON also stores end points and individual track clips.',
  '音色库与混音台':
    'SoundFonts and the mixer',
  '可一次拖入多个音色库和一个 JSON 工程。选用音色时会记录原库，重新打开工程后拖入原文件即可恢复。音色库名称旁的「…」可批量匹配编号、释放缓存或卸载。':
    'Drop multiple SoundFonts and one JSON project together. Each preset remembers its source bank. Drop in the original files to restore the sounds when reopening a project. Use … beside the SoundFont name to match preset numbers in bulk, clear the cache or unload the bank.',
  '点星标收藏。点喇叭锁定试听对象，在下方分区图上滑动，横向控制音高，纵向控制力度。再次点喇叭解除锁定。':
    'Click the star to add a favorite. Click the speaker to lock a preset for preview, then drag across the zone map below. Move horizontally for pitch and vertically for velocity. Click the speaker again to unlock.',
  '点音轨区域的推子图标调混音。选中轨名，在下方调整声像、调音与效果发送。双击复位。「自动化」打开 MIDI 曲线。混音台调音仅影响本机合成，保留原音符。':
    'Click the faders above the tracks to open the Mixer. Select a track name to adjust pan, tuning and effect sends below. Double-click to reset. Automation opens MIDI curves. Mixer tuning affects local synthesis and keeps the original notes intact.',
  '变速、转调、事件列表与 MIDI 设备':
    'Tempo, key changes, events and MIDI devices',
  '「曲线」下方可以打开事件列表，查看通道消息、音符、速度、拍号和调号。音符变暗的尾段来自踏板。':
    'Open the Event List under Curves to inspect channel messages, notes, tempo, time signatures and key signatures. Dim note tails show pedal sustain.',
  '转调时右键 BPM 或拍号，选择「调号」并添加，填入起始拍。和弦助手跟随播放头，修改调性只影响所在段。画笔按落笔处的调性吸附，已有音符保持原音高。':
    'To change key, right-click BPM or the time signature. Choose Key Signature, click Add and enter the start beat. Chord Assistant follows the playhead. Key changes apply to the current section. The pencil snaps to the key where you start drawing. Existing notes keep their pitches.',
  '右键速度或拍号打开列表。可输入精确拍位，点列表左侧定位。速度框修改播放头所在段。使用控制台中的 MIDI 按钮连接设备、按通道分轨、选择输出或学习 CC。默认不向外部设备发送消息。':
    'Right-click the tempo or time signature to open the list. Enter precise beat positions or click the left column to jump. The tempo field edits the section at the playhead. Click MIDI in the Console to connect a device, record by channel, select an output or learn a CC. External output is off by default.',
  '音色、开源组件与许可':
    'SoundFonts, open source and licenses',
},[
  // Shared units. Compound messages only pass smaller, known UI fields back
  // through I18n.en, so filenames, sample names and user text stay intact.
  [/^(\d+(?:\.\d+)?) 拍$/,(_,n)=>n+(n==='1'?' beat':' beats')],
  [/^1\/(\d+) 拍$/,'1/$1 beat'],
  [/^第 (\d+(?:\.\d+)?) 拍$/,'Beat $1'],
  [/^第 (\d+) 小节$/,'Bar $1'],
  [/^第 (\d+) 步$/,'Step $1'],
  [/^(\d+) (音|音符|个音符|事件|轨|小节|个片段|等分|项)$/,(_,n,unit)=>{
    const word={'音':'note','音符':'note','个音符':'note','事件':'event','轨':'track','小节':'bar','个片段':'clip','等分':'division','项':'item'}[unit];
    return n+' '+word+(n==='1'?'':'s');
  }],
  [/^([A-G][#b]?) 大调$/,'$1 major'],
  [/^([A-G][#b]?) 小调$/,'$1 minor'],
  [/^([+±-]?\d+(?:\.\d+)?) 半音$/,'$1 st'],
  [/^([+-]?\d+) 音分$/,'$1 ct'],
  [/^(已剪切|已复制) (\d+ (?:个音符|个片段))$/,(_,action,qty)=>(action==='已剪切'?'Cut ':'Copied ')+I18n.en(qty)],

  // Clip names and section markers generated by the editor
  [/^(小节|片段|循环|选区|段落|新片段) ((?:\d+)(?: \d+| · \d+)*)$/,(_,word,n)=>
    (word==='小节'?'Bar':word==='片段'?'Clip':I18n.en(word))+' '+n],
  [/^新片段( · \d+(?: · \d+)*)$/,'New Clip$1'],
  [/^([\d.]+) – ([\d.]+) 拍　·　(\d+ 音符)　(\d+ 事件)$/,(_,start,end,notes,events)=>
    'Beats '+start+'–'+end+'　·　'+I18n.en(notes)+'　'+I18n.en(events)],
  [/^已选 (\d+ 个片段) · ([\d.]+ 拍)$/,(_,clips,duration)=>I18n.en(clips)+' selected · '+I18n.en(duration)],
  [/^(移动|复制|新建|裁剪)　([\d.]+) → ([\d.]+) 拍　·　Esc 取消$/,(_,op,start,end)=>I18n.en(op)+'　Beats '+start+' → '+end+'　·　Esc to cancel'],
  [/^(全部音轨) · ([\d.]+–[\d.]+)$/,'All Tracks · $2'],
  [/^(\d+ 音) · ([\d.]+ 拍)$/,(_,notes,duration)=>I18n.en(notes)+' · '+I18n.en(duration)],
  [/^(移动|复制)完成 · (\d+ 个音符)，可撤销$/,(_,action,n)=>(action==='移动'?'Moved ':'Copied ')+I18n.en(n)+' · You can undo this'],

  // Note processing, piano roll and drum editor
  [/^(量化与摇摆|人性化|力度压缩与扩展|力度渐变|扫弦|琶音|连奏|整理重叠|时间反转|音高镜像|对齐调内音) · (\d+ 音)，可撤销$/,(_,op,n)=>I18n.en(op)+' · '+I18n.en(n)+' · You can undo this'],
  [/^([A-G]#?-?\d) · ([\d.]+) s · ([\d.]+) 拍 · 第 (\d+) 小节$/,'$1 · $2 s · Beat $3 · Bar $4'],
  [/^([A-G]#?-?\d) +· +([\d.]+) → ([\d.]+) 拍 +· +力度 (\d+)$/,'$1 · Beats $2 → $3 · Velocity $4'],
  [/^([A-G]#?-?\d) · (-?[\d.]+) 拍$/,'$1 · Beat $2'],
  [/^([A-G]#?-?\d) · 点击试听 · 滚轮移音域$/,'$1 · Click to preview · Scroll to shift the range'],
  [/^([A-G]#?-?\d) · 点击试听$/,'$1 · Click to preview'],
  [/^(?:(\d+ 音) · )?力度 (\d+(?:–\d+| → \d+)?)$/,(_,notes,value)=>(notes?I18n.en(notes)+' · ':'')+'Velocity '+value],
  [/^([A-G]#?-?\d(?: – [A-G]#?-?\d)?) · 力度 (\d+(?:–\d+)?)$/,'$1 · Velocity $2'],
  [/^每拍 (\d+) 步$/,(_,n)=>n+(n==='1'?' step':' steps')+' per beat'],
  [/^第 (\d+) 小节 · (\d+\/\d+)$/,'Bar $1 · $2'],
  [/^点击或拖动写入、擦除 · 滚轮调力度 · Shift 重音 · (\d+ 音)$/,(_,notes)=>'Click or drag to toggle · Scroll for velocity · Shift for accents · '+I18n.en(notes)],
  [/^处理后 · (\d+ 音)$/,(_,n)=>I18n.en('处理后')+' · '+I18n.en(n)],

  // Chord naming, including unusual Tonal types and ambiguous omissions
  [/^([a-zA-Z0-9 #()+\/-]+|[大小减增属挂半二三四六七]+和弦) · (第[一二三]转位)$/,(_,quality,inversion)=>I18n.en(quality)+' · '+I18n.en(inversion)],
  [/^([A-G][^\s]*)\(省5\)([^\s]*) \?$/,'$1(no 5th)$2 ?'],

  // Controller labels and lane readouts. Restrict every composite to known
  // lane names instead of treating arbitrary leading text as an event.
  [/^通道 (\d+)$/,'Channel $1'],
  [/^按键 (\d+)$/,'Key $1'],
  [/^复音触后 (\d+)$/,'Poly Aftertouch $1'],
  [/^CC (\d+) (调制|滑音时间低位|滑音起点|力度低位|滑音时间|数据 MSB|音量|声像|表情|数据 LSB|数据增一|数据减一|延音|滑音|选择延音|柔音|共振|释放|起音|亮度|混响|合唱|全部静音|复位控制器|本机控制|全部抬键|全通道模式关|全通道模式开|单音模式|复音模式)$/,(_,num,name)=>'CC '+num+' '+I18n.en(name)],
  [/^([+-]?[\d.]+) 半音 +\((-?\d+)\)$/,'$1 st ($2)'],
  [/^(开|关) +(\d+)$/,(_,state,value)=>I18n.en(state)+' '+value],
  [/^弯音范围 · (±[\d.]+ 半音)$/,(_,v)=>'Pitch Bend Range · '+I18n.en(v)],
  [/^从此处生效，直至下一次范围变化。写入标准 RPN 0，保留原弯音曲线。同一通道的各轨共用。$/,'Applies here until the next range change. Writes standard RPN 0 and keeps the existing pitch bend curve. All tracks on this channel share the range.'],
  ...(()=>{
    const cc='Bank [ML]SB|N?RPN [ML]SB|调制|滑音时间低位|滑音起点|力度低位|滑音时间|数据 [ML]SB|音量|声像|表情|延音|滑音|选择延音|柔音|共振|释放|起音|亮度|混响|合唱|全部静音|复位控制器|本机控制|全部抬键|全通道模式关|全通道模式开|单音模式|复音模式';
    const label='(CC \\d+(?: (?:'+cc+'))?|'+cc+'|(?:复音触后|按键) \\d+|力度|弯音|通道触后|音色切换|音色|速度|拍号)';
    const lane=suffix=>new RegExp('^'+label+suffix+'$');
    return [
      [lane(' +· 点击(收起|展开)，右键切换'),(_,name,op)=>I18n.en(name)+' · Click to '+(op==='收起'?'collapse':'expand')+', right-click to switch'],
      [lane(' +· 已有数据'),(_,name)=>I18n.en(name)+' · Has data'],
      [lane(' · 第 ([\\d.]+) 拍'),(_,name,beat)=>I18n.en(name)+' · Beat '+beat],
      [lane('渐变'),(_,name)=>I18n.en(name)+' Ramp'],
      [lane('复位'),(_,name)=>'Reset '+I18n.en(name)],
      [lane('　(-?\\d+)'),(_,name,value)=>I18n.en(name)+'　'+value],
      [lane(' +· (-?\\d+) 到 (\\d+)。从第 0 拍开始计数，替换区间内的同类事件。(同一通道的音轨共用曲线。)?'),(_,name,lo,hi,shared)=>
        I18n.en(name)+' · '+lo+' to '+hi+'. Beats start at 0. This replaces events of the same type in the range.'+(shared?' '+I18n.en(shared):'')],
      [lane(' +([+-]?[\\d./]+ → )?([+-]?[\\d./]+ 半音 +\\(-?\\d+\\)|[开关] +\\d+|[+-]?[\\d./]+) · ([\\d.]+) 拍(?: · (右键编辑|拖出渐变|点击添加))?'),(_,name,from,value,beat,hint)=>
        I18n.en(name)+'  '+(from||'')+I18n.en(value)+' · Beat '+beat+(hint?' · '+I18n.en(hint):'')]
    ];
  })(),
  [/^拍号　(\d+\/\d+|自由)$/,(_,meter)=>'Time Signature　'+I18n.en(meter)],
  [/^速度　([\d.]+) BPM$/,'Tempo　$1 BPM'],
  [/^调号　([A-G][#b]? [大小]调)$/,(_,key)=>'Key Signature　'+I18n.en(key)],
  [/^([A-G]#?-?\d)　([\d.]+ 拍)　力度 (\d+)(?:　延音 \+([\d.]+))?$/,(_,pitch,len,vel,tail)=>
    pitch+'　'+I18n.en(len)+'　Velocity '+vel+(tail?'　Sustain +'+tail:'')],
  [/^工程　(\d+ 项)$/,(_,n)=>'Project　'+I18n.en(n)],

  // Mixer, keyboard zones, recording and external devices
  [/^(\d+ 轨)参与(?:，其中 (\d+) 轨被静音或隐藏)?$/,(_,tracks,missing)=>I18n.en(tracks)+' enabled'+(missing?' · '+missing+' muted or hidden':'')],
  [/^录制 · (叠录|区间替换|多遍择优)( · 右键设置)?$/,(_,mode,tip)=>'Record · '+I18n.en(mode)+(tip?' · Right-click for settings':'')],
  [/^已设置(叠录|区间替换|多遍择优) · 点红圆开始$/,(_,mode)=>I18n.en(mode)+' ready · Click the red circle to start'],
  [/^第 (\d+) 遍$/,'Take $1'],
  [/^([\d.]+) – ([\d.]+) 拍 · 录音组 (\d+)$/,'Beats $1–$2 · Take group $3'],
  [/^试听 (录音|原录音|替换录音|切换前的编辑|第 \d+ 遍)$/,(_,name)=>'Preview '+I18n.en(name)],
  [/^(\d+ 音符) · (\d+ 事件)$/,(_,notes,events)=>I18n.en(notes)+' · '+I18n.en(events)],
  [/^已采用(.{1,56}) · 可撤销$/,(_,name)=>
    'Using '+(/^(?:录音|原录音|替换录音|切换前的编辑|第 \d+ 遍)$/.test(name)?I18n.en(name):name)+' · You can undo this'],
  [/^(MIDI 发送中断|MIDI 输出|分区 MIDI 输出) · (.+)$/,(_,action,error)=>I18n.en(action)+' · '+error],
  [/^已学习 CH (\d+) · CC (\d+)$/,'Mapped CH $1 · CC $2'],
  [/^CH (\d+)　CC (\d+) → (延迟时间|反馈|延迟强度|混响衰减|预延迟|混响强度|主音量)　×$/,(_,ch,cc,target)=>'CH '+ch+'　CC '+cc+' → '+I18n.en(target)+'　×']
]);
