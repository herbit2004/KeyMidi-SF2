'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const press=id=>{assert($(id)&&!$(id).disabled,'Missing or disabled #'+id);$(id).click();};
  const set=(id,v)=>{
    const field=$(id);field.value=v;
    for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}));
  };
  const choose=async(id,zh,en)=>{
    press(id);const title=I18n.lang==='en'?en:zh;
    const item=$$('#menu button').find(b=>b.textContent.trim().startsWith(title));
    assert(item&&!item.disabled&&!menu.hidden,'Missing menu entry '+title);item.click();await wait(200);await frame();
  };
  const narrow=async()=>{
    for(const width of [750,360,1280]){
      window.frameElement.style.width=width+'px';await frame();
      assert(dialog.scrollWidth<=dialog.clientWidth+1 && dialog.getBoundingClientRect().right<=width+1,'Dialog overflow '+width);
    }
  };
  const save=async()=>{
    const proto=HTMLAnchorElement.prototype,original=proto.click;
    let url,file;
    try{proto.click=function(){url=this.href;file=this.download;};press('xpSave');}
    finally{proto.click=original;}
    assert(url?.startsWith('blob:')&&!dialog.open,'Missing in-memory export');
    const bytes=await (await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);
    return {bytes,file};
  };
  const drag=(start,end)=>{
    const el=$('xpCanvas'),box=el.getBoundingClientRect();
    for(const [key,p] of [['down',start],['move',end],['up',end]])el.dispatchEvent(new PointerEvent('pointer'+key,{
      clientX:box.left+40+(box.width-57)*p[0],clientY:box.top+15+(box.height-42)*(1-p[1]),
      pointerId:10,pointerType:'mouse',bubbles:true,cancelable:true
    }));
  };
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;audio.limiter.connect(silent).connect(ctx.destination);
  const p=Project.create(),t=p.tracks[0];
  t.notes=[60,63].map(midiNote=>({midiNote,velocity:88,startTime:0,endTime:2}));
  loadProject(p);s.selected.add(s.current.notes[0]);await frame();
  const original=s.snapshot().data;
  await choose('editNotes','逐音表情…','Per-note expression…');await narrow();
  drag([.12,.6],[.23,.67]);await frame();
  assert(Math.abs(+$('xpTime').value-23)<1,'Pointer position');
  $('xpDetails').open=true;set('xpRange',12);set('xpVelocity',48764);set('xpRelease',317);
  set('xpRaw',0x92923456);set('xpTime',25);
  document.querySelector('[data-xplane="pressure"]').click();press('xpAdd');set('xpRaw',0xfa0987ab);
  document.querySelector('[data-xplane="cc74"]').click();drag([.2,.2],[.5,.81]);set('xpRaw',0x78bbccdd);
  press('xpDelete');assert($('xpRaw').disabled,'Point removal');press('xpUndo');
  assert(+$('xpRaw').value===0x78bbccdd,'Local undo');
  press('xpBefore');await wait(80);press('xpAfter');await wait(90);press('xpAfter');
  assert(s.snapshot().data===original&&!s.running,'Audition modified the score');
  press('xpApply');await frame();
  assert(!dialog.open&&s.current.notes[0].expression.points.length===3&&!s.current.notes[1].expression,'Voice ownership');
  const edited=s.snapshot().data;
  const [a,b]=s.current.notes,lane=s.automation.lanes.get(s.current);
  assert(NoteInk.read(lane,a).bent&&!NoteInk.read(lane,b).bent,'Per-note ink on the wrong voice');
  assert(roll.info(a,.75).includes('PB')&&!roll.info(b,.75).includes('PB'),'Hover lost per-note bend');
  s.selected=new Set([a]);
  await choose('editNotes','选中音符的通道曲线…','Channel curves for note…');
  press('cvVoice');await frame();await narrow();
  assert(dialog.open&&$('xpDetails')&&!$('cvRoot'),'Voice transition');
  press('xpCancel');await frame();assert(s.snapshot().data===edited,'Editor switching changed data');
  press('undo');await frame();assert(s.snapshot().data===original,'Global undo');
  press('redo');await frame();assert(s.snapshot().data===edited,'Global redo');
  report('逐音图形编辑、32 位数据、试听与局部撤销、全局撤销和重做');
  await choose('laneMenu','MIDI 2.0 控制器…','MIDI 2.0 controls…');await narrow();
  set('xpBankGroup',3);set('xpChannel',6);set('xpKind','cc');set('xpIndex',7);
  set('xpWord',0xab123456);set('xpBeat',.375);press('xpSet');await frame();
  assert(s.current.events[0]?.midi2===0xab123456&&s.current.channel===6&&s.current.midiGroup===3,'Native group/control');
  const before=s.snapshot().data;
  await choose('project','MIDI 2.0 与 MPE…','MIDI 2.0 & MPE…');await narrow();
  assert($('xpRoute').children.length===16&&$('xpRoute').children[6].classList.contains('xpUsed'),'Channel map');
  const clip=await save();assert(clip.file.endsWith('.midi2'),'Clip extension');
  assert(s.snapshot().data===before,'Export altered the score');
  await importFile(new File([clip.bytes],'native.midi2'));await frame();
  const n=s.current.notes.find(n=>n.midiNote===60);
  assert(s.p.title==='native'&&n?.midi2.velocity===48764&&n.midi2.release===317,'Native note fields');
  assert(n.expression.points.some(x=>x.type==='bend'&&x.value===0x92923456&&x.at===.25),'Bend UMP');
  assert(n.expression.points.some(x=>x.type==='pressure'&&x.value===0xfa0987ab),'Pressure UMP');
  assert(s.current.events.some(e=>e.number===7&&e.midi2===0xab123456),'Controller UMP');
  assert(s.current.channel===6&&s.current.midiGroup===3,'Group/channel roundtrip');
  report('通道控制器、组别与完整精度，.midi2 实际导入与导出');
  const unconverted=s.snapshot().data;
  download(true,0);await frame();
  assert(dialog.open&&$('xpWarnings').children.length>0&&$('xpType').value==='0','Quick MIDI conversion preflight');
  document.querySelector('[data-xpformat="basic"]').click();
  assert($('xpWarnings').textContent.includes(I18n.lang==='en'?'omitted':'省略'),'Explicit fallback');
  document.querySelector('[data-xpformat="mpe"]').click();
  set('xpZone','upper');await narrow();
  assert($('xpRoute').children[15].classList.contains('xpManager'),'Upper-zone manager');
  const smf=await save();assert(smf.file.endsWith('.mid')&&new DataView(smf.bytes).getUint16(8)===0,'SMF type');
  assert(s.snapshot().data===unconverted,'SMF conversion altered the score');
  await importFile(new File([smf.bytes],'upper.mid'));await frame();
  const member=s.p.tracks.find(t=>t.notes.some(n=>n.midiNote===60));
  const restored=member?.notes[0]?.expression;
  assert(member?.mpe?.manager===15&&restored?.range===12&&restored.points.some(x=>x.type==='bend'&&x.value!==MPE.MID),'Restored upper zone');
  assert(!s.output,'No output port opened');
  // The automatic projection must reuse the original upper member zone.
  download(true,0);await frame();await narrow();
  assert($('xpRoute').children[15].classList.contains('xpManager'),'Auto zone changed the source');
  const repeated=await save();
  assert(new Uint8Array(smf.bytes).toString()===new Uint8Array(repeated.bytes).toString(),'Auto MPE rewrite');
  const nested=Project.create(),mk=(startTime,endTime,velocity)=>({midiNote:60,startTime,endTime,velocity});
  nested.tracks[0].notes=[mk(.5,3,84),mk(1,2,68)];
  loadProject(nested);
  const clean=s.snapshot().data;
  ExpressionUI.exportFile(s.p,'basic',0);await frame();await narrow();
  assert($('xpSave').disabled&&!$('xpSafety').hidden&&!$('xpSpareOption').hidden,'No pairing guard');
  press('xpAccept');assert(!$('xpSave').disabled,'Consent');
  set('xpType',1);assert($('xpSave').disabled&&!$('xpAccept').checked,'Type change retained consent');
  document.querySelector('[data-xpformat="mpe"]').click();await frame();
  assert(!$('xpSave').disabled&&$('xpSafety').hidden,'Zone should isolate expressive voices');
  document.querySelector('[data-xpformat="basic"]').click();
  press('xpSpare');assert(!$('xpSave').disabled&&$('xpAccept').parentElement.hidden,'Use spare channel');
  const pair=await save(),restoredPair=Midi.read(pair.bytes).project;
  assert(new Set(restoredPair.tracks.map(t=>t.channel)).size===2,'Spare not written');
  assert(restoredPair.tracks.flatMap(t=>t.notes).sort((a,b)=>a.startTime-b.startTime).map(n=>n.endTime).join(',')==='3,2','Release order changed');
  assert(s.snapshot().data===clean,'Conversion changed project');
  report('MPE 原分区、相同字节，普通 MIDI 导出保护和空闲通道恢复');
  const late=Project.create(),key={midiNote:64,velocity:74,startTime:0,endTime:1,
    expression:{range:12,points:[{at:1,type:'bend',value:0x81112222,after:.5},{at:1,type:'bend',value:0x82224444,after:1}]}};
  late.tracks[0].notes=[key];loadProject(late);
  s.selected=new Set([s.current.notes[0]]);
  await choose('editNotes','逐音表情…','Per-note expression…');$('xpDetails').open=true;await narrow();
  assert(+$('xpTime').value===150&&$('xpValue').textContent.includes('+0.5'),'First event after tail');
  set('xpRaw',0x90000000);assert(+$('xpTime').value===150,'Edited value moved a late point');
  set('xpTime',100);assert(!$('xpValue').textContent.includes('+0.5 '),'Explicitly set to release');
  press('xpUndo');assert(+$('xpTime').value===150,'Late point undo');
  drag([.88,.5625],[.38,.7]);
  assert(Math.abs(+$('xpTime').value-50)<1,'Late point dragged into the sounding half');
  press('xpApply');await frame();
  const retained=s.current.notes[0].expression.points;
  assert(retained.length===2&&!retained[0].after&&retained[1].after===1,'Moved only one control');
  report('踏板已缩短，两个尾音后的控制点可区分、可单独调整并可撤销');
  report('降级预检、上区分配、SMF 0 反向导入、逐音弯音恢复、窄屏布局');
};
