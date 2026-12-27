'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const E=Project.events;
  const note=(midiNote,startTime,endTime)=>({midiNote,startTime,endTime,velocity:82});
  const bend=(beat,value)=>({type:'bend',beat,value}),cc=(beat,number,value)=>({beat,type:'cc',number,value});
  const quiet=audio.start();
  audio.output.disconnect();
  const mute=quiet.createGain();mute.gain.value=0;audio.output.connect(mute).connect(quiet.destination);
  await quiet.resume();
  const make=()=>{
    const p=Project.create();p.bpm=120;
    p.tracks=[
      Project.track('0:0',0,{channel:0,events:[...MPE.configuration(0,2),...E.rangeEvents(0,2),bend(.5,4096),cc(.75,11,40)]}),
      Project.track('0:0',1,{channel:1,events:[...E.rangeEvents(0,48),bend(.25,1024),cc(.625,11,120)],notes:[note(60,0,2)]}),
      Project.track('0:0',2,{channel:2,events:[...E.rangeEvents(0,48),bend(.25,-1024)],notes:[note(65,0,2)]})
    ];
    return p;
  };
  // Use native Web Audio rendering for both sides. A deterministic clock
  // drives the real Session scheduler through successive 110 ms windows.
  // No microphone, hardware MIDI or real-time capture is involved.
  async function compare(label,p,expected){
    const original=new Session(audio,()=>{},e=>{throw Error(e);},p);
    const plan=Bounce.plan(original,{fx:false,normalize:false,rate:44100,tail:.2});
    const {buffer:ref,silent}=await Bounce.render(plan,plan.jobs[0],()=>{});
    const native=new OfflineAudioContext(2,plan.frames,plan.rate);
    let time=0;
    const clock=new Proxy(native,{get(target,k){
      if(k==='currentTime')return time;
      if(k==='state')return 'running';
      if(k==='startRendering')return undefined;
      const member=target[k];
      return typeof member==='function'?member.bind(target):member;
    }});
    const engine=new Sampler(()=>clock);
    engine.effects=false;engine.fx={...plan.bus,echo:0,room:0};
    engine.font=plan.font;engine.builtin=plan.builtin;engine.banks=plan.banks;
    engine.start();
    const live=new Session(engine,()=>{},e=>{throw Error(e);},p);
    live.running=true;live.seek(0);
    const layers=[...engine.voices];
    assert(layers.length===expected,label+' scheduled '+layers.length);
    if(expected===160)assert(layers.filter(v=>v.at===0).every(v=>v.until>=.038-1e-7),'early steal');
    for(let i=1;i*.02<plan.seconds;i++){time=i*.02;live.schedule();}
    const out=await native.startRendering();
    assert(!silent&&out.length===ref.length,label+' frames');
    let peak=0,err=0;
    for(let i=0;i<2;i++){
      const a=out.getChannelData(i),b=ref.getChannelData(i);
      for(let j=0;j<a.length;j++){
        peak=Math.max(peak,Math.abs(b[j]));err=Math.max(err,Math.abs(a[j]-b[j]));
      }
    }
    assert(peak>1e-4&&err<1e-5,label+' PCM '+peak+' / '+err);
    report(label+' · '+out.length+' frames · '+expected+' layers · peak '+peak.toFixed(4)+' · Δ '+err.toExponential(2));
  }
  for(const fmt of [0,1]){
    const bytes=Midi.write(make(),fmt),p=Midi.read(bytes.buffer).project;
    const q=Project.parse(JSON.parse(JSON.stringify(p)));
    const {lanes}=E.compile(q),rows=q.tracks.filter(t=>t.notes.length).sort((a,b)=>a.channel-b.channel);
    assert(rows.length===2,'MPE rows');
    for(const [i,t] of rows.entries()){
      const n=t.notes[0],lane=lanes.get(t);
      const ink=NoteInk.read(lane,n).points.at(-1);
      assert(Math.abs(ink.bend-(i?-5:7))<.01,'Pitch '+ink.bend);
      assert(lane.expression(1,2,b=>b,n).initial.cc[11]===40,'Seek CC11');
    }
    await compare('SMF '+fmt+' · +7 / −5',q,2);
  }
  {
    const p=Project.create();p.bpm=120;
    const t=p.tracks[0];t.patch='0:0';
    t.notes=[note(60,0,1.25),note(64,0,2),note(72,1,2)];
    t.events=[cc(0,5,75),cc(0,88,117),cc(.75,84,60),bend(1.5,-3200)];
    await compare('CC84 + CC88 · two sounding keys, one slide',p,2);
  }
  for(const held of [false,true]){
    const p=Project.create();p.bpm=120;
    const t=p.tracks[0];t.patch='0:48';t.tone={release:18};
    for(let k=0;k<2;k++)for(let i=0;i<16;i++)t.notes.push(note(48+i,k*.16,held?1:k*.16+.04));
    await compare(held?'Overlap':'Gap',p,160);
  }
};
