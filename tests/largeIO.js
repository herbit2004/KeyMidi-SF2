'use strict';
// Synthetic timing probes only. Downloads are intercepted before navigation.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(done=>requestAnimationFrame(done));
  const delay=n=>new Promise(done=>setTimeout(done,n));
  const wait=async test=>{
    for(let i=0;i<500;i++){if(test())return;await delay(20);}
    throw Error('Timed out waiting for IO. '+($('staffError')?.textContent||$('toast').textContent));
  };
  const probe=async (label,run)=>{
    let last=performance.now(),worst=0,frames=0,running=true;
    const tick=()=>{
      const now=performance.now();worst=Math.max(worst,now-last);last=now;frames++;
      if(running)requestAnimationFrame(tick);
    };
    await frame();tick();worst=0;
    const start=performance.now();
    const value=await run();
    await frame();await frame();running=false;
    report(label+' · '+Math.round(last-start)+' ms · '+frames+' frames · longest '+Math.round(worst)+' ms');
    return value;
  };
  const p=Project.create(),t=p.tracks[0],count=75000,a=HTMLAnchorElement.prototype;
  const Native=Worker,click=a.click;
  let jobs=0,received=0,dispatched=0,downloads=[];
  function instrument(){
    window.Worker=class extends Native{
      constructor(...args){
        super(...args);jobs++;
        this.addEventListener('error',e=>report('Worker error '+e.message+' · '+e.lineno));
        this.addEventListener('message',e=>{if(!e.data.ready)received++;});
      }
      postMessage(...args){dispatched++;return super.postMessage(...args);}
    };
  }
  try{
    a.click=function(){downloads.push({name:this.download,url:this.href});};
    instrument();
    t.notes=Array.from({length:count},(_,i)=>({midiNote:60,startTime:i/4,endTime:(i+1)/4,velocity:83}));
    loadProject(p);await frame();
    const original=s.last;
    ScoreEditor.exportDialog();
    $('staffApply').click();
    assert($('staffApply').disabled&&$('staffRange').disabled,'Duplicate export allowed');
    $('staffCancel').click();await delay(40);
    assert(!dialog.open&&!downloads.length,'Cancel still downloaded');
    await probe('Write XML',async ()=>{
      ScoreEditor.exportDialog();
      $('staffApply').click();
      await wait(()=>!dialog.open);
    });
    assert(received===1&&downloads.length===1&&original===s.last,'No worker or source changed during export');
    const xml=await (await fetch(downloads[0].url)).blob();
    report('XML size '+xml.size+' bytes · '+count+' notes');
    const file=new File([xml],'limit.musicxml');
    await probe('Read XML',()=>importFile(file));
    assert(received===2&&ScoreEditor.visible&&s.current.notes.length===count&&s.current.notes.every((n,i)=>
      n.startTime===i/4&&n.endTime===(i+1)/4&&n.midiNote===60&&n.velocity===83),'Mismatched XML or fallback');
    const n=s.current.notes.at(-1);s.selected=new Set([n]);n.velocity=95;s.commit();s.history();
    assert(s.current.notes.at(-1).velocity===83,'Undo last note');
    ScoreEditor.show(false);
    const start=s.p;
    const stopped=importFile(file);DocumentIO.cancel();await stopped;
    assert(s.p===start,'Cancelled import replaced state');
    const delayed=importFile(file);
    s.current.notes[0].velocity=87;s.commit();
    await delayed;
    assert(s.p===start&&s.current.notes[0].velocity===87,'Edit lost');
    const old=importFile(file),small=Project.create();small.title='New file';
    await importFile(new File([Project.json(small,'',null,0)],'fresh.json'));
    await old;
    assert(s.p.title==='New file','New request lost to old result');
    report('Cancel, retry, undo, intervening edits and request order OK');
    p.tracks[0].notes=t.notes.slice(0,7800);
    t.events=Array.from({length:8000},(_,i)=>({type:'bend',beat:i/5,value:(i%13)*240-1000}));
    for(const [ext,bytes] of [['mid',Midi.write(p,1)],['midi2',Midi2.write(p)],['json',Project.json(p,'',null,0)]]){
      const test=new File([bytes],'bulk.'+ext),before=received;
      const expected=ext==='json'?Project.parse(JSON.parse(await test.text()),'bulk'):
        (ext==='mid'?Midi:Midi2).read(await test.arrayBuffer(),'bulk').project;
      await probe('Read '+ext,()=>importFile(test));
      assert(received===before+1&&JSON.stringify(s.p)===JSON.stringify(expected),'Worker and direct parse differ · '+ext);
      if(ext==='mid'){
        const before=s.last;await MidiRegions.open(test);
        assert($('mergeTracks')&&s.last===before,'MIDI merge changed current file');
        dialog.close();await delay(40);
      }
    }
    t.events=[];p.tracks.push(Project.track('0:4',1));loadProject(p);
    ScoreEditor.exportDialog();
    $('staffFormat').value='mxl';$('staffRange').value='track';$('staffApply').click();
    await wait(()=>downloads.length===2);
    const zip=new File([await (await fetch(downloads[1].url)).blob()],'selected.mxl');
    await importFile(zip);
    assert(s.p.tracks.length===1&&s.current.notes.length===7800,'MXL selection');
    const saved=s.last;
    await importFile(new File(['corrupt'],'broken.mxl'));
    assert(saved===s.last,'Invalid MXL replaced source');
    report('MIDI, UMP, JSON, merge, MXL selection and invalid input · '+jobs+' jobs · '+dispatched+' sent · '+received+' returned');
    window.Worker=class{constructor(){throw Error('Blocked');}};
    await importFile(zip);
    assert(saved!==s.last&&s.current.notes.length===7800,'Blocked worker fallback');
    window.Worker=class{terminate(){}};
    const paused=importFile(file);
    await wait(()=>document.querySelector('.documentJob:not(.leaving) button'));
    const oldProject=s.p;
    document.querySelector('.documentJob:not(.leaving) button').click();await paused;await delay(220);
    assert(s.p===oldProject&&!document.querySelector('.documentJob'),'Cancel or cleanup');
    report('Worker blocked · fallback OK · cancel while waiting OK');
  }finally{window.Worker=Native;a.click=click;DocumentIO.cancel();}
};
