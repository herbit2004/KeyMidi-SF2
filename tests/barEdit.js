'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(b,m)=>{if(!b)throw Error(m);};
  const next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const settle=async()=>{await next();await Motion.settled();await next();};
  const input=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new Event('input',{bubbles:true}));};
  const p=Project.create();
  p.meters.push({beat:4,beatsPerMeasure:3,denominator:4});
  p.tempos.push({beat:4,bpm:90},{beat:7,bpm:120});
  p.range={start:4.03,end:9.75};
  p.tracks[0].notes=[2,4,7,10].map(startTime=>({midiNote:65,velocity:92,startTime,endTime:startTime+(startTime===2?3:.25)}));
  loadProject(p);await settle();
  const before=s.snapshot().data;
  const menuOpen=async()=>{
    $('actions').click();await settle();
    const item=[...$('menu').querySelectorAll('button')].find(b=>/插入或删除小节|Insert or delete bars/.test(b.textContent));
    assert(item,'全局小节入口');item.click();await settle();
    assert(dialog.open && $('barEditor'),'全局小节面板');
  };
  await menuOpen();
  $('barRange').click();
  assert(+$('barStart').value===2 && +$('barCount').value===2,'A–B 两端按拍号向外取整');
  input('barCount',0);assert($('barApply').disabled,'无效数量保护');
  input('barCount',2);$('barHold').click();$('barApply').click();await settle();
  assert(!dialog.open && s.current.notes.at(-1).startTime===16 && s.current.notes[0].endTime===11,'插入并延续长音');
  assert(Math.abs(s.p.range.start-10.03)<1e-9 && Math.abs(s.p.range.end-15.75)<1e-5,'插入移动范围');
  s.history();await settle();assert(s.snapshot().data===before,'撤销应该还原');
  $('clipView').click();await settle();await menuOpen();
  $('barRange').click();$('barDelete').click();await settle();
  const host=window.frameElement;
  for(const width of [390,320,680,1400]){
    host.style.width=width+'px';await next();
    assert(dialog.scrollWidth<=dialog.clientWidth+1,'全局小节横向溢出 '+width+' '+dialog.scrollWidth+'/'+dialog.clientWidth);
    const bounds=$('barApply').getBoundingClientRect();
    assert(bounds.right<=innerWidth+1 && bounds.width>20,'操作入口位置');
  }
  $('barApply').click();await settle();
  assert(!dialog.open && s.current.notes.length===2 && s.current.notes[1].startTime===4,'删除两小节');
  assert(!s.p.range && s.position===4 && Arrangement.visible(),'删除循环与光标');
  s.history();await settle();assert(s.snapshot().data===before,'片段视图恢复原始工程');
  await menuOpen();$('barCancel').click();await settle();assert(s.snapshot().data===before,'取消未改变');
  report('卷帘和片段菜单 · 输入边界 · A–B 向外取整 · 跨拍号小节插入、延音保留和删除 · 撤销 · 4 种宽度');
};
