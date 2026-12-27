'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const assert=(v,m)=>{if(!v)throw Error(m);};
  const drafts=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>drafts.set(key,value),getItem:key=>drafts.get(key)||null,removeItem:key=>drafts.delete(key)
  }});
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const key=(code,mods={})=>document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,...mods}));
  const rail9=$('tracks');
  const row=()=>rail9.firstElementChild.getBoundingClientRect().height;
  await frame();
  // Compact layout may fit the entire nine-part song. Exercise that case
  // as well as a height that requires fractional scrolling in both modes.
  if(rail9.scrollHeight<=rail9.clientHeight){
    testView('clips');await Motion.settled();await frame();
    assert(rail9.scrollTop===0,'首屏能放下时意外滚动');
    testView('clips');await Motion.settled();await frame();
  }
  const originalHeight=window.frameElement.style.height;
  window.frameElement.style.height='570px';await frame();await frame();await Motion.settled();
  rail9.scrollTop=34;const at=rail9.scrollTop;
  report('进入片段前 '+at+' px · '+rail9.children.length+' 轨');
  testView('clips');await Motion.settled();await frame();await wait(200);
  const visibleRail=()=>rail9.getBoundingClientRect(),score=()=>$('clipCanvas').getBoundingClientRect();
  const checkRows=label=>{
    const mismatch=[...rail9.children].map((el,i)=>Math.abs(el.getBoundingClientRect().top-score().top-Arrangement.rowY(i)));
    const max=Math.max(...mismatch);
    assert(max<1,label+' · 标签与片段行错位 '+max);
    assert(Math.abs(visibleRail().bottom-$('clipFooter').getBoundingClientRect().top)<1,label+' · 底部不等高');
  };
  const starts=()=>Math.abs(rail9.firstElementChild.getBoundingClientRect().top-visibleRail().top)<1.5 && rail9.scrollTop===0;
  checkRows('切换时');
  assert(at>0 && Math.abs(rail9.scrollTop-at)<.5,'切换视图时改变了用户的滚动位置 '+at+' → '+rail9.scrollTop);
  $('clipLocate').click();await frame();assert(starts(),'主动定位后片段首轨被裁切');
  assert(Math.abs(visibleRail().top-document.querySelector('.trackHead').getBoundingClientRect().bottom)<1.5,'左栏保留了对齐留白');
  rail9.scrollTop=row()*1.56;await wait(210);
  assert(Math.abs(rail9.scrollTop-row()*1.56)<1,'滚动后强制凑齐整行');
  checkRows('行间滚动');
  const center=(rail9.scrollHeight-rail9.clientHeight)/2;rail9.scrollTop=center;await wait(100);
  const mid=Math.floor(center/row())+1;
  assert(Math.abs(rail9.children[mid].getBoundingClientRect().top-score().top-Arrangement.rowY(mid))<1.6,'中间音轨未对齐');
  rail9.scrollTop=rail9.scrollHeight;await wait(210);
  assert(Math.abs(rail9.lastElementChild.getBoundingClientRect().bottom-visibleRail().bottom)<1.5,'左栏底部留白或最后一轨裁切');
  checkRows('最后一行');
  const beforeFocus=rail9.scrollHeight;
  const mute=rail9.lastElementChild.querySelector('[data-track=mute]');
  mute.focus({preventScroll:true});await wait(230);
  assert(rail9.scrollHeight===beforeFocus&&mute.getBoundingClientRect().bottom<=visibleRail().bottom+1,'末行控件改变滚动范围');
  mute.blur();await wait(230);
  assert(rail9.scrollHeight===beforeFocus,'收起控件时滚动范围改变');
  assert(Math.abs(Arrangement.rowY(rail9.children.length)+score().top-$('clipFooter').getBoundingClientRect().top)<1.5,'右栏底部留白或最后一轨裁切');
  $('clipCanvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-10000,cancelable:true}));await frame();
  assert(starts(),'右栏滚动回到顶部');
  $('clipCanvas').dispatchEvent(new WheelEvent('wheel',{deltaY:10000,cancelable:true}));await frame();
  $('clipLocate').click();await frame();
  assert(rail9.scrollTop===0 && starts(),'定位当前轨');
  const host=window.frameElement,original=host.style.width;
  for(const w of [390,446,680,1100,1440]){
    host.style.width=w+'px';await frame();await frame();checkRows(w+'px');
    rail9.scrollTop=71.33;await frame();checkRows(w+'px 滚动');
    rail9.scrollTop=0;
  }
  host.style.width=original;host.style.height=originalHeight;await frame();await frame();
  testView('clips');await Motion.settled();
  report('9 轨片段 · 5 种宽度首尾与中间逐行对齐、自由滚动、反向同步和定位');
  const p=sampleProject();
  p.tracks[0].events=[{beat:1,type:'bend',value:1024},{beat:3,type:'cc',number:7,value:84}];
  loadProject(p);await frame();
  s.snap=true;
  const before=s.snapshot().data;
  testView('clips');await wait(260);
  const canvas=$('clipCanvas'),rail=$('tracks'),step=(canvas.clientWidth-24)/20;
  assert(before===s.snapshot().data && Arrangement.visible(),'切换视图不能写入工程');
  const point=(b,i=0)=>{
    const r=canvas.getBoundingClientRect(),a=rail.children[Math.max(0,i)].getBoundingClientRect();
    return {clientX:r.left+12+b*step,clientY:i<0?r.top+10:r.top+Arrangement.rowY(i)+a.height/2};
  };
  const fire=(name,pt,opt={})=>canvas.dispatchEvent(new PointerEvent('pointer'+name,{...pt,bubbles:true,pointerId:100,...opt}));
  const tap=(b,i,opts)=>{const p=point(b,i);fire('down',p,opts);fire('up',p,opts);};
  const drag=(a,b,opts={})=>{fire('down',a,opts);fire('move',b,opts);fire('up',b,opts);};
  drag(point(1),point(5,1));
  assert(s.snapshot().data===before,'目标冲突保护');
  fire('down',point(1));fire('move',point(17,1));key('Escape');fire('up',point(17,1));
  assert(s.snapshot().data===before,'取消拖动');
  drag(point(1),point(17,1));await frame();
  assert(s.p.tracks[0].notes.length===24 && s.p.tracks[1].notes.length===24 && s.current.events[0]?.beat===17,'多轨移动');
  assert(s.current.clips[0].start===16,'跨轨片段位置');
  report('片段 · 冲突与 Esc 保留原数据 · 跨轨拖动连同 MIDI 事件移动');
  $('undo').click();await frame();assert(s.snapshot().data===before,'整批撤销');
  drag(point(.04),point(1));await frame();
  assert(s.current.clips[0].start===1 && s.current.notes.length===30,'左裁剪');
  drag(point(3.94),point(3));await frame();
  assert(s.current.clips[0].end===3 && s.current.notes.length===28,'右裁剪');
  key('KeyZ',{metaKey:true});await frame();key('KeyZ',{metaKey:true});await frame();
  tap(1,0);tap(2,-1);$('clipSlice').click();await frame();
  assert(s.current.clips.length===2 && s.current.clips[0].end===2,'按播放头分割 '+JSON.stringify(s.current.clips));
  $('clipJoin').click();await frame();assert(s.current.clips.length===1 && s.current.clips[0].end===4,'拼接');
  tap(14,0);tap(14,1,{shiftKey:true});
  $('clipRepeat').click();await frame();
  assert(s.p.tracks[0].notes.length===40 && s.p.tracks[1].notes.length===20,'多轨重复');
  const raw=JSON.parse(projectData(true)),again=Project.parse(raw);
  assert(again.tracks[0].clips.length===2 && again.tracks[0].notes.length===40,'JSON 保存与打开');
  report('左右裁剪、撤销、时间尺分割、拼接、Shift 跨轨重复、JSON 回读');
  $('clipCycle').click();await wait(155);
  assert(s.running && s.loop && s.p.range?.start===16 && s.p.range?.end===20 && s.beat>16 && s.playing.length,'循环预听');
  $('performView').click();await Motion.settled();$('arrangeView').click();await Motion.settled();
  assert(s.running && Arrangement.visible(),'演奏与多轨切换');
  s.stop();await frame();$('fit').click();
  const r=canvas.getBoundingClientRect();
  canvas.dispatchEvent(new MouseEvent('dblclick',{clientX:r.left+12+(canvas.clientWidth-24)/24,clientY:point(1).clientY,bubbles:true}));
  assert(!Arrangement.visible() && s.selected.size===8,'双击卷帘编辑 '+s.selected.size);
  assert(!s.loop&&s.position===0&&s.p.range.start===16&&s.p.range.end===20,'双击另一片段后应保留 A–B 并暂停循环');
  s.start();await frame();assert(s.anchorBeat===0,'静止时双击打开后仍从前一循环开始');s.stop();
  report('片段循环播放 · 演奏模式往返 · 双击回卷帘选择 8 个原音符并从该片段播放');
  const q=Project.create(),a=q.tracks[0];
  a.notes=[{midiNote:60,startTime:3,endTime:3.5,velocity:80}];
  a.events=[{type:'cc',number:64,value:127,beat:3.25},{type:'cc',number:64,value:0,beat:5}];
  q.tracks.push(Project.track('0:4',1,{notes:[
    {midiNote:65,startTime:9,endTime:10,velocity:80},{midiNote:55,startTime:12,endTime:16,velocity:80}
  ]}));
  loadProject(q);await frame();testView('clips');await Motion.settled();await frame();
  // A rapid pointer release can arrive before a pointermove event.
  fire('down',point(1,0));fire('up',point(1,1));await frame();
  assert(s.current===q.tracks[1] && s.current.events.at(-1).beat===4 &&
    s.current.notes[0].endTime===10,'快速跨轨拖放后踏板须在边界松开');
  s.history();await frame();
  tap(1,0);tap(5,0,{shiftKey:true});drag(point(1,0),point(1,1));await frame();
  assert(s.current.events.at(-1).beat===5 && s.current.notes.at(-1).endTime===5,'整组保留实际踏板');
  report('快速跨轨释放、单段踏板截断与跨小节整组保留');
};
