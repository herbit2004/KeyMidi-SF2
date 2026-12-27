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
  const p=Project.create();
  p.tracks[0].notes=[{midiNote:50,startTime:0,endTime:.25,velocity:87},{midiNote:60,startTime:1,endTime:1.2,velocity:90}];
  loadProject(p);await frame();
  const settings=mode=>{
    $('record').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
    assert(dialog.open && $('recordForm'),'录制键右键设置');
    document.querySelector('#recordModes [data-mode="'+mode+'"]').click();
    $('recA').value=0;$('recB').value=1;
    $('recGrid').value='4';$('recGrid').dispatchEvent(new Event('change'));$('recStrength').value=100;
    $('recordForm').requestSubmit();
    assert(!dialog.open && s.p.range.end===1 && s.recordMode===mode,'设置录音区间');
  };
  const after=async seconds=>{
    const limit=performance.now()+3200;
    while(ctx.currentTime<s.anchorTime+seconds && performance.now()<limit)await wait(8);
    assert(performance.now()<limit,'音频时钟未前进');
  };
  settings('replace');$('record').click();await after(.09);
  key('KeyZ');await after(.25);
  document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyZ',bubbles:true}));
  await after(.58);await frame();
  assert(!s.running && s.current.notes.length===2 && s.current.takes?.length===1,'到 B 自动结束');
  const n=s.current.notes.find(n=>n.startTime<1);
  assert(n.startTime===.25 && n.endTime===.5 && n.midiNote===60,'录音量化 '+JSON.stringify(n));
  assert(s.recordMode==='overdub','自动退出替换模式');
  report('真实 Web Audio 时钟 · A–B 自动结束、按 1/4 拍量化、区间外音符保留');
  settings('passes');$('record').click();await after(.04);
  s.noteOn('k',61);await after(.21);s.noteOff('k');
  await after(.56);s.noteOn('k',64);await after(.74);s.noteOff('k');
  assert(!$('takeCounter').hidden && $('takeCounter').textContent.includes('2'),'遍数指示器');
  $('stop').click();await frame();
  assert(dialog.open && $('takeList')?.children.length===3,'自动进入择优面板');
  const data=s.snapshot().data;
  const row=$('takeList').children[1],play=row.firstElementChild;
  play.click();await wait(100);
  assert(play.classList.contains('on') && s.snapshot().data===data && !s.running,'独立试听');
  play.click();row.lastElementChild.click();$('takeUse').click();await frame();
  assert(!dialog.open && s.current.notes.some(n=>n.midiNote===61) && !s.current.notes.some(n=>n.midiNote===64),'仅采用所选一遍');
  const raw=JSON.parse(projectData(true));
  s.history();assert(s.current.notes.some(n=>n.midiNote===64),'择优撤销');
  loadProject(Project.parse(raw));await frame();
  $('take').click();$$('#menu button').find(el=>el.querySelector('span')?.textContent===I18n.t('录音版本…')).click();
  assert(dialog.open && $('takeGroup').options.length===2 && $('takeList').children.length===3,'工程回读、按录音组恢复');
  $('takeList').firstElementChild.lastElementChild.click();$('takeUse').click();await frame();
  assert(s.current.notes.filter(n=>n.midiNote===60).length===2,'切回原录音');
  report('两遍分离、试听不改工程、择优撤销、重开后从原录音恢复');
};
