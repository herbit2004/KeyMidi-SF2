'use strict';

// Synthetic controls only, in the isolated workflow document. No audio
// playback, real MIDI port, OS permission or external file is required.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const en=I18n.lang==='en',tr=(zh,english)=>en?english:zh;
  const settle=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const E=Project.events,wire=[[7,64],[39,71],[101,0],[100,0],[6,2],[38,99],[96,72],
    [99,5],[98,4],[6,83],[100,2],[6,67],[97,0],[98,1],[6,9]];
  const rows=[...wire.flatMap(([k,v])=>[0,178,k,v]),0,146,60,74,96,178,39,2,96,130,60,23,0,255,47,0];
  const file=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,rows.length,...rows);
  const p=Midi.read(file.buffer,'Parameter QA').project;
  loadProject(p);await settle();
  const lane=()=>s.automation.lanes.get(s.current),value=st=>st.cc[7]*128+st.cc[39];
  const open=async k=>{
    Lanes.select('cc',k);await settle();
    $('laneMenu').click();await settle();
    return [...$('menu').querySelectorAll('button')].find(b=>b.textContent.includes(tr('精确渐变','Set Ramp')));
  };
  const verify=state=>assert(state.range===3&&state.coarse===2&&state.selector==='nrpn'&&state.cc[99]===5&&state.cc[98]===1,
    'Incorrect relative parameter step or wrong selector');
  verify(lane().at(.25));
  const before=s.snapshot().data,button=await open(7);
  assert(button,'Missing ramp on the volume lane');
  button.click();await settle();
  const form=$('ask'),f=form.elements;
  const depth=v=>{f.depth.value=String(v);f.depth.dispatchEvent(new Event('change',{bubbles:true}));};
  assert(f.depth.value==='7'&&f.a.value==='64','7-bit entry changed');
  depth(14);await settle();
  assert(+f.a.value===8263&&+f.a.max===16383,'Low byte missing from dialog');
  assert($('rampHint').textContent.includes('CC 7 + 39'),'Unclear affected controls');
  assert(form.scrollWidth<=form.clientWidth+2,'Horizontal overflow at '+innerWidth);
  if(en)assert(!/[\u3400-\u9fff]/.test(form.innerText),'Untranslated panel');
  f.from.value='0';f.to.value='0.001';f.to.dispatchEvent(new Event('input'));
  assert(!form.checkValidity(),'One tick cannot represent two endpoints');
  f.a.value='1025';f.b.value='15361';depth(7);depth(14);await settle();
  assert(f.a.value==='1025'&&f.b.value==='15361','Resolution switch lost typed endpoints');
  f.to.value='1';f.to.dispatchEvent(new Event('input'));
  assert(form.checkValidity(),'Valid 14-bit interval rejected');
  f.shape.value='linear';form.requestSubmit();await settle();
  const check=curve=>{
    for(let i=0;i<=16;i++){
      const st=curve.at(i/16);verify(st);
      assert(value(st)===1025+896*i,'Bad 14-bit sample at '+i);
    }
    const list=curve.events.filter(e=>e.type==='cc'&&[7,39].includes(e.number));
    assert(list.length===34&&list.every((e,i)=>e.number===(i%2?39:7)),'MSB and LSB order');
  };
  check(lane());
  for(const fmt of [0,1]){
    const q=Midi.read(Midi.write(s.p,fmt).buffer,'Check').project;
    check(E.compile(q).lanes.get(q.tracks[0]));
  }
  report('PASS · '+tr('原渐变弹窗、精确起止、逐点核对两种 SMF 和参数地址',
    'Ramp dialog, exact endpoints, both SMF formats and selector state'));
  $('undo').click();await settle();assert(s.snapshot().data===before,'Undo lost original bytes');
  $('redo').click();await settle();check(lane());
  const output=[],port=new MidiPort({send:d=>output.push([...d]),clear(){}});
  port.prepare(s);port.seek(.52,2);
  assert(!output.length,'Output during preparation');
  port.schedule(.52,0,s.timing,0);
  const live=E.state();
  for(const message of output){
    const event=E.fromBytes(...message);
    if(event)E.apply(live,event);
  }
  verify(live);
  assert(value(live)===8193&&!output.some(m=>m[0]===178&&[96,97].includes(m[1])),'Replayed relative command');
  port.stop();
  assert(!await open(6),'Data Entry is unsafe for interpolation');
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
  await settle();assert(!flyouts.visible(),'Escape left the controller menu open');
  assert(!s.running&&!s.output,'No real output should be active');
  report('PASS · '+tr('撤销、重做、模拟端口定位，以及保护数据输入命令',
    'Undo, redo, virtual-port locate and discrete Data Entry protection'));
};
