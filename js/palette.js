'use strict';

I18n.add({
  '命令搜索…':'Search commands…','命令搜索':'Search commands','命令列表':'Commands',
  '搜索命令、快捷键或拼音首字母':'Search commands, shortcuts or initials',
  '最近使用':'Recent','所有命令':'All commands','匹配结果':'Results','暂不可用':'Unavailable',
  '没有匹配的命令':'No matching commands','选择':'Select','执行':'Run',
  '打开工程菜单':'Open project menu','打开编辑菜单':'Open edit menu','音轨与音色':'Tracks and sounds',
  '浏览内置曲库':'Browse built-in songs','合轨视图':'Overlay view','分轨视图':'Track lanes','片段视图':'Clip view',
  '更换轨道音色…':'Change track sound…','打开音轨菜单':'Open track menu',
  '显示或收起波形':'Toggle waveform','显示或收起和弦助手':'Toggle chord assistant',
  '节拍与速度事件…':'Meter and tempo events…','编辑当前拍号…':'Edit current meter…',
  '打开循环菜单':'Open loop menu','连接 MIDI 设备…':'Connect MIDI devices…',
  '力度与控制区':'Velocity and controller lane','网格与吸附':'Grid and snapping',
  '切换网格吸附':'Toggle snapping','选择控制曲线':'Choose controller lane',
  '放大时间轴':'Zoom in timeline','缩小时间轴':'Zoom out timeline',
  '演奏键盘映射':'Performance key mapping',
  '命令当前不可用':'This command is currently unavailable'
});
actionIcons.set('命令搜索…','search');

