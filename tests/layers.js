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
  loadProject(Project.create());await frame();
  const open=()=>{$('tone').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));assert(dialog.open && $('layerEditor'),'音色菜单入口');};
  const before=s.snapshot().data;
  open();$('leftRight').click();
  assert($('layerRows').children.length===2 && $('useLayers').checked,'快捷创建第二轨');
  $('layerCancel').click();assert(before===s.snapshot().data,'取消不留空轨');
  open();$('leftRight').click();
  const rail=$('layerRows').firstElementChild.lastElementChild;
  const handle=rail.querySelector('[data-edge="low"]'),r=rail.getBoundingClientRect();
  const event=(el,type,p)=>el.dispatchEvent(new PointerEvent('pointer'+type,{clientX:r.left+(p+.5)*r.width/128,bubbles:true,pointerId:9}));
  event(handle,'down',60);event(rail,'move',55);event(rail,'up',55);
  assert(+$('layerLow').value===55,'拖手柄设定音域');
  $('tone-attack').value='220';$('tone-attack').dispatchEvent(new Event('input'));
  $('layerListen').click();await wait(85);
  assert(audio.voices.size>0 && s.snapshot().data===before,'试听未写工程');
  $('layerApply').click();await frame();
  assert(s.p.layers && s.p.tracks.length===2 && s.current.tone.attack===220,'应用与音色调整');
  assert($$('#keyboard .keyLayers').length>=36,'键盘分区提示');
  const zones=Project.keyLayers(s.p);
  assert(zones[0].zone.low===55 && zones[1].zone.high===59,'跨轨重叠音域');
  s.noteOn('l',51);assert([...s.live.values()][0]?.track===zones[1],'低音左手');
  s.noteOff('l');s.noteOn('r',62);assert([...s.live.values()][0]?.track===zones[0],'高音右手');s.noteOff('r');
  report('右键音色、自动创建贝斯分区、取消、拖动分区边界、试听与应用、左右手匹配');
  s.start(true);s.noteOn('overlap',58,102);await wait(130);
  assert(s.live.size===2 && audio.voices.size>=2,'重叠分区同时发声');
  s.sustain('kbd',true);s.noteOff('overlap');await wait(100);
  assert([...s.live.values()].every(k=>k.held),'叠奏延音');s.sustain('kbd',false);
  s.stop();await frame();assert(!s.live.size && !s.layerKeys.size,'叠奏松键');
  const raw=JSON.parse(projectData(true));
  loadProject(Project.parse(raw));await frame();
  for(const t of s.p.tracks){
    const [n]=t.notes,[down,up]=t.events.filter(e=>e.number===64);
    assert(t.notes.length===1 && n.tail>0 && n.endTime===up.beat &&
      Project.events.keyUp(n,s.p)>=down.beat,'分轨录音与回读 '+JSON.stringify([t.notes,down,up]));
  }
  s.start();await wait(85);assert(s.playing.length===2,'回放不重复分配');s.stop();
  $('mix').click();await Motion.settled();$('mixLayers').click();$('stackAll').click();
  $('layerMin').value=95;$('layerMin').dispatchEvent(new Event('change'));$('layerApply').click();await frame();
  assert(s.layerTargets(60,94).length===1 && s.layerTargets(60,95).length===2,'全域叠奏与力度分层');
  $('closeMix').click();s.history();assert(s.current.zone.low===55,'一次撤销分区');
  report('真实合成双层发声、延音、两轨录制、JSON 恢复、回放、力度阈值、混音台切换与撤销');
};
