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
  function schedule(p,plan,beat=0,dryTap=false){
    // A playing transport normally has a running output graph. Start
    // the clock after the same number of silent audio quanta as the WAV.
    // The independent firstAttack fixture also tests a fresh graph.
    const lead=plan.lead,base=lead/plan.rate;
    const native=new OfflineAudioContext(2,plan.frames+lead,plan.rate);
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
    if(dryTap){
      engine.output.disconnect();
      engine.master.connect(native.destination);
    }
    const live=new Session(engine,()=>{},e=>{throw Error(e);},p);
    time=base;live.running=true;live.seek(beat);
    return {layers:[...engine.voices],render(){
      for(let i=1;i*.02<plan.seconds;i++){time=base+i*.02;live.schedule();}
      return native.startRendering().then(raw=>({length:raw.length-lead,sampleRate:raw.sampleRate,
        getChannelData:i=>raw.getChannelData(i).subarray(lead)}));
    }};
  }
  async function compare(label,p,expected,tail=.2){
    const original=new Session(audio,()=>{},e=>{throw Error(e);},p);
    const plan=Bounce.plan(original,{fx:false,normalize:false,rate:44100,tail});
    const {buffer:ref,silent}=await Bounce.render(plan,plan.jobs[0],()=>{});
    const {layers,render}=schedule(p,plan);
    assert(layers.length===expected,label+' scheduled '+layers.length);
    if(expected===160){
      const at=plan.lead/plan.rate,first=layers.filter(v=>v.at===at);
      assert(first.length&&first.every(v=>v.until>=at+.038-1e-7),'early steal');
    }
    const out=await render();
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
    return ref;
  }
  // The release envelope is still audible after key-up. A late pan message
  // must move its energy across the stereo field, including after a pedal.
  const balance=(pcm,from,to)=>{
    const rms=[0,1].map(i=>{
      const data=pcm.getChannelData(i),a=Math.round(from*pcm.sampleRate),b=Math.round(to*pcm.sampleRate);
      assert(data.length>=b,'Short release fixture');
      let energy=0;
      for(let j=a;j<b;j++)energy+=data[j]*data[j];
      return Math.sqrt(energy/(b-a));
    });
    assert(Math.max(...rms)>1e-6,'Inaudible release fixture');
    return 20*Math.log10((rms[1]+1e-9)/(rms[0]+1e-9));
  };
  {
    const p=Project.create();p.bpm=120;
    const t=p.tracks[0];t.patch='0:102';t.notes=[note(60,0,.2)];
    t.events=[cc(0,10,104),cc(0,64,127),cc(.4,64,0),cc(.65,10,24),cc(.8,11,105),bend(.95,-1024),cc(1.6,11,100)];
    const pcm=await compare('Pedal up · CC10 / CC11 / pitch',p,2);
    const before=balance(pcm,.22,.31),after=balance(pcm,.36,.44);
    report('R/L before pan '+before.toFixed(2)+' → '+after.toFixed(2)+' dB');
    assert(before>4&&after<-4,'No stereo movement after pedal release');
  }
  // A Master Volume in the file remains effective after the last key-up.
  // Exercise a real format-0 track (PPQ 96) through both schedules. The
  // sampler must not restart the attack when volume comes back.
  {
    const master=(delta,value)=>[delta,240,7,127,127,4,1,value&127,value>>7,247];
    function load(after){
      const track=[0,192,102,0,144,60,82,12,128,60,45,...master(36,after),...master(48,16383),0,255,47,0];
      const bytes=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,track.length,...track);
      return Midi.read(bytes.buffer).project;
    }
    const control=await compare('File volume · full',load(16383),2,.95);
    const moved=await compare('File volume · cut and return after release',load(0),2,.95);
    const diff=(from,to)=>{
      let full=0,cut=0,error=0;
      for(let ch=0;ch<2;ch++){
        const a=control.getChannelData(ch),b=moved.getChannelData(ch);
        for(let i=Math.floor(from*44100);i<to*44100;i++){
          full+=a[i]*a[i];cut+=b[i]*b[i];error+=(a[i]-b[i])**2;
        }
      }
      assert(full>1e-8,'Release comparison needs sounding layers');
      return {delta:10*Math.log10((cut+1e-20)/full),rms:Math.sqrt(error/full)};
    };
    const pre=diff(.13,.23),middle=diff(.32,.47),late=diff(.59,.7);
    report('Tail during mute '+middle.delta.toFixed(1)+' dB · after restore '+late.delta.toFixed(2)+' dB');
    assert(pre.rms<.0001&&middle.delta<-60&&late.rms<.001,'Volume missed the released key or restarted its envelope');
  }
  // These 143 one-shot drum samples finish before a second piano attack.
  // Delaying ended callbacks must not make a still-held key disappear.
  {
    function notes(count){
      const p=Project.create();p.bpm=120;
      const drums=Project.track('128:0',1,{channel:9,level:.02,notes:
        Array.from({length:count},()=>({...note(60,.005,1.5),velocity:88}))});
      p.tracks=[Project.track('0:0',0,{channel:0,notes:[note(60,0,2),note(64,.5,2)]}),drums];
      return p;
    }
    const clear=await compare('Held piano',notes(0),1);
    const busy=await compare('Held piano + spent percussion',notes(143),144);
    let ref=0,delta=0;
    for(let ch=0;ch<2;ch++){
      const a=clear.getChannelData(ch),b=busy.getChannelData(ch);
      for(let j=Math.round(.55*44100);j<.92*44100;j++){
        ref+=a[j]*a[j];delta+=(a[j]-b[j])**2;
      }
    }
    report('Piano after percussion · relative difference '+Math.sqrt(delta/ref).toExponential(2));
    assert(ref>1e-6&&delta/ref<1e-6,'Expired percussion affected the piano');
  }
  if(new URLSearchParams(parent.location.search).has('tailSample')){
    // Optional local CC0 sample, served only by the audit preview. Take
    // one voice directly from the imported file and isolate its CC10.
    const file=await fetch('/audit/Korp-Ambiguity.mid');
    assert(file.ok,'Missing CC0 release sample');
    const p=Midi.read(await file.arrayBuffer()).project,clock=Project.clock(p);
    const t=p.tracks.find(t=>t.channel===3&&t.notes.length);
    const n=t.notes.find(n=>Math.abs(clock.seconds(n.endTime)-48.425943)<.00001);
    assert(n&&t.patch==='0:102','CC0 release sample no longer matches');
    const end=n.endTime-n.startTime;
    p.tracks=[t];p.tempos=[];p.markers=[];p.lyrics=[];
    t.events=t.events.filter(e=>e.beat<n.startTime+2)
      .map(e=>({...e,beat:Math.max(0,e.beat-n.startTime)}));
    t.notes=[{...n,startTime:0,endTime:end}];
    const moving=await compare('Ambiguity · CH 4 · 48.43 s',p,2,.8);
    t.events=t.events.filter(e=>e.type!=='cc'||e.number!==10||e.beat<end-1e-8);
    const frozen=await compare('A/B · freeze CC10 at release',p,2,.8);
    const a=balance(frozen,.53,.56),b=balance(moving,.53,.56);
    report('R/L at 48.87 s · frozen '+a.toFixed(2)+' → moving '+b.toFixed(2)+' dB');
    assert(a>6&&Math.abs(b)<1.5,'Unexpected stereo field after CC10');
  }
  // A one-shot has a physical end before its MIDI note-off. A fresh seek
  // fades in, so compare the presence of PCM, not identical phases.
  {
    const peak=(buffer,start,end)=>{
      let p=0;
      for(let i=0;i<2;i++){
        const x=buffer.getChannelData(i);
        for(let j=Math.floor(start*buffer.sampleRate);j<end*buffer.sampleRate;j++)p=Math.max(p,Math.abs(x[j]));
      }
      return p;
    };
    // Skip the 4 ms entry fade. A new context has a cold compressor,
    // while the running mix already has a gain history. Compare the
    // same 10 ms at its input without adding latency to the player.
    const rms=(buffer,start)=>{
      const a=Math.round((start+.005)*buffer.sampleRate),n=Math.round(.01*buffer.sampleRate);
      let sum=0;
      for(let ch=0;ch<2;ch++){
        const x=buffer.getChannelData(ch);
        for(let i=a;i<a+n;i++)sum+=x[i]*x[i];
      }
      return Math.sqrt(sum/(2*n));
    };
    for(const up of [true,false]){
      const score=Project.create(),t=score.tracks[0];score.bpm=120;
      t.patch='0:124';t.channel=0;t.notes=[note(60,0,3)];
      t.events=up?[cc(.3,101,0),cc(.3,100,2),cc(.3,6,76)]:
        [bend(0,-8192),...E.rangeEvents(.3,12)];
      const data=Midi.write(score,1),p=Midi.read(data.buffer).project;
      const original=new Session(audio,()=>{},e=>{throw Error(e);},p);
      const plan=Bounce.plan(original,{fx:false,normalize:false,rate:44100,tail:.2});
      const {buffer:ref}=await Bounce.render(plan,plan.jobs[0],()=>{});
      const beat=up?1/3:.75,time=beat*.5;
      const live=schedule(p,plan,beat),out=await live.render();
      const heard=peak(out,0,.04),before=peak(ref,time,time+.04);
      assert(peak(ref,0,.12)>1e-3,'Missing reference onset');
      if(up){
        assert(heard>1e-3&&before>1e-3&&live.layers.length===1,'Lost the last part of the sample');
        const a=rms(await schedule(p,plan,0,true).render(),time);
        const b=rms(await schedule(p,plan,beat,true).render(),0);
        const db=20*Math.log10(b/a);
        assert(a>1e-3&&Math.abs(db)<1,'One-shot level '+a+' → '+b);
        report('One-shot · RPN 2 ↑ · 5–15 ms RMS before compression · '+a.toFixed(5)+' → '+b.toFixed(5)+' · '+db.toFixed(3)+' dB');
      }else{
        assert(heard<1e-7&&before<1e-5&&!live.layers.length,'Restarted a spent sample');
        report('One-shot · RPN 0 ↓ · seek '+heard.toFixed(5)+' · reference '+before.toFixed(5));
      }
    }
    const p=Project.create();
    p.tracks=[Project.track('128:16',0,{channel:9,notes:[note(29,0,1)]})];
    const plan=Bounce.plan(new Session(audio,()=>{},e=>{throw Error(e);},p),
      {fx:false,normalize:false,rate:44100,tail:.2});
    const held=await schedule(p,plan,.2).render(),spent=await schedule(p,plan,.26).render();
    assert(peak(held,0,.04)>1e-4&&peak(spent,0,.04)<1e-7,'Pitch envelope lost its sample end');
    report('Pitch envelope · at 100 ms '+peak(held,0,.04).toFixed(5)+' · at 130 ms silent');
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
