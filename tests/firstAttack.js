'use strict';
// Compare actual exports with an independent two-second warm graph. Measure
// energy from 6 ms to allow for the native compressor's look-ahead.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const scenes=['dry','natural','studio','chamber','late','legacy',
    ...[20,40,80,120,180,250,350,500,650,750,900,1000].map(n=>'r'+n)];
  const fmt=x=>x.toFixed(3);
  function measure(a,b,rate,x,y){
    let aa=0,bb=0;
    for(let j=0;j<2;j++){
      for(let i=Math.round(rate*x*.001);i<Math.round(rate*y*.001);i++){
        const u=a[j][i],v=b[j][i];
        aa+=u*u;bb+=v*v;
      }
    }
    assert(aa>0&&bb>0&&Number.isFinite(aa+bb),'Missing signal');
    return 10*Math.log10(aa/bb);
  }
  const preset=k=>k.startsWith('r')?{...MasterMix.scenes.natural,release:Number(k.slice(1))/1000}:
    MasterMix.scenes[k]||MasterMix.scenes.legacy;
  const single=(scene,rate,scope='all')=>{
    const engine=new Sampler(()=>{throw Error('Unexpected live audio');});
    engine.font=engine.builtin=audio.builtin;
    engine.fx=MasterMix.load(preset(scene));
    const p=Project.create(),t=p.tracks[0];
    t.channel=0;t.notes=[{midiNote:60,startTime:scope==='selection'?1:0,endTime:scope==='selection'?1.4:.4,velocity:82}];
    if(scope==='range')p.range={start:.1,end:.35};
    const s=new Session(engine,()=>{},e=>{throw Error(e);},p);
    if(scope==='selection')s.selected.add(t.notes[0]);
    return Bounce.plan(s,{scope,rate,bits:32,tail:0,normalize:false,fx:scene!=='dry'});
  };

  async function render(p){
    const {buffer,silent}=await Bounce.render(p,p.jobs[0],()=>{});
    assert(!silent&&buffer.length-p.crop===p.output,'Output length changed');
    return [0,1].map(i=>buffer.getChannelData(i).subarray(p.crop));
  }
  // No raw audio reaches the device. The muted transport acquires one graph,
  // cancels the idle timer and can start even while suspend() is in flight.
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const engine=new Sampler();
  engine.font=engine.builtin=audio.builtin;
  engine.prime();
  const ctx=engine.ctx,mute=ctx.createGain();
  mute.gain.value=0;engine.output.disconnect();engine.output.connect(mute).connect(ctx.destination);
  try{
    await ctx.resume();
    await pause(150);
    assert(ctx.currentTime>0&&!engine.voices.size&&engine.primeTimer,'No idle clock or unexpected sound');
    await pause(1600);
    assert(engine.primeDormant&&ctx.state==='suspended','Unused graph still running');
    engine.prime();
    assert(engine.ctx===ctx&&engine.primeTimer,'Did not reuse existing node graph');
    const release=engine.play(Project.track('0:0',0),60,82);
    assert(!engine.primeTimer&&engine.voices.size,'Attack was delayed or idle timer still armed');
    await pause(60);release();
    assert(ctx.state==='running','Suspended after a real attack');
    engine.prime();
    assert(!engine.primeTimer,'An active player was armed for suspension');
    report('Real-time graph · silent start / idle suspension / immediate attack / reuse');
  }finally{await ctx.close();}
  for(const rate of [44100,48000,96000]){
    const pad=128*Math.ceil(2*rate/128);
    let worst5=0,worst20=0;
    for(const scene of scenes){
      const p=single(scene,rate);
      const ref=await render({...p,lead:0,frames:p.frames+pad,crop:p.crop+pad,offset:p.offset-pad/rate});
      const pcm=await render(p);
      const early=Math.abs(measure(pcm,ref,rate,6,11)),attack=Math.abs(measure(pcm,ref,rate,6,26));
      assert(Math.max(early,attack)<.1,rate+' '+scene+' unexpected attack Δ '+early+' / '+attack);
      worst5=Math.max(worst5,early);worst20=Math.max(worst20,attack);
      if(scene==='natural'||scene==='dry'){
        const cold=await render({...p,lead:0});
        report(rate+' '+scene+' · cold vs stable, first 20 ms '+fmt(measure(cold,ref,rate,6,26))+' dB');
      }
    }
    report(rate+' · '+scenes.length+' settings · worst |Δ| first 5 / 20 ms '+fmt(worst5)+' / '+fmt(worst20)+' dB');
    for(const scope of ['all','range','selection']){
      const base=single('natural',rate,scope);
      const pcm=await render(base),built=await Bounce.run(base);
      const bytes=await built.blob.arrayBuffer(),dv=new DataView(bytes);
      assert(bytes.byteLength===56+base.output*8&&dv.getUint32(52,true)===base.output*8,'WAV length mismatch '+scope);
      let err=0;
      for(let i=0;i<base.output;i++)for(let c=0;c<2;c++){
        err=Math.max(err,Math.abs(dv.getFloat32(56+8*i+4*c,true)-pcm[c][i]));
      }
      assert(err<1e-6,'WAV crop mismatch '+scope+' '+err);
      report('  '+scope+' float WAV '+base.output+' frames, matched rendered crop Δ '+err.toExponential(2));
    }
    // Force the guard into its nonlinear range with a simultaneous chord.
    const hot=single('r1000',rate);
    hot.bus.trim=12;hot.bus.volume=1;hot.bus.ratio=1;
    const rows=hot.jobs[0].rows,head=rows[0];
    for(let i=0;i<32;i++)rows.push({...head,n:{...head.n,velocity:127}});
    const out=await render(hot);
    let peak=0;
    for(const channel of out)for(const v of channel)peak=Math.max(peak,Math.abs(v));
    assert(peak>.9&&peak<.991,rate+' peak guard '+peak);
    report(rate+' · stacked full velocity · sample peak '+peak.toFixed(4));
  }
  // The first track opens the FX graph early, then falls fully silent.
  // Compare the second track in the mix, its own stem and a selection.
  // 7.03 s at 44.1 kHz also catches a one-frame unity-gain transient.
  const note=(sec,key)=>({midiNote:key,velocity:91,startTime:sec*2,endTime:(sec+.137)*2});
  const chorus=()=>({type:'cc',beat:0,number:93,value:127});
  async function isolated(rate,time,fx){
    const sampler=new Sampler(()=>{throw Error('Unexpected playback');});
    sampler.font=sampler.builtin=audio.builtin;
    const p=Project.create();
    p.bpm=120;
    p.tracks=[Project.track('0:48',0,{channel:0,notes:[note(0,60)],events:[chorus()]}),
      Project.track('0:48',1,{channel:1,notes:[note(time,61),note(time,63)],events:[chorus()]})];
    const s=new Session(sampler,()=>{},msg=>{throw Error(msg);},p);
    for(const n of p.tracks[1].notes)s.selected.add(n);
    const take=async(mode,scope)=>{
      const plan=Bounce.plan(s,{rate,bits:32,fx,mode,scope,tail:.3});
      const {buffer,silent}=await Bounce.render(plan,plan.jobs.at(-1),()=>{});
      const ref=scope==='selection'?plan.crop:Math.round(rate*time);
      const end=ref+Math.floor(.38*rate);
      assert(!silent&&end<=buffer.length,'Incomplete chorus probe');
      return [0,1].map(i=>buffer.getChannelData(i).slice(ref,end));
    };
    const mix=await take('mix','all');
    const compare=other=>{
      let delta=0,peak=0,power=0;
      for(let j=0;j<2;j++)for(let i=0;i<mix[j].length;i++){
        const v=mix[j][i],d=v-other[j][i];
        power+=v*v;delta+=d*d;peak=Math.max(peak,Math.abs(d));
      }
      assert(power>1,'Silent string fixture');
      return [10*Math.log10(delta/(2*mix[0].length)),20*Math.log10(peak)];
    };
    const stem=compare(await take('stems','all')),selection=compare(await take('mix','selection'));
    const label=rate+' '+time+'s '+(fx?'chorus':'dry')+' RMS / peak Δ dBFS';
    const text=label+' · stem '+stem.map(fmt).join(' / ')+' · selection '+selection.map(fmt).join(' / ');
    assert([stem,selection].every(([db,max])=>db< -78&&max< -65),text);
    report(text);
  }
  for(const rate of [44100,48000,96000]){
    await isolated(rate,6.5,true);
    await isolated(rate,7.03,false);
    await isolated(rate,7.03,true);
  }
};
