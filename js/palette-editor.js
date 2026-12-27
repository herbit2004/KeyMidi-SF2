'use strict';

// Load after the editors and palette.js. This registry is also the bilingual
// QA checklist. EditorCommands.table() resolves current labels and eligibility
// without running an action. Optional features missing in a build stay hidden.
const EditorCommands=(()=>{
  const groups={
    file:['工程文件','Project files'],events:['曲线与事件','Curves and events'],
    note:['音符与片段','Notes and clips'],track:['音轨与音色','Tracks and sounds'],
    feel:['节奏与和声','Rhythm and harmony'],live:['播放与录制','Transport'],
    staff:['五线谱','Staff notation'],desk:['工作区','Workspace']
  };
  const extras=new Map(),registered=new Map();
  const tr=(zh,en)=>{
    if(/[\u3400-\u9fff]/.test(I18n.en(zh)))I18n.add({[zh]:en});
    return zh;
  };
  function alias(id,initials,search){extras.set(id,{initials,search});}
  // Extend existing actions rather than creating a second command for a
  // different name, import format, device option, or tab in the same editor.
  function enrich(item){
    const extra=extras.get(item.id);
    if(extra)for(const key of ['search','initials']){
      const prior=item[key]||'';
      item[key]=[...new Set([...(Array.isArray(prior)?prior:[prior]),extra[key]])].filter(Boolean);
    }
    return item;
  }
  const exists=id=>!!$(id);
  const click=id=>()=>$(id).click();
  const usable=id=>!!$(id)&&!$(id).disabled;
  const clips=()=>typeof Arrangement!=='undefined'&&Arrangement.visible();
  const hasClips=()=>clips()&&(Arrangement.selection?.().length>0||!Arrangement.selection&&usable('clipSlice'));
  const notes=()=>playingGrid()&&!clips()&&s.selected.size>0;
  const target=()=>!clips()&&(s.selected.size?playingGrid():!!s.current?.notes.length);
  const first=()=>s.selected.values().next().value;
  const one=()=>notes()&&s.selected.size===1&&s.owners.has(first());
  const folder=()=>s.current?.folder&&s.p.folders?.find(g=>g.id===s.current.folder);
  const hasSound=t=>t.notes.some(n=>n.velocity&&!n.muted);
  const current=()=>!!s.current;
  const playingGrid=()=>!$('stage')||$('stage').hidden;
  const anchor=()=>{
    for(const id of ['editNotes','actions','project']){
      const el=$(id);
      if(el?.offsetWidth)return el;
    }
    return {clientX:14,clientY:66};
  };
  function rollView(){
    if(!playingGrid())Stage.mode(false);
    if(clips())Arrangement.open(false);
  }
  function canGlue(){
    if(!notes()||s.selected.size<2)return false;
    const pitches=new Map();
    for(const n of s.selected){
      const t=s.owners.get(n);
      if(!t)continue;
      if(!pitches.has(t))pitches.set(t,new Set());
      const set=pitches.get(t);
      if(set.has(n.midiNote))return true;
      set.add(n.midiNote);
    }
    return false;
  }
  function canSplit(){
    if(!notes())return false;
    const b=s.beat;
    for(const n of s.selected)if(Edits.canSplit(n,b,s.p.ppq))return true;
    return false;
  }
  function selectedTake(){
    const t=s.current;
    if(!t?.takes?.length)return;
    const beat=s.beat;
    return t.takes.findLast?.(g=>g.start<=beat&&beat<g.end)??t.takes.at(-1);
  }
  const revisionsAvailable=()=>!!(LocalProjects.available&&s.documentRef.work);
  async function versions(compare){
    const ref=s.documentRef,workId=ref.work;
    const current=()=>s.documentRef===ref&&s.documentRef.work===workId&&!s.recording&&!dialog.open;
    try{
      const work=await LocalProjects.db.get('works',workId);
      if(!current())return;
      if(!work?.history?.length)return LocalProjects.open();
      const back=()=>LocalProjects.open('works',work);
      if(compare)Revisions.open(work,work.history[0],back);
      else back();
    }catch{
      if(current())LocalProjects.open();
    }
  }
  function install(){
    if(typeof Shortcuts==='undefined')return;
    const known=new Set(Shortcuts.list().map(c=>c.id));
    const add=(group,name,zh,en,icon,initials,search,run,condition=current)=>{
      const id='editor.'+name;
      if(known.has(id))return;
      const label=typeof zh==='function'?zh:tr(zh,en);
      const enabled=()=>!!(!s.recording&&!roll.down&&!trackDrag&&condition());
      Shortcuts.register({id,label,group:tr(...groups[group]),icon,initials,search,enabled,
        run:(...args)=>{if(enabled())return run(...args);}});
      registered.set(id,{group,name,initials,search});
      known.add(id);
    };
    const batch=(group,records)=>{for(const row of records)add(group,...row);};
    const xml=typeof ScoreEditor!=='undefined',ump=typeof ExpressionUI!=='undefined';
    alias('open','drwj dkxm drgcp'+(xml?' drwxp drxml':'')+(ump?' drmidi2':''),
      '载入工程 导入文件 导入音色 导入乐器 import soundfont sf2 sf3 project package midi smf rmi rmid riff kar karaoke 卡拉OK'+
      (xml?' 导入五线谱 导入乐谱 导入musicxml musicxml mxl xml':'')+(ump?' 导入midi2 导入ump midi2 ump':''));
    alias('save','bcxm dcjson','备份工程 本机下载 save as json backup');
    alias('ui.time','bph dh pz ysj sjb','速度表 变速点 调号 拍子 变拍 time signature tempo map key signature');
    if(typeof RecordTools!=='undefined')
      alias('ui.devices','sb wzjp wzsb sz tbsz','MIDI 时钟 同步时钟 外接琴 键盘输入 输出设备 主从时钟 clock sync slave master midi input output ports');
    if(typeof TechniqueUI!=='undefined')
      alias('ui.drums','gj gzbg gzgj gl gz sly lly ldjt bjgl','打击乐步进 鼓机步进 倚音 双击滚奏 滚奏 三连音 六连音 交替力度 步进概率 鼓点 flam ratchet roll triplet sextuplet accents probability step sequencer');
    alias('ui.takes','dbly lybb xzly','录音管理 录音择优 多遍循环 录音遍次 takes versions comping');
    alias('ui.sections','bj dw dlgl','分段 章节 排练标记 跳转段落 markers song structure sections');
    alias('ui.bank','ghyq ghys ysld','换乐器 选择音色 更换音色 通道音色 instrument patch change program');
    alias('ui.layers','fj dq','叠加音色 力度分层 键盘分区 split keyboard zone layer');
    alias('midi','midiexport midi导出 dcbz dcfg gsh1','文件格式 合并导出 PPQ smf format bank program'+
      (typeof MidiRegions!=='undefined'?' 按轨导出 分轨包 所有音轨 可听音轨 指定区间 起止拍 zip stems':'')+
      (typeof ExchangePlus!=='undefined'?' SysEx SMPTE SMF2':''));
    alias('bounce','dcyg fgyps','分轨音频 分轨渲染 录制音频 渲染本机 音频混缩 render wav multitrack stems offline mixdown');
    alias('portable','bxb kxmb','便携包 打包工程 整理素材 包含音色 携带参考音轨 zip resources assets samples soundfont bundle archive');
    alias('shelf','bgll bbgl bdgc','本机历史 历史版本 工程管理 已保存的工程 local versions project history library');
    alias('shortcuts','kjjsz ajgl','快捷键设置 重新分配按键 按键冲突 重置快捷键 keybinding bindings remap reset shortcut');
    alias('ui.mapping','jpys jpbj','弹奏布局 键盘映射 keyboard map layout keys');
    alias('ui.harmony','hxtj dhjy','和弦建议 调内和弦 chord suggestions harmony assistant');
    alias('ui.clips','pq bjpd','片段编排 片段视图 编辑片段 clip arrangement blocks');

    // MIDI exchange. Keep the interval, loop and clip variants distinct.
    // Opening the standard dialog preserves format and channel review.
    if(typeof OfflinePanel!=='undefined'&&OfflinePanel.open)add('file','offline','离线使用…','Use offline…','archive','lxsy lx','离线下载 缓存 安装 PWA offline cache install download',()=>OfflinePanel.open());
    add('file','new','新建工程','New project','plus','xjgc xj','空白工程 空项目 创建 blank project new file',click('new'));
    if(typeof MidiReview!=='undefined')add('file','midi.inspect','MIDI 导入检查…','Inspect MIDI import…','search','drjc mididrjc yspp','音色检查 采样覆盖 缺失音色 GM代奏 source tracks import check unmatched patches samples audit',()=>MidiReview.open());
    if(typeof MidiRegions!=='undefined'){
      if(MidiRegions.quickMerge)add('file','midi.flat','导出单轨 MIDI','Export merged MIDI','midi','dcddg dc0 dgdc','导出单轨 单轨导出 格式0 合并通道 format 0 type 0 single track quick export',()=>MidiRegions.quickMerge());
      if(exists('mergeFile'))add('file','midi.merge','合并 MIDI…','Merge MIDI…','join','hb hbmidi hbmid midihb drdg','合并文件 导入到当前工程 加入音轨 叠加文件 合并轨道 导入其他工程 merge rmi rmid kar append combine overlay include midi import tracks',click('mergeFile'));
      if(MidiRegions.exportDialog){
        const variants=[
          ['current','导出本轨 MIDI…','Export current track as MIDI…','dcbg dcbgmid dqg','当前音轨 当前轨 单轨 本轨导出 single track current track',current],
          ['tracks','自选轨道导出 MIDI…','Choose tracks for MIDI export…','zxg zxgddc dcyg xgdc','勾选音轨 分轨导出 自选轨道 按轨打包 按轨ZIP choose tracks stem zip multitrack tracks'],
          ['notes','导出选中音符…','Export selected notes…','dcxzyf xqdc','音符选区 导出选区 选中音符导出 selected notes selection excerpt',notes],
          ['clips','导出选中片段…','Export selected clips…','dcxzpd pddc','选中片段导出 片段导出 selected clips blocks',hasClips],
          ['loop','导出循环区间…','Export loop range…','dcxhqj xhdc','循环导出 A–B AB 范围 loop region repeat range',()=>!!s.p.range],
          ['time','导出指定拍段 MIDI…','Export a MIDI beat range…','qjdc zdqd','选择起止拍 时间范围 指定段落 export region by beat start end range']
        ];
        for(const [scope,zh,en,initials,terms,allowed] of variants)
          add('file','midi.'+scope,zh,en,'midi',initials,'midi '+terms,()=>MidiRegions.exportDialog(scope,s.current),allowed);
      }
    }
    if(typeof BarEditor!=='undefined'&&BarEditor.open)
      add('note','bars','插入或删除小节…','Insert or delete bars…','parts','crxj scxj qjxj xjbj','插入小节 插入空小节 删除小节 全局时间 全部音轨 增加小节 移除小节 insert remove delete blank measures bars global time',()=>BarEditor.open(s.beat));
    if(typeof Lanes!=='undefined'&&Lanes.noteEntry)
      add('note','note.properties','音符属性…','Note properties…','velocity','yfsx hyd qxld','精准音高 位置 按键 抬键力度 滑音起点 cc84 cc88 portamento source velocity release 14-bit note properties',()=>Lanes.noteEntry()[1](),one);
    if(typeof Lanes!=='undefined'&&Lanes.list)
      add('events','events','MIDI 事件列表','MIDI event list','list','sjlb midisj sjbj','编辑事件 事件表 控制器 节目变化 换音色 复音压力 控制变化 program change controller cc bend rpn nrpn poly aftertouch',()=>Lanes.list());
    if(typeof Lanes!=='undefined'&&Lanes.select){
      // These are views, not automation writes. The same lane selector
      // handles transitions out of clips and the performance stage.
      for(const [type,zh,en,keys,terms] of [
        ['bend','弯音曲线','Pitch bend lane','wy wyqx','弯音 推弦 pitchbend bend'],
        ['velocity','力度曲线','Velocity lane','ldqx','力度 音符力度 velocity dynamics'],
        ['tempo','速度曲线','Tempo lane','sdqx','变速 速度 tempo curve rubato'],
        ['pressure','通道触后曲线','Channel pressure lane','tdch','触后 压力 aftertouch channelpressure'],
        ['program','音色切换事件','Program change lane','ysqh','音色切换 换乐器 programchange'],
        [1,'调制曲线 · CC 1','Modulation lane · CC 1','tzqx','调制 modulation modwheel'],
        [7,'音量曲线 · CC 7','Volume lane · CC 7','ylqx','音量 volume crescendo'],
        [10,'声像曲线 · CC 10','Pan lane · CC 10','sxqx','声像 左右 pan stereo'],
        [11,'表情曲线 · CC 11','Expression lane · CC 11','bqqx','表情 强弱 expression'],
        [64,'延音踏板 · CC 64','Sustain pedal · CC 64','yytb','延音 踏板 sustain pedal']
      ]){
        const cc=typeof type==='number';
        add('events','lane.'+(cc?'cc'+type:type),zh,en,'curve',keys,terms,
          ()=>cc?Lanes.select('cc',type):Lanes.select(type));
      }
      add('events','lane.range','弯音范围…','Pitch bend range…','curve','wyfw','弯音幅度 bendrange rpn0 semitones',
        ()=>Lanes.bendRange());
      add('events','lane.cc','其他 CC…','Other CC…','curve','qtcc','控制器编号 controller number',n=>Lanes.chooseCC(n));
    }
    if(typeof CurvesPlus!=='undefined'&&CurvesPlus.open)batch('events',[
      ['lanes','多曲线编辑器…','Multi-lane editor…','curve','dqx dqxbjq zd hdkz','并排曲线 自动化编辑 贝塞尔 多条控制曲线 绘制弯音 叠加曲线 贝塞尔曲线 音量 表情 automation curves lanes multilanes bezier cc11 cc7 modulation pitch bend',()=>CurvesPlus.open()],
      ['noteLanes','单音表情…','Note expression…','curve','dybq dyqx dywy','单音曲线 单音弯音 通道共用控制点 单音编辑 通道表情 note curves focus channel expression vibrato pressure pitch bend',()=>CurvesPlus.open({type:'bend'},first(),first().startTime),one]
    ]);
    if(typeof selectEditor==='function')
      add('note','filter','条件筛选…','Filter notes…','search','tjsx sx plcl ycj ycjc zgsb zdsb','筛选音符 批处理 异常检测 选声部 最高声部 最低声部 重叠音 重复音 短音 音高 音名 力度 鼓件 批量移动 提取新轨 filter select batch anomaly voice duplicates highest lowest pitch duration velocity drums extract',()=>selectEditor(),()=>s.p.tracks.some(t=>t.notes.length));

    // Note commands use note identity. An unrelated clip selection must
    // never apply an edit to notes left selected behind the clip view.
    if(typeof Edits!=='undefined')batch('note',[
      ['split','从播放头切割音符','Split notes at playhead','split','qgyf fgyp fgyf','剪刀 从此处切割 分割音符 切开 拆分 split slice cut playhead',()=>Edits.split(s,s.beat),canSplit],
      ['glue','合并同音高','Join equal pitches','join','hbtyg hbyf nlyf','合并音符 同轨同音高 音符合并 粘合 glue join merge same pitch',()=>Edits.glue(s),canGlue],
      ['mute','静音 / 恢复音符','Mute / unmute notes','hold','jyyf hfyf','音符静音 取消静音 恢复所选音符 mute unmute selected notes',()=>Edits.mute(s),notes],
      ['pitch','选中同音高','Select matching pitches','select','xztyg tyg','选中同音 选相同音高 相同音名 select same pitch pitches',()=>Edits.pitches(s),notes]
    ]);
    if(typeof Compose!=='undefined'&&Compose.open){
      for(const [op,zh,en,glyph,initials,search] of [
        ['human','人性化…','Humanize…','note','rxh sjpp','微调 随机时间 随机力度 演奏偏移 轻微错位 humanise random timing velocity jitter'],
        ['dynamics','力度压缩与扩展…','Compress or expand velocity…','velocity','ldys ldkz','力度压缩 力度扩展 动态范围 统一力度 dynamics compress expand velocities'],
        ['ramp','力度渐变…','Velocity ramp…','curve','ldjb jq jr','渐强 渐弱 渐变力度 力度曲线 crescendo diminuendo velocity fade ramp'],
        ['strum','扫弦…','Strum…','wave','sx jtsx','吉他扫弦 和弦错开 分弦 吉他 guitar strumming strum chords'],
        ['arp','琶音…','Arpeggiate…','note','py pyq fjhx','琶音器 分解和弦 琶音化 arpeggio arp arpeggiator broken chord'],
        ['legato','连奏…','Legato…','join','lz lzyf','延长到下一音 调整音间距 连接音符 legato gap duration'],
        ['reverse','时间反转…','Reverse time…','time','sjfz dxsj','倒放 逆行 反向 reverse notes timing backwards'],
        ['mirror','音高镜像…','Mirror pitch…','note','ygjx fz dyy','翻转音高 倒影 反行 invert inversion pitches pitch mirror'],
        ['scale','对齐调内音…','Snap to scale…','magnet','dqdny txd dqtx','调内校正 吸附音阶 修正音高 调性 pitch correction conform key scale'],
        ['cleanup','整理重叠…','Clean up overlaps…','join','zlcd qlcd','整理叠音 清理重叠音符 音符去重 overlap duplicate cleanup']
      ])add('note','process.'+op,zh,en,glyph,initials,search,()=>Compose.open(op),target);
      if(Compose.pitchMenu)add('note','pitchMenu','调性与音高折叠','Key and pitch folding','piano','tx ygzd txzd','音高折叠 折叠音高 音阶 只看已用音高 显示全部音高 调性 scale fold piano roll key',()=>{rollView();Compose.pitchMenu(anchor());});
    }
    if(typeof library==='function')
      add('track','noteSound','改变选中音符的音色…','Change selected notes’ sound…','bank','gbyfys ghyfys','选区换音色 音符音色 移动到乐器 selected notes sound instrument patch move',()=>library('move'),notes);
    if(typeof FolderUI!=='undefined'&&FolderUI.edit){
      batch('track',[
        ['folder.new','新建轨道组…','New track folder…','folder','xjgd xjzg xjgdz xjygz','组轨 新建音轨组 音轨文件夹 分组 新建组 folder group tracks',()=>FolderUI.edit(null,s.current)],
        ['folder.edit','轨道组设置…','Track folder settings…','mixer','gdzsz zyl ygsz','组音量 组名 管理音轨组 轨道组成员 组设置 文件夹 folder level volume members settings',()=>FolderUI.edit(folder()),folder]
      ]);
      if(FolderUI.trackActions)add('track','folder.move','移到轨道组…','Move to track folder…','folder','ydgdz ydygz','加入轨道组 移到音轨组 更换轨道组 转组 move track group folder',
        ()=>FolderUI.trackActions(s.current).find(row=>row[0]==='移到轨道组…')?.[1](),
        ()=>s.p.folders?.some(g=>g.id!==s.current?.folder));
    }
    if(typeof Arrangement!=='undefined'){
      for(const [button,id,zh,en,glyph,initials,search] of [
        ['clipSlice','split','切割片段','Split clips','split','qgpd fgpd','剪开片段 切分片段 从播放头拆分 split slice clips blocks'],
        ['clipJoin','join','合并片段','Join clips','join','hbpd pjpd','连接片段 拼接片段 合并选中片段 glue join merge clips'],
        ['clipLink','linked','关联副本…','Linked copies…','chain','glfb glpd jcgl','关联片段 链接副本 解除关联 同步片段 链接片段 关联复制 linked copy repeat shared pattern unlink clones'],
        ['clipMore','menu','片段菜单','Clip menu','clips','pdcd pdcz','片段操作 片段选项 clips menu actions']
      ]){
        if(!exists(button)||button==='clipLink'&&typeof LinkedUI==='undefined')continue;
        add('note','clip.'+id,zh,en,glyph,initials,search,click(button),()=>clips()&&usable(button)&&(id==='menu'||hasClips()));
      }
    }

    // Timing, groove, chords and reversible accompaniment.
    if(typeof FeelUI!=='undefined'){
      if(FeelUI.groove)add('feel','groove','律动模板…','Groove templates…','drums','ldmb ldtq tqld','律动 摇摆 模板 提取律动 律动迁移 律动量化 参考节奏 groove template swing extract timing feel',()=>FeelUI.groove(),target);
      if(FeelUI.phrase)batch('feel',[
        ['tempo','乐句速度…','Phrase tempo…','curve','yjsd ljsd sdjk jj jm qjsd','渐快 渐慢 小节边界 敲击测速 呼吸 停顿 速度曲线 乐句变速 局部变速 tap tempo accelerando ritardando rubato bar lines ramp hold stretch',()=>FeelUI.phrase()],
        ['rate','练习倍速…','Practice speed…','play','lxbs bs mb','变速播放 慢练 放慢播放 加速播放 倍速播放 原速 practice rate playback speed slow down',()=>FeelUI.phrase('practice')]
      ]);
    }
    if(typeof ChordLane!=='undefined'&&typeof ChordTrack!=='undefined'){
      const chord=()=>ChordTrack.at(s.p.chords||[],s.beat);
      const pitched=()=>s.p.tracks.some(t=>!t.chordPart&&!ChordTrack.drums(t)&&hasSound(t));
      batch('feel',[
        ['chord.toggle','显示或收起和弦轨','Toggle chord track','piano','hxg xshxg sqhxg','和弦轨 和弦标记 显示和弦 隐藏和弦 和弦内外音 chord track lane markers chord tones',()=>{
          const show=!ChordLane.visible||clips()||!playingGrid();rollView();ChordLane.show(show);
        }],
        ['chord.add','插入和弦…','Insert chord…','plus','crhx xjhx tjhx','写入和弦 新增和弦 手工标记 转位 斜杠和弦 add insert chord marker inversion slash',()=>{rollView();ChordLane.openEdit(null,s.beat);}],
        ['chord.edit','编辑当前和弦…','Edit current chord…','edit','bjhx bjdqhx ghhx','编辑和弦 更改和弦 候选和弦 和弦时长 修正转位 延伸音 edit chord symbol duration alternatives extensions',()=>{
          const row=chord();if(row){rollView();ChordLane.openEdit(row);}
        },chord],
        ['chord.scan','分析和弦…','Analyze chords…','search','fxhx hxfx sbhx','和弦分析 识别和弦 和弦识别 和弦检测 整曲和弦 和弦候选 选段分析 harmonic analysis chord detection recognize identify analyse',()=>{rollView();ChordLane.openScan();},()=>pitched()&&(!s.selected.size||notes())],
        ['chord.backing','写入伴奏…','Write accompaniment…','piano','xrbz bz zdbz hxbz','伴奏 自动伴奏 和弦伴奏 生成伴奏 钢琴伴奏 贝斯伴奏 联动伴奏 声部连接 accompaniment backing generate bass piano voice leading',()=>{rollView();ChordLane.openBacking();},
          ()=>s.p.chords?.some(c=>c.symbol&&c.symbol!=='N.C.'&&c.symbol!=='?')]
      ]);
    }
    if(typeof TechniqueUI!=='undefined')batch('track',[
      ['techniques','乐器演奏法…','Playing techniques…','note','yqyzf yzf zf zsy yy by cy','演奏法 乐器奏法 装饰音 倚音 波音 颤音 轮指 滚奏 滑音 推弦 揉弦 连弓 断奏 弦乐 拨奏 泛音 智能连奏 预设 吉他 articulation ornament grace note mordent trill picking tremolo slide vibrato staccato bow guitar strings custom preset',()=>TechniqueUI.open(),target],
      ['velocity','力度响应…','Velocity response…','velocity','ldxy ldqx yqld','力度响应曲线 力度映射 触键曲线 演奏力度 录制力度 音轨力度 灵敏度 velocity response touch sensitivity map curve keyboard dynamics',()=>TechniqueUI.response(s.current)]
    ]);

    // Recording and practice. No command enables retrospective capture,
    // starts a sync connection or arms an input device automatically.
    if(typeof RecordTools!=='undefined'){
      if(RecordTools.menu&&RecordTools.steps){
        const begin=tr('步进录入…','Step entry…'),finish=tr('结束步进录入','End step entry');
        add('live','step',()=>RecordTools.steps.enabled?finish:begin,'','note','bjlr bjly jsbjlr',
          '步进录音 旋律步进 逐音录入 步进输入 单步录音 结束步进录入 step input step entry note by note',
          ()=>RecordTools.menu().find(row=>row[0]===begin||row[0]===finish)?.[1](),
          ()=>RecordTools.steps.enabled||!!s.current&&!clips());
      }
      if(RecordTools.recover)add('live','recover','追溯录音…','Retrospective recording…','history','zsly zhyz hhly','找回演奏 演奏缓存 回溯录音 缓存录音 追溯录制 retrospective capture recover recent performance',()=>RecordTools.recover());
      if(RecordTools.comp&&typeof RecordUI!=='undefined')
        add('live','comp','分段拼接录音…','Comp recording takes…','join','fdpj pjly fdpjly','拼接录音 分段拼接 择优拼接 录音拼接 录音剪辑 comp comping splice takes recording',
          ()=>{
            const take=selectedTake();
            if(!take)return;
            // Keep the review dialog as the error and fallback surface for
            // incomplete or incompatible takes, as in the original workflow.
            RecordUI.review(s.current,take);
            if(usable('takeComp'))$('takeComp').click();
          },selectedTake);
    }
    if(typeof PracticeUI!=='undefined'&&PracticeUI.open)
      add('live','practice','练习模式…','Practice mode…','piano','lxms lx zslx zylx gf','练习 跟弹 等待按键 分手练习 左手 右手 正确率 陪练 评分 practice wait follow hands left right accuracy trainer',()=>PracticeUI.open(),()=>s.p.tracks.some(hasSound));
    if(typeof ReferenceTrack!=='undefined'&&ReferenceTrack.open)
      add('track','reference','参考音轨…','Reference track…','wave','ckyg ckyp ckym','参考音频 音频参考轨 伴奏音频 波形对齐 导入音频 音频轨 reference track audio wave mp3 wav align guide',()=>ReferenceTrack.open());
    if(typeof ExchangePlus!=='undefined'){
      if(ExchangePlus.lyrics)add('events','lyrics','歌词与时间戳…','Lyrics and timestamps…','list','gc gcsj sjc gcysjc','歌词 歌词同步 时间戳 卡拉OK 时间码 逐字 LRC 字幕 lyrics lyric timestamps song text karaoke subtitles kar FF05 FF01',()=>ExchangePlus.lyrics());
      if(ExchangePlus.encoding)add('file','encoding','MIDI 文本编码…','MIDI text encoding…','list','wbbm luanma','乱码 编码 旧文字 转码 旧字库 text charset GB18030 Big5 SJIS Shift JIS EUC KR Windows 1252',()=>ExchangePlus.encoding(),()=>!!SmfExtra.legacyText(s.p,1).length);
      if(ExchangePlus.sequences)add('file','sequences','独立序列…','Independent sequences…','parts','dlxl qhxl','切换序列 独立乐段 SMF2 SMF 2 type 2 sequence patterns switch',()=>ExchangePlus.sequences(s.p),()=>!!s.p.smf?.sequence);
    }
    if(typeof ScoreEditor!=='undefined'){
      if(ScoreEditor.show)add('staff','staff','显示或收起五线谱','Toggle staff notation','note','wxp yp lp pm wxpst','五线谱 乐谱 记谱 谱面编辑 五线谱视图 展开谱面 隐藏五线谱 谱号 总谱 staff notation sheet music score grand staff clef',()=>ScoreEditor.show(!ScoreEditor.visible||clips()||!playingGrid()));
      if(ScoreEditor.show&&ScoreEditor.edit)add('staff','staff.note','编辑谱面音符…','Edit score note…','edit','bjpmyf bjyp yfsx','五线谱音符 编辑音符 时值 变音记号 连音 连线 声部 谱表 note properties notation value duration score accidental ties slur voice',
        ()=>{
          const n=first();
          if(!ScoreEditor.visible||!playingGrid())ScoreEditor.show(true);
          else ScoreEditor.sync();
          if(s.selected.size===1&&first()===n&&s.owners.get(n)?.visible)ScoreEditor.edit(n);
        },()=>one()&&s.owners.get(first()).visible);
      if(ScoreEditor.exportDialog)add('file','xml','导出 MusicXML…','Export MusicXML…','save','dclp dcwxp dcxml mxl','乐谱导出 导出乐谱 导出五线谱 谱面文件 MusicXML xml music xml mxl export score sheet',()=>ScoreEditor.exportDialog());
    }
    if(typeof ExpressionUI!=='undefined'){
      if(ExpressionUI.open)add('events','mpe.note','逐音表情…','Per-note expression…','curve','zybq dydl zywy','逐音曲线 每音表情 单音独立弯音 独立通道 压力 亮度 表情 mpe individual per note expression pressure timbre slide pitch cc74',()=>ExpressionUI.open(first()),one);
      if(ExpressionUI.controllers)add('events','midi2.controls','MIDI 2.0 控制器…','MIDI 2.0 controls…','midi','kzq midi2kzq','高精度控制器 组通道 属性 控制器列表 单音压力 ump cc 32 bit midi2 controllers pitch pressure rpn nrpn',()=>ExpressionUI.controllers(s.current));
      if(ExpressionUI.exportFile)add('file','midi2','MIDI 2.0 与 MPE…','MIDI 2.0 & MPE…','midi','dcmidi2 dcmpe midi2','导出逐音表情 导出MPE 导出MIDI2 文件转换 MPE分区 通道分配 export ump clip midi2 mpe zone conversion',()=>ExpressionUI.exportFile());
    }
    if(typeof LocalProjects!=='undefined'&&LocalProjects.open){
      batch('file',[
        ['drafts','自动草稿…','Autosaved drafts…','history','zdcg cggl','本地草稿 自动保存 草稿箱 恢复草稿 autosave drafts recovery',()=>LocalProjects.open('drafts'),()=>LocalProjects.available],
        ['fonts','本地音色库…','Local soundfonts…','bank','bdysk ykgl','音色管理 本地音源 已存音色库 soundfonts SF2 SF3 library banks manage fonts',()=>LocalProjects.open('fonts'),()=>LocalProjects.available],
        ['history','当前工程版本历史…','Current project history…','history','bbls dqgcbbls','版本历史 查看历史 保存记录 回退版本 当前工程历史 revisions versions project history revert restore',()=>versions(false),revisionsAvailable]
      ]);
      if(typeof Revisions!=='undefined'&&Revisions.open)add('file','compare','与最近保存的版本对比…','Compare with last saved version…','parts','bbdb db bbcy ckgg','版本对比 版本差异 更改记录 对比工程 查看更改 revisions compare changes diff last save current version',()=>versions(true),revisionsAvailable);
    }
    if(typeof SyncUI!=='undefined'&&SyncUI.open)
      add('desk','sync','同步与协作…','Sync & collaborate…','join','tb xz tbyxz sbtb','协作 同步 同步与协作 合作 多设备 设备同步 配对 分支 冲突 合并更改 离线交换 sync collaborate collaboration merge devices changes conflicts pairing offline peer branch kmsync',()=>SyncUI.open());
    return registered.size;
  }
  function table(all=true){
    return Shortcuts.list(true).filter(c=>all||registered.has(c.id)).map(c=>{
      const extra=registered.get(c.id)||extras.get(c.id);
      return {id:c.id,zh:c.original,en:c.english,group:c.originalGroup,enabled:c.enabled,shortcut:c.shortcut,
        initials:extra?.initials||c.initials,search:extra?.search||c.search};
    });
  }
  if(typeof document!=='undefined'&&document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
  // Resolve CC numbers without listing 128 extra items or evaluating
  // user input. Keep the real command's eligibility and bindings.
  function controller(records,query){
    const match=/^(?:cc|控制器|controller)\s*#?\s*([+-]?[\d.,]+)$/i.exec(query.normalize('NFKC'));
    if(!match)return null;
    if(!/^\d+$/.test(match[1]))return [];
    const n=Number(match[1]);
    if(n>127)return [];
    const find=suffix=>records.find(c=>c.id==='editor.lane.cc'+suffix);
    const known=find(n);
    if(known)return [known];
    const entry=find('');
    if(!entry)return null;
    const label=I18n.t(MidiEvents.label({type:'cc',number:n}).trim());
    return [{...entry,label,number:n,shortcut:''}];
  }
  return {install,enrich,table,controller};
})();
