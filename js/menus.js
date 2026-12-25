'use strict';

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
      quick.append(document.createElement('hr'));
      action(quick,'吸附所选起点',()=>s.snapNotes(false)).id='alignStart';
      action(quick,'吸附所选时长',()=>s.snapNotes(true)).id='alignDuration';
      action(quick,'量化与摇摆…',()=>{close();Compose.open();});
      action(quick,'调性与音高折叠',()=>{close();Compose.pitchMenu($('grid'));},s.key);
    }else{
      action(quick,'保存本地版本…',()=>{close();LocalProjects.saveDialog();},'本机');
      action(quick,'本地工程库…',()=>{close();LocalProjects.open();},'历史');
      action(quick,'保存工程 JSON',()=>{close();download();},'⌘ S');
      action(quick,'导出 MIDI',()=>{close();download(true);},'.mid');
      action(quick,'导出单轨 MIDI',()=>{close();download(true,0);},'格式 0');
      action(quick,'导出音频…',()=>{close();Bounce.open();},'WAV · ZIP');
    }
    sync();quick.hidden=false;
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
      if(!(menu.classList.contains('curves') && $('laneMenu').contains(e.target)) &&
         !(menu.classList.contains('passages') && $('sectionJump').contains(e.target)))hideMenu();
    }
    if(!quick.contains(e.target)&&!anchors[open]?.contains(e.target))hideQuick();
  });
  menu.addEventListener('keydown',e=>{
    const sections=menu.classList.contains('passages');
    if(menu.hidden || !(sections || menu.classList.contains('curves')))return;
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
      if(Math.max(rect.left,innerWidth-rect.right)<213)return;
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
        const b=action(tones,toneName(id,t),()=>{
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
        b.role='menuitem';b.dataset.patch=id;b.title=f.filename+' · '+patchFor(id,t).name;
      }
      tones.hidden=false;
      tones.style.left=(rect.right+tones.offsetWidth+7<=innerWidth?rect.right+4:rect.left-tones.offsetWidth-4)+'px';
      tones.style.top=bound(rect.top,6,innerHeight-tones.offsetHeight-6)+'px';
    };
    button.onpointerenter=e=>{if(e.pointerType==='mouse')showTones();};
    button.onpointerleave=()=>{away=setTimeout(hideTones,200);};
    button.onkeydown=e=>{if(e.code==='ArrowRight'){e.stopPropagation();showTones();tones.firstElementChild?.focus();}};
  }
  return {close,sync,submenu,visible:()=>!quick.hidden || !menu.hidden || !tones.hidden};
}
