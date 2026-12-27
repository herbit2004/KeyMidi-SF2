'use strict';

I18n.add({
  '轨道组':'Track folder','新建轨道组':'New track folder','新建轨道组…':'New track folder…',
  '轨道组设置':'Folder settings','轨道组设置…':'Folder settings…','轨道组选项':'Folder options',
  '组名':'Folder name','组音量':'Folder level','组静音':'Mute folder','组独奏':'Solo folder',
  '组内音轨':'Tracks in folder','添加当前轨':'Add current track',
  '移到轨道组…':'Move to folder…','移到轨道组':'Move to folder','移出轨道组':'Remove from folder',
  '解散轨道组':'Dissolve folder','音轨均保留':'Keep tracks',
  '折叠轨道组':'Collapse folder','展开轨道组':'Expand folder','显示整组':'Show all in folder','隐藏整组':'Hide all in folder',
  '选择其他组的音轨会将它移入本组。':'Selecting a track from another folder moves it here.',
  '轨道组列表有误':'Invalid track folder list','轨道组名称或标识有误':'Invalid folder name or ID',
  '找不到对应的轨道组':'Missing track folder','请展开相应轨道组，或重新复制片段':'Expand the source and destination folders or copy the clips again.',
  '在音轨选项里新建轨道组，勾选需要一起混音的轨道。点组名折叠或展开，组音量与各轨音量相乘。折叠只收起列表、分轨和片段，眼睛才控制显隐与回放。解散组会保留每条音轨。':
    'Create a folder in Track options and select its tracks. Click its name to fold the list, parts and clips. The eye controls visibility and playback. Folder level multiplies each track’s level. Dissolving a folder keeps every track.'
});
const FolderUI=(()=>{
  const model=Project.folders,text=I18n.t;
  for(const [label,key] of [['新建轨道组…','folder'],['移到轨道组…','folder'],['移出轨道组','arrow'],
    ['解散轨道组','unchain'],['轨道组设置…','mixer'],['添加当前轨','plus'],['展开轨道组','down'],['折叠轨道组','up']])actionIcons.set(label,key);

  // Only opaque IDs go into this local preference. Never attach fold state
  // to the song, the cloud library, or a saved version of the project.
  const key='keymidi.sf2.foldedFolders';
  function read(){
    try{
      const ids=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(ids))return ids.slice(-256).filter(id=>typeof id==='string'&&id.length<=80);
    }catch{}
    return [];
  }
  s.readFolds=p=>{
    if(!p.folders?.length)return [];
    const ids=new Set(read());
    return p.folders.filter(g=>ids.has(g.id)).map(g=>g.id);
  };
  s.saveFold=(id,folded)=>{
    const ids=read().filter(v=>v!==id);
    if(folded)ids.push(id);
    try{localStorage.setItem(key,JSON.stringify(ids.slice(-256)));}catch{}
  };
  s.inParts=()=>roll.parts.on;
  const canEdit=g=>!s.recording && (!g||s.p.folders?.includes(g));
  const color=row=>row.members[0]?.color||'#79d6e7';
  const members=g=>s.p.tracks.filter(t=>t.folder===g.id);
  const title=row=>text(row.folded?'展开轨道组':'折叠轨道组');
  const stopKeys=e=>{
    if(!e.ctrlKey&&!e.metaKey&&['Enter','Space','Tab','ArrowRight','ArrowLeft'].includes(e.code))e.stopPropagation();
  };
  function after(g,focus='',animate=false){
    requestAnimationFrame(()=>{
      const row=s.trackView.rows.find(r=>r.folder===g),el=row && $('tracks').children[row.line];
      if(!el)return;
      if(animate){
        Motion.reveal?.(el.querySelector('.folderToggle'),2);
        if(!row.folded)for(let i=1;i<=Math.min(6,row.members.length);i++)Motion.reveal?.($('tracks').children[row.line+i]?.querySelector('.trackDetails'),3);
      }
      if(focus)el.querySelector(focus)?.focus({preventScroll:true});
    });
  }
  function fold(row,focus=''){
    if(!canEdit(row.folder)||roll.down||trackDrag)return;
    if(s.setFolderFold(row.folder.id,!row.folded))after(row.folder,focus,true);
  }
  function toggle(g,prop,focus){
    if(!canEdit(g))return;
    if(prop==='visible'){
      const tracks=members(g),on=!tracks.every(t=>t.visible);
      for(const t of tracks)t.visible=on;
    }else g[prop]=!g[prop];
    s.commit();
    if(focus)after(g,focus);
  }
  function attach(t,g){
    if(!canEdit(g)||!s.p.tracks.includes(t))return;
    if(g){
      t.folder=g.id;
      s.setFolderFold(g.id,false,false);
    }else delete t.folder;
    s.commit();
    if(g)after(g,'',true);
  }
  function trackActions(t){
    const options=[['新建轨道组…',()=>edit(null,t)]];
    if(s.p.folders?.some(g=>g.id!==t.folder))options.push(['移到轨道组…',()=>move(t)]);
    if(t.folder)options.push(['移出轨道组',()=>attach(t,null)]);
    return options;
  }
  function move(t){
    if(!canEdit()||!s.p.tracks.includes(t))return;
    const folders=s.p.folders.filter(g=>g.id!==t.folder);
    modal('移到轨道组','<form id="folderMove"><b translate="no">'+esc(displayTrackName(t))+'</b>'+
      '<select id="folderDestination" aria-label="轨道组"></select><div class="buttons">'+
      '<button type="button" id="folderCancel">取消</button><button class="primary" id="folderJoin">应用</button></div></form>');
    const select=$('folderDestination');
    folders.forEach((g,i)=>{const item=new Option(displayFolderName(g),String(i));item.translate=false;select.add(item);});
    $('folderCancel').onclick=()=>dialog.close();
    $('folderMove').onsubmit=e=>{
      e.preventDefault();
      const g=folders[select.selectedIndex];
      if(g)attach(t,g);
      dialog.close();
    };
    select.focus();
  }
  function edit(g=null,initial=s.current){
    if(!canEdit(g))return;
    const tracks=s.p.tracks.slice(),snapshot=s.last;
    const other=s.p.folders?.some(f=>f!==g);
    modal(g?'轨道组设置':'新建轨道组','<form id="folderEditor">'+
      '<label for="folderName">组名<input id="folderName" maxlength="48" required autocomplete="off" translate="no"></label>'+
      '<label class="mixField" for="folderLevel"><span>组音量</span><input type="range" id="folderLevel" min="0" max="200" step="1"><output></output></label>'+
      '<div class="row folderCaption"><span>组内音轨</span><span class="spacer"></span><output id="folderCount"></output></div>'+
      '<div id="folderMembers"></div>'+(other?'<small>选择其他组的音轨会将它移入本组。</small>':'')+
      '<div class="buttons"><button type="button" id="folderCancel">取消</button>'+
      '<button class="primary" id="folderApply">应用</button></div></form>');
    const form=$('folderEditor'),name=$('folderName'),level=$('folderLevel'),list=$('folderMembers');
    const groups=new Map(s.p.folders?.map(f=>[f.id,displayFolderName(f)]));
    name.value=g?.name??text('轨道组')+' '+(groups.size+1);
    level.value=Math.round(100*(g?.level??1));
    const fields=tracks.map((t,i)=>{
      const label=document.createElement('label'),owner=g?.id!==t.folder && groups.get(t.folder);
      label.style.setProperty('--track',t.color);
      label.innerHTML='<input type="checkbox" value="'+i+'"><i></i><span translate="no">'+esc(displayTrackName(t))+'</span>'+
        (owner?'<small translate="no">'+esc(owner)+'</small>':'');
      const field=label.firstElementChild;
      field.checked=g?t.folder===g.id:t===initial;
      list.append(label);return field;
    });
    function update(){
      const selected=tracks.filter((t,i)=>fields[i].checked);
      form.style.setProperty('--track',selected[0]?.color||'var(--cyan)');
      $('folderCount').textContent=selected.length+' / '+tracks.length;
      $('folderApply').disabled=!name.value.trim()||(!g&&!selected.length);
      return selected;
    }
    const meter=()=>{level.style.setProperty('--value',level.value/2+'%');level.nextElementSibling.textContent=level.value+'%';};
    level.oninput=meter;level.ondblclick=()=>{level.value=100;meter();};
    list.onchange=update;name.oninput=update;meter();update();
    $('folderCancel').onclick=()=>dialog.close();
    form.onsubmit=e=>{
      e.preventDefault();
      if(!canEdit(g)||s.last!==snapshot)return dialog.close();
      const selected=update();
      if($('folderApply').disabled)return;
      if(g){g.name=name.value.trim();model.setMembers(s.p,g,selected);}
      else g=model.create(s.p,name.value,selected);
      g.level=level.valueAsNumber/100;
      dialog.close();s.commit();after(g,'',true);
    };
    name.focus();name.select();
  }
  function menu(anchor,row){
    const g=row.folder;
    if(!canEdit(g))return;
    popup(anchor,[
      ['轨道组设置…',()=>edit(g),Math.round(g.level*100)+'%'],
      [row.folded?'展开轨道组':'折叠轨道组',()=>fold(row)],
      ['添加当前轨',()=>attach(s.current,g),'',s.current.folder===g.id],null,
      ['解散轨道组',()=>{if(canEdit(g)&&model.remove(s.p,g))s.commit();},'音轨均保留']
    ]);
  }
  function header(row){
    const {folder:g,members:tracks,folded}=row;
    const el=document.createElement('div'),all=tracks.every(t=>t.visible),some=tracks.some(t=>t.visible);
    el.className='track folderTrack';el.dataset.folder=g.id;
    el.classList.toggle('current',folded && tracks.includes(s.current));
    el.style.setProperty('--track',color(row));
    el.innerHTML='<button class="folderToggle" aria-expanded="'+(!folded)+'">'+icon(folded?'right':'down')+icon('folder')+
      '<span translate="no">'+esc(displayFolderName(g))+'</span><small>'+tracks.length+'</small></button>'+
      '<button class="more folderMore" title="轨道组选项">'+icon('more')+'</button>'+
      '<div class="folderTools"><button class="folderMute" title="组静音" aria-label="组静音">M</button><button class="folderSolo" title="组独奏" aria-label="组独奏">S</button>'+
      '<button class="folderEye" title="'+(all?'隐藏整组':'显示整组')+'">'+icon(some?'eye':'hide')+'</button>'+
      '<button class="folderGain" title="组音量">'+Math.round(g.level*100)+'%</button></div>';
    const button=selector=>el.querySelector(selector),arrow=button('.folderToggle');
    arrow.title=title(row)+' · '+displayFolderName(g);arrow.setAttribute('aria-label',arrow.title);
    arrow.onclick=e=>fold(row,e.detail?'':'.folderToggle');
    arrow.onkeydown=e=>{
      if((e.code==='ArrowRight'&&folded)||(e.code==='ArrowLeft'&&!folded)){e.preventDefault();fold(row,'.folderToggle');}
    };
    button('.folderMore').onclick=e=>menu(e.currentTarget,row);
    button('.folderGain').onclick=()=>edit(g);
    for(const [name,prop] of [['.folderMute','mute'],['.folderSolo','solo'],['.folderEye','visible']]){
      const b=button(name);
      if(prop==='visible'){
        b.setAttribute('aria-pressed',all?'true':some?'mixed':'false');
        b.classList.toggle('partial',some&&!all);
      }else active(b,g[prop]);
      b.onclick=e=>toggle(g,prop,e.detail?'':name);
    }
    el.oncontextmenu=e=>{e.preventDefault();menu(e,row);};
    el.onkeydown=stopKeys;
    return el;
  }
  function sync(){
    if(!s.p.folders?.length)return;
    for(const row of s.trackView.rows)if(row.folder){
      const el=$('tracks').children[row.line];
      if(!el?.classList.contains('folderTrack'))continue;
      const output=el.querySelector('.folderGain'),value=Math.round(row.folder.level*100)+'%';
      if(output.textContent!==value)output.textContent=value;
      for(const b of el.querySelectorAll('button'))b.disabled=s.recording;
    }
  }
  function meter(input,g){
    const value=Math.round(g.level*100);
    if(+input.value!==value)input.value=value;
    input.style.setProperty('--value',value/2+'%');
    input.nextElementSibling.textContent=value+'%';
    input.setAttribute('aria-valuetext',value+'%');
  }
  function strip(row){
    const g=row.folder,el=document.createElement('div');
    el.className='strip folderStrip';
    el.innerHTML='<button class="mixName" translate="no">'+icon('folder')+'<span></span></button>'+
      '<label class="mixField field-level"><input type="range" class="folderFader" min="0" max="200" step="1"><output></output></label>'+
      '<button class="mixMute" title="组静音" aria-label="组静音">M</button><button class="mixSolo" title="组独奏" aria-label="组独奏">S</button>';
    el.querySelector('.mixName').onclick=()=>fold(el.folderRow);
    el.querySelector('.mixMute').onclick=()=>toggle(g,'mute');
    el.querySelector('.mixSolo').onclick=()=>toggle(g,'solo');
    const input=el.querySelector('input');
    function apply(){
      if(!canEdit(g))return;
      g.level=input.valueAsNumber/100;meter(input,g);
      for(const t of el.folderRow.members)audio.applyMix(t);
    }
    function save(){
      if(!canEdit(g))return;
      const zero=g.level===0;
      s.commit('folder:'+g.id,zero===el.wasZero);
      el.wasZero=zero;
    }
    input.oninput=apply;input.onchange=save;
    input.ondblclick=()=>{input.value=100;apply();save();};
    input.onwheel=e=>{
      if(input!==document.activeElement||!canEdit(g))return;
      e.preventDefault();input.value=+input.value-Math.sign(e.deltaY)*(e.shiftKey?1:3);apply();save();
    };
    input.onpointerup=()=>input.blur();
    el.onkeydown=stopKeys;
    return el;
  }
  function syncStrip(el,row){
    const {folder:g,members:tracks}=row;
    el.folderRow=row;el.wasZero=g.level===0;
    el.style.setProperty('--track',color(row));
    el.classList.toggle('silent',!tracks.some(t=>s.audible(t)));
    el.classList.toggle('selected',row.folded && tracks.includes(s.current));
    const b=el.querySelector('.mixName'),input=el.querySelector('input');
    b.querySelector('span').textContent=displayFolderName(g);
    b.title=title(row)+' · '+displayFolderName(g);b.setAttribute('aria-expanded',!row.folded);
    input.setAttribute('aria-label',displayFolderName(g)+' '+text('组音量'));
    meter(input,g);
    active(el.querySelector('.mixMute'),g.mute);active(el.querySelector('.mixSolo'),g.solo);
    for(const control of el.querySelectorAll('input,button'))control.disabled=s.recording;
  }
  // The summary uses the same time transform and interval indexes as clips.
  // Keep every member visible as a thin horizontal band even when folded.
  function summary(c,row,top,h,x,width,visibleRow){
    c.save();c.fillStyle='#ffffff07';c.fillRect(0,top+2,width,h-4);
    const gap=Math.min(1.8,h/(row.members.length*4)),step=Math.min(8,(h-16)/Math.max(1,row.members.length));
    const y=top+(h-step*row.members.length)/2;
    row.members.forEach((t,i)=>{
      c.fillStyle=t.color;
      c.globalAlpha=(s.folderMix.audible(t)?.76:.26)*(row.folded?1:.68);
      for(const u of visibleRow(t)){
        const a=Math.max(0,x(u.start)),z=Math.min(width,x(u.end));
        if(z>a)c.fillRect(a,y+i*step,Math.max(1,z-a-1.5),Math.max(1,step-gap));
      }
    });
    c.restore();
  }
  return {header,trackActions,menu,fold,edit,strip,syncStrip,sync,summary};
})();
