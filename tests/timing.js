'use strict';
// Stress the real scheduler and canvas while editing. The final node is muted.
// This checks timestamps and scheduling, not device latency or driver dropouts.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async function(report){
  window.storeDraft=()=>{};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const stats=a=>{
    const sorted=a.slice().sort((x,y)=>x-y);
    return [sorted[0],sorted[Math.floor(sorted.length*.95)],sorted.at(-1)].map(x=>x.toFixed(2)).join(' / ');
  };
  const p=Project.create();p.bpm=138;
  p.tracks=['0:0','0:4','0:33','0:24'].map((patch,t)=>{
    const track=Project.track(patch,t);
    for(let i=0;i<8000;i++){
      const startTime=i*.25;
      track.notes.push({startTime,endTime:startTime+.22,midiNote:50+t*5+i%4,velocity:76+t*5});
    }
    return track;
  });
  const ctx=audio.start();
  await ctx.resume();
  audio.limiter.disconnect();
  const silent=ctx.createGain();silent.gain.value=0;
  audio.limiter.connect(silent).connect(ctx.destination);
  const initial=performance.now();
  loadProject(p);
  const elapsed=performance.now()-initial;
  await wait(90);
  const n=s.current.notes[16];
  s.selected=new Set([n]);
  s.change('selection');
  const expected=new Map(),sent=[],gaps=[],loads=[],lead=[],frames=[];
  const play=audio.play.bind(audio),schedule=s.schedule.bind(s);
  audio.play=(track,pitch,velocity,at,len,playback,...rest)=>{
    if(playback){
      const beat=(at-s.anchorTime)*s.speed;
      sent.push([track.patch,beat,pitch]);
      if(beat>.125)lead.push((at-ctx.currentTime)*1000);
    }
    return play(track,pitch,velocity,at,len,playback,...rest);
  };
  let previous=0;
  s.schedule=()=>{
    const now=performance.now();
    if(previous)gaps.push(now-previous);
    previous=now;schedule();
  };
  const read=scope.read.bind(scope);
  scope.read=()=>{const start=performance.now();read();frames.push(performance.now()-start);};
  const wheel=(beat,pitch,dy)=>{
    const r=roll.canvas.getBoundingClientRect();
    roll.canvas.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:dy,
      clientX:r.left+roll.x(beat),clientY:r.top+roll.y(pitch)+roll.row/2}));
  };
  report('4 轨、32,000 个音符 · 准备工程和索引 '+elapsed.toFixed(2)+' ms · 画布音符 '+roll.notes.length);
  s.start();
  try{
    s.noteOn('low',57);s.noteOn('mid',60);s.noteOn('top',64);
    for(let i=0;i<84;i++){
      const start=performance.now();
      if(i%7===0)wheel(3.99,61,4);
      else if(i%7===1)wheel(3.99,61,-4);
      else wheel(n.startTime+.1,n.midiNote,i%2===0?1:-1);
      loads.push(performance.now()-start);
      await wait(36);
    }
    const end=s.beat;
    for(const t of p.tracks)for(const ev of t.notes){
      if(ev.startTime>end-.02)break;
      expected.set([t.patch,ev.startTime,ev.midiNote].join('|'),0);
    }
    for(const [patch,beat,pitch] of sent){
      const k=[patch,Math.round(beat*4)/4,pitch].join('|');
      if(expected.has(k))expected.set(k,expected.get(k)+1);
    }
    const counts=[...expected.values()];
    const missing=counts.filter(n=>n===0).length,duplicate=counts.filter(n=>n>1).length;
    report('音频时钟 '+(end/s.speed).toFixed(2)+' s · 应触发 '+counts.length+' 个事件 · 缺失 '+missing+' · 重复 '+duplicate);
    report('最小 / p95 / 最大（ms）\n编辑事件 '+stats(loads)+'\n波形读取及绘制 '+stats(frames)+
      '\n排程间隔 '+stats(gaps)+'\n音频预排余量 '+stats(lead));
    assert(!missing && !duplicate,'排程有缺失或重复');
    assert(counts.length>60 && loads.length===84 && frames.length>15 && gaps.length>40,'样本不足');
    assert(s.undoList.length===2,'未发生预期力度变化或连续滚动没有合并');
  }finally{s.stop();s.allOff();audio.silence();}
};