const CommandPalette=(()=>{
  const t=I18n.t,tr=(zh,en)=>I18n.lang==='en'?en:zh;
  const key='keymidi.sf2.palette.recent.v1',search=PaletteSearch;
  let recent=[];
  try{
    const ids=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(ids))recent=[...new Set(ids.filter(id=>typeof id==='string'&&id.length<80))].slice(0,5);
  }catch{}
  function remember(id){
    recent=[id,...recent.filter(k=>k!==id)].slice(0,5);
    try{localStorage.setItem(key,JSON.stringify(recent));}catch{}
  }
  // Use real handlers so the same views, disabled states and undo paths
  // apply when commands are invoked from the keyboard or from the palette.
  const click=id=>()=>$(id).click();
  const editing=()=>$('stage').hidden && !Arrangement.visible();
  const hasNotes=()=>s.selected.size>0||s.current.notes.length>0;
  const editor=fn=>()=>{if(!$('stage').hidden)Stage.mode(false);fn();};
  const add=(group,id,label,glyph,initials,terms,run,enabled)=>Shortcuts.register({
    id:'ui.'+id,group,label,icon:glyph,search:terms,initials,run,enabled
  });
  Shortcuts.register({id:'palette',label:'命令搜索…',group:'工作区',key:'Mod+KeyK',optionalDefault:true,
    run:open,recording:true,icon:'search'});
  for(const [group,entries] of [
    ['工程文件',[
      ['project','打开工程菜单','list','gc gcd gccd dkgccd','project file menu 工程菜单 项目 文件菜单',click('project')],
      ['catalog','浏览内置曲库','collection','qk nzqk gequ quku','曲库 预设曲 内置曲 试听 范例 songs built in collection demo examples catalog',()=>Catalog.open()],
      ['sections','段落与片段…','flag','dl dlypd dlpd duanluo','段落 片段 标记 结构 markers sections arrangement cues',()=>Sections.open()]
    ]],
    ['播放与录制',[
      ['recordSettings','录音设置…','record','lysz luyinshezhi','录制设置 预备拍 叠录 录音模式 recording settings count in overdub',()=>RecordUI.settings()],
      ['takes','录音版本…','history','lybb dbly','多遍录音 选择录音 历史版本 comp takes review recording',()=>RecordUI.review(),()=>s.p.tracks.some(t=>t.takes?.length)],
      ['loop','打开循环菜单','loop','xhcd xhqj','循环区间 A-B AB 设置循环 预备拍 loop range menu cycle region',click('take')],
      ['time','节拍与速度事件…','curve','sd bpm jpsd sdsj sudu','变速 速度 拍号 变拍 节奏 tempo bpm speed signature meter events',()=>Lanes.list('time')],
      ['meter','编辑当前拍号…','click','ph bjph paihao','拍号 节拍 meter time signature',click('meter')],
      ['devices','连接 MIDI 设备…','midi','midisb lj midilj','设备 外接键盘 输入 输出 连接 devices midi input output keyboard',click('midi')]
    ]],
    ['音轨与音色',[
      ['add','添加音轨','plus','tjyg xjyg jg','加轨 新轨 新建音轨 新增音轨 add track new instrument',click('add')],
      ['bank','更换轨道音色…','bank','ys ghys ysk yinse','音源 音色库 音库 乐器 SF2 SF3 soundfont bank preset instrument',()=>library('change',s.active)],
      ['track','打开音轨菜单','parts','ygcd ygsz','轨道设置 音轨设置 改名 通道 track settings channel menu',()=>{
        const anchor=document.querySelector('#tracks .track.current [data-track=more]');
        trackMenu(anchor?.offsetWidth?anchor:{clientX:14,clientY:66},s.active);
      }],
      ['layers','分区与音色…','keyboard','fqys fq df','分区 分键 叠奏 分层 layers split zone keyboard',()=>Layers.open()],
      ['drums','鼓组步进…','drums','gz gzbj guzu','鼓机 节拍器步进 步进器 打击乐 drum drums beat step sequencer percussion',()=>Drums.open()]
    ]],
    ['音符与片段',[
      ['compose','音符处理…','mixer','yfcl lh lianghua','量化 节奏 摇摆 扫弦 琶音 连奏 时长 音符工具 quantize timing swing strum arpeggio legato',()=>Compose.open(),hasNotes],
      ['grid','网格与吸附','magnet','wg wgxf wgsl','网格精度 量化 吸附 snap grid resolution quantization',click('grid'),editing],
      ['snap','切换网格吸附','magnet','xf xifu wgxf','磁铁 对齐 吸附开关 snap magnet align',click('magnet'),editing],
      ['velocity','力度与控制区','velocity','ld ldq ldkz','力度区 控制器 自动化 velocity automation lane',click('velocity'),editing],
      ['curve','选择控制曲线','curve','kzqx qx','弯音 表情 踏板 延音 CC 曲线 bend expression pedal automation controller',click('laneMenu'),editing]
    ]],
    ['工作区',[
      ['edit','打开编辑菜单','edit','bjcd','音符编辑 编辑菜单 工具 edit tools menu',editor(click('actions'))],
      ['roll','合轨视图','overlay','hg hgst dj djst','合轨 叠加 多轨共用卷帘 overlay combined piano roll',editor(()=>Arrangement.setView('roll'))],
      ['parts','分轨视图','parts','fg jl fgjl fgst','分轨 分轨卷帘 多轨 分行 每轨一行 钢琴卷帘 lanes parts piano roll',editor(()=>Arrangement.setView('parts'))],
      ['clips','片段视图','clips','pd dgpd pdst','片段视图 编排 片段 clips blocks arrangement',editor(()=>Arrangement.setView('clips'))],
      ['harmony','显示或收起和弦助手','piano','hx hxzs hexian','和弦助手 和声 调内建议 候选 harmony chords helper suggestions',click('harmony')],
      ['wave','显示或收起波形','wave','bx bxck','示波器 可视化 波形图 scope wave waveform oscilloscope',click('waveSize')],
      ['mapping','演奏键盘映射','keyboard','jp jpys yzjpys','键盘布局 演奏按键 TAB 键位映射 keyboard layout mapping',click('mapping')],
      ['in','放大时间轴','plus','fd fdsjz','时间轴 放大 缩放 zoom in closer',editor(click('in'))],
      ['out','缩小时间轴','minus','sx sxsjz','时间轴 缩小 缩放 zoom out',editor(click('out'))]
    ]]
  ])for(const row of entries)add(group,...row);

  function open(){
    if(dialog.open||roll.down||trackDrag)return;
    const records=search.index(Shortcuts.list(true));
    modal(t('命令搜索'),'<div id="paletteRoot" translate="no">'+
      '<div id="paletteHeading"><strong></strong><output id="paletteCount" aria-live="polite"></output></div>'+
      '<div id="paletteList" role="listbox" aria-label="'+t('命令列表')+'"></div>'+
      '<div id="paletteEmpty" hidden>'+icon('search')+t('没有匹配的命令')+'</div>'+
      '<div id="paletteFooter"><span><kbd>↑</kbd><kbd>↓</kbd>'+t('选择')+'</span>'+
      '<span><kbd>↵</kbd>'+t('执行')+'</span><span><kbd>Esc</kbd>'+t('关闭')+'</span></div></div>',true);
    dialog.classList.add('paletteDialog');
    const head=dialog.querySelector('.dialogTitle'),title=head.querySelector('h2');
    const holder=document.createElement('label');
    holder.id='paletteField';holder.translate=false;
    holder.innerHTML=icon('search')+'<input id="paletteFind" type="search" autocomplete="off" role="combobox" spellcheck="false" autocapitalize="off" '+
      'aria-expanded="true" aria-autocomplete="list" aria-haspopup="listbox" aria-controls="paletteList" maxlength="128" '+
      'aria-label="'+t('命令搜索')+'" placeholder="'+t('搜索命令、快捷键或拼音首字母')+'">';
    title.id='paletteTitle';title.hidden=true;title.after(holder);
    dialog.setAttribute('aria-labelledby',title.id);
    const list=$('paletteList'),empty=$('paletteEmpty'),field=$('paletteFind'),count=$('paletteCount');
    const heading=$('paletteHeading').querySelector('strong');
    let rows=[],nodes=[],selected=-1,composing=false;
    function highlight(next,scroll=false){
      if(selected!==next){
        nodes[selected]?.setAttribute('aria-selected','false');
        selected=next;
        if(selected<0)field.removeAttribute('aria-activedescendant');
        else{
          const el=nodes[selected];
          el.setAttribute('aria-selected','true');field.setAttribute('aria-activedescendant',el.id);
        }
      }
      if(scroll&&next>=0){
        const el=nodes[next],y=el.offsetTop,height=el.offsetHeight;
        if(y<list.scrollTop+3)list.scrollTop=y-3;
        else if(y+height>list.scrollTop+list.clientHeight-3)list.scrollTop=y+height-list.clientHeight+3;
      }
    }
    function execute(index){
      const action=rows[index];
      if(!action?.enabled||!dialog.open||!field.isConnected)return;
      field.setAttribute('aria-expanded','false');dialog.close();
      const direct=action.number!=null;
      const ok=direct?Shortcuts.run(action.id,action.number):Shortcuts.run(action.id);
      if(!ok)toast(t('命令当前不可用'));
      else if(!direct)remember(action.id);
    }
    const keycaps=key=>key.split(' ').map(v=>'<kbd>'+esc(v)+'</kbd>').join('');
    function render(){
      const query=field.value.trim(),hasQuery=!!query;
      const controller=typeof EditorCommands!=='undefined'&&EditorCommands.controller?
        EditorCommands.controller(records,query):null;
      rows=controller??search.search(records,query,recent);
      const hasRecent=!hasQuery&&recent.some(id=>records.some(c=>c.id===id));
      heading.textContent=t(hasQuery?'匹配结果':hasRecent?'最近使用':'所有命令');
      count.textContent=tr(rows.length+' 项',rows.length===1?'1 command':rows.length+' commands');
      list.hidden=!rows.length;empty.hidden=!!rows.length;
      const items=document.createDocumentFragment();
      let divider=hasRecent;
      nodes=rows.map((item,index)=>{
        if(divider&&!recent.includes(item.id)){
          const group=document.createElement('div');group.className='paletteGroup';
          group.setAttribute('role','presentation');group.textContent=t('所有命令');items.append(group);divider=false;
        }
        const b=document.createElement('button');
        b.type='button';b.id='paletteOption'+index;b.className='paletteItem';b.tabIndex=-1;
        b.dataset.action=item.id;b.dataset.index=index;b.setAttribute('role','option');
        b.setAttribute('aria-disabled',String(!item.enabled));b.setAttribute('aria-selected','false');
        const category=item.enabled?item.group:t('暂不可用');
        b.title=item.label+' · '+category+(item.shortcut?' · '+item.shortcut:'');
        const label=document.createElement('span');
        label.className='paletteName';label.textContent=item.label;
        if(query){
          const at=item.label.toLowerCase().indexOf(query.toLowerCase());
          if(at>=0){
            const mark=document.createElement('mark');mark.textContent=item.label.slice(at,at+query.length);
            label.replaceChildren(document.createTextNode(item.label.slice(0,at)),mark,document.createTextNode(item.label.slice(at+query.length)));
          }
        }
        b.innerHTML=icon(Object.hasOwn(icons,item.icon)?item.icon:'list');
        b.append(label);
        const group=document.createElement('small');group.textContent=category;b.append(group);
        if(item.shortcut){
          const k=document.createElement('span');k.className='paletteKeys';k.innerHTML=keycaps(item.shortcut);b.append(k);
        }
        items.append(b);
        return b;
      });
      list.replaceChildren(items);list.scrollTop=0;
      selected=-1;field.removeAttribute('aria-activedescendant');
      const focus=rows.findIndex(r=>r.enabled);
      // A disabled exact hit must not silently dispatch a different command.
      const exact=rows[0]&&!rows[0].enabled&&hasQuery&&[rows[0].original,rows[0].english].some(name=>search.fold(name)===search.fold(query));
      highlight(exact?-1:focus);
    }
    field.oncompositionstart=()=>{composing=true;};
    field.oncompositionend=()=>{composing=false;render();};
    field.oninput=e=>{if(!e.isComposing&&!composing)render();};
    field.onkeydown=e=>{
      if(e.isComposing||composing||e.keyCode===229)return;
      const code=e.code||e.key;
      if(Shortcuts.match(e)==='palette'){e.preventDefault();e.stopPropagation();field.select();return;}
      if(!['Enter','NumpadEnter','Escape','ArrowDown','ArrowUp','PageDown','PageUp'].includes(code))return;
      e.preventDefault();e.stopPropagation();
      if(code==='Escape'){dialog.close();return;}
      if(code==='Enter'||code==='NumpadEnter'){if(!e.repeat)execute(selected);return;}
      const delta=code.endsWith('Down')?1:-1;
      const n=code.startsWith('Page')?Math.max(1,Math.floor(list.clientHeight/(nodes[0]?.offsetHeight||42))):1;
      let next=selected;
      for(let i=0;i<n;i++){
        const step=search.next(rows,next,delta);
        if(i>0&&(step-next)*delta<=0)break;
        next=step;
      }
      highlight(next,true);
    };
    list.onpointermove=e=>{
      if(e.pointerType!=='mouse'||e.buttons)return;
      const target=e.target.closest('.paletteItem');
      if(target&&rows[+target.dataset.index]?.enabled)highlight(+target.dataset.index);
    };
    list.onpointerdown=e=>{
      if(e.pointerType==='mouse')e.preventDefault();
      e.stopPropagation();
    };
    list.onclick=e=>{
      const target=e.target.closest('.paletteItem');
      if(target)execute(+target.dataset.index);
    };
    render();field.focus({preventScroll:true});
    // A phone keyboard can resize only the visual viewport. Keep the active
    // option above it, without changing the editor's own viewport or zoom.
    const view=window.visualViewport;
    let pending=0;
    function fitKeyboard(){
      if(pending)return;
      pending=requestAnimationFrame(()=>{
        pending=0;
        if(!field.isConnected||!dialog.open)return;
        const reduced=view.scale===1&&innerHeight-view.height>76;
        dialog.classList.toggle('paletteKeyboard',reduced);
        if(reduced){
          dialog.style.setProperty('--paletteTop',Math.round(view.offsetTop)+'px');
          dialog.style.setProperty('--paletteHeight',Math.max(100,Math.floor(view.height)-20)+'px');
        }
        if(selected>=0)highlight(selected,true);
      });
    }
    if(view){
      view.addEventListener('resize',fitKeyboard);
      view.addEventListener('scroll',fitKeyboard);
      fitKeyboard();
    }
    disposeModal(field,()=>{
      view?.removeEventListener('resize',fitKeyboard);
      view?.removeEventListener('scroll',fitKeyboard);
      cancelAnimationFrame(pending);
      if(dialog.open&&$('paletteFind')!==field&&$('paletteFind'))return;
      dialog.classList.remove('paletteKeyboard');
      dialog.style.removeProperty('--paletteTop');
      dialog.style.removeProperty('--paletteHeight');
      if(dialog.getAttribute('aria-labelledby')===title.id)dialog.removeAttribute('aria-labelledby');
    });
    Motion.reveal?.(list);
  }
  return {open};
})();
