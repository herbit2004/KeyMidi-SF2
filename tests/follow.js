'use strict';
window.addEventListener('load',()=>{
  const check=()=>ready?parent.loaded():setTimeout(check,40);
  check();
});
window.workflow=async report=>{
  const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>new Promise(r=>requestAnimationFrame(r));
  const next=async(ms=40)=>{const start=await frame();while(await frame()-start<ms){}};
  const ctx=audio.start();await ctx.resume();audio.limiter.disconnect();
  const mute=ctx.createGain();mute.gain.value=0;audio.limiter.connect(mute).connect(ctx.destination);
  const measure=async label=>{
    const times=[],movement=[],costs=[];
    const sheet=roll.sheet,original=sheet.render,scene=roll.scrollScene;
    let bakes=0;
    sheet.render=function(...args){bakes++;return original.call(this,...args);};
    roll.scrollScene=function(){const a=performance.now();scene.call(this);costs.push(performance.now()-a);};
    const boot=await frame();
    let last=boot,beat=roll.camera.beat,left=roll.left;
    try{
      do{
        const time=await frame(),current=roll.camera.beat;
        const step=(roll.left-left)*roll.ppb,travel=(current-beat)*roll.ppb;
        assert(step>=-.005 && step<=travel+.01,label+' 进度偏差 '+step+' / '+travel);
        if(time-boot>700)assert(Math.abs((current-roll.left)/roll.visible-.38)<.001,label+' 播放头位置漂移');
        movement.push(step);times.push(time-last);left=roll.left;beat=current;last=time;
      }while(last-boot<1900);
      assert(movement.reduce((a,b)=>a+b,0)>150,label+' 未产生连续滚动');
      assert(bakes<times.length*.4,label+' 频繁重绘 '+bakes+'/'+times.length);
      const stats=a=>[.5,.95,1].map(k=>a.sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*k))]?.toFixed(2)).join(' / ');
      report(label+' '+times.length+' 帧 · 重画 '+bakes+' 次 · 帧间隔和卷帘 JS p50 / p95 / max（ms） '+stats(times)+' · '+stats(costs));
      const n=roll.notes.find(h=>roll.x(h.n.startTime)>roll.gutter+10 && roll.x(h.n.endTime)<roll.w-10);
      if(n){
        const x=roll.x((n.n.startTime+n.n.endTime)/2),y=n.y+n.row/2;
        const h=roll.hit({x,y});
        assert(h && h.n.startTime<=roll.left+(x-roll.gutter)/roll.ppb+.01,'平移后命中坐标');
      }
    }finally{roll.scrollScene=scene;sheet.render=original;}
  };
  s.seek(Math.min(144,s.length/2));await next();
  roll.ppb=220;roll.auto=false;roll.left=s.beat-roll.visible*.32;roll.draw();
  s.start();
  try{
    await next(440);await measure('叠加');
    const r=roll.canvas.getBoundingClientRect();
    roll.canvas.dispatchEvent(new WheelEvent('wheel',{clientX:r.left+202,clientY:r.top+80,deltaX:1460,cancelable:true}));
    const manual=roll.left;
    await next(350);assert(roll.left===manual && !$('returnHead').hidden,'手动查看被抢回');
    $('returnHead').click();await next(490);
    assert(Math.abs((roll.camera.beat-roll.left)/roll.visible-.38)<.001 && $('returnHead').hidden,'回到播放头失败');
    $('partView').click();await Motion.settled();await next(500);await measure('分轨');
    $('clipView').click();await Motion.settled();
    Arrangement.zoom(24);await next(540);
    const from=+$('clipScroll').value;
    await next(600);const to=+$('clipScroll').value;
    assert(to>from && !$('clipHead').hidden,'片段跟随 '+from+' → '+to);
    report('水平浏览暂停并接回 · 片段滚动 '+from.toFixed(2)+' → '+to.toFixed(2));
  }finally{s.stop();}
};
