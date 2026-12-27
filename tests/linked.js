'use strict';

window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const assert=(v,message)=>{if(!v)throw Error(message);};
  const settle=async()=>{await Motion.settled();await frame();};
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const mute=ctx.createGain();mute.gain.value=0;audio.limiter.connect(mute).connect(ctx.destination);
  const key=(code,mods={})=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true,...mods}));
  const p=Project.create();
  p.tracks[0].name='Part <A>';p.tracks[0].notes=[{startTime:1,endTime:2,midiNote:61,velocity:82}];
  p.tracks[0].events=[{type:'cc',number:11,beat:.5,value:95}];
  p.tracks.push(Project.track('0:33',1,{name:'Part B',level:.4,notes:[{startTime:15,endTime:16,midiNote:47,velocity:71}]}));
  loadProject(p);await frame();s.snap=true;
  const before=s.snapshot().data;
  testView('clips');await settle();$('fit').click();
  const canvas=$('clipCanvas'),host=window.frameElement,styles=host.style.cssText;
  function position(beat,index){
    const r=canvas.getBoundingClientRect(),h=$('tracks').children[index].getBoundingClientRect().height;
    return {clientX:r.left+12+beat*(canvas.clientWidth-24)/20,clientY:r.top+Arrangement.rowY(index)+h/2};
  }
  const pointer=(type,beat,index)=>canvas.dispatchEvent(new PointerEvent('pointer'+type,
    {...position(beat,index),pointerId:99,button:0,bubbles:true}));
  const tap=(b,i)=>{pointer('down',b,i);pointer('up',b,i);};
  const value=(id,x)=>{$(id).value=x;$(id).dispatchEvent(new Event('input',{bubbles:true}));};
  const note=(i,b)=>s.p.tracks[i].notes.find(n=>n.startTime===b);
  try{
    assert(Arrangement.visible() && $('clipLink').disabled,'空选区禁用关联入口');
    tap(1,0);$('clipLink').click();await settle();
    assert(dialog.open && $('linkPlan') && $('linkStart').valueAsNumber===4,'预览起点');
    value('linkStart',0);assert($('linkApply').disabled,'禁止覆盖原片段');
    $('linkAfter').click();value('linkTrack',1);value('linkCount',3);
    assert($('linkApply').disabled && s.snapshot().data===before,'批量目标碰撞不写入');
    $('linkEnd').click();assert(!$('linkApply').disabled && $('linkStart').valueAsNumber===16,'直达空闲末尾');
    $('linkAfter').click();value('linkCount',2);
    host.style.width='340px';host.style.height='640px';await settle();
    assert(dialog.scrollWidth<=dialog.clientWidth+1,'小屏关联设置横向溢出');
    host.style.cssText=styles;await settle();
    $('linkCancel').click();assert(s.snapshot().data===before,'取消预览保留原稿');
    canvas.dispatchEvent(new MouseEvent('contextmenu',{...position(1,0),bubbles:true,cancelable:true}));
    const entry=$$('#menu button').find(b=>b.querySelector('span')?.textContent===I18n.t('关联副本…'));
    assert(entry,'片段菜单入口');entry.click();value('linkTrack',1);value('linkCount',2);$('linkApply').click();await settle();
    const a=s.p.tracks[0].clips[0],b=s.p.tracks[1].clips;
    assert(!dialog.open && a?.link && b.length===2 && b.every(m=>m.link===a.link),'三份关联关系');
    assert(note(1,5).midiNote===61 && note(1,9).velocity===82 && s.p.tracks[1].level===.4,'跨轨目标混音独立');
    assert($('clipLink').classList.contains('linked'),'关联选区入口高亮');
    report('链形入口和片段菜单 · 跨轨预览 · 目标冲突与取消保护 · 窄屏 · 建立多份副本');
    $('fit').click();await frame();
    canvas.dispatchEvent(new MouseEvent('dblclick',{...position(5,1),bubbles:true}));await settle();
    assert(!Arrangement.visible() && s.selected.has(note(1,5)) && s.selected.size===1,'双击选取单个关联副本');
    key('ArrowUp');await frame();
    assert([note(0,1),note(1,5),note(1,9)].every(n=>n.midiNote===62) && note(1,15).midiNote===47,'起音同步，不触及已有音符');
    Lanes.list();document.querySelector('.eventList [data-edit]').click();
    $('ask').elements.namedItem('value').value='64';$('ask').requestSubmit();dialog.close();await frame();
    assert(s.p.tracks.every(t=>t.events.every(e=>e.value===64)),'通过事件列表编辑控制器');
    $('undo').click();await frame();
    assert(s.p.tracks.every(t=>t.events.every(e=>e.value===95)) && note(1,9).midiNote===62,'一次撤销所有副本');
    $('redo').click();await frame();
    assert(s.p.tracks.every(t=>t.events.every(e=>e.value===64)),'重做');
    const again=Project.parse(JSON.parse(projectData(true)));
    assert(again.tracks[1].clips.every(m=>m.link===again.tracks[0].clips[0].link),'JSON 保持关联');
    const flat=Midi.read(Midi.write(again).buffer).project;
    assert(flat.tracks.reduce((n,t)=>n+t.notes.length,0)===4 && !flat.tracks.some(t=>t.clips.some(c=>c.link)),'MIDI 平铺');
    report('双击卷帘 · 键盘移调 · 事件列表同步 CC · 整体撤销重做 · JSON 与 MIDI');
    testView('clips');await settle();$('fit').click();tap(5,1);
    $('clipLink').click();await settle();
    assert($('linkOff'),'解除入口');$('linkOff').click();await settle();
    assert(!s.p.tracks[1].clips[0].link && s.p.tracks[1].clips[1].link,'只解除所选副本');
    tap(1,0);key('ArrowRight',{shiftKey:true});await frame();
    assert(s.p.tracks[0].clips[0].start===4 && s.p.tracks[0].clips[0].link,'整段移动保留关联');
    $('clipRepeat').click();await frame();
    assert(s.p.tracks[0].clips.length===2 && !s.p.tracks[0].clips[1].link,'常规重复独立');
    $('undo').click();await frame();$('fit').click();await frame();
    pointer('down',4.04,0);pointer('move',4.5,0);pointer('up',4.5,0);await frame();
    assert(!s.p.tracks[0].clips[0].link && !s.p.tracks[1].clips[1].link,'裁剪与单例清理');
    $('undo').click();await frame();
    assert(s.p.tracks[0].clips[0].link===s.p.tracks[1].clips[1].link && s.p.tracks[0].clips[0].link,'撤销恢复关联');
    report('解除单份 · 移动仍关联 · 独立重复 · 裁剪及撤销恢复');

    // An SMF control track may precede the source clip and share its
    // channel. The user opens only the notes track, not the control row.
    const q=Project.create();
    q.tracks=[0,0,1,2].map((channel,i)=>Project.track('0:0',i,{channel}));
    const [src,ctrl,dst,pad]=q.tracks;
    src.clips=[{start:4,end:8,name:'Key'}];
    src.notes=[{midiNote:60,startTime:4,endTime:8,velocity:91,release:44,onOrder:[4,5],offOrder:[8,8]}];
    ctrl.events=[{type:'cc',beat:3.5,number:84,value:51},{type:'cc',beat:3.75,number:88,value:104},
      {type:'poly',beat:5.5,number:60,value:63},{type:'cc',beat:8,number:88,value:31,midiOrder:[8,6]},
      {type:'poly',beat:8,number:60,value:0}];
    pad.notes=[{midiNote:45,startTime:15,endTime:16,velocity:70}];
    loadProject(q);await settle();if(!Arrangement.visible())testView('clips');
    await settle();$('fit').click();await frame();
    tap(5,0);$('clipLink').click();await settle();
    value('linkTrack',2);value('linkStart',12);value('linkCount',1);
    assert(!$('linkApply').disabled,'不冲突的目的轨不可用');
    $('linkApply').click();await settle();
    assert(dst.notes.length===1&&dst.notes[0].startTime===12&&dst.clips[0].link===src.clips[0].link,'未建关联');
    const verify=(project,from)=>{
      const all=project.tracks.flatMap(t=>t.events);
      const paired=[...KeyPressure.prefixes(project.tracks,project)].filter(([,b])=>b.n.midiNote===60);
      assert(paired.length===6&&paired.filter(([e])=>e.number===84&&e.value===from).length===2,
        '关联两份前缀应有 6 条，实际为 '+paired.length);
      assert(all.filter(e=>e.type==='poly'&&e.number===60).length===4,'触后应有两次按压和两次归零');
    };
    verify(q,51);
    $('fit').click();await frame();
    canvas.dispatchEvent(new MouseEvent('dblclick',{...position(13,2),bubbles:true}));await settle();
    assert(s.selected.has(dst.notes[0]),'副本选取');
    $('editNotes').click();await frame();
    $$('#menu button').find(b=>b.innerText.includes(I18n.lang==='en'?'Note properties':'音符属性')).click();
    await settle();if($('kdExtra').inert)$('kdToggle').click();await settle();
    const from=$('ask').elements.source;
    assert(+from.value===51,'音符属性中的滑音起点缺失');
    from.value=53;from.dispatchEvent(new Event('input',{bubbles:true}));$('ask').requestSubmit();await settle();
    verify(q,53);
    assert(ctrl.events.some(e=>e.number===84&&e.beat===3.5&&e.value===53),'修改副本移动了原件的外部控制');
    const saved=Project.parse(JSON.parse(projectData(true)));
    verify(saved,53);
    for(const mode of [0,1])verify(Midi.read(Midi.write(saved,mode).buffer).project,53);
    $('undo').click();await frame();verify(s.p,51);$('redo').click();await frame();verify(s.p,53);
    report('跨文件轨的 CC84、CC88 和逐键触后 · 关联并修改副本 · 原控制轨位置 · 撤销、重做、JSON、MIDI 0 / 1');
  }finally{
    host.style.cssText=styles;
    if(dialog.open)dialog.close();
    clearTimeout(draftTimer);savedDraft=true;
  }
};
