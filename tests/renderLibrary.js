'use strict';

// Opt in with tests/workflow.html?renderLibrary (or &piece=entry-id).
// &repeat=entry-id repeats one mix at its normal place in the catalog.
// With &piece=entry-id&repeat only that project is rendered twice.
// Render one song at a time, using the real offline mix without normalizing.
// The test does not write audio, run the transport, or open the speaker output.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);check();
});

window.workflow=async report=>{
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const args=new URLSearchParams(parent.location.search);
  const piece=args.get('piece'),repeat=args.has('repeat')?(args.get('repeat')||piece):null;
  const list=await Songbook.list();
  assert(list.rows.length&&!list.errors.length,'Incomplete catalog');
  const entries=list.rows.filter(row=>!piece||row.id===piece);
  assert(entries.length&&(!repeat||entries.some(row=>row.id===repeat)),'No matching project');
  assert(audio.builtin&&audio.builtin.major===2,'Missing SoundFont');
  const level=x=>20*Math.log10(Math.max(1e-12,x));
  function measure(buffer){
    assert(buffer.numberOfChannels===2,'Expected stereo');
    const L=buffer.getChannelData(0),R=buffer.getChannelData(1);
    const size=Math.round(buffer.sampleRate/5),blocks=[],gaps=[];
    let sum=0,left=0,right=0,peak=0,peakAt=0,clipped=0,last=-1,gap=0;
    for(let i=0;i<L.length;i+=size){
      let a=0,b=0;
      const stop=Math.min(L.length,i+size);
      for(let j=i;j<stop;j++){
        const l=L[j],r=R[j];
        const top=Math.max(Math.abs(l),Math.abs(r));
        if(top>peak){peak=top;peakAt=j;}
        if(top>=1)clipped++;
        a+=l*l;b+=r*r;
      }
      left+=a;right+=b;sum+=a+b;
      const db=level(Math.sqrt((a+b)/(2*(stop-i))));
      if(db>-70){
        if(last>=0&&i>last){
          gap=Math.max(gap,i-last);
          gaps.push([last/buffer.sampleRate,i/buffer.sampleRate]);
        }
        last=stop;
        blocks.push(db);
      }
    }
    assert(Number.isFinite(sum)&&left>0&&right>0&&blocks.length,'Invalid or silent channel');
    blocks.sort((a,b)=>a-b);
    const quantile=p=>blocks[Math.floor((blocks.length-1)*p)];
    return {peak:level(peak),peakAt,rms:level(Math.sqrt(sum/(2*L.length))),spread:quantile(.9)-quantile(.1),
      gaps,gap:gap/buffer.sampleRate,balance:level(Math.sqrt(left/right)),clipped};
  }
  async function render(row){
    const data=await Songbook.copy(row);
    if(Ensemble.needs(data.project))assert(await Ensemble.load(),'Missing orchestral SoundFont');
    loadProject(data.project,data.fx||null);
    await frame();
    const scan=MidiCheck.create(s);
    while(!scan.advance()){
      assert(!scan.cancelled,'Scan interrupted');await frame();
    }
    const {active,matched}=scan.result;
    assert(matched===active&&active>0,'Unmatched attacks '+(active-matched));
    const wave=Bounce.plan(s,{rate:44100,bits:24,tail:3,fx:true});
    assert(!wave.missing.length&&wave.jobs.length===1&&wave.jobs[0].rows.length===active,'Incomplete mix');
    const {buffer,silent}=await Bounce.render(wave,wave.jobs[0],()=>{});
    assert(!silent&&buffer.length===wave.frames&&buffer.sampleRate===wave.rate,'Missing samples or frames');
    const levels=measure(buffer);
    if(row.id===repeat){
      // A second render of the same schedule distinguishes unstable playback
      // from changes to the score or the import path.
      const again=await Bounce.render(wave,wave.jobs[0],()=>{});
      const other=measure(again.buffer);
      let diff=0,max=0,first=-1,at=0;
      for(let i=0;i<2;i++){
        const a=buffer.getChannelData(i),b=again.buffer.getChannelData(i);
        for(let j=0;j<a.length;j++){
          const d=Math.abs(a[j]-b[j]);
          if(d>1e-5&&(first<0||first>j))first=j;
          if(d>max){max=d;at=j;}
          diff+=d*d;
        }
      }
      report('Repeat '+[levels,other].map(x=>x.peak.toFixed(5)+' dBFS @ '+x.peakAt).join(' / ')+
        ' · error RMS '+level(Math.sqrt(diff/(2*buffer.length))).toFixed(3)+' dBFS · peak '+
        level(max).toFixed(3)+' dBFS @ '+at+' · first > −100 dBFS @ '+first);
      assert(!again.silent&&!other.clipped,'Invalid repeat');
    }
    // Check interior quiet windows against the score, e.g. fermatas,
    // silent bars or a long decaying piano hold before the next attack.
    for(const [a,b] of levels.gaps)if(b-a>.39){
      const onsets=wave.jobs[0].rows.filter(({n})=>{
        const seconds=wave.clock.seconds(n.startTime);
        return seconds>=a&&seconds<b-.04;
      });
      report(row.id+' · '+a.toFixed(1)+'–'+b.toFixed(1)+' s · m.'+
        wave.clock.locate(wave.clock.beat(a)).bar+' · '+onsets.length+' attacks');
    }
    return {active,frames:buffer.length,...levels};
  }
  let frames=0,notes=0;
  const failed=[];
  report('id | notes | frames | peak dBFS | RMS dBFS | P90−P10 dB | L/R dB | gap s | clipped frames');
  for(const row of entries){
    try{
      const x=await render(row);
      report([row.id,x.active,x.frames,...[x.peak,x.rms,x.spread,x.balance,x.gap].map(n=>n.toFixed(2)),x.clipped].join(' | '));
      notes+=x.active;frames+=x.frames;
      if(x.clipped)failed.push(row.id);
    }catch(error){
      failed.push(row.id);report(row.id+' · '+error.message);
    }
    await frame();
  }
  report(entries.length+' mixes · '+notes+' notes · '+frames+' frames · '+(frames/44100/60).toFixed(2)+' min');
  assert(!failed.length,'Check audio for '+failed.join(', '));
};
