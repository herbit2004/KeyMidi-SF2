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
  testView('clips');await settle();await menuOpen();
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
  const row=(...d)=>[77,84,114,107,0,0,0,d.length+4,...d,0,255,47,0];
  const original=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,3,0,96,...row(),
    ...row(0,255,32,1,2,0,255,4,1,84,132,64,192,3,130,56,255,5,1,88,0,144,60,91,24,128,60,2),
    ...row(131,96,192,8)]);
  await importFile(new File([original],'ordering.mid'));await settle();
  const snapshot=s.snapshot().data;
  await menuOpen();$('barDelete').click();input('barStart',2);input('barCount',1);$('barApply').click();
  await settle();assert(!dialog.open&&s.snapshot().data!==snapshot,'Remove bar 2');
  const exported=Midi.exchange(s.p).project;
  let notice;
  const expected=Midi.write(exported,1,{onOrderNotice:info=>{notice=info.message;}});
  assert(notice,'Missing notification about relocated controls');
  MidiRegions.exportDialog('all',s.current,'1');
  await settle();assert(!$('smfSave').disabled,'Order edit cannot be exported');
  const proto=HTMLAnchorElement.prototype,click=proto.click;
  let link;
  try{proto.click=function(){link=this.href;};$('smfSave').click();}finally{proto.click=click;}
  await next();
  assert(link&&!dialog.open&&!$('toast').hidden&&$('toast').textContent===notice,'No export order notice '+$('toast').textContent);
  const bytes=new Uint8Array(await (await fetch(link)).arrayBuffer());URL.revokeObjectURL(link);
  assert(bytes.length===expected.length&&bytes.every((x,i)=>x===expected[i]),'Settings vs direct write');
  const out=Midi.read(bytes.buffer,'After').project;
  assert(out.tracks.find(t=>t.notes.length)?.patch==='0:3','Wrong program after shared-channel edit');
  assert(out.meta.find(e=>e.type===5)?.midiPrefix==null&&out.meta.some(e=>e.type===5),'Lyric inherited a channel prefix');
  s.history();await settle();assert(s.snapshot().data===snapshot,'MIDI splice undo');
  report('SMF 1 · same-tick program order · channel prefix · unbound lyric · export notice · undo');
  report('卷帘和片段菜单 · 输入边界 · A–B 向外取整 · 跨拍号小节插入、延音保留和删除 · 撤销 · 4 种宽度');
};
