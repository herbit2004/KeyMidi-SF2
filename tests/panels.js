'use strict';

// A correct outside rectangle alone cannot detect a stretched track rail.
// Sample anchored children on the click, on every animation frame, and after
// cleanup. The editable roll itself, not a screenshot, must keep running.
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const frame=()=>new Promise(requestAnimationFrame);
  const settle=async()=>{await Motion.settled();await frame();await frame();};
  const box=q=>document.querySelector(q).getBoundingClientRect();
  const host=window.frameElement,initialWidth=host.style.width;
  const rect=q=>{const b=box(q);return [b.left,b.top,b.width,b.height];};
  const delta=(a,b)=>Math.max(...a.map((n,i)=>Math.abs(n-b[i])));
  const anchors=()=>[
    ...rect('#tracks'),...rect('.trackHead'),...rect('#tracks .trackIcon'),
    ...rect('.toolbar').slice(0,2),...rect('#rollPane').slice(0,2),
    ...rect('.keyBed'),...rect('#scope')
  ];
  const view=()=>[...anchors(),...rect('#score'),...rect('#stage')];
  const jumps=[],starts=[],frames=[],backing=[],gaps=[];
  const before=s.snapshot().data,ctx=audio.start(),silent=ctx.createGain();
  silent.gain.value=0;audio.limiter.disconnect();audio.limiter.connect(silent).connect(ctx.destination);
  await ctx.resume();
  const play=audio.play.bind(audio);let lead=Infinity,count=0;
  audio.play=(...args)=>{
    if(args[5] && args[3]>s.anchorTime+.01){
      count++;lead=Math.min(lead,(args[3]-ctx.currentTime)*1000);
    }
    return play(...args);
  };
  const resize=async width=>{host.style.width=width+'px';await settle();};
  async function cycle(ids,interrupt=false){
    await frame();
    const initial=view(),pinned=anchors();
    const scene=$('stage').hidden?'#score':'#stage';
    const site=$('stage').hidden?'roll':'stage';
    const observe=()=>jumps.push(delta(pinned,anchors()));
    for(let i=0;i<ids.length;i++){
      const name=ids[i],from=view();
      $(name).click();
      const label=site+' '+innerWidth+' '+name;
      if(Motion.enabled())starts.push({label,jump:delta(from,view())});
      observe();
      const widths=[box(scene).width],textures=new Set(),now=performance.now();
      let ts=0;
      do{
        const stamp=await frame();
        if(ts)gaps.push(stamp-ts);
        ts=stamp;
        widths.push(box(scene).width);observe();
        textures.add(roll.canvas.width);
        if(interrupt && i<ids.length-1 && performance.now()-now>63)break;
      }while(performance.now()-now<440 && document.querySelector('.dockSliding,.departing,#score[style*="--exit"]'));
      if(!interrupt || i===ids.length-1){
        await settle();observe();
        const end=box(scene).width;
        widths.push(end);
        if(!interrupt && Motion.enabled() && Math.abs(end-widths[0])>=5){
          const dir=Math.sign(end-widths[0]);
          const backwards=Math.max(...widths.slice(1).map((x,j)=>dir*(widths[j]-x)));
          assert(backwards<=1,label+' reverse step '+backwards+' '+widths);
          frames.push(widths.length);
          backing.push(textures.size);
        }
      }
    }
    assert(!document.querySelector('.dockSliding,.departing,[inert]'),'残留动画状态 '+ids);
    assert(delta(initial,view())<1,'面板关闭后布局未复原 '+ids);
  }
  try{
    await resize(1440);
    s.start();
    await cycle(['harmony','hideHarmony']);
    await cycle(['mix','closeMix']);
    await cycle(['harmony','hideHarmony','harmony','hideHarmony'],true);
    await cycle(['mix','harmony','mix','closeMix'],true);
    $('partView').click();await settle();await resize(1050);
    await cycle(['harmony','hideHarmony']);
    $('partView').click();await settle();
    $('clipView').click();await settle();await resize(1280);
    await cycle(['mix','closeMix']);
    $('clipNotes').click();await settle();await resize(852);
    await cycle(['harmony','hideHarmony']);
    await resize(750);await cycle(['harmony','hideHarmony','mix','closeMix'],true);
    $('performView').click();await settle();await resize(1440);
    await cycle(['harmony','hideHarmony']);
    $('showRibbon').click();await settle();await cycle(['harmony','hideHarmony']);
    const worst=starts.sort((a,b)=>b.jump-a.jump)[0];
    const high=Math.max(...jumps),resizes=Math.max(0,...backing);
    const p95=gaps.sort((a,b)=>a-b)[Math.floor(gaps.length*.95)];
    report(starts.length+' 次侧栏切换 · 点击瞬间最大偏移 '+(worst?worst.jump.toFixed(2)+' px ('+worst.label+')':'减少动态图形')+' · 固定区最大漂移 '+high.toFixed(2)+' px');
    report('完整伸缩 '+frames.length+' 次 · 单程画布尺寸数最多 '+resizes+' · 帧间隔 p95 '+(p95||0).toFixed(1)+' ms · '+count+' 次预排 · 最小余量 '+lead.toFixed(1)+' ms');
    assert(!worst || worst.jump<=1,'首帧或反向打断改变布局 '+JSON.stringify(worst));
    assert(high<=1,'轨道栏、工具栏、键盘或波形出现漂移 '+high);
    assert(resizes<=2,'滑动期间多次分配画布 '+resizes);
    assert(s.running && count>5 && s.snapshot().data===before,'切换中断播放或改写了工程');
  }finally{
    s.stop();audio.play=play;Motion.finish();host.style.width=initialWidth;
  }
};
