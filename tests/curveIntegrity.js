'use strict';
// The editor and its real pointer/form handlers run in workflow's disposable
// document. Only a tiny synthetic channel is opened. No port or playback.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const en=I18n.lang==='en',tr=(zh,english)=>en?english:zh;
  const settle=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const click=id=>{assert($(id) && !$(id).disabled,'Unavailable #'+id);$(id).click();};
  const canvas=$('roll'),E=Project.events,ppq=9600,at=7681/ppq;
  const delta=n=>[128|(n>>7),n&127];
  const rows=[
    0,146,60,93,...delta(7681),130,60,31,
    0,178,64,118,0,101,0,0,100,0,0,6,12,0,38,25,0,99,1,0,98,4,0,6,97,
    0,210,53,0,162,60,12,0,226,0,96,
    ...delta(2*ppq-7681),178,64,0,0,255,47,0
  ];
  const wire=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,ppq>>8,ppq&255,
    77,84,114,107,0,0,0,rows.length,...rows);
  const parsed=Midi.read(wire.buffer,'Control QA').project;
  loadProject(parsed);s.snap=true;s.division=4;s.sensitivity=35;await settle();
  const lane=()=>s.automation.lanes.get(s.current);
  const values=()=>lane().events.filter(e=>e.type==='cc'&&e.number===6).map(e=>e.value);
  const select=async number=>{
    Lanes.select('cc',number);await settle();
    roll.auto=false;roll.left=0;roll.ppb=128;roll.resize();await settle();
  };
  const ptr=(name,beat,value,shiftKey=false)=>{
    const box=canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent('pointer'+name,{bubbles:true,cancelable:true,
      pointerId:8,pointerType:'mouse',buttons:name==='up'?0:1,shiftKey,
      clientX:box.left+roll.x(beat)*box.width/roll.w,clientY:box.top+(roll.h-8-(roll.laneHeight-17)*value/127)*box.height/roll.h}));
  };
  const verify=p=>{
    const t=p.tracks[0],n=t.notes[0],c=E.compile(p).lanes.get(t),state=c.at(at);
    assert(p.ppq===ppq && n.endTime===at && n.release===31,'Key-up moved or caught by a late pedal');
    assert(state.range===7.25 && state.selector==='nrpn' && state.cc[6]===97,'RPN / NRPN lost');
    assert(state.bend===4096 && state.pressure===53 && state.poly[60]===12,'Bend / pressure lost');
    assert(c.at(at,n.offOrder).cc[64]==null && state.cc[64]>=64,'Same-tick pedal order reversed');
  };
  const before=s.snapshot().data;
  await select(6);ptr('down',at,12);ptr('move',at,47);ptr('up',at,47);await settle();
  const edited=values();
  assert(edited.length===2 && Math.abs(edited[0]-47)<3 && edited[1]===97,'Vertical drag changed a neighboring Data Entry');
  assert(lane().events.filter(e=>e.number===6).every(e=>e.beat===at),'Vertical drag changed PPQ position');
  click('undo');await settle();assert(s.snapshot().data===before,'Undo gesture');
  click('redo');await settle();assert(values()[0]===edited[0],'Redo gesture');
  report('PASS · '+tr('竖向拖动保留 9600 PPQ 原位置，两个同刻参数独立，整笔撤销与重做',
    '9600 PPQ vertical drag, independent Data Entry values, undo and redo'));

  Lanes.list('events',0,'cc');await settle();
  const index=lane().events.filter(e=>e.type==='cc').findIndex(e=>e.number===6);
  const row=document.querySelector('.eventList [data-index="'+index+'"] [data-edit]');
  assert(row,'No Data Entry row');row.click();await settle();
  const form=$('ask');
  assert(+form.elements.namedItem('at').value===at,'Event form rounded the original input');
  form.elements.namedItem('value').value='7';form.requestSubmit();await settle();
  click('close');await settle();verify(s.p);
  report('PASS · '+tr('真实事件表只改选中参数，弯音、触后及抬键时机保留',
    'Event form edits one parameter, preserving bend, pressure and release'));

  const previous=s.snapshot().data;
  await select(64);ptr('down',at,118,true);ptr('move',2,0,true);ptr('up',2,0,true);await settle();
  const pedal=lane().events.filter(e=>e.type==='cc'&&e.number===64);
  assert(pedal.length>8 && pedal.every(e=>e.beat===Math.round(e.beat*ppq)/ppq),'Painted samples off MIDI grid');
  verify(s.p);
  for(const format of [0,1]){
    const p=Midi.read(Midi.write(s.p,format).buffer,'QA').project;verify(p);
    const after=p.tracks.flatMap(t=>t.events).filter(e=>e.type==='cc'&&e.number===64);
    assert(after.length===pedal.length && after.every((e,i)=>e.value===pedal[i].value&&e.beat===pedal[i].beat),
      'SMF '+format+' changed pedal samples');
  }
  click('undo');await settle();assert(s.snapshot().data===previous,'Paint undo changed event order');
  assert(!s.running && !s.output,'QA must not start playback or request a port');
  report('PASS · '+tr('抬键后踏板重新绘制没有误延音，SMF 0/1 每个采样完整往返',
    'Post-release pedal repaint, exact SMF 0/1 samples and undo'));

  const data=[0,144,60,92,48,176,7,82,96,176,7,20,0,176,39,75,96,128,60,37,0,255,47,0];
  const src=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,data.length,...data);
  await importFile(new File([src],'Channel volume.mid',{type:'audio/midi'}));await settle();
  s.snap=true;s.division=4;s.sensitivity=100;await select(7);
  const initial=s.snapshot().data;
  ptr('down',.5,82);ptr('move',1.5,82);ptr('up',1.5,82);await settle();
  const target=lane().at(1.5).cc;
  assert(Math.abs(target[7]-82)<=2&&target[39]==null,'Moving MSB did not clear old LSB');
  const exported=Project.parse(JSON.parse(projectData(true)));
  for(const format of [0,1]){
    const p=Midi.read(Midi.write(Midi.exchange(exported).project,format).buffer,'Volume').project;
    const received=E.compile(p).lanes.get(p.tracks.find(t=>t.notes.length)).at(1.5).cc;
    assert(received[7]===target[7]&&received[39]==null,'SMF '+format+' restored old volume fine byte');
  }
  click('undo');await settle();assert(initial===s.snapshot().data&&lane().at(1.5).cc[39]===75,'Restore original fine byte on undo');
  report('PASS · '+tr('跨刻度拖动音量粗调覆盖旧值，旧低位未在 SMF 0/1 复活','Volume replacement and fine byte, SMF 0/1 and undo'));
};
