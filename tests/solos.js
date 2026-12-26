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
  // Compare every tempo change at SMF resolution, not just total time.
  const tempos=p=>[{beat:0,bpm:p.bpm},...p.tempos].map(t=>
    [Math.round(t.beat*p.ppq),Math.round(60000000/t.bpm)].join('/')).join(',');
  function checkRuler(beat){
    // A change just before the bar used to paint over the bar number.
    const {ctx,canvas,left,ppb}=roll,paint=ctx.fillText,labels=[];
    const {bar}=s.clock.locate(beat);
    const label=formatted(s.clock.tempo(beat).bpm)+' bpm';
    try{
      ctx.fillText=function(text,x,y,...rest){
        if(y===(roll.band+roll.ruler)/2 && x>=roll.gutter)
          labels.push({text,x,end:x+this.measureText(text).width});
        return paint.call(this,text,x,y,...rest);
      };
      for(const scale of [13,26,48,51,75,101,144]){
        labels.length=0;
        roll.left=beat-.4;roll.ppb=scale;roll.draw();
        labels.sort((a,b)=>a.x-b.x);
        assert(labels.length && labels.every((l,i)=>!i || l.x-labels[i-1].end>=2),'小节与变速标签重叠 '+scale);
        if(scale===75){
          assert(labels[0].text===String(bar) && labels[1].text===label,'小节开头显示了上一处变速');
        }
      }
      const rect=canvas.getBoundingClientRect();
      const point=(type,b)=>canvas.dispatchEvent(new PointerEvent('pointer'+type,{
        pointerType:'mouse',pointerId:32,button:0,bubbles:true,
        clientX:rect.left+roll.x(b)*rect.width/roll.w,
        clientY:rect.top+(roll.ruler-7)*rect.height/roll.h
      }));
      const reading=b=>roll.hint.textContent.includes(formatted(s.clock.tempo(b).bpm)+' BPM');
      point('move',beat+.03);
      assert(!roll.hint.hidden && reading(beat) && !s.beat,'悬停速度读数或播放位置错误');
      point('down',beat+.03);point('move',beat+.54);
      assert(reading(s.beat) && s.beat>beat,'拖动读数未跟随定位');
      point('up',beat+.54);
      assert(!roll.down && roll.hint.hidden,'释放后读数未收起');
    }finally{
      ctx.fillText=paint;roll.left=left;roll.ppb=ppb;s.seek(0);roll.draw();
    }
  }
  const ensemble=new URLSearchParams(parent.location.search).has('ensemble');
  const scores=ensemble?[
    ['swan',['0:42','0:0','0:0'],'swan-bow',0,120],
    ['bells',['0:71','0:26','0:11','0:0','0:32','128:40'],'bells-piano',3,224],
    ['ferry',['0:4','0:33','128:0','0:26','0:66','0:28','0:48','0:11'],'ferry-bass',1,256],
    ['habanera-jazz',['0:0','0:73','0:24','0:4','0:32','0:65','128:0'],'habanera-jazz-alto',5,303],
    ['habanera',['0:71','0:40','0:73','0:68','0:70','0:45','0:42','0:44'],'habanera-violin',1,126]
  ]:[
    ['dorma',Array(3).fill('0:24'),'dorma-bass',2,92],
    ['clair',['0:0','0:0'],'clair-flow',1,117]
  ];
  for(const [id,patches,link,channel,beat] of scores){
    const parts=patches.length;
    assert(await Catalog.load(link),'打开 '+link);await frame();
    assert(s.p.tracks.length===parts && s.p.tracks.every((t,i)=>t.patch===patches[i] && !needsBank(t)),'各声部音色 '+id);
    assert(s.current.channel===channel && s.beat===beat && roll.lane,'链接应选择该声部和曲线 '+id);
    const original=s.snapshot().data;
    const imported=s.p.tracks.map(t=>stamp(s.p,t));
    const seconds=s.clock.seconds(s.length);
    const sample=s.current.notes.find(n=>n.startTime>=beat);
    assert(sample,'试听声部没有可编辑音符 '+link);
    s.selected.add(sample);s.copy();
    sample.velocity=sample.velocity===42?43:42;s.commit();s.history();
    assert(s.snapshot().data===original,'撤销应还原全部乐谱');
    s.paste(s.length+1);
    assert(s.selected.size===1 && s.owners.get([...s.selected][0]).channel===channel,'撤销后粘错同音色声部');
    s.history();assert(s.snapshot().data===original,'粘贴可撤销');
    const p=s.p;
    const file=projectData();
    const check=kind=>{
      assert(s.p.tracks.length===parts && s.p.ppq===p.ppq,'通道数量与时基 '+kind);
      assert(tempos(s.p)===tempos(p),'乐句内的速度变化 '+id+' '+kind);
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
    report(p.title+' · 选段、声部与预设、修改撤销、粘贴、JSON 和 MIDI 0 / 1 重新导入');
    assert(await Catalog.load(id) && s.beat===0,'重新打开必须从头开始');
    if(!ensemble){
      checkRuler(id==='clair'?225:112);
      report('密集变速 · 7 档缩放与时间尺悬停、拖动');
    }
    const stems=Bounce.plan(s,{rate:44100,bits:16,tail:1,mode:'stems'});
    assert(stems.jobs.length===parts && !stems.missing.length,'声部分轨导出准备 '+id);
    for(const [i,job] of stems.jobs.entries()){
      assert(job.rows.length===s.p.tracks[i].notes.length && job.rows.every(r=>r.t===s.p.tracks[i]),'分轨归属 '+id+' '+i);
    }
    const plan=Bounce.plan(s,{rate:44100,bits:16,tail:1});
    const {buffer,silent}=await Bounce.render(plan,plan.jobs[0],()=>{});
    assert(!silent && Math.abs(buffer.duration-seconds-1)<.001,'SF2 发声与全长');
    const all=levels(buffer);
    assert(all.peak<.999 && all.peak>.2 && all.rms>.015,'异常电平 '+id);
    // Keep the comparison attached to the score when an interpretation
    // changes tempo or lingers at a fermata. A fixed second can move bars.
    const passages=new Map();
    for(const part of p.sections){
      const a=s.clock.seconds(part.start),b=s.clock.seconds(part.end);
      const {rms}=levels(buffer,a,b);
      assert(rms>.004,'无声乐段 '+part.name);
      passages.set(s.clock.locate(part.start).bar,rms);
    }
    if(!ensemble)assert(levels(buffer,seconds,seconds+.5).peak<.001,'结尾控制器复位出现杂音 '+id);
    if(id==='swan'){
      const window=(start,end)=>levels(buffer,s.clock.seconds(start),s.clock.seconds(end)).rms;
      assert(window(124,125)>window(120.4,121.4)*1.08,'长弓渐强未能穿过钢琴声部');
      assert(passages.get(21)>passages.get(26)*1.4,'尾声应比长弓段落轻');
    }else if(id==='bells'){
      // At 114 the band cuts on three, then returns on the swung and of four.
      const beat=(114-1)*4;
      const level=(a,b)=>levels(buffer,s.clock.seconds(beat+a),s.clock.seconds(beat+b)).rms;
      const space=level(3.26,3.56);
      assert(level(2,2.35)>space*2 && level(3.63,3.93)>space*2,'合奏切口缺少留白');
      assert(passages.get(113)>passages.get(89)*1.4,'再现和鼓贝斯对答的力度对比');
    }else if(id==='ferry'){
      assert(passages.get(65)>.7*passages.get(57)&&passages.get(81)>passages.get(73),'贝斯接奏和再现的动态');
    }else if(id==='habanera'){
      assert(passages.get(4)>passages.get(1)*1.08,'单簧管加入后应比大提琴序奏饱满');
      assert(passages.get(113)>passages.get(4)*1.5,'末次合奏应有明显的强弱对比');
    }else if(id==='habanera-jazz'){
      const solos=[29,45,61,77].map(bar=>passages.get(bar));
      assert(Math.max(...solos)/Math.min(...solos)<1.25,'独奏交替时整体响度跳变');
      assert(passages.get(93)>passages.get(101)*1.25,'回到小调的尾声应收弱');
    }else if(id==='clair'){
      assert(levels(buffer,0,.4).peak===0,'谱面开头须留八分休止');
      assert(passages.get(37)>3*passages.get(51)&&passages.get(37)>3*passages.get(1),'主峰与首尾需要动态对比');
      assert(passages.get(51)>1.15*passages.get(66),'尾声需要比主题再现更轻');
      const start=s.clock.seconds(3),next=s.clock.seconds(4.5);
      const tail=levels(buffer,next-.21,next-.035).rms;
      const strike=levels(buffer,start,start+.18).rms;
      assert(next-start>2&&tail>strike*.027&&tail<strike*.10,'开头双音应自然衰减到第二小节');
      report('第一小节末双音到左手入句 '+(next-start).toFixed(2)+' s，余音相对起音 '+(20*Math.log10(tail/strike)).toFixed(1)+' dB');
    }else if(id==='dorma'){
      assert(passages.get(29)>1.5*passages.get(22),'吉他高潮应强于远处应答');
      // Assess the actual TimGM mix, including thumb strokes that share
      // the attack window. The quiet strokes must sound below the call.
      const melody=s.p.tracks.find(t=>t.channel===0);
      for(const [bar,key] of [[30,67],[31,69]]){
        const attacks=melody.notes.filter(n=>n.midiNote===key && s.clock.locate(n.startTime).bar===bar);
        const [lead,...strokes]=attacks.map(n=>{
          const at=s.clock.seconds(n.startTime);
          return levels(buffer,at,at+.06).rms;
        });
        const loudest=Math.max(...strokes);
        assert(strokes.length && loudest<lead*.64 && loudest>lead*.14,'轮指与主音的音量平衡 · '+bar);
        report('第 '+bar+' 小节 · 最强轮指起音比主音低 '+(20*Math.log10(lead/loudest)).toFixed(1)+' dB（混音中各起音的前 60 ms）');
      }
    }
    const db=x=>(20*Math.log10(x)).toFixed(2);
    report(p.title+' · '+plan.jobs[0].rows.length+' 音，整曲 '+seconds.toFixed(2)+' s，峰值 '+db(all.peak)+' dBFS，RMS '+db(all.rms)+' dBFS');
  }
};
