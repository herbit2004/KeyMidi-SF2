'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(v,message)=>{if(!v)throw Error(message);};
  const settle=async()=>{await frame();await Motion.settled();await frame();};
  const prefs=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,v),removeItem:k=>prefs.delete(k)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silence=ctx.createGain();silence.gain.value=0;audio.limiter.connect(silence).connect(ctx.destination);
  const host=window.frameElement,styles=host.style.cssText;
  const p=Project.create(),rail=$('tracks'),canvas=$('clipCanvas');
  p.tracks=['A','B','C','D'].map((name,i)=>{
    const startTime=i===3?13:1;
    return Project.track('0:0',i,{name,color:Project.colors[i],level:i?.85:.5,notes:[{startTime,endTime:startTime+1,midiNote:60+2*i,velocity:42}]});
  });
  loadProject(p);await settle();s.snap=true;
  const item=name=>{
    const b=$$('#menu button').find(b=>b.querySelector('span')?.textContent===I18n.t(name));
    assert(b&&!b.disabled,'缺少入口 '+name);b.click();
  };
  const row=i=>rail.querySelector('[data-index="'+i+'"]');
  const action=(i,name)=>{row(i).querySelector('[data-track="more"]').click();item(name);};
  const click=selector=>{const b=rail.querySelector(selector);assert(b&&!b.disabled,'缺少按钮 '+selector);b.click();};
  const group=()=>s.p.folders[0];
  const order=()=>[...rail.children].map(el=>el.dataset.index??'G').join('');
  const align=()=>{
    const top=canvas.getBoundingClientRect().top;
    const diff=[...rail.children].map((el,i)=>Math.abs(el.getBoundingClientRect().top-top-Arrangement.rowY(i)));
    assert(Math.max(...diff)<1,'组名与片段行错位 '+Math.max(...diff));
  };
  const pointer=(kind,b,i)=>{
    const r=canvas.getBoundingClientRect();
    const pt={clientX:r.left+12+(canvas.clientWidth-24)*b/20,clientY:r.top+Arrangement.rowY(i)+rail.firstElementChild.getBoundingClientRect().height/2};
    canvas.dispatchEvent(new PointerEvent('pointer'+kind,{...pt,pointerId:71,button:0,bubbles:true}));
  };
  const tap=(b,i)=>{pointer('down',b,i);pointer('up',b,i);};
  const notes=()=>s.p.tracks.map(t=>t.notes.length).join('');
  const fader=value=>{
    const input=document.querySelector('#mixList .folderFader');
    input.value=value;
    for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
  };
  try{
    const initial=s.snapshot().data;
    action(0,'新建轨道组…');await settle();
    assert($('folderEditor')&&$('folderMembers').querySelector('input').checked,'新建组未默认选中当前轨');
    $('folderCancel').click();assert(s.snapshot().data===initial,'取消造成改动');
    action(0,'新建轨道组…');
    $('folderName').value='Band <keys>';
    $$('#folderMembers input')[2].click();$('folderLevel').value=50;
    host.style.width='335px';host.style.height='640px';await settle();
    assert(dialog.scrollWidth<=dialog.clientWidth+1,'窄屏组设置溢出');
    $('folderApply').click();await settle();
    assert(order()==='G0213' && group().level===.5 && group().name==='Band <keys>','非连续分组');
    assert(rail.scrollWidth<=rail.clientWidth+1,'窄屏组标题溢出');
    assert(!rail.querySelector('keys') && rail.querySelector('.folderToggle span').textContent==='Band <keys>','组名必须是纯文本');
    host.style.cssText=styles;await settle();
    assert(s.p.tracks.map(t=>t.name).join('')==='ABCD','分组改变底层轨序');
    assert(audio.gainFor(s.current)===.25 && s.current.level===.5,'组与轨音量相乘');
    const again=Project.parse(JSON.parse(projectData(true)));
    assert(again.tracks[2].folder===group().id && again.folders[0].level===.5,'工程 JSON 保存组');
    report('非连续分组 · 保留原轨顺序 · 组名转义 · 小屏 · JSON');
    click('.folderSolo');await frame();
    assert(s.p.tracks.map(t=>+s.audible(t)).join('')==='1010','组独奏');
    const projected=Midi.exchange(s.p,{audible:true,mix:true}).project;
    assert(projected.tracks.length===2 && projected.tracks[0].events.some(e=>e.number===7&&e.value===64),'MIDI 混音投影');
    assert(Bounce.plan(s,{mode:'stems'}).jobs.length===2,'音频分轨导出');
    click('.folderSolo');await frame();click('.folderMute');await frame();
    assert(s.p.tracks.map(t=>+s.audible(t)).join('')==='0101','组静音');
    click('.folderMute');await frame();
    $('mix').click();await settle();
    const render=async()=>{
      const plan=Bounce.plan(s,{mode:'current',tail:0,fx:false});
      const {buffer}=await Bounce.render(plan,plan.jobs[0],()=>{});
      return buffer.getChannelData(0).reduce((v,x)=>v+x*x,0);
    };
    const first=await render(),n=s.undoList.length;
    fader(25);await frame();
    const second=await render();
    assert(first>0 && Math.abs(second/first-.25)<.03,'实际离线渲染增益 '+second/first);
    assert(s.undoList.length===n+1 && rail.querySelector('.folderGain').textContent==='25%','组推子同步与历史');
    $('undo').click();await frame();assert(group().level===.5,'撤销组推子');
    $('mixList').children[2].querySelector('.mixName').click();await frame();
    assert(s.active===2,'混音台的轨道映射');
    $('closeMix').click();await settle();
    report('组静音 / 独奏 · 混音台映射与推子 · 离线渲染实际能量 · 分轨和 MIDI 输出');
    const before=s.snapshot().data,history=s.undoList.length;
    click('.folderToggle');await settle();
    assert(order()==='G13' && s.active===2 && s.snapshot().data===before && s.undoList.length===history,'折叠改变工程或活动轨');
    assert(s.audible(s.current)&&s.readFolds(s.p).includes(group().id),'折叠应仅保存本机偏好');
    s.selectAll();assert(s.selected.size===4,'叠加卷帘保留折叠组的音符');
    $('clipView').click();await settle();$('fit').click();align();
    tap(1,1);await frame();assert(s.active===1,'折叠后点选错误');
    pointer('down',1,1);pointer('move',1,0);pointer('up',1,0);await frame();
    assert(notes()==='1111','拖到组标题必须取消移动');
    pointer('down',1,1);pointer('move',1,2);pointer('up',1,2);await frame();
    assert(notes()==='1012' && s.active===3,'折叠后的跨轨拖动');
    $('undo').click();await frame();assert(order()==='G13' && notes()==='1111','撤销跨轨拖动');
    tap(1,0);await frame();
    if(Motion.enabled()){
      const leaving=rail.parentElement.querySelector('.retiredTracks');
      assert(leaving?.inert && leaving.children.length===3,'旧行须暂留且不能响应');
      assert(canvas.parentElement.querySelector('.plotPrevious'),'片段未与旧行一起过渡');
      assert(Math.abs(leaving.getBoundingClientRect().top-rail.getBoundingClientRect().top)<=1,'折叠首帧行错位');
    }
    await settle();assert(!document.querySelector('.retiredTracks,.plotPrevious'),'过渡残留');assert(order()==='G0213','片段标题可展开');align();
    for(const width of [342,768,1240]){
      host.style.width=width+'px';await settle();align();
      rail.scrollTop=70;await frame();align();rail.scrollTop=0;
    }
    host.style.cssText=styles;await settle();
    $('partView').click();await settle();
    const parts=()=>roll.parts.rows.map(r=>r.i).join('');
    assert(parts()==='0213','分轨顺序');
    s.selectAll();click('.folderToggle');await settle();
    assert(parts()==='13' && s.selected.size===2,'分轨折叠避免误编辑');
    s.selectAll();assert(s.selected.size===2,'全选仅包含展开的分轨');
    click('.folderToggle');await settle();click('.folderEye');await frame();
    assert(parts()==='13'&&!s.audible(s.p.tracks[2]),'组眼睛控制显隐与回放');
    click('.folderEye');await frame();assert(parts()==='0213','显隐恢复');
    $('partView').click();await settle();
    report('多宽度组行同步 · 头部触控折叠 · 跨轨拖动 · 叠加和分轨的显隐与选区');
    click('.folderToggle');await settle();
    const source=row(1),a=source.getBoundingClientRect(),b=rail.firstElementChild.getBoundingClientRect();
    source.dispatchEvent(new PointerEvent('pointerdown',{pointerId:74,button:0,bubbles:true,clientX:a.left+15,clientY:a.top+7}));
    window.dispatchEvent(new PointerEvent('pointerup',{pointerId:74,button:0,bubbles:true,clientX:b.left+15,clientY:b.top+7}));
    await frame();
    assert(s.p.tracks.find(t=>t.name==='B').folder===group().id,'拖到折叠组标题未入组');
    $('undo').click();await frame();
    assert(order()==='G13','撤销拖入轨道组');
    action(1,'移到轨道组…');$('folderJoin').click();await settle();
    assert(order()==='G0123','通过菜单加入轨道组');
    action(1,'移出轨道组');await frame();assert(order()==='G0213'&&!s.p.tracks[1].folder,'移出轨道组');
    click('.folderMore');item('轨道组设置…');
    $('folderName').value='New';$('folderApply').click();await settle();
    assert(group().name==='New','组名编辑');
    s.choose(0);s.seek(0);$('record').click();await frame();
    assert(s.recording && $$('#tracks .folderTrack button').every(b=>b.disabled),'录制中应锁定所有组按钮');
    assert(!s.setFolderFold(group().id,true),'录制中禁止更改折叠状态');
    $('stop').click();await frame();
    const beforeRemove=JSON.stringify(s.p.tracks.map(t=>t.notes));
    click('.folderMore');item('解散轨道组');await frame();
    assert(!s.p.folders && order()==='0123' && !s.p.tracks.some(t=>t.folder),'解散只清除组关系');
    assert(JSON.stringify(s.p.tracks.map(t=>t.notes))===beforeRemove,'解散改变演奏');
    $('undo').click();await frame();
    assert(group().name==='New' && order()==='G0213','解散可撤销');
    report('拖放入组 · 成员移入移出 · 重命名 · 录制保护 · 解散保留音轨 · 撤销');
  }finally{
    if(s.running)s.stop();s.allOff();
    if(dialog.open)dialog.close();
    host.style.cssText=styles;
    clearTimeout(draftTimer);savedDraft=true;
  }
};
