'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const row=(...data)=>[77,84,114,107,0,0,0,data.length+4,...data,0,255,47,0];
  const smf=(...rows)=>Uint8Array.from([77,84,104,100,0,0,0,6,0,+(rows.length>1),0,rows.length,0,96,...rows.flat()]);
  const change=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
  const capture=async action=>{
    const proto=HTMLAnchorElement.prototype,click=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};action();}finally{proto.click=click;}
    await settle();
    if(!url)return null;
    try{return await (await fetch(url)).arrayBuffer();}finally{URL.revokeObjectURL(url);}
  };
  const save=async()=>{
    const bytes=await capture(()=>$('smfSave').click());
    check(bytes&&!dialog.open,'No export '+$('smfStatus')?.textContent);
    return bytes;
  };
  const pairs=bytes=>{
    const out=Midi.read(bytes).project,notes=out.tracks.flatMap(t=>t.notes.map(n=>
      [n.velocity,Math.round(96*Project.events.keyUp(n)),n.release||0])).sort();
    return String(notes);
  };
  const sizes=async()=>{
    for(const [w,h] of [[320,680],[844,390],[1280,840]]){
      frameElement.style.width=w+'px';frameElement.style.height=h+'px';await settle();
      for(const el of [dialog,$('smfBody'),$('smfConflict'),$('smfLayers'),...dialog.querySelectorAll('.midiActions')])
        check(el.scrollWidth<=el.clientWidth+2,w+'px overflow '+el.id);
      const rect=$('smfSave').getBoundingClientRect();
      check(rect.left>=0&&rect.bottom<=innerHeight&&rect.right<=innerWidth,'Save position '+w);
    }
  };
  const shared=smf(row(0,194,24,0,178,11,66,0,146,60,90,96,130,60,23),row(24,146,60,80,24,130,60,17));
  await importFile(new File([shared],'Shared.mid'));await settle();
  check((await capture(()=>download(true)))&&!dialog.open,'Ordinary type 1 should remain a direct download');
  MidiRegions.quickMerge();await settle();
  check(dialog.open&&$('smfSave').disabled&&document.activeElement===$('smfSeparate'),'No safe choice on focus');
  check(!$('smfIsolateOption').hidden&&!$('smfPairLoss').checked,'Unexpected remap or consent');
  check(!(await capture(()=>$('smfExport').requestSubmit()))&&dialog.open,'Enter bypassed review');
  await sizes();
  $('smfPairLoss').click();
  check(!$('smfSave').disabled&&!$('smfIsolate').checked,'Cannot choose original channel');
  change('smfScope','current');change('smfScope','all');
  check($('smfSave').disabled&&!$('smfPairLoss').checked,'Consent survived a scope change');
  $('smfSeparate').click();await settle();
  check(document.activeElement===$('smfSave')&&$('smfConflict').hidden,'Keep type 1 focus');
  check(pairs(await save())==='80,48,17,90,96,23','Type 1 changed pairings');
  MidiRegions.quickMerge();await settle();$('smfIsolate').click();
  check(!$('smfSave').disabled&&!$('smfPairLoss').checked,'Independent channels not accepted');
  const flat=await save();
  check(new Uint8Array(flat)[9]===0&&pairs(flat)==='80,48,17,90,96,23','Spare channel pairings');
  const opened=Midi.read(flat).project;
  check(opened.tracks.length===2&&opened.tracks.every(t=>t.patch==='0:24'&&t.events.some(e=>e.number===11&&e.value===66)),'Program and expression');
  report('Direct safe export, explicit consent, protected Enter, type 1 and type 0, 320–1280 px');
  const original=smf(row(0,176,11,65,0,144,60,90,24,144,60,80,24,128,60,23,24,128,60,17));
  loadProject(Midi.read(original.buffer).project);await settle();
  s.current.notes[0].endTime=1;s.commit('length');await settle();
  const snapshot=s.snapshot().data;
  check(!(await capture(()=>download(true)))&&dialog.open,'Quick type 1 bypassed the warning');
  check($('smfSeparate').hidden&&document.activeElement===$('smfIsolate')&&$('smfSave').disabled,'Same-track choices');
  $('smfIsolate').click();
  check(pairs(await save())==='80,72,17,90,96,23','Nested type 1');
  MidiRegions.quickMerge();await settle();change('smfType','zip');await settle();
  check(!$('smfConflict').hidden&&$('smfSave').disabled,'ZIP bypassed the warning');
  $('smfIsolate').click();
  check($('smfParts').rows.length===2,'ZIP preview omitted reassignment');
  const zip=await save(),d=new DataView(zip),at=30+d.getUint16(26,true)+d.getUint16(28,true);
  check(d.getUint32(0,true)===0x04034b50&&pairs(zip.slice(at,at+d.getUint32(18,true)))==='80,72,17,90,96,23','ZIP pairings');
  check(s.snapshot().data===snapshot,'Export edited the project');
  s.history();await settle();
  check(pairs(await capture(()=>download(true)))==='80,72,17,90,48,23','Undo direct export');
  s.history(true);await settle();MidiRegions.quickMerge();await settle();$('smfPairLoss').click();
  check(pairs(await save())==='80,96,23,90,72,17','Opt-in channel-preserving FIFO');
  report('Edited type 0, quick type 1, ZIP reread, undo, redo and opt-in FIFO');
  const kit=smf(row(0,153,60,90,24,153,60,80,24,137,60,23,24,137,60,17));
  loadProject(Midi.read(kit.buffer).project);s.current.notes[0].endTime=1;s.commit('length');
  MidiRegions.quickMerge();await settle();
  check($('smfIsolateOption').hidden&&$('smfSeparate').hidden&&$('smfSave').disabled,'Unsafe drum remapping');
  $('smfCancel').click();await settle();check(!dialog.open,'Cancel');
  report('Drum channel guard and cancel');
  loadProject(Midi.read(kit.buffer).project);
  const before=s.snapshot().data;
  MidiRegions.exportDialog('all',s.current,'0');await settle();
  check(!$('smfLayers').hidden&&$('smfLayersOption').hidden,'No type 0 explanation');
  check(!$('smfSave').disabled,'No implicit MIDI changes');
  change('smfType','1');await settle();
  check(!$('smfLayersOption').hidden&&!$('smfLayerKeys').checked,'Layers must be opt-in');
  check($('smfLayerCount').textContent.startsWith('1 '),'One extra attack');
  if(I18n.lang==='en')check(!/[一-龥]/u.test($('smfLayers').innerText),'Untranslated layers');
  await sizes();$('smfLayerKeys').click();await settle();
  check($('smfLayerKeys').checked&&$('smfParts').rows.length===2,'No extra file track');
  await sizes();
  change('smfScope','current');await settle();
  check(!$('smfLayerKeys').checked,'Layout not reset on scope change');
  $('smfLayerKeys').click();await settle();
  const layered=await save(),copy=Midi.read(layered).project;
  check(pairs(layered)==='80,72,17,90,48,23','Layered note releases');
  check(copy.tracks.length===2&&copy.tracks.every(t=>t.channel===9&&t.notes.length===1),'Drum channel changed');
  check(s.snapshot().data===before,'Layering overwrote source');
  report('Overlapping keys, separate drum note pairs, scope reset and source isolation');
  const titled=channel=>smf(row(0,255,3,1,84),row(0,255,3,1,65,0,144,60,70,12,128,60,20),
    row(0,255,3,1,66,24,144|channel,60,80,12,128|channel,60,21));
  loadProject(Midi.read(titled(1).buffer).project);await settle();
  const labelled=await capture(()=>MidiRegions.quickMerge());
  check(labelled&&Midi.read(labelled).project.tracks.map(t=>t.name).join()==='A,B','Direct merge track captions');
  loadProject(Midi.read(titled(0).buffer).project);await settle();
  MidiRegions.quickMerge();await settle();
  check(dialog.open&&$('smfSave').disabled&&!$('smfSeparate').hidden&&$('smfIsolateOption').hidden,'Ambiguous captions');
  check($('smfWhy').textContent.includes(I18n.lang==='en'?'track labels':'轨名'),'Missing label warning');
  $('smfPairLoss').click();
  const packed=Midi.read(await save());
  check(packed.project.meta.filter(e=>e.type===4).length===2&&packed.warnings.length,'Keep ambiguous caption bytes');
  report('Track names, sequence title and explicit approval for shared-channel labels');
};
