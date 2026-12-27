'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(v,label)=>{if(!v)throw Error(label);};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const select=(id,value)=>{const e=$(id);e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));};
  const track=(...list)=>[77,84,114,107,0,0,0,list.length+4,...list,0,255,47,0];
  const original=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,3,0,96,
    ...track(24,160,60,91),...track(0,144,60,81,96,128,60,14),
    ...track(0,240,3,125,1,247,0,255,5,2,65,66,0,145,42,50,96,129,42,33)]);
  const en=I18n.lang==='en';
  await importFile(new File([original],'Pressure.mid'));
  await frame();
  check(s.p.tracks.length===3,'original parts');
  const lane=()=>s.automation.lanes.get(s.p.tracks[1]);
  s.choose(1);s.selected.add(s.current.notes[0]);s.nudge(0,4);
  check(lane().at(.3).poly[64]===91,'move');
  s.history();check(lane().at(.3).poly[60]===91,'undo');s.history(true);
  s.p.tracks[1].transpose=3;s.p.tracks[2].mute=true;s.commit();
  const before=JSON.stringify(s.p);
  report('Import, note move and history');
  for(const [format,width] of [['0',360],['1',1260]]){
    parent.document.getElementById('subject').style.width=width+'px';await frame();
    MidiRegions.exportDialog();await frame();
    select('smfType',format);select('smfScope','heard');select('smfMix','mix');await frame();
    const msg=$('smfStatus').textContent;
    check(msg.includes('SysEx')&&msg.includes(en?'Lyrics':'歌词'),msg);
    check($('smfBody').scrollWidth<=$('smfBody').clientWidth+1,'overflow');
    check(!$('smfSave').disabled,'unavailable');
    const old=HTMLAnchorElement.prototype.click;
    let url;
    try{
      HTMLAnchorElement.prototype.click=function(){url=this.href;};
      $('smfSave').click();
    }finally{HTMLAnchorElement.prototype.click=old;}
    check(url?.startsWith('blob:'),'missing download');
    const bytes=await(await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);await frame();
    const q=Midi.read(bytes,'out').project;
    check(!q.smf?.sysex&&!q.meta?.some(e=>e.type===5),'muted source');
    const notes=q.tracks.flatMap(t=>t.notes);
    check(notes.length===1&&notes[0].midiNote===67,'transposition');
    const pressure=q.tracks.flatMap(t=>t.events).filter(e=>e.type==='poly');
    check(pressure.length===1&&pressure[0].number===67&&pressure[0].value===91,'key pressure');
    check(JSON.stringify(s.p)===before,'source changed');
    report('SMF '+format+' · '+width+' px · 60 → 64 → 67 · '+msg);
  }
  {
    // Select the keys only. Their controls live on a separate source track,
    // and start before the selected bar. Two new neighbours must not inherit
    // any part of these low velocity bits, key pressure or slide.
    const p=Project.create();p.ppq=96;
    const tone=(startTime,midiNote=60)=>({startTime,endTime:startTime+.5,midiNote,velocity:90});
    const cc=(beat,number,value)=>({type:'cc',beat,number,value});
    p.tracks=[Project.track('0:0',0,{channel:1,notes:[tone(4)]}),
      Project.track('0:0',1,{channel:1,events:[cc(3.5,84,49),cc(3.75,88,9),
        {type:'poly',number:60,beat:4.25,value:87},cc(4.375,88,31)]}),
      Project.track('0:0',2,{channel:1,notes:[tone(11.875,65),tone(15.875,66)]})];
    loadProject(p);await frame();
    const saved=s.snapshot().data;
    Sections.open();select('clipScope','0');
    for(const [k,v] of Object.entries({clipStart:4,clipEnd:8,clipTo:12,clipCount:2})){
      $(k).value=v;$(k).dispatchEvent(new Event('input',{bubbles:true}));
    }
    check($('clipCC').checked,'Include controls');
    $('clipCopy').click();await frame();
    check(!dialog.open&&s.selected.size===2,'Expected two copies');
    const verify=(p,where)=>{
      const controls=KeyPressure.prefixes(p.tracks,p);
      check(controls.size===9,where+' · assigned '+controls.size+'/9');
      for(const [e,{n,off}] of controls)
        check(n.midiNote===60&&off===(e.value===31),where+' · neighbour inherited a control');
      const all=p.tracks.flatMap(t=>t.events).filter(e=>e.type==='poly').map(e=>e.beat).sort((a,b)=>a-b);
      check(all.join()==='4.25,12.25,16.25',where+' · pressure '+all);
    };
    verify(s.p,'copy');
    for(const f of [0,1])verify(Midi.read(Midi.write(s.p,f).buffer).project,'SMF '+f);
    s.history();check(s.snapshot().data===saved,'Undo both copies');
    s.history(true);verify(s.p,'redo');
    report('Section × 2 · CC84 + CC88 + pressure · control track · neighbouring keys · undo');
  }
};
