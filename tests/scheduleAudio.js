'use strict';
// Exercise the real AudioContext with a silent destination. The two
// analyser taps are upstream of ambience and the master compressor.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const ctx=audio.start();await ctx.resume();
  const mute=ctx.createGain();mute.gain.value=0;
  audio.output.disconnect();audio.output.connect(mute).connect(ctx.destination);
  const rms=index=>{
    const tap=audio.scopes[index],buf=new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(buf);
    return Math.sqrt(buf.reduce((sum,x)=>sum+x*x,0)/buf.length);
  };
  function make(keys,size){
    const p=Project.create();p.bpm=120;p.ppq=960;
    const t=Project.track('0:48',0);p.tracks=[t];t.channel=0;
    t.notes=Array.from({length:keys},(_,k)=>({midiNote:48+k,startTime:0,endTime:size/32+2,velocity:92}));
    t.events=Array.from({length:size},(_,i)=>({type:'cc',beat:i/32,number:11,value:i>=32&&i<64?0:109}));
    const smf=Midi.write(p,1);
    return Midi.read(smf.buffer.slice(smf.byteOffset,smf.byteOffset+smf.length),'Automation').project;
  }
  try{
    loadProject(make(1,256));s.loop=false;s.seek(0);s.start();
    const started=performance.now(),meter=[[],[],[]];
    while(s.beat<3.1&&s.running&&performance.now()-started<6000){
      const b=s.beat;
      if(b%1>.42&&b%1<.95&&b<3)meter[Math.floor(b)].push(rms(1));
      await wait(14);
    }
    const readings=meter.map(group=>group.sort((a,b)=>a-b)[group.length>>1]);
    report('CC11 · 109 → 0 → 109 · RMS '+readings.map(x=>x?.toExponential(2)??'no reading').join(' / '));
    assert(readings[0]>.0001&&readings[2]>.0001&&readings[1]<readings[0]*.02,'Missing or early automation');
    s.stop();
    loadProject(make(20,4096));s.loop=false;s.seek(4);
    const solo=Project.track('0:0',1);
    s.noteOn('hand',65,86,solo);
    const held=[...audio.voices].find(v=>!v.playback&&v.track===solo);
    assert(held,'Could not start live note');
    s.start();
    const times=[];
    for(let i=0;i<8;i++){
      const start=performance.now();s.seek(4+.5*i);
      times.push(performance.now()-start);
      assert(audio.voices.has(held)&&held.off===Infinity,'Live key stolen on seek '+i);
      assert(audio.voices.size<=144&&s.playing.length===20,'Voice leak or missing chord on seek');
    }
    await wait(95);
    times.sort((a,b)=>a-b);
    report('4096 CC · 20 keys · 8 seeks · layers '+audio.voices.size+' · median '+((times[3]+times[4])/2).toFixed(2)+' ms');
    assert(audio.voices.has(held)&&rms(0)>1e-6&&rms(1)>1e-6,'No signal after seeks');
    s.stop();assert(audio.voices.has(held),'Stopping playback stole live note');
    s.noteOff('hand');s.allOff();audio.silence();await wait(115);
    assert(!audio.voices.size&&rms(0)<1e-7&&rms(1)<1e-7,'Cancellation did not silence both taps');
    report('PASS · live and transport isolated · both silent after panic');
  }finally{s.stop();s.allOff();audio.silence();}
};
