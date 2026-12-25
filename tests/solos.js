'use strict';
// Run only inside workflow.html's disposable storage and audio environment.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(v,message)=>{if(!v)throw Error(message);};
  const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const data=new Map();
  Object.defineProperty(window,'localStorage',{configurable:true,value:{
    getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }});
  const context=audio.start(),mute=context.createGain();
  mute.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(mute).connect(context.destination);
  await context.resume();
  const stamp=(p,track)=>{
    const tick=b=>Math.round(b*p.ppq);
    return track.notes.map(n=>[tick(n.startTime),tick(Project.events.keyUp(n)),tick(n.endTime),
      n.midiNote,n.velocity,n.release||0].join('/')).sort().join(',');
  };
  const levels=(buffer,start=0,end=buffer.duration)=>{
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    const i=Math.max(0,Math.round(start*buffer.sampleRate));
    const j=Math.min(left.length,Math.round(end*buffer.sampleRate));
    let peak=0,energy=0;
    for(let k=i;k<j;k++){
      peak=Math.max(peak,Math.abs(left[k]),Math.abs(right[k]));
      energy+=left[k]**2+right[k]**2;
    }
    return {peak,rms:Math.sqrt(energy/(2*(j-i)))};
  };
  for(const [id,patch,parts,link,channel,beat] of [
    ['dorma','0:24',3,'dorma-bass',2,92],['clair','0:0',2,'clair-flow',1,117]
  ]){
    assert(await Catalog.load(link),'打开 '+link);await frame();
    assert(s.p.tracks.length===parts && s.p.tracks.every(t=>t.patch===patch && !needsBank(t)),'同乐器声部 '+id);
    assert(s.current.channel===channel && s.beat===beat && roll.lane,'链接应选择该声部和曲线 '+id);
    const original=s.snapshot().data;
    const imported=s.p.tracks.map(t=>stamp(s.p,t));
    const seconds=s.clock.seconds(s.length);
    const sample=s.current.notes.find(n=>n.startTime>=beat);
    s.selected.add(sample);s.copy();
    sample.velocity=42;s.commit();s.history();
    assert(s.snapshot().data===original,'撤销应还原全部乐谱');
    s.paste(s.length+1);
    assert(s.selected.size===1 && s.owners.get([...s.selected][0]).channel===channel,'撤销后粘错同音色声部');
    s.history();assert(s.snapshot().data===original,'粘贴可撤销');
    const p=s.p;
    const file=projectData();
    const check=kind=>{
      assert(s.p.tracks.length===parts && s.p.ppq===p.ppq,'通道数量与时基 '+kind);
      assert(Math.abs(s.clock.seconds(s.length)-seconds)<.001,'全曲时长 '+kind);
      for(const [i,t] of p.tracks.entries()){
        const restored=s.p.tracks.find(t2=>t2.channel===t.channel);
        assert(restored && restored.patch===t.patch && !needsBank(restored),'预设与通道 '+kind);
        assert(imported[i]===stamp(s.p,restored),'起落键、力度及踏板 '+id+' '+kind+' '+i);
      }
    };
    await importFile(new File([file],id+'.json'));check('JSON');
    for(const format of [0,1]){
      await importFile(new File([Midi.write(p,format)],id+'.mid'));
      check('MIDI '+format);
    }
    report(p.title+' · 选段、同音色声部、修改撤销、粘贴、JSON 和 MIDI 0 / 1 重新导入');
    assert(await Catalog.load(id) && s.beat===0,'重新打开必须从头开始');
    const plan=Bounce.plan(s,{rate:44100,bits:16,tail:1});
    const {buffer,silent}=await Bounce.render(plan,plan.jobs[0],()=>{});
    assert(!silent && Math.abs(buffer.duration-seconds-1)<.001,'SF2 发声与全长');
    const all=levels(buffer);
    assert(all.peak<.999 && all.peak>.2 && all.rms>.015,'异常电平 '+id);
    for(const part of p.sections){
      const a=s.clock.seconds(part.start),b=s.clock.seconds(part.end);
      assert(levels(buffer,a,b).rms>.004,'无声乐段 '+part.name);
    }
    assert(levels(buffer,seconds,seconds+.5).peak<.001,'结尾控制器复位出现杂音 '+id);
    if(id==='clair'){
      assert(levels(buffer,0,.4).peak===0,'谱面开头须留八分休止');
      assert(levels(buffer,157.5,175).rms>1.8*levels(buffer,206.8,246).rms,'主峰与极弱再现需要动态对比');
    }else{
      assert(levels(buffer,126.2,140).rms>1.5*levels(buffer,97.2,108).rms,'吉他高潮应强于远处应答');
    }
    const db=x=>(20*Math.log10(x)).toFixed(2);
    report(p.title+' · '+plan.jobs[0].rows.length+' 音，整曲 '+seconds.toFixed(2)+' s，峰值 '+db(all.peak)+' dBFS，RMS '+db(all.rms)+' dBFS');
  }
};
