'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const select=(id,value)=>{const el=$(id);el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
  const track=(...list)=>[77,84,114,107,0,0,0,list.length+4,...list,0,255,47,0];
  const original=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,2,0,96,
    ...track(0,255,33,1,0,0,192,24,0,144,60,91,96,128,60,30,0,192,48,24,144,65,84,36,128,65,44),
    ...track(0,255,33,1,1,0,192,41,16,144,60,66,48,128,60,14)]);
  const save=async()=>{
    const proto=HTMLAnchorElement.prototype,prior=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};$('smfSave').click();}finally{proto.click=prior;}
    check(url?.startsWith('blob:'),'No export');
    const result=new Uint8Array(await(await fetch(url)).arrayBuffer());
    URL.revokeObjectURL(url);await frame();return result;
  };
  await importFile(new File([original],'Ports.mid'));await frame();
  check(s.p.tracks.length===3&&s.p.tracks[2].midiPort===1,'Port split');
  s.choose(2);devicePanel();await frame();
  check($('trackPort').value==='1','Initial route');
  if(I18n.lang==='en')check($('trackPort').parentElement.textContent.includes('File port'),'Label');
  select('trackPort','3');await frame();
  check(s.current.midiPort===3&&$('trackPort').value==='3','Change port');
  $('doneMidi').click();await frame();s.history();
  check(s.p.tracks[2].midiPort===1,'Undo');
  MidiRegions.exportDialog();await frame();
  check($('smfGrouping').value==='source'&&!$('smfPorts').hidden,'Source layout');
  const raw=await save();
  check(raw.length===original.length&&raw.every((x,i)=>x===original[i]),'Source bytes');
  report('Port selection, undo and original export');
  MidiRegions.exportDialog();select('smfGrouping','editor');await frame();
  const parts=await save();
  check(parts[11]===4&&Midi.read(parts.buffer).project.tracks.length===3,'Split three parts + timing');
  for(const width of [360,1280]){
    parent.document.getElementById('subject').style.width=width+'px';await frame();
    MidiRegions.quickMerge();await frame();
    check(!$('smfPorts').hidden&&$('smfSave').disabled&&!$('smfJoinOption').hidden,'Require explicit conversion');
    $('smfJoin').click();await frame();
    check(!$('smfSave').disabled&&$('smfPortInfo').textContent.includes('→'),'Offer spare channel');
    check($('smfBody').scrollWidth<=$('smfBody').clientWidth+1,'Dialog overflow '+width);
    const merged=await save(),q=Midi.read(merged.buffer).project;
    check(merged[9]===0&&q.tracks.length===3&&!q.tracks.some(t=>t.midiPort),'Type 0 merge');
    check(q.tracks.find(t=>t.patch==='0:41').channel===1&&q.tracks.find(t=>t.patch==='0:24').channel===0,'Separated channels');
    check(s.p.tracks[2].midiPort===1&&s.p.tracks[2].channel===0,'Route changed');
    report(width+' px · authorized port merge · no change to document');
  }
};
