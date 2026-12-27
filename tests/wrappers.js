'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const ascii=s=>[...new TextEncoder().encode(s)];
  const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
  const chunk=(tag,a)=>[...ascii(tag),...le(a.length),...a,...(a.length&1?[0]:[])];
  const track=k=>{
    const ev=[0,255,1,1,65,0,144,k,88,48,128,k,17,0,255,47,0];
    return [...ascii('MTrk'),0,0,0,ev.length,...ev];
  };
  const smf=fmt=>Uint8Array.from([...ascii('MThd'),0,0,0,6,0,fmt,0,fmt?2:1,0,96,...track(60),...(fmt?track(66):[])]);
  const wrap=(mid,n=9)=>Uint8Array.from(chunk('RIFF',[...ascii('RMID'),...chunk('JUNK',new Uint8Array(n)),
    ...chunk('data',mid),...chunk('RIFF',[...ascii('DLS '),...chunk('data',[0,144,70,88])])]));
  const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const open=async (bytes,name)=>{await importFile(new File([bytes],name));await paint();};
  const download=async id=>{
    const a=HTMLAnchorElement.prototype,old=a.click;
    let url,name;
    try{a.click=function(){url=this.href;name=this.download;};$(id).click();}finally{a.click=old;}
    check(url?.startsWith('blob:'),'Missing local file '+id+' '+$('smfStatus')?.textContent);
    const bytes=new Uint8Array(await (await fetch(url)).arrayBuffer());
    URL.revokeObjectURL(url);return {bytes,name};
  };
  const en=I18n.lang==='en',Native=Worker;
  let results=0;
  try{
    window.Worker=class extends Native{
      constructor(...args){super(...args);this.addEventListener('message',e=>{if(e.data.result)results++;});}
    };
    for(const ext of ['rmi','rmid','kar'])for(const id of ['file','mergeFile'])
      check($(id).accept.includes('.'+ext),'Picker '+id+' '+ext);
    const bare=smf(0),outer=wrap(bare,60001);
    await open(outer,'Wrapped.MID');
    check(results===1&&s.owners.size===1&&s.current.notes[0].midiNote===60,'Worker or nested chunk');
    check($('toast').textContent.includes(en?'RMID uses SF2':'RMID 仅用 SF2'),'RMID notice '+$('toast').textContent);
    const bankCount=audio.banks.size;
    s.selected.add(s.current.notes[0]);s.setVelocity(101);
    const text=projectData(true);await open(text,'Archive.json');
    check(s.current.notes[0].velocity===101&&equal(Midi.original(s.p),outer),'Reopen');
    check(!JSON.stringify(SyncCore.capture(s.p)).includes('midiFile'),'Source leaked');
    MidiRegions.exportDialog();await paint();
    check($('smfHint').textContent.includes('RIFF'),'No RIFF export boundary');
    const raw=await download('smfOriginal'),edited=await download('smfSave');
    check(raw.name.endsWith('.rmi')&&equal(raw.bytes,outer),'Original RIFF bytes');
    check(edited.name.endsWith('.mid')&&edited.bytes[0]===77&&Midi.read(edited.bytes.buffer).project.tracks[0].notes[0].velocity===101,'Edited SMF');
    report('Worker · disguised .MID · JSON · '+raw.bytes.length+' byte original · standalone edit');
    for(const ext of ['rmi','rmid']){
      await open(wrap(bare),'Sample.'+ext);
      check(s.p.title==='Sample'&&equal(Midi.original(s.p),wrap(bare)),'Extension '+ext);
    }
    const before=s.last;
    await MidiRegions.open(new File([wrap(bare)],'Merge.RMI'));await paint();
    check($('mergeTracks')&&s.last===before&&$('mergeMsg').textContent.includes('RIFF'),'Merge preview');$('mergeCancel').click();await paint();
    const damaged=wrap(bare);damaged[4]++;
    await open(damaged,'Damaged.rmi');
    check(s.last===before&&$('toast').textContent.includes(en?'Invalid RMID':'RMID 块'),'Bad file '+$('toast').textContent);
    await open(bare,'Text.KAR');
    check(s.p.meta.some(e=>e.type===1&&e.data[0]===65),'FF 01');
    MidiRegions.exportDialog();
    const kar=await download('smfOriginal'),mid=await download('smfSave');
    check(kar.name.endsWith('.kar')&&mid.name.endsWith('.mid')&&equal(kar.bytes,bare)&&equal(mid.bytes,bare),'KAR outputs');
    report('File picker · merge preview · damaged input guard · .kar FF 01 and .mid');
    const patterns=smf(2),source=wrap(patterns);
    await open(source,'Patterns.rmi');
    check($('sequenceList')?.children.length===2,'Pattern chooser');
    $('sequenceList').children[1].click();$('sequenceOpen').click();await paint();
    check(s.current.notes[0].midiNote===66,'Active sequence');
    MidiRegions.exportDialog();
    const two=await download('smfOriginal'),plain=await download('smfSave');
    check(two.name.endsWith('.rmi')&&equal(two.bytes,source)&&equal(plain.bytes,patterns),'SMF 2');
    check(bankCount===audio.banks.size,'Unexpected embedded bank');
    report('SMF 2 · switched sequence · original RIFF and embedded SMF identical');
  }finally{window.Worker=Native;}
};
