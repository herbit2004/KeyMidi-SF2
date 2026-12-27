'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  // Disposable document from workflow.html. Do not send a giant test draft
  // to a real shelf, or count disk writes in the serializer comparison.
  window.storeDraft=()=>{};
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const measure=fn=>{const start=performance.now(),value=fn();return {ms:performance.now()-start,value};};
  const median=a=>a.sort((x,y)=>x-y)[a.length>>1].toFixed(1);
  const p=Project.create();p.title='100k test';
  p.tracks=Array.from({length:16},(_,channel)=>{
    const t=Project.track(channel===9?'128:0':'0:0',channel,{channel,midiSource:channel+1});
    for(let i=0;i<6250;i++){
      const startTime=2+i/4;
      t.notes.push({midiNote:52+i%16,startTime,endTime:startTime+.1875,velocity:86});
      if(!(i%16))t.events.push({beat:startTime,type:'cc',number:11,value:i%40+78});
    }
    return t;
  });
  for(let i=0;i<6250;i+=4)p.tempos.push({beat:2.125+i/4,bpm:112+i%21});
  const q=Project.parse(p),ref={};
  const t=measure(()=>loadProject(q,null,[],ref));await paint();
  check(s.owners.size===100000&&s.timeline.size===16&&s.automation.owners.size===6256,'Load');
  report('16 tracks · 100,000 notes · 6,256 controls · loadProject '+t.ms.toFixed(1)+' ms');
  const old=[],next=[],font=audio.builtin.filename,fx=audio.fx;
  const legacy=stamp=>JSON.stringify({...s.p,font,fx,timestamp:stamp},
    (key,val)=>key==='notes'?val.map(n=>({...n,played:false})):val,0);
  for(let i=0;i<5;i++){
    const a=measure(()=>Project.json(s.p,font,fx,0));
    const stamp=JSON.parse(a.value).timestamp,b=measure(()=>legacy(stamp));
    check(a.value===b.value,'Serialization mismatch');
    old.push(b.ms);next.push(a.ms);await paint();
  }
  report('Draft text · old / new median '+median(old)+' / '+median(next)+' ms · identical bytes');
  const note=s.current.notes[8],first=s.last.data;
  s.selected.add(note);s.nudge(.125,1);await paint();
  const after=s.last.data;
  check(after!==first,'No edit');
  const undo=measure(()=>s.history());await paint();
  check(s.last.data===first&&s.owners.size===100000,'Undo');
  s.history(true);await paint();check(s.last.data===after,'Redo');
  const text=projectData(true);
  loadProject(Project.create());await paint();check(!s.owners.size&&s.map===s.timing,'Clear');
  s.history();await paint();check(s.last.data===after&&s.documentRef===ref,'Restore');
  const raw=JSON.parse(text),reopen=measure(()=>loadProject(Project.parse(raw),raw.fx));
  await paint();
  check(s.owners.size===100000&&s.current.notes[8].startTime===4.125,'Reopen');
  report('Undo '+undo.ms.toFixed(1)+' ms · clear, restore, reopen '+reopen.ms.toFixed(1)+' ms');
};
