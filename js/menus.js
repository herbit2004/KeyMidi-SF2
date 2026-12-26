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
  ['archive','保存本地版本…'],['history','打开本地草稿|启动时优先恢复草稿|录音版本…'],
  ['pencil','重命名|重命名…|编辑事件|名称、音量和通道'],
  ['save','保存工程 JSON'],['midi','MIDI 导出设置…|导出 MIDI|导出单轨 MIDI|MIDI 事件'],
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
  ['velocity','设置力度|力度渐变|弯音范围…'],
  ['list','事件列表|MIDI 事件列表'],['curve','选择曲线|控制曲线|精确渐变…'],
  ['magnet','吸附所选起点|吸附所选时长'],['mixer','量化与摇摆…'],
  ['fit','时间轴缩放|适应工程范围'],['minus','缩小']
].flatMap(([name,labels])=>labels.split('|').map(text=>[text,name])));
function styleAction(b,label,hint){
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
    }
    if(open==='click'){
      $('tickState').textContent=s.metronome?'节拍器已开启':'节拍器已关闭';
      active($('tickState'),s.metronome);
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
    }else if(id==='grid'){
      slider('snapRange','吸附灵敏度',0,50,s.sensitivity,n=>n+'%',v=>s.sensitivity=v);
      slider('snapUnit','网格精度',1,10,s.division,n=>'1/'+n+' 拍',v=>{s.division=v;tools();});
      action(quick,'',()=>$('magnet').click()).id='snapState';
      menuGroup(quick,'对齐与量化');
      action(quick,'吸附所选起点',()=>s.snapNotes(false)).id='alignStart';
      action(quick,'吸附所选时长',()=>s.snapNotes(true)).id='alignDuration';
      action(quick,'量化与摇摆…',()=>{close();Compose.open();});
      action(quick,'调性与音高折叠',()=>{close();Compose.pitchMenu($('grid'));},s.key);
    }else{
      menuGroup(quick,'保存工程');
      action(quick,'保存本地版本…',()=>{close();LocalProjects.saveDialog();},'本机');
      action(quick,'保存工程 JSON',()=>{close();download();},'⌘ S');
      menuGroup(quick,'浏览工程');
      action(quick,Catalog.label+'…',()=>{close();Catalog.open();},'试听');
      action(quick,'本地工程库…',()=>{close();LocalProjects.open();},'历史');
      menuGroup(quick,'导出文件');
      action(quick,'导出 MIDI',()=>{close();download(true);},'.mid');
      action(quick,'MIDI 导出设置…',()=>{close();midiExport();},'通道');
      action(quick,'导出单轨 MIDI',()=>{close();download(true,0);},'格式 0');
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
      if(!(menu.classList.contains('projectMenu') && $('project').contains(e.target)) &&
         !(menu.classList.contains('curves') && $('laneMenu').contains(e.target)) &&
         !(menu.classList.contains('passages') && $('sectionJump').contains(e.target)))hideMenu();
    }
    if(!quick.contains(e.target)&&!anchors[open]?.contains(e.target))hideQuick();
  });
  for(const anchor of [$('project'),$('save'),$('editNotes'),$('actions'),$('take')]){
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
      const key=t=>[fontFor(t.patch,t)?.id,t.patch].join('/');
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
          requestAnimationFrame(()=>$('tracks').children[s.active]?.scrollIntoView({block:'nearest'}));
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

function midiExport(){
  if(s.recording)return toast('请先结束录制');
  modal('导出标准 MIDI',`<form id="smfExport">
    <div class="smfOptions">
      <label>文件格式<select id="smfType"><option value="1">格式 1 · 分轨</option><option value="0">格式 0 · 合并</option></select></label>
      <label>范围<select id="smfScope"><option value="all">所有音轨</option><option value="heard">仅可听音轨</option></select></label>
      <label>混音<select id="smfMix"><option value="raw">保留原始事件</option><option value="mix">写入推子与移调</option></select></label>
    </div>
    <p id="smfHint"></p>
    <div class="smfHead"><strong id="smfSummary"></strong><label>编号起点<select id="smfBase" aria-label="乐器编号起点"><option value="0">0–127</option><option value="1">1–128</option></select></label></div>
    <div class="smfScroll"><table><thead><tr><th>音轨</th><th>通道</th><th title="CC 0 / CC 32">Bank 键值</th><th>Program</th></tr></thead><tbody id="smfParts"></tbody></table></div>
    <p id="smfStatus" role="status"></p>
    <div class="buttons"><button id="smfCancel" type="button">取消</button><button class="primary" id="smfSave">导出 .mid</button></div>
  </form>`,true);
  const form=$('smfExport');
  $('smfCancel').onclick=()=>dialog.close();
  let data;
  function review(){
    const mix=$('smfMix').value==='mix',audible=$('smfScope').value==='heard';
    $('smfHint').textContent=(mix?'把移调写进音高，音量、声像、混响和合唱近似写入 CC 7 / 10 / 91 / 93。':
      '保留原音高、弯音和控制器，忽略混音台的附加调节。')+'MIDI 不含采样和本机效果链。';
    $('smfStatus').textContent='';$('smfParts').replaceChildren();
    $('smfSummary').textContent='';$('smfSave').disabled=true;
    data=null;
    try{
      data=Midi.exchange(s.p,{mix,audible});
      const base=+$('smfBase').value,raw=+$('smfType').value===0;
      const {channels,project,warnings}=data;
      const count=new Set(channels.values()).size;
      $('smfSummary').textContent=(raw?'合并为 1 轨':project.tracks.length+' 个声部')+' · '+count+' 通道 · '+project.ppq+' PPQ';
      const frag=document.createDocumentFragment();
      for(const [t,ch] of channels){
        const el=document.createElement('tr');
        const [msb,lsb,pg]=Midi.preset(t.patch,ch);
        const switches=t.events.filter(e=>e.type==='program' && e.beat>0).length;
        el.innerHTML='<td><i></i><span translate="no">'+esc(displayTrackName(t))+'</span></td><td>'+(ch+1)+(ch===9?' 鼓':'')+'</td><td>'+msb[2]+' / '+lsb[2]+'</td><td>'+
          (pg[1]+base)+(switches?' <small>另有 '+switches+' 次切换</small>':'')+'</td>';
        el.querySelector('i').style.background=t.color;
        el.title=displayTrackName(t)+' · '+displayTone(t.patch,t)+' · '+I18n.t('原始编号')+' '+pg[1];
        frag.append(el);
      }
      $('smfParts').append(frag);
      $('smfStatus').textContent=[...warnings,'Bank 显示 MSB / LSB。编号起点只影响查看。'].join('。');
      $('smfSave').disabled=false;
    }catch(err){$('smfStatus').textContent=err.message;}
  }
  form.onchange=review;review();
  form.onsubmit=e=>{
    e.preventDefault();
    if(!data)return;
    const format=+$('smfType').value;
    dialog.close();download(true,format,data.project);
  };
}
