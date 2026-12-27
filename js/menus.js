'use strict';

// Project, edit and context menus use the same affordances. Passages
// and controller lanes keep their own data-dense selection grids.
function menuGroup(host,text){
  const row=document.createElement('div');
  row.className='menuGroup';row.setAttribute('role','presentation');
  row.textContent=text;host.append(row);
}
const actionIcons=new Map([
  ['plus','新建工程|添加事件|插入调号…|放大'],
  ['open','打开文件…|本地工程库…'],
  ['collection','云端工程库…|内置工程库…'],['shuffle','随机打开一首'],
  ['refresh','同步与协作…|Sync & collaborate…'],['archive','保存本地版本…'],['history','打开本地草稿|启动时优先恢复草稿|录音版本…'],
  ['pencil','重命名|重命名…|编辑事件|名称、音量和通道'],
  ['save','保存工程 JSON'],['midi','MIDI 2.0 与 MPE…|MIDI 2.0 & MPE…|MIDI 2.0 控制器…|MIDI 2.0 controls…|MIDI 导出设置…|导出 MIDI|导出单轨 MIDI|MIDI 事件'],
  ['wave','导出音频…'],['help','使用说明与快捷键'],
  ['flag','段落与片段…|段落与片段标记…'],['cue','跳到段落…|粘贴到光标处'],
  ['mixer','混音台|录音设置…|音符处理…|设置循环区间'],
  ['drums','鼓组步进…'],['bank','分区与音色…|改变音色|更换音色|全部音色与试听'],
  ['parts','分轨卷帘'],['edit','返回叠加卷帘|打开钢琴卷帘|音符工具'],
  ['clips','多轨片段视图'],['piano','调性与音高折叠|对齐调内音…|工程调性…'],
  ['note','静音 / 恢复音符|选中同音高|选中此轨音符|全选可见音符'],
  ['arrow','移至当前轨|移入选中音符'],['undo','撤销'],['redo','重做'],
  ['copy','连续复制|复制音轨|复制|重复…'],['paste','粘贴|粘贴到当前轨'],
  ['split','从此处切割|剪切|在播放头分割'],['join','合并同音高|拼接选中片段'],
  ['bin','删除|删除所选片段和内容|删除事件|删除音轨'],
  ['loop','开启循环|关闭循环|循环试听|循环选区'],
  ['close','清除区间'],['click','速度、拍号与调号'],
  ['velocity','音符属性…|Note properties…|设置力度|力度渐变|弯音范围…'],
  ['list','事件列表|MIDI 事件列表'],['curve','逐音表情…|Per-note expression…|选中音符的通道曲线…|Channel curves for note…|选择曲线|控制曲线|精确渐变…'],
  ['magnet','吸附所选起点|吸附所选时长'],['mixer','量化与摇摆…'],
  ['fit','时间轴缩放|适应工程范围'],['minus','缩小']
].flatMap(([name,labels])=>labels.split('|').map(text=>[text,name])));
function styleAction(b,label,hint){
  if(typeof Shortcuts!=='undefined'){
    const current=Shortcuts.hint(hint);
    if(current!==hint)b.lastElementChild.textContent=current;
    if(!current)hint='';
  }
  const name=actionIcons.get(label);
  if(name){
    b.querySelector('span').insertAdjacentHTML('afterbegin',icon(name));
    if(name==='bin')b.classList.add('menuDanger');
  }
  if(/^(⌘|⇧|Delete$)/.test(hint))b.classList.add('hasShortcut');
  if(hint==='✓')b.classList.add('chosen');
  if(label==='启动时优先恢复草稿'){
    b.classList.add('menuSwitch');b.setAttribute('role','menuitemcheckbox');
    b.setAttribute('aria-checked',hint==='✓');
    b.lastElementChild.textContent='';
  }
}

