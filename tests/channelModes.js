'use strict';
// Exercise the app's real sampler without requesting a MIDI port or writing a file.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const check=(v,m)=>{if(!v)throw Error(m);};
  const settle=async()=>{await Motion.settled();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));};
  const en=I18n.lang==='en',tr=(zh,english)=>en?english:zh;
  const E=Project.events;
  const rows=[0,255,81,3,7,161,32,0,192,16,0,144,60,100,
    24,176,64,127,72,176,124,0,129,64,176,121,0,96,255,47,0];
  const input=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,
    77,84,114,107,0,0,0,rows.length,...rows]);
  await importFile(new File([input],'Channel mode check.mid'));await settle();
  const key=()=>s.current.notes[0],end=()=>s.automation.lanes.get(s.current).soundingEnd(key());
  check(!dialog.open && key().offMode===124 && E.keyUp(key())===1 && end()===3,'CC124 release / reset');
  const original=s.snapshot().data;
  const round=mode=>{
    check(!Midi.messages(s.p.tracks).some(r=>r.events.some(e=>e.off)),'Injected release');
    for(const f of [0,1]){
      const out=Midi.write(s.p,f),p=Midi.read(out.buffer,'Test').project;
      const n=p.tracks.flatMap(t=>t.notes)[0];
      check(n.offMode===mode && !p.smf?.orphanOffs?.length,'SMF '+f+' added an orphan');
    }
  };
  round(124);
  const render=async()=>{
    const plan=Bounce.plan(s,{rate:44100,bits:24,tail:.2,fx:false});
    const {buffer,silent}=await Bounce.render(plan,plan.jobs[0],()=>{});
    const rms=(start,end)=>{
      const data=buffer.getChannelData(0),a=Math.round(start*buffer.sampleRate),b=Math.round(end*buffer.sampleRate);
      let sum=0;for(let i=a;i<b;i++)sum+=data[i]**2;
      return Math.sqrt(sum/(b-a));
    };
    check(!silent && rms(.12,.32)>.0001,'No sample attack');
    return rms(.86,1.22);
  };
  const held=await render();
  check(held>.0001,'The damper failed to retain the sample');
  Lanes.list('events',0,'cc');await settle();
  const button=document.querySelector('.eventList [data-index="1"] [data-edit]');
  check(button?.textContent.includes(tr('全通道模式关','Omni Mode Off')),'Wrong controller label '+button?.textContent);
  button.click();await settle();
  const form=$('ask'),number=form.elements.namedItem('number');
  check(+number.value===124,'Wrong event');number.value='120';form.requestSubmit();await settle();
  $('close').click();await settle();
  check(end()===1 && E.keyUp(key())===1,'CC120 did not cut through the pedal');
  round(120);
  const cut=await render();
  check(cut<held*.01,'A cut voice still sounds '+cut+' / '+held);
  report('PASS · '+tr('内置音源离线实测，踏板延音和强制静音的均方根','Offline SF2 signal, held vs cut RMS')+' '+held.toExponential(3)+' / '+cut.toExponential(3));
  $('undo').click();await settle();
  check(end()===3 && s.snapshot().data===original,'Undo');
  $('redo').click();await settle();check(end()===1,'Redo');
  $('undo').click();await settle();round(124);
  check(!s.running&&!s.output,'Unexpected live output');
  report('PASS · '+tr('事件列表、撤销重做与 SMF 0/1 往返','Event form, undo / redo and SMF 0/1'));
};
