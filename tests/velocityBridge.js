'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const ok=(value,message)=>{if(!value)throw Error(message);};
  const en=I18n.lang==='en',draw=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const press=id=>{const el=$(id);ok(el&&!el.disabled,'Cannot click '+id);el.click();};
  const save=async()=>{
    const proto=HTMLAnchorElement.prototype,source=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};press('xpSave');}finally{proto.click=source;}
    ok(url?.startsWith('blob:')&&!dialog.open,'Expected a local file');
    const bytes=await (await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);
    return bytes;
  };
  const layout=async()=>{
    for(const width of [320,390,1280]){
      window.frameElement.style.width=width+'px';await draw();
      ok(dialog.clientWidth+1>=dialog.scrollWidth,'Overflow at '+width);
      ok(dialog.getBoundingClientRect().right<=width+1,'Dialog outside viewport');
    }
  };
  const clip=(a,b)=>Midi2.pack({ppq:96,end:1,packets:[
    {beat:0,words:Midi2.voice(2,9,60,0,a*65536)},{beat:1,words:Midi2.voice(2,8,60,0,b*65536)}]});
  const inspect=(bytes,expected)=>{
    const p=Midi.read(bytes,'Check').project;
    const pairs=[...KeyPressure.prefixes(p.tracks,p)].filter(([e])=>e.number===88);
    ok(pairs.map(([e])=>e.value).join(',')===expected,'Wrong CC88 bytes');
    if(expected)ok(!pairs[0][1].off&&pairs[1][1].off&&pairs[0][1].n===pairs[1][1].n,'Wrong CC88 edge');
    return p;
  };
  await importFile(new File([clip(48764,317)],'bridge.midi2'));await draw();
  const before=s.snapshot().data;
  download(true,0);await draw();
  ok(!$('xpVelocityOpt').hidden&&!$('xpVelocity14').checked,'14-bit velocity must be explicit');
  ok($('xpVelocityOpt').textContent.includes(en?'14-bit':'14 位'),'Localized option');
  inspect(await save(),'');
  for(const mode of ['basic','mpe']){
    ExpressionUI.exportFile(s.p,mode,mode==='mpe'?1:0);await draw();
    ok(!$('xpVelocity14').checked,'A new dialog must reset consent');
    press('xpVelocity14');await draw();await layout();
    ok($('xpWarnings').textContent.includes(en?'top 14 bits':'高 14 位'),'Precision disclosure');
    const bytes=await save(),back=inspect(bytes,'31,79');
    ok(s.snapshot().data===before,'Conversion changed the project');
    ExpressionUI.exportFile(back,'clip');await draw();
    ok($('xpVelocityOpt').hidden&&$('xpLegend').textContent.includes('CC88'),'Reverse conversion preview');
    const raw=await save(),rows=Midi2.unpack(raw).packets.filter(x=>x.words[0]>>>28===4);
    ok(!rows.some(x=>(x.words[0]>>>20&15)===11&&(x.words[0]>>>8&127)===88),'Unexpected MIDI 2.0 CC88');
    ok(rows.filter(x=>[8,9].includes(x.words[0]>>>20&15)).map(x=>x.words[1]>>>16).join(',')==='48765,316','14-bit round trip');
  }
  report('SMF 0 · SMF 1 · MPE · CC88 → UMP · 320 / 390 / 1280');
  const conflict=Midi2.read(clip(48764,317),'Conflict').project;
  conflict.tracks[0].events.push({beat:0,type:'cc',number:88,value:6});
  ExpressionUI.exportFile(conflict,'basic');press('xpVelocity14');
  ok($('xpSave').disabled&&$('xpWarnings').textContent.includes(en?'conflicts':'冲突'),'Existing CC88 needs an explanation');
  press('xpVelocity14');ok(!$('xpSave').disabled,'Deselect to keep the manual prefix');press('xpCancel');
  const coarse=Midi2.read(clip(MPE.up(95,7,16),MPE.up(42,7,16)),'Coarse').project;
  ExpressionUI.exportFile(coarse,'basic');
  ok($('xpVelocityOpt').hidden,'Ordinary 7-bit values should not offer CC88');press('xpCancel');
  const nested=Project.create();
  nested.tracks[0].notes=[{startTime:0,endTime:3,midiNote:60,velocity:95,midi2:{velocity:48764,release:317}},
    {startTime:1,endTime:2,midiNote:60,velocity:94,midi2:{velocity:48164,release:111}}];
  ExpressionUI.exportFile(nested,'basic',0);press('xpAccept');
  ok(!$('xpSave').disabled,'Accept original overlap');press('xpVelocity14');
  ok(!$('xpAccept').checked&&$('xpSave').disabled,'Changing precision must reset overlap consent');
  press('xpSpare');
  const isolated=Midi.read(await save(),'Spare').project;
  ok([...KeyPressure.prefixes(isolated.tracks,isolated)].filter(([e])=>e.number===88).length===4,'Duplicated CC88 on a spare channel');
  ok(s.snapshot().data===before&&!s.output,'Project or MIDI port changed');
  // The second CC7 is one physical subframe later. Check both the grid
  // advertised in the UI and the state after saving the actual Blob.
  for(const slow of [false,true]){
    const chunk=data=>[77,84,114,107,0,0,0,data.length+4,...data,0,255,47,0];
    const source=Uint8Array.of(77,84,104,100,0,0,0,6,0,1,0,2,...(slow?[226,255]:[231,80]),
      ...chunk([...(slow?[0,255,81,3,244,36,0]:[]),0,176,7,100]),
      ...chunk([0,176,39,117,1,176,7,20,99,144,60,96,100,128,60,0]));
    const p=Midi.read(source.buffer,'Subframes').project;
    ExpressionUI.exportFile(p,'clip');await draw();
    const text=$('xpWarnings').textContent;
    ok(slow?text.includes('SMPTE')&&text.includes(en?'rounded':'取整'):!text.includes('SMPTE'),'Clock precision warning');
    ok(slow||$('xpSummary').textContent.includes('1000 PPQ'),'Wrong clip grid');
    await layout();
    const raw=await save(),q=Midi2.read(raw,'Timing').project;
    const t=q.tracks.find(t=>t.notes.length),n=t.notes[0];
    const {cc}=Project.events.compile(q,false).lanes.get(t).at(n.startTime,n.onOrder);
    ok(cc[7]===20&&cc[39]==null,'Receiver got the previous volume');
    ok(p.ppq===480&&Midi.write(p,1).join()===source.join(),'Source grid or file changed');
  }
  report('SMF timecode → Clip · exact and rounded · CC7 / CC39 · source unchanged');
  report(en?'Conflicts, ordinary velocities and spare-channel isolation':'冲突保护、普通力度及空闲通道分配');
};