// Keep the old hover route as well as an explicit click target for touch.
// A short grace period lets the pointer cross the gap to a floating control.
function installMenus(){
  const quick=$('quick'),tones=$('toneMenu');
  const grid=document.querySelector('.grid-controls');
  const anchors={grid,click:$('click'),save:$('save')};
  let open='', pin=false, enter, leave, away, dragging=false;
  function hideTones(){
    clearTimeout(away);
    tones.hidden=true;
  }
  function hideQuick(){
    clearTimeout(enter);clearTimeout(leave);
    if(open)anchors[open].setAttribute('aria-expanded','false');
    quick.hidden=true;
    open='';pin=dragging=false;
  }
  function hideMenu(){
    if(!menu.hidden && menu.classList.contains('curves'))$('laneMenu').setAttribute('aria-expanded','false');
    if(!menu.hidden && menu.classList.contains('passages'))$('sectionJump').setAttribute('aria-expanded','false');
    $('viewMode').setAttribute('aria-expanded','false');
    $('project').setAttribute('aria-expanded','false');
    menu.hidden=true;
  }
  function close(){
    hideQuick();hideTones();hideMenu();
  }
  function delay(){
    clearTimeout(enter);clearTimeout(leave);
    if(!dragging && !pin)leave=setTimeout(hideQuick,210);
  }
  function slider(id,name,min,max,value,description,set){
    const line=document.createElement('label');
    line.innerHTML='<span>'+name+'</span><output></output><input id="'+id+'" type="range" '+
      'min="'+min+'" max="'+max+'" step="1" aria-label="'+name+'">';
    const input=line.querySelector('input'),output=line.querySelector('output');
    const update=()=>{
      output.textContent=description(+input.value);
      input.setAttribute('aria-valuetext',output.textContent);
      input.style.setProperty('--fill',(input.value-min)*100/(max-min)+'%');
    };
    input.value=value;
    update();
    input.oninput=()=>{update();set(+input.value);};
    input.onpointerdown=()=>{dragging=true;clearTimeout(leave);};
    input.onpointerup=input.onpointercancel=input.onlostpointercapture=()=>{
      dragging=false;input.blur();if(!quick.matches(':hover'))delay();
    };
    input.addEventListener('wheel',e=>{
      e.preventDefault();
      input.value=bound(+input.value-Math.sign(e.deltaY),min,max);
      input.oninput();
    },{passive:false});
    quick.append(line);
  }
  function action(host,label,fn,hint=''){
    const b=document.createElement('button');
    b.innerHTML='<span>'+esc(label)+'</span><small>'+esc(hint)+'</small>';
    if(host===quick && label)styleAction(b,label,hint);
    b.onclick=fn;
    host.append(b);
    return b;
  }
  function sync(){
    if(!open)return;
    if(open==='grid'){
      $('alignStart').disabled=$('alignDuration').disabled=s.recording || !s.selected.size;
      $('snapState').textContent=s.snap?'吸附已开启':'吸附已关闭';
      active($('snapState'),s.snap);
      if($('quickGroove'))$('quickGroove').disabled=s.recording;
    }
    if(open==='click'){
      $('tickState').textContent=s.metronome?'节拍器已开启':'节拍器已关闭';
      active($('tickState'),s.metronome);
      for(const id of ['quickPractice','quickRateReset','quickPhrase'])if($(id))$(id).disabled=s.recording || (id!=='quickPhrase' && s.externalClock?.mode==='follow');
    }
  }
  function show(id,pinned=false){
    clearTimeout(enter);clearTimeout(leave);
    if(open===id){
      if(pinned && pin)hideQuick();
      else pin=pin||pinned;
      return;
    }
    if(dialog.open || roll.down || dragging || (!pinned && (!menu.hidden || pin)))return;
    Motion.replacing(quick);
    close();
    open=id;pin=pinned;
    const anchor=anchors[id],rect=anchor.getBoundingClientRect();
    anchor.setAttribute('aria-expanded','true');
    quick.replaceChildren();
    quick.dataset.type=id;
    if(id==='click'){
      slider('tickLevel','节拍器音量',-60,0,audio.fx.click,n=>n+' dB',v=>{audio.fx.click=v;queueDraft();});
      action(quick,'',()=>$('click').click()).id='tickState';
      const en=I18n.lang==='en';
      slider('quickPractice',en?'Practice speed':'练习倍速',25,200,Math.round(s.practiceRate*100),n=>n+'%',v=>s.setPracticeRate(v/100));
      action(quick,en?'Original speed':'恢复原速',()=>{s.setPracticeRate(1);close();},'1×').id='quickRateReset';
      action(quick,en?'Phrase tempo…':'乐句速度…',()=>{close();FeelUI.phrase();}).id='quickPhrase';
    }else if(id==='grid'){
      slider('snapRange','吸附灵敏度',0,50,s.sensitivity,n=>n+'%',v=>s.sensitivity=v);
      slider('snapUnit','网格精度',1,10,s.division,n=>'1/'+n+' 拍',v=>{s.division=v;tools();});
      action(quick,'',()=>$('magnet').click()).id='snapState';
      menuGroup(quick,'对齐与量化');
      action(quick,'吸附所选起点',()=>s.snapNotes(false)).id='alignStart';
      action(quick,'吸附所选时长',()=>s.snapNotes(true)).id='alignDuration';
      action(quick,'量化与摇摆…',()=>{close();Compose.open();});
      action(quick,I18n.lang==='en'?'Groove templates…':'律动模板…',()=>{close();FeelUI.groove();}).id='quickGroove';
      action(quick,'调性与音高折叠',()=>{close();Compose.pitchMenu($('grid'));},s.key);
    }else{
      menuGroup(quick,'保存工程');
      action(quick,'保存本地版本…',()=>{close();LocalProjects.saveDialog();},'本机');
      action(quick,'保存工程 JSON',()=>{close();download();},'⌘ S');
      action(quick,'便携工程包…',()=>{close();Portable.open();},'ZIP');
      action(quick,SyncUI.label(),()=>{close();SyncUI.open();},SyncUI.state());
      menuGroup(quick,'浏览工程');
      action(quick,Catalog.label+'…',()=>{close();Catalog.open();},'试听');
      action(quick,'本地工程库…',()=>{close();LocalProjects.open();},'历史');
      menuGroup(quick,'导出文件');
      action(quick,'导出 MIDI',()=>{close();download(true);},'.mid');
      action(quick,ExpressionUI.exportTitle(),()=>{close();ExpressionUI.exportFile();},'.midi2');
      action(quick,'MIDI 导出设置…',()=>{close();midiExport();},'通道');
      action(quick,'导出单轨 MIDI',()=>{close();MidiRegions.quickMerge();},'格式 0');
      action(quick,'导出 MusicXML…',()=>{close();ScoreEditor.exportDialog();},'.musicxml · .mxl');
      action(quick,'导出音频…',()=>{close();Bounce.open();},'WAV · ZIP');
    }
    sync();I18n.prepare(quick);quick.hidden=false;
    const x=id==='save'?rect.right-quick.offsetWidth:rect.left+(rect.width-quick.offsetWidth)/2;
    quick.style.left=bound(x,7,innerWidth-quick.offsetWidth-7)+'px';
    quick.style.top=bound(rect.bottom+5,7,innerHeight-quick.offsetHeight-7)+'px';
  }
  for(const [id,anchor] of Object.entries(anchors)){
    anchor.setAttribute('aria-controls','quick');
    anchor.setAttribute('aria-expanded','false');
    anchor.addEventListener('pointerenter',e=>{
      if(e.pointerType!=='mouse'||e.buttons)return;
      clearTimeout(enter);
      if(open===id){clearTimeout(leave);return;}
      enter=setTimeout(()=>show(id),120);
    });
    anchor.addEventListener('pointerleave',delay);
  }
  quick.onpointerenter=()=>clearTimeout(leave);
  quick.onpointerleave=delay;
  $('click').oncontextmenu=e=>{e.preventDefault();show('click',true);};
  $('grid').onclick=()=>show('grid',true);
  $('save').onclick=()=>show('save',true);
  $('magnet').oncontextmenu=e=>{e.preventDefault();show('grid',true);};
  document.addEventListener('pointerdown',e=>{
    if(!menu.contains(e.target)&&!tones.contains(e.target)){
      hideTones();
      if(!(menu.classList.contains('viewModes') && $('viewMode').contains(e.target)) &&
         !(menu.classList.contains('projectMenu') && $('project').contains(e.target)) &&
         !(menu.classList.contains('curves') && $('laneMenu').contains(e.target)) &&
         !(menu.classList.contains('passages') && $('sectionJump').contains(e.target)))hideMenu();
    }
    if(!quick.contains(e.target)&&!anchors[open]?.contains(e.target))hideQuick();
  });
  for(const anchor of [$('viewMode'),$('project'),$('save'),$('editNotes'),$('actions'),$('take')]){
    anchor.addEventListener('keydown',e=>{
      if(e.code!=='ArrowDown' && e.code!=='ArrowUp')return;
      e.stopPropagation();e.preventDefault();
      const host=anchor===$('save')?quick:menu;
      if(host.hidden || anchor.getAttribute('aria-expanded')!=='true')anchor.click();
      if(host.hidden)return;
      const list=host.querySelectorAll('button:enabled');
      list[e.code==='ArrowDown'?0:list.length-1]?.focus();
    });
  }
  function navigate(host,e,target){
    if(host.hidden)return;
    if(e.code==='Escape'){
      e.stopPropagation();e.preventDefault();close();target?.focus({preventScroll:true});return;
    }
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.code) || e.target.tagName==='INPUT')return;
    e.stopPropagation();e.preventDefault();
    const list=[...host.querySelectorAll('button:enabled')],i=list.indexOf(document.activeElement);
    const j=e.code==='Home'?0:e.code==='End'?list.length-1:(i+(e.code==='ArrowUp'?-1:1)+list.length)%list.length;
    list[j]?.focus({preventScroll:true});list[j]?.scrollIntoView({block:'nearest'});
  }
  quick.addEventListener('keydown',e=>navigate(quick,e,anchors[open]));
  menu.addEventListener('keydown',e=>{
    const sections=menu.classList.contains('passages');
    if(menu.hidden)return;
    if(!sections && !menu.classList.contains('curves'))return navigate(menu,e,menu.menuOwner);
    if(e.code==='Escape'){
      const target=sections?($('sectionJump').getClientRects().length?'sectionJump':'project'):'laneMenu';
      e.stopPropagation();close();$(target).focus();return;
    }
    const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:sections?-1:-2,ArrowDown:sections?1:2}[e.code];
    if(!step)return;
    e.stopPropagation();e.preventDefault();
    const items=[...menu.querySelectorAll('button:enabled')],i=items.indexOf(document.activeElement);
    items[(i+step+items.length)%items.length]?.focus();
  });
  window.addEventListener('resize',close);
  document.addEventListener('scroll',e=>{
    if(e.target===document)close();
  },true);
  window.addEventListener('blur',close);
  tones.onpointerenter=()=>clearTimeout(away);
  tones.onpointerleave=()=>{away=setTimeout(hideTones,200);};
  function submenu(button){
    if(button.disabled)return;
    button.classList.add('hasSubmenu');
    const showTones=()=>{
      if(menu.hidden || !s.selected.size || s.recording)return;
      clearTimeout(away);
      const rect=menu.getBoundingClientRect();
      if(Math.max(rect.left,innerWidth-rect.right)<225)return;
      tones.replaceChildren();
      action(tones,'全部音色与试听',()=>{close();library('move');},'SF2 / SF3').className='moreTones';
      const key=t=>[fontFor(t.patch,t)?.id,t.patch,monitorPatch(t.patch,t)].join('/');
      const used=new Set([...s.selected].map(n=>key(s.owners.get(n))));
      const options=new Map();
      for(const t of s.p.tracks)if(!options.has(key(t)))options.set(key(t),t);
      for(const lib of Project.library){
        const t={patch:lib.patch,fontId:'builtin'};
        if(!options.has(key(t)))options.set(key(t),t);
      }
      for(const [identifier,t] of options){
        const id=t.patch, f=fontFor(id,t);
        if(!f || needsBank(t))continue;
        const b=action(tones,displayTone(id,t),()=>{
          close();
          if(!s.selected.size || s.recording)return;
          let target=t;
          if(!target.notes){
            target=Project.track(id,s.p.tracks.length);bindBank(target,f);s.p.tracks.push(target);
          }
          s.toTrack(target);
          roll.focusTrack(target);
          requestAnimationFrame(()=>$('tracks').children[s.trackView.lines.get(s.current)]?.scrollIntoView({block:'nearest'}));
        },used.has(identifier)?'✓':id);
        b.style.setProperty('--chip',t.color||Project.colorFor(id));
        b.classList.toggle('chosen',used.has(identifier));
        b.role='menuitem';b.dataset.patch=id;b.title=f.filename+' · '+patchFor(id,t).name;
      }
      I18n.prepare(tones);tones.hidden=false;
      tones.style.left=(rect.right+tones.offsetWidth+7<=innerWidth?rect.right+4:rect.left-tones.offsetWidth-4)+'px';
      tones.style.top=bound(rect.top,6,innerHeight-tones.offsetHeight-6)+'px';
    };
    button.onpointerenter=e=>{if(e.pointerType==='mouse')showTones();};
    button.onpointerleave=()=>{away=setTimeout(hideTones,200);};
    button.onkeydown=e=>{if(e.code==='ArrowRight'){e.stopPropagation();showTones();tones.firstElementChild?.focus();}};
  }
  return {close,sync,submenu,visible:()=>!quick.hidden || !menu.hidden || !tones.hidden};
}

function midiExport(scope='all',track=s.current){
  MidiRegions.exportDialog(scope,track);
}
