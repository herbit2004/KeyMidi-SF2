'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const check=(v,m)=>{if(!v)throw Error(m);};
  const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const tr=(...data)=>[77,84,114,107,0,0,0,data.length+4,...data,0,255,47,0];
  // A shared channel and pitch with nested notes. Type 1 pairs within
  // the original tracks. Flattening without isolation reverses releases.
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,3,0,96,
    ...tr(0,255,81,3,7,161,32,0,255,127,3,1,2,3),
    ...tr(0,194,24,0,178,11,111,0,146,64,82,100,130,64,21),
    ...tr(20,146,64,79,50,226,3,65,10,146,64,0)]);
  const select=(id,value)=>{
    $(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));
  };
  const save=async id=>{
    const proto=HTMLAnchorElement.prototype,prior=proto.click;
    let url;
    try{proto.click=function(){url=this.href;};$(id).click();}finally{proto.click=prior;}
    check(url?.startsWith('blob:'),'Missing file');
    const v=await(await fetch(url)).arrayBuffer();URL.revokeObjectURL(url);
    return new Uint8Array(v);
  };
  const exact=v=>v.length===bytes.length&&v.every((b,i)=>b===bytes[i]);
  await importFile(new File([bytes],'Shared channel.mid'));await settle();
  check(!dialog.open&&s.p.tracks.length===2,'Import failed');
  const src=s.p;
  s.p.tracks[1].notes[0].velocity=91;s.commit('velocity');
  MidiRegions.quickMerge();await settle();
  check(!$('smfConflict').hidden&&!$('smfIsolateOption').hidden&&$('smfWhy').textContent.includes('CH 3'),'Missing overlap check');
  $('smfSeparate').click();await settle();
  check($('smfConflict').hidden&&$('smfType').value==='1','Keep tracks');
  check(exact(await save('smfOriginal')),'Original bytes after edit');
  const changed=await save('smfSave');await settle();
  check(!exact(changed)&&changed.filter((v,i)=>v!==bytes[i]).length===1,'Unrelated events changed');
  report('Original download, quick export warning and edited type 1 verified');
  for(const width of [360,1280]){
    parent.document.getElementById('subject').style.width=width+'px';
    await settle();MidiRegions.exportDialog();await settle();
    select('smfType','0');await settle();
    $('smfIsolate').click();await settle();
    check($('smfWhy').textContent.includes('→')&&$('smfParts').children[1].cells[1].textContent!=='3','No spare channel');
    check($('smfBody').scrollWidth<=$('smfBody').clientWidth+1,'Export overflow '+width);
    const saved=await save('smfSave');await settle();
    const q=Midi.read(saved.buffer).project;
    check(saved[9]===0&&q.tracks.length===2,'Flat file');
    check(q.tracks.every(t=>t.events.some(e=>e.type==='bend'&&e.value===131)&&
      t.events.some(e=>e.number===11&&e.value===111)&&t.patch==='0:24'),'Shared automation');
    const map=q.tracks.flatMap(t=>t.notes.map(n=>[n.velocity,Math.round(96*n.endTime)])).sort();
    check(String(map)==='82,100,91,80','Pairing');
    check(s.p===src&&s.p.tracks.every(t=>t.channel===2),'Export changed editor channels');
    report(width+' px · SMF 0 independent releases, program, CC11, bend');
  }
  s.history();check(exact(Midi.write(s.p,1)),'Undo to original');
  s.history(true);check(s.p.tracks[1].notes[0].velocity===91,'Redo');
};
