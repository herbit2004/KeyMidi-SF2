'use strict';
// Play the built-in chord exercise through a muted master. Measure actual DOM
// positions immediately before and after interrupts, including a reversal.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(requestAnimationFrame);
  const ctx=audio.start();
  const dummy=ctx.createGain();dummy.gain.value=0;
  audio.limiter.disconnect();audio.limiter.connect(dummy).connect(ctx.destination);
  await ctx.resume();
  const rect=q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
  const diff=(a,b)=>Math.max(...a.map((n,i)=>Math.abs(n-b[i])));
  const initial=rect('#roll'),start=audio.play.bind(audio);
  const prior=s.snapshot().data;
  let scheduled=0,lead=Infinity;
  audio.play=(...args)=>{
    if(args[5]){
      scheduled++;
      if(args[3]>s.anchorTime+.01)lead=Math.min(lead,(args[3]-ctx.currentTime)*1000);
    }
    return start(...args);
  };
  const timings=[],jumps=[],gaps=[];
  let last=0,running=true;
  function observe(t){
    if(last)gaps.push(t-last);
    last=t;
    if(running)requestAnimationFrame(observe);
  }
  const sequence=async (actions,reference)=>{
    for(const name of actions){
      await frame();
      const from=rect(reference),now=performance.now();
      if(name==='clips'||name==='roll')testView(name);else $(name).click();
      const to=rect(reference);
      timings.push(performance.now()-now);
      if(Motion.enabled())jumps.push({name,value:diff(from,to)});
      await wait(62);
    }
    await Motion.settled();await frame();await frame();
    assert(!document.querySelector('.departing,[inert]'),'过渡未清理 '+actions.join(' '));
    assert(diff(rect('#roll'),initial)<1,'卷帘没有回到原位 '+actions.join(' '));
  };
  s.start();requestAnimationFrame(observe);
  try{
    await sequence(['rack','rack','rack','rack'],'#editor');
    await sequence(['performView','arrangeView','performView','arrangeView'],'.keyBed');
    await sequence(['harmony','hideHarmony','harmony','hideHarmony'],'#score');
    await sequence(['mix','closeMix','mix','closeMix'],'#score');
    await sequence(['mix','harmony','mix','closeMix'],'#score');
    await sequence(['expand','expand'],'#editor');
    await sequence(['waveSize','waveSize'],'#scope');
    await sequence(['velocity','velocity','velocity','velocity'],'#editor');
    await sequence(['clips','roll','clips','roll'],'#editor');
    const max=jumps.sort((a,b)=>b.value-a.value)[0];
    const p95=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.95)].toFixed(2);
    report(timings.length+' 次切换 · '+(Motion.enabled()?'过渡中断最大位置跳变 '+max.value.toFixed(2)+' px ('+max.name+')':'减少动态效果'));
    report('切换处理 p95 '+p95(timings)+' ms · '+gaps.length+' 帧 · 帧间隔 p95 '+p95(gaps)+' ms · 音频预排最小余量 '+lead.toFixed(1)+' ms');
    assert(!max || max.value<=1,'反向切换跳动 '+JSON.stringify(jumps.filter(j=>j.value>1)));
    const plots=[...document.querySelectorAll('#rollPane canvas')];
    assert(!document.querySelector('[inert],.departing') && plots.length===2 &&
      plots.includes($('clipCanvas')) && !$('clipCanvas').offsetWidth && plots.includes($('roll')) &&
      getComputedStyle($('roll')).visibility==='visible' && $('clipsPane').hidden,'过渡层未清理或片段视图遮挡卷帘');
    assert(s.running && s.beat>1 && scheduled>6,'切换中断回放');
    assert(s.snapshot().data===prior,'视图切换修改了工程');
  }finally{running=false;s.stop();audio.play=start;}
};
