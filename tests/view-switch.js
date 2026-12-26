'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const next=()=>new Promise(r=>requestAnimationFrame(r));
  const fs=async count=>{for(let i=0;i<count;i++)await next();};
  const rail=$('tracks'),host=window.frameElement;
  const layout=()=>[document.querySelector('.trackHead'),$('partView'),$('clipView'),
    $('bank'),rail,...rail.children,document.querySelector('.toolbar'),$('rollPane')]
    .flatMap(el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height];});
  const diff=(a,b)=>Math.max(...a.map((n,i)=>Math.abs(b[i]-n)));
  const original=roll.draw.bind(roll);let paints=0;
  roll.draw=()=>{if(!roll.suspended)paints++;original();};
  let measured=[],count=0,max=0,originalPosition=0;
  const check=(state,a,label)=>{
    const error=diff(a,layout());max=Math.max(error,max);
    assert(error<.51,label+' '+state+' 几何偏差 '+error);
    assert(Math.abs(rail.scrollTop-originalPosition)<.51,label+' 重设了轨道滚动位置');
    if(Arrangement.visible()){
      const top=$('clipCanvas').getBoundingClientRect().top;
      for(let i=0;i<rail.children.length;i++){
        const d=Math.abs(rail.children[i].getBoundingClientRect().top-top-Arrangement.rowY(i));
        assert(d<1,label+' 片段行偏差 '+d);
      }
    }
  };
  const toggle=async(id,settle=false)=>{
    const a=layout();const label=host.style.width+' '+id;
    const t=performance.now();paints=0;
    $(id).click();
    measured.push(performance.now()-t);count++;
    check('首帧',a,label);
    assert(paints<=1,label+' 同步重画 '+paints+' 次');
    if(Motion.enabled()){
      const old=$('rollPane').querySelectorAll('.plotPrevious');
      assert(old.length===1 && Number(getComputedStyle(old[0]).opacity)>.98,'旧帧未保留');
      assert(getComputedStyle(old[0]).visibility==='visible','旧帧不可见');
    }
    await fs(2);
    check('过渡',a,label);
    if(settle){
      await Motion.settled();await fs(2);check('完成',a,label);
      assert(!document.querySelector('.plotExit,.plotPrevious,.toolbar>[inert]'),'残留过渡层');
    }
  };
  const test=(async()=>{
    for(const w of [1280,680,390,446,1440]){
      host.style.width=w+'px';await fs(4);
      rail.scrollTop=w===1440?rail.scrollHeight:46;await fs(2);originalPosition=rail.scrollTop;
      await toggle('clipView');
      await toggle('partView',true);
      assert(roll.parts.on && !Arrangement.visible(),'片段直接进入分轨');
      await toggle('clipView');
      await toggle('partView');
      await toggle('clipView',true);
      await toggle('clipView');
      await toggle('partView');
      await toggle('partView',true);
      assert(!roll.parts.on && !Arrangement.visible(),'回到叠加卷帘');
    }
  });
  await test();
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const mute=ctx.createGain();mute.gain.value=0;audio.limiter.connect(mute).connect(ctx.destination);
  s.seek(36);s.start();
  try{
    await fs(4);await toggle('clipView');await toggle('partView',true);
    assert(s.running && s.beat>36,'切换干扰播放');
  }finally{s.stop();}
  measured.sort((a,b)=>a-b);
  report(count+' 次切换 · 标题、行、工具栏、视口最大位移 '+max.toFixed(2)+' px · 入口 p50 / p95 / max '+
    [.5,.95,1].map(k=>measured[Math.min(count-1,Math.floor(count*k))].toFixed(2)).join(' / ')+' ms');
  report('1280 / 680 / 390 / 446 / 1440 · 连续反向、半行位置、底部、播放期间切换与清理');
};
