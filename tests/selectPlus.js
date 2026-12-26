'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const frame=()=>new Promise(requestAnimationFrame),paint=async()=>{await frame();await frame();};
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const host=window.frameElement,el=id=>$('sp'+id);
  const ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const set=(id,x)=>{
    const control=el(id);control.value=x;
    control.dispatchEvent(new Event('input',{bubbles:true}));
    control.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const open=async (anchor='editNotes')=>{
    $(anchor).click();
    const item=$$('#menu button').find(b=>b.textContent.includes(I18n.t('条件筛选…')));
    assert(item&&item.querySelector('svg'),'条件筛选入口');item.click();await paint();
    assert(dialog.open&&dialog.classList.contains('selectEditor'),'条件筛选窗口');
  };
  const tab=i=>el('Tabs').children[i].click();
  const note=(midiNote,startTime,length=.5,velocity=90)=>({midiNote,startTime,endTime:startTime+length,velocity});
  const p=Project.create();
  p.tracks[0].notes=[note(60,0),note(67,0,1,100),note(67,0,.25,70),note(72,1),note(74,1.05,.015),note(76,2,.01),note(67,4)];
  p.tracks.push(Project.track('128:0',1,{notes:[note(36,0,.01),note(42,1.5),note(36,2)]}));
  p.range={start:0,end:4};loadProject(p);await paint();
  const raw=s.snapshot().data,initial=p.tracks[0].notes[0],history=s.undoList.length;
  s.selected=new Set([initial]);s.change('selection');
  await open();
  assert(el('scope').value==='selected'&&s.selected.size===1,'原选区');
  set('scope','visible');set('window','loop');set('names','G, C');set('soft',80);tab(1);set('voice','top');set('parts','1,2');
  assert(s.selected.size===2&&[...s.selected].every(n=>[67,72].includes(n.midiNote)),'多维筛选');
  el('Hits').querySelector('input').click();assert(s.selected.size===1,'排除候选');
  el('All').click();assert(s.selected.size===2,'恢复候选');
  el('Play').click();await paint();assert(playVisible()&&s.snapshot().data===raw,'隔离试听');
  function playVisible(){return !!el('Play').querySelector('svg');}
  el('Cancel').click();await paint();
  assert(s.selected.size===1&&s.selected.has(initial)&&s.snapshot().data===raw&&s.undoList.length===history,'取消还原');
  report('跨轨 · 选区 · A–B · 音名与声部 · 勾选与试听取消');
  await open('actions');set('scope','visible');tab(2);set('check','short');
  assert(s.selected.size===1&&[...s.selected][0].midiNote===76,'保护鼓组和倚音');
  el('protect').click();assert(s.selected.size===3,'可复核全部超短音');
  set('check','duplicate');
  assert(s.selected.size===1&&[...s.selected][0].velocity===70,'重复音仅标记多余的一枚');
  set('kind','mute');el('OK').click();await paint();
  assert(s.current.notes.filter(n=>n.muted).length===1&&s.undoList.length===history+1,'只静音重复音');
  $('undo').click();await paint();assert(s.snapshot().data===raw,'还原静音');
  report('超短音复核 · 鼓与装饰音保护 · 重复音静音与撤销');
  await open();set('names','G4');set('kind','edit');set('pitch',80);assert(el('OK').disabled,'拦截越界');
  set('pitch',2);set('offset',120);set('length',50);set('value',-8);
  for(const [w,h] of [[320,680],[390,844],[844,390],[1280,840]]){
    host.style.width=w+'px';host.style.height=h+'px';await paint();
    for(const a of [el('Main'),el('Foot'),dialog])assert(a.scrollWidth<=a.clientWidth+2,w+' 横向溢出 '+a.id+' '+a.scrollWidth+'/'+a.clientWidth);
    const r=el('OK').getBoundingClientRect();
    assert(r.bottom<=innerHeight&&r.left>0&&r.right<=innerWidth,'确认位置 '+w+' × '+innerHeight+' @ '+[r.left,r.top,r.right,r.bottom].map(n=>n.toFixed(1))+' · '+getComputedStyle(dialog).display+' '+[dialog.clientHeight,el('Main').clientHeight,el('Foot').offsetTop]);
  }
  assert(s.snapshot().data===raw,'预览不落盘');el('OK').click();await paint();
  assert(s.selected.size===3&&[...s.selected].every(n=>n.midiNote===69&&n.startTime%1===.25),'调整音高与时间');
  assert(s.current.notes[1].velocity===92&&s.current.notes[1].endTime===.75,'时值与力度');
  assert(s.undoList.length===history+1,'一次调整单步撤销');
  $('undo').click();await paint();assert(s.snapshot().data===raw,'调整撤销');
  await open();set('scope','visible');set('kit','36');set('kind','extract');el('OK').click();await paint();
  assert(s.current.patch==='128:0'&&s.current.notes.length===2&&s.p.tracks[1].notes.length===1,'提取鼓件');
  await open();set('kind','move');set('track',1);el('OK').click();await paint();
  assert(s.p.tracks[2].notes.length===0&&s.current.notes.length===3,'移回已有轨');
  $('undo').click();await paint();$('undo').click();await paint();assert(s.snapshot().data===raw,'连续撤销');
  $('language').click();await paint();await open();
  if(I18n.lang==='en')assert(!/[\u3400-\u9fff]/u.test(dialog.innerText),'英文筛选面板');
  $('close').click();await paint();
  report('四种视口 · 组合编辑与撤销 · 鼓件提取与移动 · 语言切换');
};
