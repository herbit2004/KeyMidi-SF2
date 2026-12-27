'use strict';
// Synthetic data only. Intercept every download before the browser writes it.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const ok=(value,msg)=>{if(!value)throw Error(msg);};
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const sleep=n=>new Promise(done=>setTimeout(done,n));
  const wait=async test=>{
    const start=performance.now();
    while(!test()){
      if(performance.now()-start>15000)throw Error('Timeout · '+($('smfStatus')?.textContent||$('toast')?.textContent));
      await sleep(12);
    }
  };
  const probe=async (label,run)=>{
    let last,frames=0,longest=0,active=true;
    const tick=()=>{
      if(!active)return;
      const now=performance.now();
      if(last)longest=Math.max(longest,now-last);
      last=now;frames++;requestAnimationFrame(tick);
    };
    await frame();tick();
    const start=performance.now();
    try{
      await run();
      await frame();
      report(label+' · '+Math.round(last-start)+' ms · '+frames+' frames · longest '+Math.round(longest)+' ms');
    }finally{active=false;}
  };
  const change=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
  const ready=()=>!$('smfExport').hasAttribute('aria-busy');
  const files=[],a=HTMLAnchorElement.prototype,click=a.click,Native=Worker;
  let previews=0,writes=0,progress=0;
  class Tracked extends Native{
    constructor(...args){
      super(...args);
      this.addEventListener('message',e=>{
        if(e.data.review)previews++;
        if(e.data.blob)writes++;
        if(e.data.part)progress++;
      });
      this.addEventListener('error',e=>report('Worker: '+e.message+' at '+e.lineno));
    }
  }
  const same=async expected=>{
    const item=files.shift();
    ok(item&&files.length===0,'Wrong number of downloads');
    const actual=new Uint8Array(await(await fetch(item.url)).arrayBuffer());
    URL.revokeObjectURL(item.url);
    const bytes=expected instanceof Blob?new Uint8Array(await expected.arrayBuffer()):expected;
    const at=actual.findIndex((b,i)=>b!==bytes[i]);
    ok(actual.length===bytes.length&&at<0,item.name+' · '+actual.length+'/'+bytes.length+' · byte '+at+' · '+actual[at]+'/'+bytes[at]);
    report(item.name+' · '+actual.length+' bytes identical');
  };
  const p=Project.create();
  p.title='Large export';
  p.tracks=Array.from({length:10},(_,channel)=>Project.track(channel===9?'128:0':'0:'+channel,channel,{
    name:'Part '+(channel+1),channel,level:channel===1?1.75:1,transpose:channel===9?0:2,
    notes:Array.from({length:10000},(_,i)=>({midiNote:48+i%20,startTime:i/4,endTime:i/4+.2,
      velocity:65+i%58,release:52+i%24,onOrder:[i/4,9],offOrder:[i/4+.2,7]})),
    events:Array.from({length:2000},(_,i)=>({beat:i*1.25,type:'cc',number:i%5===0?7:11,value:80+i%44,midiOrder:[i*1.25,8]}))
  }));
  try{
    a.click=function(){files.push({name:this.download,url:this.href});};
    window.Worker=Tracked;
    loadProject(p);await frame();await frame();
    const before=s.last;
    const open=()=>MidiRegions.exportDialog();
    open();
    ok($('smfSave').disabled&&!ready(),'No review guard');
    $('smfExport').requestSubmit();
    $('smfCancel').click();await sleep(30);
    ok(!dialog.open&&!files.length,'Cancelled preflight downloaded');
    for(const [type,mix] of [['1',false],['0',false],['1',true],['zip',true]]){
      const expected=type==='zip'?MidiRegions.zip(MidiRegion.exportParts(p,{mix})):Midi.write(Midi.exchange(p,{mix}).project,+type);
      const label=type+' · '+(mix?'mix':'raw');
      const prior=previews;
      await probe(label+' review',async()=>{
        open();
        if(type!=='1')change('smfType',type);
        if(mix)change('smfMix','mix');
        $('smfScope').focus();
        const y=$('smfCancel').offsetTop,body=$('smfBody').clientHeight;
        await wait(ready);
        ok($('smfCancel').offsetTop===y&&$('smfBody').clientHeight===body,'Preview moved the controls');
        ok($('smfBody').scrollWidth<=$('smfBody').clientWidth+1,'Horizontal overflow during review');
      });
      ok(previews===prior+1&&!$('smfSave').disabled,'Worker preview missing · '+$('smfStatus').textContent);
      ok(document.activeElement===$('smfScope')&&$('smfParts').rows.length===10,'Focus moved or preview incomplete');
      if(mix)ok(!$('smfVolume').hidden,'CC7 warning missing');
      const count=previews;
      change('smfBase','1');
      ok(previews===count&&ready()&&$('smfParts').rows[0].cells[3].textContent==='1','Numbering recompiled project');
      const done=writes;
      await probe(label+' encode',async()=>{
        $('smfSave').click();
        ok(!ready()&&$('smfType').disabled&&document.activeElement===$('smfCancel'),'No cancel focus');
        $('smfExport').requestSubmit();
        await wait(()=>!dialog.open);
      });
      ok(writes===done+1&&s.last===before,'No worker result or project changed');
      await same(expected);
    }
    ok(progress>=10,'No per-track progress');
    await probe('Quick type 1',async()=>{download(true);await wait(()=>!dialog.open);});
    await same(Midi.write(p,1));
    await probe('Quick type 0',async()=>{MidiRegions.quickMerge();await wait(()=>!dialog.open);});
    await same(Midi.write(p,0));
    ok(s.last===before&&s.snapshot().data===before.data,'Source mutated');
    open();await wait(ready);
    $('smfSave').click();$('smfCancel').click();await sleep(50);
    ok(!dialog.open&&!files.length,'Cancelled generation downloaded');
    open();await wait(ready);
    $('smfSave').click();open();change('smfScope','current');await wait(ready);
    ok(!files.length&&$('smfParts').rows.length===1,'An obsolete job replaced its successor');
    $('smfCancel').click();
    open();await wait(ready);
    $('smfSave').click();
    s.current.notes[0].velocity=100;s.commit('velocity');
    await wait(()=>ready()&&$('smfStatus').classList.contains('risk'));
    ok(!files.length&&$('smfSave').disabled&&!$('smfType').disabled,'Stale snapshot downloaded');
    $('smfCancel').click();s.history();
    ok(s.current.notes[0].velocity===65,'Undo disrupted');
    report('Cancelled review, generation, replacement, stale revision and undo OK');
    const first=s.current.notes[0];
    s.current.notes.splice(1,0,{...first,startTime:.05,endTime:.1,velocity:111});
    s.commit();
    download(true);await wait(ready);
    ok(!$('smfConflict').hidden&&$('smfSave').disabled&&document.activeElement===$('smfIsolate'),'Pair loss was not held for consent');
    $('smfPairLoss').click();await wait(ready);
    ok(!$('smfSave').disabled,'Explicit consent ignored');
    change('smfType','zip');await wait(ready);
    ok(!$('smfPairLoss').checked&&$('smfSave').disabled,'Consent carried to ZIP');
    $('smfIsolate').click();await wait(ready);
    ok(!$('smfSave').disabled&&$('smfParts').rows.length===11,'Isolation preview missing');
    $('smfCancel').click();s.history();
    open();change('smfScope','current');await wait(ready);
    ok(DocumentIO.cancel()&&!dialog.open&&!files.length,'New request did not cancel export');
    window.Worker=undefined;
    MidiRegions.exportDialog('current');await wait(ready);$('smfSave').click();
    await wait(()=>!dialog.open);
    await same(Midi.write(Midi.exchange(MidiRegion.pick(s.p,[s.current])).project,1));
    window.Worker=Tracked;
    const small=Project.create();small.tracks[0].notes=[{midiNote:61,startTime:0,endTime:.25,velocity:71}];
    loadProject(small);
    open();$('smfSave').click();
    ok(!dialog.open&&files.length===1,'Small export became asynchronous');
    await same(Midi.write(small,1));
    report('Pair guards, isolation, no-worker fallback and synchronous small downloads OK');
  }finally{
    window.Worker=Native;a.click=click;
    if(dialog.open)dialog.close();
    for(const file of files)URL.revokeObjectURL(file.url);
  }
};
